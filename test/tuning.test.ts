import { describe, expect, it } from "vitest";
import { HelloPiano } from "../src/hearing/hellopiano.ts";
import { type KeyMeasured, KeyListener } from "../src/hearing/keylistener.ts";
import { loadPiano, PIANO_STORAGE_KEY, savePiano, forgetPiano, type StoredPiano } from "../src/hearing/pianostore.ts";
import { Resampler } from "../src/hearing/resampler.ts";
import {
  ASKED_KEYS,
  combineKeys,
  correctionOf,
  gainFor,
  type KeyTuning,
  measureKey,
  playbackRateFor,
  samplesNeeded,
} from "../src/hearing/tuning.ts";
import { OnsetDetector } from "../src/hearing/onsets.ts";
import { SoundStream } from "../src/hearing/soundstream.ts";
import { HighPass } from "../src/hearing/highpass.ts";
import { addNoise, addTone, randomNumbers, silence } from "./sounds.ts";

const RATE = 48000;

/** A computed tone from its strike on; `strings` are off by so many cents each. */
function tone(key: number, cents: number, { strings = [0], held = 1.5, noise = 0.0001, rate = RATE, peak = 0.1 } = {}): Float32Array {
  const sound = silence(1, rate);
  for (const off of strings) addTone(sound, rate, 0, key + (cents + off) / 100, peak / strings.length, held);
  addNoise(sound, noise, randomNumbers(1));
  return sound;
}

function centsOf(sound: Float32Array, key: number, rate = RATE): number {
  const measured = measureKey(sound, rate, key);
  if (typeof measured === "string") throw new Error(measured);
  return measured.cents;
}

const said = (key: number, cents: number): KeyTuning => ({ key, cents, certainty: 0.8, inharmonicity: 0.0004, level: -30 });

describe("measuring one key", () => {
  it.each([-140, -60, -20, 0, 13, 50, 100])("finds %d cents within one cent", (cents) => {
    for (const key of [48, 60, 67]) expect(Math.abs(centsOf(tone(key, cents), key) - cents)).toBeLessThan(1);
  });

  it.each([16000, 44100, 96000])("works at %d Hz", (rate) => {
    expect(Math.abs(centsOf(tone(60, -30, { rate }), 60, rate) + 30)).toBeLessThan(1);
  });

  it("does not need the lowest partials", () => {
    const highPass = new HighPass(600, RATE);
    const sound = new HighPass(600, RATE).process(highPass.process(tone(48, -25)));
    expect(Math.abs(centsOf(sound, 48) + 25)).toBeLessThan(2);
  });

  it("takes the middle of strings which disagree", () => {
    expect(Math.abs(centsOf(tone(60, -30, { strings: [-5, 0, 5] }), 60) + 30)).toBeLessThan(3);
  });

  it("copes with a key which is let go early, and with a soft one", () => {
    expect(Math.abs(centsOf(tone(64, -30, { held: 0.3 }), 64) + 30)).toBeLessThan(2);
    expect(Math.abs(centsOf(tone(64, -30, { peak: 0.002 }), 64) + 30)).toBeLessThan(2);
  });

  it.each([-12, -2, -1, 1, 2, 12])("sees that the key %d semitones away was played", (semitones) => {
    expect(centsOf(tone(60 + semitones, 0), 60) / 100).toBeCloseTo(semitones, 1);
  });

  it("gives no answer for noise or silence", () => {
    const noise = silence(1, RATE);
    addNoise(noise, 0.01, randomNumbers(2));
    expect(measureKey(noise, RATE, 60)).toBeTypeOf("string");
    expect(measureKey(silence(1, RATE), RATE, 60)).toBe("soft");
  });

  it("takes one of two keys which are struck together, not something between", () => {
    const both = tone(60, 0);
    addTone(both, RATE, 0, 66, 0.1);
    const cents = centsOf(both, 60);
    expect(Math.min(Math.abs(cents), Math.abs(cents - 600))).toBeLessThan(2);
  });
});

describe("combining the keys", () => {
  const all = (...cents: number[]) => combineKeys(ASKED_KEYS.map((key, i) => said(key, cents[i])));

  it("takes their middle, and is less certain when the keys differ", () => {
    const even = all(-22, -20, -21, -19, -18);
    const uneven = all(-38, -20, -30, -10, -2);
    expect(even).toMatchObject({ cents: -20, needsConfirmation: false, level: -30 });
    expect(uneven).toMatchObject({ cents: -20 });
    expect((even as { certainty: number }).certainty).toBeGreaterThan((uneven as { certainty: number }).certainty);
  });

  it("is not moved by one wrong key", () => {
    expect(all(-20, -20, 80, -20, -20)).toMatchObject({ cents: -20 });
  });

  it("notices a piano which is a semitone flat", () => {
    expect(all(-100, -101, -99, -102, -98)).toMatchObject({ cents: -100, needsConfirmation: true });
    // Such a piano is hardly even.
    expect(all(-100, -128, -99, -102, -98)).toMatchObject({ needsConfirmation: true });
    expect(all(-49, -49, -49, -49, -49)).toMatchObject({ needsConfirmation: false });
    expect(all(50, 50, 50, 50, 50)).toMatchObject({ needsConfirmation: true });
  });

  it("refuses when the keys disagree, are too few, or were others", () => {
    expect(all(-60, -20, 0, 30, 70)).toBe("disagree");
    expect(combineKeys([said(60, 0), said(62, 0), said(64, 0)])).toBe("too few");
    // The hand is one white key too high, too low, or an octave off.
    expect(all(200, 200, 100, 200, 200)).toBe("other keys");
    expect(all(-100, -200, -200, -100, -200)).toBe("disagree");
    // The same on a piano which is flat by 60 cents: four keys agree on 140.
    expect(all(140, 140, 40, 140, 140)).toBe("disagree");
    expect(combineKeys([60, 62, 65, 67].map((key) => said(key, 140)))).toBe("disagree");
    expect(all(1200, 1200, 1200, 1200, 1200)).toBe("other keys");
  });
});

describe("the correction", () => {
  it("brings a flat piano back in tune", () => {
    const resampler = new Resampler(RATE, 16000);
    resampler.setSpeed(correctionOf(-35));
    const sound = silence(1.2, RATE);
    addTone(sound, RATE, 0, 60 - 0.35, 0.1);
    expect(Math.abs(centsOf(resampler.process(sound), 60, 16000))).toBeLessThan(1);
  });

  it("goes the other way for the sounds of the game", () => {
    expect(playbackRateFor(-100)).toBeCloseTo(2 ** (-1 / 12));
    expect(playbackRateFor(-35) * correctionOf(-35)).toBeCloseTo(1);
  });
});

describe("the gain for the network", () => {
  it("amplifies a soft piano, within limits, and softens a very loud one", () => {
    expect(gainFor(-55)).toBeCloseTo(10);
    expect(gainFor(-90)).toBeCloseTo(10 ** 1.5);
    expect(gainFor(-33)).toBe(1);
    expect(gainFor(-20)).toBeCloseTo(10 ** -0.5);
  });
});

describe("KeyListener", () => {
  const strikeAt = 0.5;
  function listen(prepare: (listener: KeyListener) => void, gapAt = Infinity): KeyMeasured[] {
    const sound = silence(2, RATE);
    addTone(sound, RATE, strikeAt, 60 - 0.2, 0.1);
    const measured: KeyMeasured[] = [];
    const listener = new KeyListener(RATE, (one) => measured.push(one));
    prepare(listener);
    for (let at = 0; at < sound.length; at += 512) {
      // As the detector: about 60 ms late.
      if (at === Math.ceil((0.56 * RATE) / 512) * 512) listener.addOnset({ range: "keys", seconds: strikeAt, strength: 20 });
      listener.addSound(sound.subarray(at, at + 512), at < gapAt ? at : at + 5000);
    }
    return measured;
  }

  it("measures the tone after the strike, only when a key was asked for", () => {
    const measured = listen((listener) => listener.expect(60));
    expect(measured).toHaveLength(1);
    expect((measured[0] as KeyTuning).cents).toBeCloseTo(-20, 0);
    expect(listen(() => {})).toEqual([]);
  });

  it("does not measure a tone of which a part was lost", () => {
    expect(listen((listener) => listener.expect(60), RATE - (RATE % 512))).toEqual([]);
  });

  it("does not take a quiet room for a soft key when the browser leaves something out", () => {
    // As noise of -66 to -30 dB, in which 10 ms are zeros every 1.4 s, as Chrome does on a busy computer.
    const random = randomNumbers(1);
    for (const level of [0.0005, 0.03]) {
      const room = silence(12, RATE).map(() => 1.7 * level * (random() * 2 - 1));
      for (let at = RATE; at < room.length - RATE; at += Math.round(1.4 * RATE)) room.fill(0, at, at + RATE / 100);
      const measured: KeyMeasured[] = [];
      let count = 0;
      const listener = new KeyListener(RATE, (one) => measured.push(one));
      const onsets = new OnsetDetector(RATE, (onset) => {
        count++;
        listener.addOnset(onset);
      });
      const stream = new SoundStream(RATE, {
        onSound(samples, frame) {
          onsets.add(samples, frame);
          listener.addSound(samples, frame);
        },
        onStep() {},
        onGap() {},
      });
      listener.expect(60);
      for (let frame = 0; frame + 512 <= room.length; frame += 512) stream.accept({ frame, length: 512, samples: room.slice(frame, frame + 512) });
      expect(count).toBeGreaterThan(5);
      expect(measured.length).toBeGreaterThan(3);
      expect(measured.filter((one) => !("problem" in one) || one.problem !== "nothing")).toEqual([]);
    }
  }, 60_000);

  it("still tells that a key was too soft", () => {
    const random = randomNumbers(1);
    const sound = silence(2, RATE).map(() => 1e-4 * (random() * 2 - 1));
    for (let i = RATE / 2; i < sound.length; i++) sound[i] *= 4;
    const measured: KeyMeasured[] = [];
    const listener = new KeyListener(RATE, (one) => measured.push(one));
    listener.expect(60);
    listener.addOnset({ range: "keys", seconds: 0.5, strength: 20 });
    for (let at = 0; at < sound.length; at += 512) listener.addSound(sound.subarray(at, at + 512), at);
    expect(measured).toEqual([{ key: 60, problem: "soft" }]);
  });

  it("does not take a clap for a key", () => {
    const measured: KeyMeasured[] = [];
    const listener = new KeyListener(RATE, (one) => measured.push(one));
    listener.expect(60);
    listener.addOnset({ range: "claps", seconds: 0, strength: 20 });
    listener.addSound(new Float32Array(samplesNeeded(RATE)), 0);
    expect(measured).toEqual([]);
  });
});

describe("HelloPiano", () => {
  it("asks for five keys, and gives the tuning", () => {
    const hello = new HelloPiano();
    for (const key of ASKED_KEYS) {
      expect(hello.state).toEqual({ state: "asking", key });
      hello.add(said(key, -20));
    }
    expect(hello.state).toMatchObject({ state: "done", tuning: { cents: -20 } });
  });

  it("asks again when a key was unclear or another one, and goes on after three tries", () => {
    const hello = new HelloPiano();
    expect(hello.add({ key: 60, problem: "soft" })).toEqual({ state: "asking", key: 60, again: "soft" });
    expect(hello.add(said(60, 1200))).toEqual({ state: "asking", key: 60, again: "other key" });
    expect(hello.add({ key: 60, problem: "unclear" })).toEqual({ state: "asking", key: 62 });
    for (const key of ASKED_KEYS.slice(1)) hello.add(said(key, 5));
    expect(hello.state).toMatchObject({ state: "done", tuning: { cents: 5 } });
  });

  it("asks once more for the keys which do not fit, then gives up", () => {
    const answer = (hello: HelloPiano, cents: number[]) => ASKED_KEYS.forEach((key, i) => hello.add(said(key, cents[i])));
    const mended = new HelloPiano();
    answer(mended, [-20, 80, 80, -20, -20]);
    expect(mended.state).toEqual({ state: "asking", key: 62, again: "disagrees" });
    mended.add(said(62, -20));
    expect(mended.state).toEqual({ state: "asking", key: 64 });
    expect(mended.add(said(64, -20))).toMatchObject({ state: "done" });

    const stuck = new HelloPiano();
    answer(stuck, [-20, 80, 80, -20, -20]);
    stuck.add(said(62, 80));
    expect(stuck.add(said(64, 80))).toEqual({ state: "failed", problem: "disagree" });
  });

  it("asks once more for a key which was never clear, when all five have to agree", () => {
    const hello = new HelloPiano();
    for (const key of ASKED_KEYS) {
      if (key !== 64) hello.add(said(key, -100));
      else for (let i = 0; i < 3; i++) hello.add({ key, problem: "unclear" });
    }
    expect(hello.state).toEqual({ state: "asking", key: 64, again: "disagrees" });
    expect(hello.add(said(64, -98))).toMatchObject({ state: "done", tuning: { needsConfirmation: true } });
  });

  it("fails when too few keys were clear, and ignores what it did not ask for", () => {
    const hello = new HelloPiano();
    hello.add(said(72, 0));
    expect(hello.state).toEqual({ state: "asking", key: 60 });
    for (const key of ASKED_KEYS) for (let i = 0; i < 3; i++) hello.add({ key, problem: "unclear" });
    expect(hello.state).toEqual({ state: "failed", problem: "too few" });
  });
});

describe("keeping it on the device", () => {
  const piano: StoredPiano = { cents: -23.5, certainty: 0.7, level: -31, measuredAt: 1.8e12 };
  function memory(content?: string) {
    const items = new Map<string, string>(content === undefined ? [] : [[PIANO_STORAGE_KEY, content]]);
    return {
      getItem: (key: string) => items.get(key) ?? null,
      setItem: (key: string, value: string) => void items.set(key, value),
      removeItem: (key: string) => void items.delete(key),
    };
  }

  it("gives back what was saved, until it is forgotten", () => {
    const storage = memory();
    expect(loadPiano(storage)).toBeUndefined();
    expect(savePiano(storage, piano)).toBe(true);
    expect(loadPiano(storage)).toEqual(piano);
    forgetPiano(storage);
    expect(loadPiano(storage)).toBeUndefined();
  });

  it.each(["", "{", "null", "7", "[]", '{"version":1}', JSON.stringify({ ...piano, version: 2 }), JSON.stringify({ ...piano, version: 1, cents: 4000 }), JSON.stringify({ ...piano, version: 1, cents: "-20" })])(
    "takes the piano for tuned when it finds %j",
    (content) => expect(loadPiano(memory(content))).toBeUndefined(),
  );

  it("works without a storage, or with a broken one", () => {
    const broken = {
      getItem: () => { throw new Error("no"); },
      setItem: () => { throw new Error("full"); },
      removeItem: () => { throw new Error("no"); },
    };
    for (const storage of [undefined, broken]) {
      expect(loadPiano(storage)).toBeUndefined();
      expect(savePiano(storage, piano)).toBe(false);
      expect(() => forgetPiano(storage)).not.toThrow();
    }
  });
});
