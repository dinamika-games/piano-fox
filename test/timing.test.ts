import { describe, expect, it } from "vitest";
import type { Played, Source } from "../src/input/played.ts";
import { assign } from "../src/judge/assign.ts";
import { InTime } from "../src/judge/intime.ts";
import { Judge } from "../src/judge/judge.ts";
import type { Passage } from "../src/judge/passage.ts";
import { DELAY_AT_START, LEAST_DELAY, MOST_DELAY, Timekeeper } from "../src/judge/timekeeper.ts";
import { PLAIN_TIME, STRICTEST, timingOf, type TimeRule, toleranceOf } from "../src/judge/timing.ts";
import type { Ending, NoteVerdict } from "../src/judge/try.ts";
import { randomNumbers } from "./sounds.ts";

const C = 60;
const D = 62;

/** Notes with these lengths in beats; one for each key, or claps. */
function passageOf(lengths: readonly number[], keys?: readonly number[]): Passage {
  let start = 0;
  const notes = lengths.map((length, index) => {
    const note = { index, keys: keys === undefined ? ("clap" as const) : [keys[index]], start, length, notes: [], phrase: 0 };
    start += length;
    return note;
  });
  return { notes, length: start, beatsPerBar: 4, upbeat: 0 };
}
const FROM = 10;
const same = (length: number, count = 8) => Array(count).fill(length) as number[];

interface Playing {
  tempo?: number;
  rule?: TimeRule;
  source?: Source;
  step?: number;
}

/** `late`: how much later than due each note is struck, in seconds; `undefined`: not at all. */
function attempt(passage: Passage, late: (index: number) => number | undefined, { tempo = 120, rule = PLAIN_TIME, source = "microphone", step = 60 }: Playing = {}, more: number[] = []): Ending {
  const beat = 60 / tempo;
  const strike = (what: Played["what"], seconds: number): Played => ({ what, seconds, certainty: 1, source });
  let ending: Ending | undefined;
  const judge = new Judge((news) => {
    if (news.what === "end") ending = news.ending;
  });
  judge.begin(new InTime(passage, { tempo, countIn: 4, time: rule }), FROM - 4 * beat);
  for (const { index, keys, start } of passage.notes) {
    const offset = late(index);
    if (offset !== undefined) judge.add(strike(keys === "clap" ? "clap" : keys[0], FROM + start * beat + offset));
  }
  for (const seconds of more) judge.add(strike("clap", FROM + seconds));
  for (let now = 0; now < 60 + step; now += step) judge.setTime(now);
  return ending!;
}
const told = ({ mistakes }: Ending) => mistakes.map(({ result, note }: NoteVerdict) => [result, note?.index]);

describe("the tolerance", () => {
  it("is a quarter of a beat, and never stricter than 120 ms", () => {
    expect(toleranceOf(0.75)).toBeCloseTo(0.1875);
    expect(toleranceOf(0.5)).toBeCloseTo(0.125);
    expect(toleranceOf(0.4)).toBe(STRICTEST);
    expect(toleranceOf(0.75, 0.01)).toBe(STRICTEST);
  });

  it("can be widened, but not until the next beat, and not made stricter", () => {
    expect(toleranceOf(0.75, 0.25, 1.5)).toBeCloseTo(0.28125);
    expect(toleranceOf(0.75, 0.25, 9)).toBeLessThan(0.375);
    expect(toleranceOf(0.75, 0.25, 0.1)).toBe(toleranceOf(0.75));
  });

  it("tells on which side", () => {
    expect([-0.13, -0.12, 0, 0.12, 0.13].map((offset) => timingOf(offset, 0.12))).toEqual(["too early", "in time", "in time", "in time", "too late"]);
  });
});

describe("which note a strike belongs to", () => {
  const notes = [0, 0.125, 0.25].map((due) => ({ due, reach: 0.12 }));
  it("follows from the strikes after it", () => {
    // All late by 80 ms: the first one is still the first.
    expect(assign([0.08, 0.205], notes, 0.12, 0.245)).toBe("this note");
    // The same strike at first, but then the beat shows that a note was left out.
    expect(assign([0.115, 0.24], notes, 0.12, 0.245)).toBe("missing");
    expect(assign([-0.2, 0.01], [{ due: 0, reach: 0.25 }], 0.12, 0.12)).toBe("too many");
    expect(assign([-0.2], [{ due: 0, reach: 0.25 }], 0.12, 0.12)).toBe("this note");
  });

  it("does not shift all others if one is missing or too many, also with quick notes", () => {
    for (const [length, source] of [[1, "microphone"], [0.5, "microphone"], [0.25, "screen"]] as const) {
      const passage = passageOf(same(length, 12));
      const uneven = (i: number) => 0.012 * ((i % 3) - 1);
      expect(told(attempt(passage, uneven, { source }))).toEqual([]);
      for (const left of [0, 4, 11]) {
        expect(told(attempt(passage, (i) => (i === left ? undefined : uneven(i)), { source }))).toEqual([["missing", left]]);
      }
      if (length === 0.25) continue;
      const mistakes = told(attempt(passage, uneven, { source }, [4.5 * length * 0.5]));
      expect(mistakes.map(([result]) => result)).toEqual(["too many"]);
    }
  });

  it("counts a clap shortly before the right one once, not twice", () => {
    expect(told(attempt(passageOf(same(1)), () => 0, { tempo: 80 }, [3 * 0.75 - 0.3]))).toEqual([["too many", 3]]);
    // But if nothing follows, it was the note.
    const ending = attempt(passageOf(same(1)), (i) => (i === 3 ? -0.3 : 0), { tempo: 80 });
    expect(told(ending)).toEqual([["too early", 3]]);
    expect(ending.mistakes[0].offset).toBeCloseTo(-0.3);
  });

  it("does not take the key of the next note for a wrong one of the last", () => {
    const passage = passageOf(same(0.5, 4), [C, D, C, D]);
    const rule = { ...PLAIN_TIME, tolerance: () => 0.2 };
    // The D comes when a very late C would still be in time.
    expect(told(attempt(passage, (i) => (i === 0 ? undefined : -0.08), { rule }))).toEqual([["missing", 0]]);
    expect(told(attempt(passage, () => 0, { rule }))).toEqual([]);
  });

  it("gives the same in small steps and in one leap", () => {
    const passage = passageOf([1, 0.5, 0.5, 0.25, 0.25, 0.25, 0.25, 1]);
    const late = (i: number) => (i === 4 ? undefined : 0.05 * ((i % 3) - 1));
    expect(attempt(passage, late, { step: 0.01, source: "screen" })).toEqual(attempt(passage, late, { source: "screen" }));
  });
});

describe("the constant delay", () => {
  const quarters = passageOf(same(1));
  /** A child which is unsteady by about 40 ms. */
  function unsteady(seed: number) {
    const random = randomNumbers(seed);
    return (late: number) => late + 0.04 * (random() + random() + random() + random() - 2) * Math.sqrt(3);
  }
  function learn(keeper: Timekeeper, tries: number, late: (index: number, about: (late: number) => number) => number | undefined, playing: Playing = {}, passage = quarters) {
    const about = unsteady(7);
    for (let i = 0; i < tries; i++) keeper.learn(attempt(passage, (index) => late(index, about), { ...playing, rule: keeper.rule() }));
  }

  it("is taken out: what is told is only what the child did", () => {
    const rule = { ...PLAIN_TIME, delay: { ...PLAIN_TIME.delay, claps: 0.15 } };
    const ending = attempt(quarters, () => 0.16, { rule });
    expect(ending.won).toBe(true);
    expect(ending.verdicts[3].offset).toBeCloseTo(0.01);
    expect(told(attempt(quarters, () => 0, { rule }))[0]).toEqual(["too early", 0]);
    // A finger on the screen has another one.
    expect(attempt(quarters, () => 0, { rule, source: "screen" }).won).toBe(true);
  });

  it("is learned within a few phrases, also by a song which stops at once", () => {
    for (const passage of [quarters, passageOf(same(1), same(C))]) {
      const keeper = new Timekeeper();
      const way = passage === quarters ? "claps" : "piano";
      expect(attempt(passage, () => 0.2, { rule: keeper.rule() }).won).toBe(false);
      learn(keeper, 4, (_, about) => about(0.15), {}, passage);
      expect(Math.abs(keeper.delayOf(way) - 0.15)).toBeLessThan(0.03);
      expect(keeper.delayOf("screen")).toBe(DELAY_AT_START.screen);
    }
  });

  it("knows a key of the piano from a clap, also in a rhythm", () => {
    const keeper = new Timekeeper();
    learn(keeper, 3, () => 0.1, { source: "screen" });
    learn(keeper, 3, () => 0.1, { source: "computer keys" });
    expect(Object.keys(keeper.state.strikes).sort()).toEqual(["computer keys", "screen"]);
  });

  it("does not change within a try", () => {
    const keeper = new Timekeeper();
    const rule = keeper.rule();
    learn(keeper, 5, () => 0.15);
    expect(rule.delay.claps).toBe(DELAY_AT_START.claps);
    expect(keeper.rule().delay.claps).toBeGreaterThan(0.13);
  });

  it("is not moved by single mistakes", () => {
    const keeper = new Timekeeper();
    learn(keeper, 6, (i, about) => (i === 3 ? about(-0.15) : i === 6 ? undefined : about(0.08)));
    expect(Math.abs(keeper.delayOf("claps") - 0.08)).toBeLessThan(0.025);
  });

  it("does not hide a beat which runs away", () => {
    for (const drift of [-0.05, 0.05]) {
      const keeper = new Timekeeper();
      const late = (i: number, about: (late: number) => number) => about(0.08 + drift * i * 0.5);
      learn(keeper, 12, late);
      expect(Math.abs(keeper.delayOf("claps") - 0.08)).toBeLessThan(0.05);
      expect(attempt(quarters, (i) => late(i, (value) => value), { rule: keeper.rule() }).won).toBe(false);
    }
  });

  it("does not take an unsteady long try for one which runs away, but notices a real one", () => {
    // As much as it may be off without a mistake: 90 ms.
    const misses = [0, 0.015].map((drift) => {
      let missed = 0;
      for (let seed = 1; seed <= 600; seed++) {
        const random = randomNumbers(seed);
        const keeper = new Timekeeper({ strikes: { claps: [] } });
        const verdicts = Array.from({ length: 20 }, (_, i) => ({ result: "right", strike: { way: "claps", due: 0.6 * i, beat: 0.6, room: 0.6, late: 0.04 + 0.18 * (random() - 0.5) * (drift === 0 ? 1 : 0.5) - drift * 0.6 * i } }));
        keeper.learn({ verdicts, mistakes: [] } as unknown as Ending);
        // Straightened, the strikes lie elsewhere.
        const isDrift = keeper.state.strikes.claps?.some(({ late }, i) => Math.abs(late - verdicts[i].strike.late) > 1e-9) ?? false;
        if (isDrift !== (drift !== 0)) missed++;
      }
      return missed;
    });
    // With the rule for short tries, it was 15 of these 600, now 5.
    expect(misses[0]).toBeLessThanOrEqual(8);
    expect(misses[1]).toBe(0);
  });

  it("learns nothing from another beat, or from between the beats", () => {
    for (const late of [0.5, 0.25, -0.5]) {
      const keeper = new Timekeeper();
      learn(keeper, 10, (_, about) => about(late));
      const delay = keeper.delayOf("claps");
      // A whole beat late looks like the next note, so what remains is about 0.
      expect(delay).toBeLessThanOrEqual(DELAY_AT_START.claps + 0.03);
      expect(attempt(quarters, () => late, { rule: keeper.rule() }).won).toBe(false);
    }
  });

  it("stays within sensible limits", () => {
    const late = new Timekeeper();
    late.setDevice({ microphone: 0, output: 0 });
    learn(late, 10, () => 0.24, { tempo: 80 });
    expect(late.delayOf("claps")).toBe(MOST_DELAY);
    // Nobody hears the ticks, as with headphones over Bluetooth.
    const unmeasured = new Timekeeper();
    learn(unmeasured, 10, () => 0.3, { tempo: 80 });
    expect(unmeasured.delayOf("claps")).toBeCloseTo(0.3, 1);
    const early = new Timekeeper();
    learn(early, 10, () => -0.13, { tempo: 80 });
    expect(early.delayOf("claps")).toBe(LEAST_DELAY);
  });

  it("starts from what was measured of the device, also beyond what it believes of a child", () => {
    for (const device of [0.1, 0.3]) {
      const keeper = new Timekeeper();
      keeper.setDevice({ microphone: device, output: device - 0.05 });
      const played = (late: number, source: Source) => attempt(quarters, () => late, { tempo: 80, source, rule: keeper.rule() });
      expect(played(device - 0.02, "microphone").won).toBe(true);
      expect(played(device, "screen").won).toBe(true);
      // The habit of the child comes on top.
      learn(keeper, 5, () => device - 0.08, { tempo: 80 });
      expect(keeper.delayOf("claps")).toBeCloseTo(device - 0.08, 1);
      expect(keeper.delayOf("piano")).toBeCloseTo(device);
    }
  });

  it("keeps what it learned of the child when the device is measured later, or is another one", () => {
    const keeper = new Timekeeper();
    learn(keeper, 5, () => 0.14, { tempo: 80 });
    const before = keeper.delayOf("claps");
    keeper.setDevice({ microphone: 0.1, output: 0.05 });
    expect(keeper.delayOf("claps")).toBeCloseTo(before, 1);
    const again = new Timekeeper(JSON.parse(JSON.stringify(keeper.state)));
    expect(again.rule().learning).toContain("claps");
    again.setDevice({ microphone: 0.3, output: 0.2 });
    expect(again.delayOf("claps")).toBeCloseTo(before + 0.2, 1);
    expect(again.rule().learning).not.toContain("claps");
  });

  it("does not learn from notes too close together", () => {
    const keeper = new Timekeeper();
    learn(keeper, 5, () => 0.1, {}, passageOf(same(0.5)));
    expect(keeper.state.strikes).toEqual({});
  });

  it("can be kept and taken up again", () => {
    const keeper = new Timekeeper();
    keeper.setWider(1.5);
    learn(keeper, 5, (_, about) => about(0.12));
    const again = new Timekeeper(JSON.parse(JSON.stringify(keeper.state)));
    expect(again.state).toEqual(keeper.state);
    expect(again.delayOf("claps")).toBe(keeper.delayOf("claps"));
    expect(again.rule().tolerance(0.75)).toBe(keeper.rule().tolerance(0.75));
  });

  it("lets the tolerance shrink slowly for a steady child, and widen again", () => {
    const keeper = new Timekeeper();
    const tolerance = () => keeper.rule().tolerance(0.75);
    const before = tolerance();
    learn(keeper, 1, () => 0.06, { tempo: 80 });
    expect(before - tolerance()).toBeLessThan(0.003);
    learn(keeper, 60, () => 0.06, { tempo: 80 });
    expect(tolerance()).toBe(STRICTEST);
    learn(keeper, 12, (i) => 0.06 + 0.1 * ((i % 3) - 1), { tempo: 80 });
    expect(tolerance()).toBeCloseTo(before);
  });
});
