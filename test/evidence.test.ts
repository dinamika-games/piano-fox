import { describe, expect, it } from "vitest";
import { DEAF_AFTER_GAP, Evidence, type Tick } from "../src/hearing/evidence.ts";
import { KEY_COUNT, LOWEST_KEY } from "../src/hearing/keys.ts";
import type { Played } from "../src/input/played.ts";

const STEP = 0.032;

interface Tone {
  key: number;
  /** The step in which it is struck, and how surely. */
  step: number;
  struck: number;
  /** For how many steps after it the key sounds. */
  sounds?: number;
  /** The strength of its onset, 0 for none, which comes this much after the step, in seconds. */
  onset?: number;
  after?: number;
}

/** What is told of these tones, for `steps` steps of the network from the time 0 on. `gapBefore`: a loss too short for the times to tell. */
function listen(tones: Tone[], { steps = 60, lost = [] as number[], gapBefore = -1, onsets = [] as number[], ticks = [] as Tick[] } = {}) {
  const played: Played[] = [];
  const unclear: number[] = [];
  const gaps: { from: number; to: number }[] = [];
  let complete = -Infinity;
  const evidence = new Evidence({
    onPlayed(one) {
      // What comes later must not have been declared complete before.
      expect(one.seconds).toBeGreaterThan(complete);
      played.push(one);
    },
    onUnclear: (seconds) => unclear.push(seconds),
    onLost(from, to) {
      // Nothing which may have been struck then was declared complete before.
      expect(from).toBeGreaterThanOrEqual(complete - 1e-9);
      gaps.push({ from, to });
    },
    onComplete(seconds) {
      expect(seconds).toBeGreaterThanOrEqual(complete);
      complete = seconds;
    },
  });
  for (const tick of ticks) evidence.addTick(tick);
  const all = [
    ...onsets.map((seconds) => ({ seconds, strength: 8 })),
    ...tones
      .filter(({ onset = 8 }) => onset > 0)
      .map(({ step, after = 0.01, onset = 8 }) => ({ seconds: step * STEP + after, strength: onset })),
  ];
  for (const { seconds, strength } of all.sort((a, b) => a.seconds - b.seconds)) {
    evidence.addOnset({ range: "keys", seconds, strength });
  }
  for (let step = 0; step < steps; step++) {
    if (lost.includes(step)) continue;
    const struck = new Float32Array(KEY_COUNT);
    const sounding = new Float32Array(KEY_COUNT);
    for (const tone of tones) {
      const i = tone.key - LOWEST_KEY;
      // As the network does: a little in the steps beside the strike.
      if (step === tone.step) struck[i] = tone.struck;
      if (Math.abs(step - tone.step) === 1) struck[i] = Math.max(struck[i], 0.3 * tone.struck);
      if (step >= tone.step && step <= tone.step + (tone.sounds ?? 20)) sounding[i] = 1;
    }
    evidence.add({ seconds: step * STEP, struck, sounding, computeMs: 1, ...(step === gapBefore ? { isAfterGap: true } : {}) });
  }
  return { played, unclear, gaps };
}

describe("the evidence for a strike", () => {
  it("has the time of the onset, and is told once", () => {
    const { played, unclear } = listen([{ key: 60, step: 20, struck: 0.98 }]);
    expect(played).toHaveLength(1);
    expect(played[0].what).toBe(60);
    expect(played[0].seconds).toBeCloseTo(20 * STEP + 0.01, 6);
    expect(played[0].certainty).toBeCloseTo(0.98, 5);
    expect(unclear).toEqual([]);
  });

  it("tells of an unlikely strike, too, but not of the least likely", () => {
    expect(listen([{ key: 60, step: 20, struck: 0.25 }]).played[0].certainty).toBeCloseTo(0.25, 5);
    const { played, unclear } = listen([{ key: 60, step: 20, struck: 0.05 }]);
    expect(played).toEqual([]);
    expect(unclear).toHaveLength(1);
  });

  it("tells of the same key again", () => {
    const { played } = listen([5, 10, 15].map((step) => ({ key: 60, step: step + 10, struck: 0.9, sounds: 4 })));
    expect(played.map(({ seconds }) => Math.round((seconds - 0.01) / STEP))).toEqual([15, 20, 25]);
  });

  it("doubts what does not ring on, as a voice or a bang", () => {
    const [short] = listen([{ key: 60, step: 20, struck: 0.99, sounds: 1 }]).played;
    expect(short.certainty).toBeLessThan(0.4);
  });

  it("doubts a strike without an onset, or with a weak one", () => {
    const [without] = listen([{ key: 60, step: 20, struck: 1, onset: 0 }]).played;
    expect(without).toMatchObject({ seconds: 20 * STEP, certainty: 0.5 });
    expect(listen([{ key: 60, step: 20, struck: 1, onset: 1.5 }]).played[0].certainty).toBeCloseTo(0.75, 5);
  });

  it("doubts what glides over neighbouring keys, but not a melody", () => {
    const glide = [57, 58, 59].map((key, i) => ({ key, step: 20 + 3 * i, struck: 1 }));
    expect(listen(glide).played.map(({ certainty }) => certainty)).toEqual([0.5, 0.5, 0.5]);
    const melody = [60, 62, 64].map((key, i) => ({ key, step: 20 + 8 * i, struck: 1 }));
    expect(listen(melody).played.map(({ certainty }) => certainty)).toEqual([1, 1, 1]);
  });

  it("says that something sounded, if no key was heard", () => {
    expect(listen([], { onsets: [0.8] }).unclear).toEqual([0.8]);
  });

  it("says nothing of a weak onset without a key, as noise has them", () => {
    const { played, unclear } = listen([{ key: 60, step: 20, struck: 0.05, onset: 3 }]);
    expect([played, unclear]).toEqual([[], []]);
  });

  it("does not mind the tick of the game, but hears a key at the same time", () => {
    expect(listen([], { onsets: [0.8], ticks: [{ seconds: 0.79, key: 74 }] }).unclear).toEqual([]);
    expect(listen([{ key: 60, step: 25, struck: 0.9 }], { ticks: [{ seconds: 0.8, key: 74 }] }).played).toHaveLength(1);
  });

  it("does not take the tick for the key of the same pitch, unless that is struck, too", () => {
    const ticks = [{ seconds: 0.8, key: 74 }];
    expect(listen([{ key: 74, step: 25, struck: 0.75 }], { ticks }).played).toEqual([]);
    expect(listen([{ key: 74, step: 25, struck: 0.99 }], { ticks }).played[0].certainty).toBeCloseTo(0.95, 5);
  });

  it("takes two neighbouring keys struck together for two keys", () => {
    const { played } = listen([60, 61].map((key) => ({ key, step: 20, struck: 0.99 })));
    expect(played).toHaveLength(2);
    for (const { certainty } of played) expect(certainty).toBeGreaterThan(0.95);
    // Where the network is sure of neither, it was probably a voice between the two.
    const voice = listen([60, 61].map((key) => ({ key, step: 20, struck: 0.6 }))).played;
    for (const { certainty } of voice) expect(certainty).toBeLessThan(0.35);
  });

  it("does not take what rings on over a gap for a strike", () => {
    // After the gap, the network starts afresh and hears the old tone as a new one.
    const after = { key: 60, step: 32, struck: 0.99, onset: 0 };
    const { played, unclear } = listen([after], { lost: [28, 29, 30, 31] });
    expect(played).toEqual([]);
    expect(unclear.length).toBeGreaterThan(0);
    // A new strike has an onset, and the old tone has none.
    expect(listen([{ ...after, step: 36, onset: 8 }], { lost: [28, 29, 30, 31] }).played).toHaveLength(1);
    const later = { ...after, step: 32 + Math.ceil(DEAF_AFTER_GAP / STEP) + 1 };
    expect(listen([later], { lost: [28, 29, 30, 31] }).played).toHaveLength(1);
  });

  it("forgets a strike of which the rest was lost", () => {
    expect(listen([{ key: 60, step: 27, struck: 0.99 }], { lost: [28, 29, 30, 31] }).played).toEqual([]);
  });

  it("tells between which moments a strike may have been lost, before, in and after the gap", () => {
    const lost = [28, 29, 30, 31];
    for (let step = 20; step < 45; step++) {
      const { played, gaps } = listen([{ key: 60, step, struck: 0.99 }], { lost });
      expect(gaps).toHaveLength(1);
      const seconds = step * STEP + 0.01;
      const isInside = seconds > gaps[0].from && seconds < gaps[0].to;
      if (played.length === 0) expect(isInside, `step ${step}`).toBe(true);
    }
    expect(listen([]).gaps).toEqual([]);
  });

  it("notices a loss of some milliseconds, too, after which the network began anew", () => {
    const { played, gaps } = listen([{ key: 60, step: 32, struck: 0.99, onset: 0 }], { gapBefore: 32 });
    expect(played).toEqual([]);
    expect(gaps).toHaveLength(1);
  });

  it("does not mind that the steps are a little longer when the piano is flat", () => {
    const evidence: Played[] = [];
    const listener = new Evidence({ onPlayed: (one) => evidence.push(one), onUnclear() {}, onComplete() {} });
    for (let step = 0; step < 40; step++) {
      const struck = new Float32Array(KEY_COUNT);
      const sounding = new Float32Array(KEY_COUNT);
      if (step === 20) struck[39] = 1;
      if (step >= 20) sounding[39] = 1;
      listener.add({ seconds: step * STEP * 2 ** (150 / 1200), struck, sounding, computeMs: 1 });
    }
    expect(evidence).toHaveLength(1);
  });
});
