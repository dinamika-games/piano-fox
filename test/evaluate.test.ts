// `npm run evaluate`: on made-up recordings whose errors are known, and on the published ones in
// test/recordings/, as soon as there are some.
//
// NOTE: The network is in Git LFS, as are the published recordings. Where they were not fetched, as
// in most jobs on GitHub, the parts which need them are left out, except where NEEDS_NETWORK is set.

import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, truncateSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { env, InferenceSession } from "onnxruntime-web/wasm";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { Network } from "../src/hearing/network.ts";
import { lowestMean, lowestShare } from "../src/recording/cases.ts";
import type { Action, Cue, Task } from "../src/recording/plan.ts";
import { zip } from "../src/recording/zip.ts";
import { type Judged, judgeRecording, type MeasureId } from "../tools/evaluate/cases.ts";
import { deviceOf, evaluate, type Notes, notesOf, print, worseThan } from "../tools/evaluate/evaluate.ts";
import { type AskNetwork, hear, helloHands, helloPiano } from "../tools/evaluate/hear.ts";
import { askAll, askWithMemory } from "../tools/evaluate/network.ts";
import { readMarks, readSound, type Recording } from "../tools/evaluate/recordings.ts";
import { judgeGoal } from "../tools/evaluate/table.ts";
import { type MadeUp, makeUp, save, type Wish } from "./madeup.ts";
import { addClap, addTone, randomNumbers } from "./sounds.ts";

const LONG = { timeout: 60_000 };
const file = (path: string) => fileURLToPath(new URL(`../${path}`, import.meta.url));
const MODEL = file("public/network/piano.onnx");
const PUBLISHED = file("test/recordings");
const fetched = existsSync(MODEL) && statSync(MODEL).size > 1e6;

const cue = (play: readonly Action[], expected = play, beats = 1): Cue => ({ play, expected, beats });
const DEFAULTS = { part: "tunes", mode: "piano", text: "tune", beat: 0.8, touch: "usual", voice: "none", noise: false, by: "adult" } as const;
const tune = (cues: Cue[], change: Partial<Task> = {}): Task => ({ ...DEFAULTS, id: "buns", cues, ...change });
const claps = (count: number, change: Partial<Task> = {}): Task =>
  tune(Array.from({ length: count }, () => cue(["clap"])), { id: "claps", part: "claps", mode: "clapping", beat: 0.6, ...change });

const recordingOf = ({ label, wav }: MadeUp): Recording => ({ path: `${label.id}.wav`, label, sound: () => readSound(wav) });

interface Strike {
  seconds: number;
  key: number;
  certainty?: number;
}

/** A network which hears exactly this. */
const hearing = (strikes: readonly Strike[]): AskNetwork => async (steps) =>
  steps.map((_, n) => {
    const seconds = ((n + 1) * 512 - 2560) / 16000;
    const [struck, sounding] = [new Float32Array(88), new Float32Array(88)];
    for (const { seconds: at, key, certainty = 0.98 } of strikes) {
      const after = seconds - at;
      if (after > -0.017 && after < 0.016) struck[key - 21] = certainty;
      if (after > -0.017 && after < 0.4) sounding[key - 21] = 0.98;
    }
    return { struck, sounding };
  });

const SCALE = [60, 62, 64, 65, 67, 65, 64, 62];

/** The scale; `heard` changes what the network hears of it. */
async function judgeScale(wish: Wish = {}, change: (strikes: Strike[]) => void = () => {}, cues = SCALE.map((key) => cue([key]))) {
  const made = makeUp(tune(cues), wish);
  const played = cues.map(({ play }, i) => (wish.played ? wish.played(play, i) : play)).filter((play) => play.length > 0);
  const strikes = made.strikes.flatMap((seconds, i) => played[i].map((key) => ({ seconds, key: key as number })));
  change(strikes);
  const recording = recordingOf(made);
  return { ...made, judged: judgeRecording(recording, await hear(recording, {}, hearing(strikes))) };
}

async function judgeClaps(task: Task, wish: Wish = {}) {
  const made = makeUp(task, wish);
  const recording = recordingOf(made);
  return { ...made, judged: judgeRecording(recording, await hear(recording, {}, undefined)) };
}

const numbers = ({ counts }: Judged, measure: MeasureId) => {
  const { errors, cases, unclear } = counts.get(measure) ?? { errors: 0, cases: 0, unclear: 0 };
  return [errors, cases, unclear];
};
const wentWrong = ({ mistakes }: Judged, measure: MeasureId) => mistakes.filter((one) => one.measure === measure);

describe("what one may say about a goal", () => {
  const count = { errors: 0, cases: 0, unclear: 0, minutes: 0 };
  const verdict = (goal: number, change: Partial<typeof count>) => judgeGoal({ goal, each: "case" }, { ...count, ...change }).verdict;

  it("never is \"met\" with too few cases", () => {
    expect(verdict(1 / 200, {})).toBe("too few cases to tell");
    expect(verdict(1 / 200, { cases: 764 })).toBe("too few cases to tell");
    expect(verdict(1 / 200, { cases: 765 })).toBe("met");
    expect(verdict(1 / 200, { cases: 765, unclear: 1 })).toBe("too few cases to tell");
  });

  it("is \"not met\" only if that is sure, too", () => {
    expect(verdict(1 / 30, { cases: 20, errors: 1 })).toBe("too few cases to tell");
    expect(verdict(1 / 30, { cases: 200, errors: 20 })).toBe("not met");
    expect(verdict(1 / 30, { cases: 40, errors: 5 })).toBe("not met");
    expect(verdict(1 / 30, { cases: 40, errors: 5, unclear: 100 })).toBe("too few cases to tell");
  });

  it("counts for each minute, too", () => {
    const each = (minutes: number, errors: number) => judgeGoal({ goal: 1, each: "minute" }, { ...count, minutes, errors }).verdict;
    expect([each(0, 0), each(3.6, 0), each(3.7, 0), each(2, 8), each(2, 3)]).toEqual([
      ...["too few cases to tell", "too few cases to tell", "met", "not met", "too few cases to tell"],
    ]);
  });

  it("uses the known lower ends of the intervals", () => {
    // Of Garwood (1936), as in any textbook, and of Wilson (1927): (p + z²/2n - …) / (1 + z²/n).
    expect([0, 1, 10].map((events) => +lowestMean(events).toFixed(3))).toEqual([0, 0.025, 4.795]);
    expect(lowestShare(10, 100)).toBeCloseTo(0.0552, 4);
    expect([lowestShare(0, 50), lowestShare(0, 0)]).toEqual([0, 0]);
  });
});

describe("the evaluation of keys", () => {
  it("finds no error where there is none, however late somebody plays", LONG, async () => {
    for (const late of [() => -0.2, () => 0.3, (i: number) => 0.1 * Math.sin(5 * i)]) {
      const { judged } = await judgeScale({ late });
      expect(numbers(judged, "rightWrong")).toEqual([0, 8, 0]);
      expect(wentWrong(judged, "rightUnsure")).toEqual([]);
      expect(numbers(judged, "otherAccepted")).toEqual([0, 8, 0]);
      expect(judged.leftOut).toEqual([]);
    }
  });

  it("finds the tones which are misheard, not heard, or heard too often", LONG, async () => {
    const { judged, strikes } = await judgeScale({}, (heard) => {
      heard[1].key = 63;
      heard[3].certainty = 0;
      heard.push({ seconds: heard[5].seconds, key: 70 });
    });
    const wrong = wentWrong(judged, "rightWrong");
    expect(wrong.map(({ text }) => text)).toEqual([expect.stringMatching(/^D4 played.*Heard: D♯4 \d+%$/), expect.stringMatching(/^F4 played.*A♯4/)]);
    expect(Math.abs(wrong[0].seconds - strikes[1])).toBeLessThan(0.03);
    expect(wentWrong(judged, "rightUnsure")).toMatchObject([{ text: expect.stringContaining("a sound, but no key") }]);
    expect(numbers(judged, "rightWrong")).toEqual([2, 8, 0]);
  });

  it("judges mistakes which were asked for: another tone, one left out, one too many", LONG, async () => {
    const cues = [cue([60]), cue([63], [62]), cue([64]), cue([], [65]), cue([67]), cue([69], []), cue([65]), cue([64])];
    const good = await judgeScale({}, undefined, cues);
    expect(numbers(good.judged, "mistakeAccepted")).toEqual([0, 3, 0]);
    expect(numbers(good.judged, "rightWrong")).toEqual([0, 5, 0]);
    // The network hears what the score wants to hear.
    const { judged } = await judgeScale({}, (heard) => {
      heard[1].key = 62;
      heard.push({ seconds: heard[2].seconds + 0.8, key: 65 });
    }, cues);
    expect(numbers(judged, "mistakeAccepted")).toEqual([2, 3, 0]);
    expect(wentWrong(judged, "mistakeAccepted")[0].text).toContain("D♯4 played, D4 expected: accepted");
  });

  it("judges two hands", LONG, async () => {
    const cues = [cue([48, 64]), cue([48, 67]), cue([55, 62]), cue([55], [55, 62])];
    const { judged } = await judgeScale({}, (heard) => void (heard[2].certainty = 0), cues);
    expect(numbers(judged, "handsUnsure")).toEqual([1, 3, 0]);
    expect(numbers(judged, "handsWrong")).toEqual([0, 3, 0]);
    expect(numbers(judged, "handsExtra")[1]).toBe(3);
    expect(numbers(judged, "handsMistake")).toEqual([0, 1, 0]);
    expect(numbers(judged, "rightWrong")[1]).toBe(0);
  });

  it("leaves out what cannot be assigned to a light, and says so", LONG, async () => {
    // After the light of the next one.
    const { judged } = await judgeScale({ late: (i) => (i === 7 ? 1.2 : 0.05) }, undefined, [...SCALE.map((key) => cue([key])), cue([]), cue([])]);
    expect(numbers(judged, "rightWrong")).toEqual([0, 7, 1]);
    expect(judged.leftOut).toMatchObject([{ reason: expect.stringContaining("too early or too late") }]);
  });

  it("leaves out tones next to holes of zeros and lost sound", LONG, async () => {
    const zeros = await judgeScale({ change: (sound, rate) => void sound.fill(0, 4.7 * rate, 4.71 * rate) });
    expect(numbers(zeros.judged, "rightWrong")).toEqual([0, 6, 0]);
    // The next one, too: what the hole does to the network may come into its time.
    expect(zeros.judged.leftOut).toMatchObject(["E4", "F4"].map((key) => ({ reason: `${key}: the sound has a hole of zeros there` })));
    const lost = makeUp(tune(SCALE.map((key) => cue([key]))), { lost: [[4.7, 4.8]] });
    expect(lost.label.sound!.gaps).toHaveLength(1);
    const heard = await hear(recordingOf(lost), {}, async (steps) => {
      expect(steps.filter((step) => step === null)).toHaveLength(1);
      return steps.filter((step) => step !== null).map(() => ({ struck: new Float32Array(88), sounding: new Float32Array(88) }));
    });
    expect(heard.holes).toMatchObject([{ kind: "lost" }]);
    expect(judgeRecording(recordingOf(lost), heard).leftOut).toMatchObject(["E4", "F4"].map((key) => ({ reason: `${key}: sound was lost there` })));
  });

  it("leaves out the last tone if the recording broke off", LONG, async () => {
    const { judged } = await judgeScale({ label: { ending: "broken off", sound: null } });
    expect(numbers(judged, "rightWrong")).toEqual([0, 7, 0]);
  });

  it("tells what is heard while nobody plays", LONG, async () => {
    const { judged } = await judgeScale({}, (heard) => void heard.push({ seconds: 5, key: 60 }), [cue([], [], 8)]);
    expect(judged.alone).toMatchObject({ what: "silence", wrong: expect.any(Number) });
    expect(judged.counts.size).toBe(0);
  });

  it("finds the tuning from the five keys", LONG, () => {
    const five = tune([60, 62, 64, 65, 67].map((key) => cue([key])), { id: "five-keys", beat: 2.4 });
    const flat: Wish["play"] = (sound, rate, seconds, key) => addTone(sound, rate, seconds, (key as number) - 0.2, 0.2, 1.2);
    const piano = helloPiano(recordingOf(makeUp(five, { play: flat, late: () => -0.2 })));
    expect(piano).toMatchObject({ cents: expect.closeTo(-20, -0.5) });
    expect(helloPiano(recordingOf(makeUp(five, { played: () => [] })))).toBe("too few");
  });
});

describe("the evaluation of claps", () => {
  it("finds claps which are missing, and those too many", LONG, async () => {
    const { judged, strikes } = await judgeClaps(claps(16, { voice: "counting" }), {
      played: (play, i) => (i === 7 ? [] : play),
      change: (sound, rate) => addClap(sound, rate, 3 + 12.5 * 0.6 + 0.05, 0.3, randomNumbers(5)),
    });
    expect(strikes).toHaveLength(15);
    expect(numbers(judged, "clapMissed")).toEqual([1, 16, 0]);
    expect(wentWrong(judged, "clapMissed")[0].seconds).toBeCloseTo(3 + 7 * 0.6 + 0.05, 1);
    expect(judged.counts.get("falseClap")).toMatchObject({ errors: 1, unclear: 0, minutes: expect.closeTo((16.3 * 0.6) / 60, 2) });
    expect(wentWrong(judged, "falseClap")[0].seconds).toBeCloseTo(3 + 12.5 * 0.6 + 0.05, 1);
  });

  it("does not judge a clap which is as far from its light as from the next", LONG, async () => {
    const { judged } = await judgeClaps(claps(12), { late: (i) => (i === 5 ? 0.42 : 0.05) });
    expect(numbers(judged, "clapMissed")).toEqual([0, 11, 1]);
    expect(judged.counts.get("falseClapQuiet")).toMatchObject({ errors: 0, unclear: 1 });
    expect(judged.leftOut).toHaveLength(1);
  });

  it("finds the level from the four claps", LONG, () => {
    const four = claps(4, { id: "four-claps", beat: 1 });
    expect(helloHands(recordingOf(makeUp(four)))).toMatchObject({ level: expect.any(Number) });
    expect(helloHands(recordingOf(makeUp(four, { played: () => [] })))).toBe("nothing");
  });

  it("measures the onsets against marks by hand", LONG, async () => {
    const made = makeUp(claps(8));
    const marks = made.strikes.map((seconds, i) => ({ seconds: seconds + (i === 2 ? 0.04 : i === 4 ? 0.2 : 0), what: "clap" as const }));
    const recording = { ...recordingOf(made), marks };
    const judged = judgeRecording(recording, await hear(recording, {}, undefined));
    expect(numbers(judged, "onset")).toEqual([2, 8, 0]);
    expect(wentWrong(judged, "onset").map(({ text }) => text)).toEqual(["clap marked, onset 40 ms too early", "clap marked, no onset within 50 ms"]);
    expect(judged.onsetErrors.filter((error) => error === undefined)).toHaveLength(1);
  });
});

describe("the marks of Audacity", () => {
  it("are read", () => {
    const text = "\uFEFF1.250000\t1.250000\tclap\r\n\\\t100.0\t200.0\r\n0,5\t0,5\tC4\n\n";
    expect(readMarks(text)).toEqual([{ seconds: 0.5, what: "key" }, { seconds: 1.25, what: "clap" }]);
    for (const wrong of ["", "clap\t1", "\t\tclap"]) expect(() => readMarks(wrong)).toThrow();
  });
});

describe("the whole evaluation", () => {
  let folder: string;
  beforeEach(() => void (folder = mkdtempSync(join(tmpdir(), "piano-fox-evaluate-"))));
  afterEach(() => rmSync(folder, { recursive: true, force: true }));
  const at = (minute: number) => new Date(2026, 11, 28, 15, minute);

  it("says so if there is nothing", async () => {
    expect(print(await evaluate([]), "recordings/")).toContain("Nothing to evaluate: there are no recordings in recordings/.");
    expect(print(await evaluate([folder]), "x")).toContain("Nothing to evaluate");
    writeFileSync(join(folder, "a.json"), "{");
    expect(print(await evaluate([folder]), "x")).toMatch(/none of what is in x can be used[^]*a\.json: is a damaged label/);
  });

  it("leaves out what is broken or not as asked, and goes on", LONG, async () => {
    const good = makeUp(claps(4), { at: at(0) });
    save(folder, good);
    save(folder, makeUp(claps(4), { at: at(1), noise: 0.0003, label: { asAsked: false, note: "the dog" } }));
    save(folder, makeUp(claps(4), { at: at(2), noise: 0.0004, label: { asAsked: null } }));
    truncateSync(save(folder, makeUp(claps(4), { at: at(3) })), 40000);
    writeFileSync(save(folder, makeUp(claps(4), { at: at(4) })), "version https://git-lfs.github.com/spec/v1\noid sha256:00\nsize 5\n");
    writeFileSync(save(folder, makeUp(claps(4), { at: at(5) })), "");
    rmSync(save(folder, makeUp(claps(4), { at: at(6) })));
    save(folder, makeUp(claps(4), { at: at(7), label: { asked: [{ seconds: 1, play: ["bang" as "clap"], expected: [] }] } }));
    save(folder, makeUp(claps(4), { at: at(8), label: { version: 2 as 1 } }));
    save(folder, makeUp(claps(4), { at: at(9), change: (sound) => void sound.fill(0) }));
    save(folder, makeUp(claps(4), { at: at(10), label: { sound: { ...good.label.sound!, frames: 7 } } }));
    writeFileSync(join(folder, "alone.wav"), "RIFF");
    writeFileSync(join(folder, "other.json"), "[]");
    writeFileSync(join(folder, "broken.zip"), "PK\x03\x04 and no more");
    writeFileSync(join(folder, "nothing.strikes.txt"), "1\t1\tclap");

    const evaluation = await evaluate([folder]);
    expect(evaluation.results.map(({ label }) => label.id)).toEqual([good.label.id]);
    expect(evaluation.failed).toEqual([]);
    expect(evaluation.found.notAsAsked).toMatchObject([{ reason: 'not as asked; note: "the dog"' }, { reason: "nobody said how it went" }]);
    const text = print(evaluation, folder);
    for (const reason of [
      ...["cut off", "pointer of Git LFS", "no WAV file", "a label without its sound", "number 1 is not known here", "the version 2"],
      ...["only zeros", "does not fit its sound", "no label beside it", "not a label of a recording", "no complete ZIP archive"],
      ...["no recording of this name", "The error of the onset cannot be judged", "too few cases to tell"],
    ]) {
      expect(text).toContain(reason);
    }
    expect(evaluation.found.unreadable).toHaveLength(12);
    expect(text).not.toMatch(/ met\b/);
  });

  it("reads archives without unpacking them, and counts copies once", LONG, async () => {
    const four = makeUp(claps(4, { id: "four-claps", beat: 1 }), { at: at(0) });
    const eight = makeUp(claps(8), { at: at(1), played: (play, i) => (i === 3 ? [] : play) });
    const entries = [four, eight].flatMap(({ label, wav }) => [
      { name: `a/no-voices/${label.id}.wav`, content: new Blob([new Uint8Array(wav)]) },
      { name: `a/no-voices/${label.id}.json`, content: new Blob([JSON.stringify(label)]) },
    ]);
    const archive = Buffer.from(await (await zip(entries, at(2))).arrayBuffer());
    writeFileSync(join(folder, "a.zip"), archive);
    writeFileSync(join(folder, "b.zip"), archive);
    // The unpacked copy counts, with the marks beside it.
    writeFileSync(save(join(folder, "a"), eight).replace(/wav$/, "strikes.txt"), eight.strikes.map((seconds) => `${seconds}\t${seconds}\tclap`).join("\n"));
    const evaluation = await evaluate([folder]);
    expect(evaluation.found).toMatchObject({ copies: 3, unreadable: [] });
    expect(evaluation.results.map(({ recording }) => recording.path)).toEqual([
      ...[expect.stringMatching(/b\.zip\/a\/no-voices\/.*four-claps\.wav$/), expect.stringMatching(/a\/no-voices\/.*-claps\.wav$/)],
    ]);
    const text = print(evaluation, folder);
    expect(text).toMatch(/A clap not heard +below 1 in 50 \(2\.0%\) +1 \(8\.3%\) +12 /);
    expect(text).toMatch(/Onsets: 7 strikes were marked by hand, 0 of them missed/);
    expect(text).toMatch(/ 4\.\d\d s {2}A clap not heard\. Heard: /);
    expect(text).toContain("a typical clap has");

    const damaged = Buffer.from(archive);
    damaged[5000] ^= 1;
    writeFileSync(join(folder, "a.zip"), damaged);
    rmSync(join(folder, "a"), { recursive: true });
    rmSync(join(folder, "b.zip"));
    expect((await evaluate([folder])).found.unreadable).toMatchObject([{ reason: expect.stringContaining("checksum") }]);
  });

  it("keeps the devices and the voices apart", LONG, async () => {
    save(folder, makeUp(claps(6), { at: at(0) }));
    save(folder, makeUp(claps(6, { voice: "counting" }), { at: at(1), noise: 0.0003, label: { device: "Chrome 159.0.1; Linux; " } }));
    const text = print(await evaluate([folder]), folder);
    expect(text).toMatch(/## All devices together[^]*## Chrome; Android; SM-A155F \(1 recording\)[^]*## Chrome; Linux; +\(1 recording\)/);
    expect(text).toMatch(/while somebody talks or counts +below 1 in 50 \(2\.0%\) +0 \(0\.0%\) +6 /);
    expect(deviceOf({ device: "Chrome 160.1; Android 17; Pixel 9" })).toBe("Chrome; Android; Pixel 9");
  });

  it("does not ask the network twice", LONG, async () => {
    save(folder, makeUp(tune([cue([60]), cue([62])])));
    const calls: number[] = [];
    const network = {
      reset() {},
      async step(samples: Float32Array) {
        calls.push(samples.length);
        return { struck: new Float32Array(88).fill(0.01), sounding: new Float32Array(88).fill(calls.length % 2) };
      },
    };
    const once = async (version: string) => (await evaluate([folder], { askNetwork: askWithMemory(join(folder, ".heard"), version, async () => network) })).results[0].judged;
    const first = await once("1");
    const { length } = calls;
    expect(length).toBeGreaterThan(100);
    expect(await once("1")).toEqual(first);
    expect(calls).toHaveLength(length);
    await once("2");
    expect(calls).toHaveLength(2 * length);
  });

  it("tells the piano was not judged if the network is missing", LONG, async () => {
    save(folder, makeUp(tune([cue([60]), cue([62])])));
    expect(print(await evaluate([folder]), folder)).toMatch(/THE PIANO WAS NOT JUDGED[^]*A right tone called wrong +below 1 in 200 \(0\.5%\) +– +0 +– +too few/);
  });

  describe.skipIf(!fetched && process.env.NEEDS_NETWORK === undefined)("with the network", () => {
    it("finds the known errors in computed tones", { timeout: 300_000 }, async () => {
      const network = await openNetwork();
      const keys = [60, 62, 64, 65, 67, 65, 64, 62];
      // The label says D, but it is F, and one tone is missing.
      const made = makeUp(tune(keys.map((key) => cue([key]))), { played: (play, i) => (i === 1 ? [65] : i === 6 ? [] : play) });
      const path = save(folder, made);
      const mistakes = makeUp(tune([cue([60]), cue([64], [62]), cue([64]), cue([], [65]), cue([67])], { id: "buns-mistakes" }), { at: at(5) });
      save(folder, mistakes);
      const evaluation = await evaluate([folder], { askNetwork: (steps) => askAll(network, steps) });
      const [{ judged }, other] = evaluation.results;
      expect(numbers(judged, "rightWrong")).toEqual([1, 8, 0]);
      expect(wentWrong(judged, "rightWrong")[0]).toMatchObject({ seconds: expect.closeTo(made.strikes[1], 1), text: expect.stringContaining("D4 played and expected: called wrong. Heard: F4") });
      expect(numbers(judged, "rightUnsure")).toEqual([1, 8, 0]);
      expect(wentWrong(judged, "rightUnsure")[0].seconds).toBeCloseTo(3 + 6 * 0.8 + 0.05, 1);
      expect(numbers(other.judged, "rightWrong")).toEqual([0, 3, 0]);
      expect(numbers(other.judged, "mistakeAccepted")).toEqual([0, 2, 0]);
      expect(print(evaluation, folder)).toContain(path);
    });
  });
});

async function openNetwork(): Promise<Network> {
  env.wasm.wasmBinary = readFileSync(file("node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.wasm"));
  env.wasm.numThreads = 1;
  return new Network(await InferenceSession.create(readFileSync(MODEL)));
}

describe("the noted numbers", () => {
  const noted: Notes = { "buns-1": { rightWrong: [1, 17, 0] } };
  it("tell what got worse, and nothing else", () => {
    expect(worseThan(noted, noted)).toEqual([]);
    expect(worseThan(noted, { "buns-1": { rightWrong: [0, 18, 0] } })).toEqual([]);
    for (const worse of [{}, { "buns-1": {} }, { ...noted, new: {} }, ...[[2, 17, 0], [1, 16, 0], [1, 17, 1]].map((now) => ({ "buns-1": { rightWrong: now } }))]) {
      expect(worseThan(noted, worse as Notes)).toHaveLength(1);
    }
  });
});

describe("the published recordings", () => {
  const notes: Notes = JSON.parse(readFileSync(file("test/published-results.json"), "utf8"));
  const names = existsSync(PUBLISHED) ? readdirSync(PUBLISHED) : [];
  const ids = names.filter((name) => name.endsWith(".json")).map((name) => name.slice(0, -5));

  it("all have their numbers noted: npm run evaluate -- --published --note", () => {
    expect(Object.keys(notes).sort()).toEqual(ids.sort());
  });

  const isThere = fetched && names.filter((name) => name.endsWith(".wav")).every((name) => statSync(join(PUBLISHED, name)).size > 1000);
  it.skipIf(ids.length === 0 || (!isThere && process.env.NEEDS_NETWORK === undefined))(
    "are heard at least as well as noted",
    { timeout: 60_000 + 300_000 * ids.length },
    async () => {
      const network = await openNetwork();
      const { results, found, failed } = await evaluate([PUBLISHED], { askNetwork: (steps) => askAll(network, steps) });
      expect([...found.unreadable, ...found.notAsAsked, ...failed]).toEqual([]);
      expect(worseThan(notes, notesOf(results))).toEqual([]);
    },
  );
});
