import { describe, expect, it } from "vitest";
import { HighPass } from "../src/hearing/highpass.ts";
import { SoundHistory } from "../src/hearing/history.ts";
import { MATCH_TOLERANCE, matchStrikes } from "../src/hearing/matching.ts";
import { changePoint, type Onset, OnsetDetector, type OnsetRange } from "../src/hearing/onsets.ts";
import { Spectrum } from "../src/hearing/spectrum.ts";
import { addClap, addNoise, addTick, addTone, addVoice, randomNumbers, silence } from "./sounds.ts";

const NOISE = 0.0003;

function detect(sound: Float32Array, rate: number, range: OnsetRange, block = 512): Onset[] {
  const onsets: Onset[] = [];
  const detector = new OnsetDetector(rate, (onset) => onsets.push(onset));
  for (let at = 0; at < sound.length; at += block) detector.add(sound.subarray(at, at + block), at);
  return onsets.filter((onset) => onset.range === range);
}

/** The errors in ms; fails if there is not exactly one onset for each strike. */
function errors(onsets: Onset[], strikes: number[]): number[] {
  expect(onsets).toHaveLength(strikes.length);
  return onsets.map(({ seconds }, i) => 1000 * Math.abs(seconds - strikes[i]));
}

// NOTE: Some take seconds on a busy computer.
describe("OnsetDetector", { timeout: 60_000 }, () => {
  for (const rate of [16000, 44100, 48000, 96000]) {
    it(`finds the exact time of keys and claps at ${rate} Hz`, () => {
      const random = randomNumbers(1);
      // From G2 to A5, and between two samples.
      const strikes = [43, 52, 60, 67, 74, 81].map((key, i) => ({ key, seconds: 0.5 + 0.41237 * i }));
      const tones = silence(3.2, rate);
      for (const { key, seconds } of strikes) addTone(tones, rate, seconds, key, 0.1, 0.35);
      addNoise(tones, NOISE, random);
      // The goal is 30 ms (section 9 of DESIGN.md).
      expect(Math.max(...errors(detect(tones, rate, "keys"), strikes.map(({ seconds }) => seconds)))).toBeLessThan(10);

      // Sixteenths at 120 beats a minute.
      const times = Array.from({ length: 12 }, (_, i) => 0.5 + 0.12513 * i);
      const claps = silence(2.5, rate);
      for (const seconds of times) addClap(claps, rate, seconds, 0.1, random);
      addNoise(claps, NOISE, random);
      expect(Math.max(...errors(detect(claps, rate, "claps"), times))).toBeLessThan(2);
    });
  }

  it("hears soft strikes at the same time as loud ones", () => {
    for (const peak of [0.5, 0.05, 0.005]) {
      const sound = silence(1.5, 48000);
      addTone(sound, 48000, 0.7, 60, peak);
      addNoise(sound, 0.0001, randomNumbers(2));
      expect(errors(detect(sound, 48000, "keys"), [0.7])[0]).toBeLessThan(10);
    }
  });

  it("hears the same key again while it still sounds", () => {
    const times = [0.5, 0.65, 0.8, 0.95, 1.1];
    const sound = silence(1.8, 48000);
    for (const seconds of times) addTone(sound, 48000, seconds, 55, 0.2, 0.13);
    addNoise(sound, NOISE, randomNumbers(3));
    expect(Math.max(...errors(detect(sound, 48000, "keys"), times))).toBeLessThan(10);
  });

  it("takes neither the tick of the game nor a voice nor noise for a clap", () => {
    const rate = 48000;
    const sound = silence(8, rate);
    for (let i = 0; i < 4; i++) addTick(sound, rate, 0.5 + 0.5 * i, 0.03);
    for (let i = 0; i < 4; i++) addVoice(sound, rate, 2.6 + 1.1 * i, 0.9, 0.05, 57 + 3 * i);
    addNoise(sound, NOISE, randomNumbers(4));
    expect(detect(sound, rate, "claps")).toEqual([]);
  });

  it("hears a clap at the same moment as a tick", () => {
    const rate = 48000;
    const random = randomNumbers(5);
    const sound = silence(1.5, rate);
    addTick(sound, rate, 0.68, 0.03);
    addClap(sound, rate, 0.7, 0.1, random);
    addNoise(sound, NOISE, random);
    expect(errors(detect(sound, rate, "claps"), [0.7])[0]).toBeLessThan(2);
  });

  it("does not depend on how the sound is cut into blocks", () => {
    const sound = silence(1.5, 44100);
    addTone(sound, 44100, 0.7, 60, 0.1);
    addNoise(sound, NOISE, randomNumbers(6));
    const onsets = detect(sound, 44100, "keys");
    expect(onsets).toHaveLength(1);
    for (const block of [1, 128, 441, sound.length]) expect(detect(sound, 44100, "keys", block)).toEqual(onsets);
  });

  it("starts again after a gap, and is right afterwards", () => {
    const rate = 48000;
    const onsets: Onset[] = [];
    const detector = new OnsetDetector(rate, (onset) => onsets.push(onset));
    // A tone which rings on over the gap was not struck again.
    const before = silence(1, rate);
    const after = silence(1.5, rate);
    addTone(before, rate, 0.5, 60, 0.2, 5);
    addTone(after, rate, -2, 60, 0.2, 5);
    addTone(after, rate, 0.6, 67, 0.2);
    for (const sound of [before, after]) addNoise(sound, NOISE, randomNumbers(7));
    detector.add(before, 0);
    detector.add(after, 100 * rate);
    const keys = onsets.filter(({ range }) => range === "keys");
    expect(Math.max(...errors(keys, [0.5, 100.6]))).toBeLessThan(10);
  });

  it("stays quiet in digital silence", () => {
    expect(detect(silence(2, 48000), 48000, "keys")).toEqual([]);
  });

  it("keeps the sound around an onset for the features of a clap", () => {
    const rate = 48000;
    const random = randomNumbers(8);
    const sound = silence(1.2, rate);
    addClap(sound, rate, 0.7, 0.2, random);
    addNoise(sound, NOISE, random);
    const around = new Float32Array(0.05 * rate);
    let told: number | undefined;
    let complete: number | undefined;
    const detector = new OnsetDetector(rate, ({ range, seconds }) => {
      if (range === "claps") told = Math.round(seconds * rate);
    });
    for (let at = 0; at < sound.length; at += 512) {
      detector.add(sound.subarray(at, at + 512), at);
      if (told !== undefined && complete === undefined && detector.sound.read(told, around)) complete = at + 512;
    }
    expect(around).toEqual(sound.slice(told, told! + around.length));
    // Soon enough for a game: within 0.1 s.
    expect(complete! / rate - 0.7).toBeLessThan(0.1);
  });
});

describe("changePoint", () => {
  it("finds where the level changes, up or down", () => {
    const random = randomNumbers(9);
    const quiet = Float32Array.from({ length: 1000 }, (_, i) => (i < 400 ? 0.1 : 1) * (random() - 0.5));
    expect(Math.abs(changePoint(quiet, 50) - 400)).toBeLessThan(5);
    expect(Math.abs(changePoint(quiet.slice().reverse(), 50) - 600)).toBeLessThan(5);
  });

  it("stays within the edges", () => {
    for (const samples of [new Float32Array(100), Float32Array.from({ length: 100 }, (_, i) => Number(i === 99))]) {
      const at = changePoint(samples, 10);
      expect(at).toBeGreaterThanOrEqual(10);
      expect(at).toBeLessThanOrEqual(90);
    }
  });
});

describe("matchStrikes", () => {
  const strike = (key: number, seconds: number) => ({ key, seconds, certainty: 0.9 });
  const onset = (seconds: number): Onset => ({ range: "keys", seconds, strength: 5 });
  const times = (strikes: ReturnType<typeof strike>[], onsets: Onset[]) =>
    matchStrikes(strikes, onsets).onsets.map((matched) => matched?.seconds);

  it("gives a strike the closest onset", () => {
    expect(times([strike(60, 1.02)], [onset(0.98), onset(1.01), onset(1.06)])).toEqual([1.01]);
  });

  it("gives two keys struck together the same onset", () => {
    expect(times([strike(60, 1), strike(64, 1.032)], [onset(1.01)])).toEqual([1.01, 1.01]);
  });

  it("gives each strike of a fast repetition its own onset", () => {
    const onsets = [1.011, 1.111, 1.211].map(onset);
    expect(times([strike(60, 1), strike(60, 1.1), strike(60, 1.2)], onsets)).toEqual([1.011, 1.111, 1.211]);
  });

  it("never gives the same key an onset twice, whichever comes first", () => {
    expect(times([strike(60, 1), strike(60, 1.04)], [onset(1.03)])).toEqual([undefined, 1.03]);
    expect(times([strike(60, 1.04), strike(60, 1)], [onset(1.03)])).toEqual([1.03, undefined]);
    // Then the next one is taken, if it is close enough.
    expect(times([strike(60, 1), strike(60, 1.032)], [onset(0.97), onset(1.03)])).toEqual([0.97, 1.03]);
  });

  it("leaves a strike without an onset, and an onset without a strike", () => {
    const [near, far] = [onset(1), onset(2)];
    const matches = matchStrikes([strike(60, 1.01), strike(62, 1.5)], [near, far]);
    expect(matches).toEqual({ onsets: [near, undefined], unmatched: [far] });
    expect(times([strike(60, 1)], [onset(1.01 + MATCH_TOLERANCE)])).toEqual([undefined]);
    expect(matchStrikes([], [near])).toEqual({ onsets: [], unmatched: [near] });
    expect(matchStrikes([strike(60, 1)], [])).toEqual({ onsets: [undefined], unmatched: [] });
  });
});

describe("SoundHistory", () => {
  const ramp = (from: number, length: number) => Float32Array.from({ length }, (_, i) => from + i);

  it("gives what it still has, and says when it does not", () => {
    const history = new SoundHistory(10);
    for (let frame = 100; frame < 124; frame += 4) history.add(ramp(frame, 4), frame);
    const target = new Float32Array(6);
    expect(history.read(114, target)).toBe(true);
    expect(target).toEqual(ramp(114, 6));
    expect(history.read(118, target)).toBe(true);
    expect(history.read(113, target)).toBe(false);
    expect(history.read(119, target)).toBe(false);
  });

  it("takes more than it can keep, and forgets what was before a gap", () => {
    const history = new SoundHistory(10);
    history.add(ramp(3, 25), 3);
    const target = new Float32Array(10);
    expect(history.read(18, target)).toBe(true);
    expect(target).toEqual(ramp(18, 10));
    history.add(ramp(30, 5), 30);
    expect(history.read(26, new Float32Array(5))).toBe(false);
    expect(history.read(30, new Float32Array(5))).toBe(true);
  });
});

describe("Spectrum", () => {
  it("shows a sine at its frequency, with power 1", () => {
    const power = new Spectrum(1024).compute(Float32Array.from({ length: 1024 }, (_, i) => Math.sin((2 * Math.PI * 100 * i) / 1024)));
    expect(power[100]).toBeCloseTo(1, 4);
    expect(power[99]).toBeCloseTo(0.25, 4);
    expect(power[90]).toBeLessThan(1e-9);
  });

  it("is the same as the slow transform", () => {
    const random = randomNumbers(10);
    const size = 32;
    const samples = Float32Array.from({ length: size }, () => random() - 0.5);
    const power = new Spectrum(size).compute(samples);
    power.forEach((value, k) => {
      let [re, im] = [0, 0];
      samples.forEach((sample, i) => {
        const windowed = (sample * (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / size))) / (size / 4);
        re += windowed * Math.cos((2 * Math.PI * k * i) / size);
        im -= windowed * Math.sin((2 * Math.PI * k * i) / size);
      });
      expect(value).toBeCloseTo(re * re + im * im, 6);
    });
  });

  it("takes only powers of two", () => {
    expect(() => new Spectrum(1000)).toThrow(RangeError);
  });
});

describe("HighPass", () => {
  it("lets high tones pass and holds back low ones", () => {
    const levelAt = (frequency: number) => {
      const sound = Float32Array.from({ length: 48000 }, (_, i) => Math.sin((2 * Math.PI * frequency * i) / 48000));
      const end = new HighPass(1000, 48000).process(sound).subarray(24000);
      return 10 * Math.log10((2 * end.reduce((sum, x) => sum + x * x, 0)) / end.length);
    };
    expect(levelAt(10000)).toBeCloseTo(0, 1);
    expect(levelAt(1000)).toBeCloseTo(-3, 1);
    expect(levelAt(100)).toBeCloseTo(-40, 0);
  });
});
