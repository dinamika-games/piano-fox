import { describe, expect, it } from "vitest";
import { certaintyOf, evidenceFor, type Formula } from "../src/hearing/clapclassifier.ts";
import { withExpectation } from "../src/hearing/clapexpectation.ts";
import { ClapListener } from "../src/hearing/clapfeatures.ts";
import { CLAP_CERTAINTY, CLAP_DELAY, ClapFinder, type ClapLevel, PAUSE, playedOf, type SoundHeard } from "../src/hearing/clapfinder.ts";
import { CLAP_WEIGHTS } from "../src/hearing/clapweights.ts";
import { OnsetDetector } from "../src/hearing/onsets.ts";
import { addClap, addNoise, addTick, addTone, addVoice, inRoom, randomNumbers, silence } from "./sounds.ts";

const RATE = 48000;

/** All that the finder tells of the sound, and how late. */
function listen(sound: Float32Array, level?: ClapLevel): (SoundHeard & { late: number })[] {
  const found: ReturnType<typeof listen> = [];
  let heard = 0;
  const finder = new ClapFinder((one) => found.push({ ...one, late: heard / RATE - one.seconds }));
  finder.setLevel(level);
  const detector = new OnsetDetector(RATE, (onset) => {
    if (onset.range === "claps") claps.addOnset(onset);
  });
  const claps = new ClapListener(RATE, detector.sound, (features, onset) => finder.add(features, onset));
  for (let at = 0; at < sound.length; at += 512) {
    const samples = sound.subarray(at, at + 512);
    heard = at + samples.length;
    detector.add(samples, at);
    claps.update();
  }
  return found;
}
const clapsIn = (found: SoundHeard[]) => found.filter(({ what }) => what === "clap");

function phrase(times: number[], peak = 0.3): Float32Array {
  const sound = silence(times.at(-1)! + 0.6, RATE);
  times.forEach((seconds, i) => addClap(sound, RATE, seconds, peak, randomNumbers(i + 1)));
  return sound;
}
const EIGHT = [0.6, 0.85, 0.975, 1.1, 1.35, 1.475, 1.6, 2.1];

// NOTE: Computed sounds, which only show that the parts fit together. How well real claps are
// told from real voices is measured by tools/claps/, see docs/CLAPS.md.
describe("ClapFinder", { timeout: 60_000 }, () => {
  it("hears each clap of a fast phrase once, in a room and in time", () => {
    const sound = inRoom(phrase(EIGHT), RATE, 0.5, 0.7, randomNumbers(3));
    addNoise(sound, 0.0003, randomNumbers(4));
    const claps = clapsIn(listen(sound));
    expect(claps).toHaveLength(EIGHT.length);
    claps.forEach(({ seconds }, i) => expect(Math.abs(seconds - EIGHT[i])).toBeLessThan(0.005));
    for (const { late } of listen(sound)) expect(late).toBeLessThan(CLAP_DELAY);
  });

  it("takes neither keys, nor a voice, nor the tick for a clap", () => {
    const sound = silence(8, RATE);
    for (let i = 0; i < 8; i++) addTone(sound, RATE, 0.5 + 0.5 * i, 48 + 4 * i, 0.3, 0.4);
    for (let i = 0; i < 3; i++) addVoice(sound, RATE, 4.7 + i, 0.8, 0.3, 60 + i, 0.05);
    for (let i = 0; i < 4; i++) addTick(sound, RATE, 5 + 0.7 * i, 0.05);
    addNoise(sound, 0.0003, randomNumbers(5));
    expect(clapsIn(listen(sound))).toEqual([]);
  });

  it("accepts nothing for a while after a clap, but the next one after that", () => {
    const [{ features }] = clapsIn(listen(phrase([0.6])));
    const accepted: number[] = [];
    const finder = new ClapFinder(({ what, seconds }) => what === "clap" && accepted.push(seconds));
    for (const seconds of [1, 1.05, 1.085, 1.125, 1.25]) finder.add(features, { strength: 30, seconds });
    expect(PAUSE).toBeGreaterThan(0.085);
    expect(accepted).toEqual([1, 1.125, 1.25]);
  });

  it("minds how loud the child claps only if it knows it", () => {
    const soft = phrase([0.6], 0.03);
    addNoise(soft, 0.0001, randomNumbers(6));
    const [{ features }] = clapsIn(listen(soft));
    expect(clapsIn(listen(soft, { level: features.level + 8 }))).toHaveLength(1);
    expect(clapsIn(listen(soft, { level: features.level + 25 }))).toHaveLength(0);
  });

  it("gives the event for the game, but not for what surely is no clap", () => {
    const [clap] = clapsIn(listen(phrase([0.6])));
    expect(playedOf(clap)).toEqual({ what: "clap", seconds: clap.seconds, certainty: clap.certainty, source: "microphone" });
    expect(playedOf({ ...clap, certainty: 0.01 })).toBeUndefined();
  });
});

describe("the classifier", () => {
  it("adds up its formula, and does not trust what lies far out", () => {
    const formula: Formula = { offset: 1, numbers: [{ name: "pitch", usual: 0.5, spread: 0.1, weight: 2, squareWeight: -1 }] };
    const { features } = listen(phrase([0.6]))[0];
    const evidence = (pitch: number) => evidenceFor(formula, { ...features, strength: 10, pitch });
    expect(evidence(0.5)).toBeCloseTo(1);
    expect(evidence(0.6)).toBeCloseTo(1 + 2 - 1);
    expect(evidence(10)).toBeCloseTo(1 + 6 - 9);
    expect(certaintyOf(0)).toBe(CLAP_CERTAINTY);
  });

  it("has only usable weights", () => {
    for (const { offset, numbers } of Object.values(CLAP_WEIGHTS)) {
      expect(numbers.length).toBeGreaterThan(0);
      for (const { usual, spread, weight, squareWeight } of numbers) {
        expect([offset, usual, spread, weight, squareWeight].every(Number.isFinite)).toBe(true);
        expect(spread).toBeGreaterThan(0);
      }
    }
  });
});

describe("withExpectation", () => {
  it("helps an unclear clap when one is expected, and doubts it elsewhere", () => {
    expect(withExpectation(0.4, 2.05, [1, 2], 0.12)).toBeGreaterThan(CLAP_CERTAINTY);
    expect(withExpectation(0.6, 1.5, [1, 2], 0.12)).toBeLessThan(CLAP_CERTAINTY);
  });

  it("neither hides a clear clap at a wrong moment nor invents one", () => {
    expect(withExpectation(0.95, 1.5, [1, 2], 0.12)).toBeGreaterThan(CLAP_CERTAINTY);
    expect(withExpectation(0.05, 2, [1, 2], 0.12)).toBeLessThan(CLAP_CERTAINTY);
    expect(withExpectation(1, 1.5, [], 0.12)).toBe(1);
  });
});
