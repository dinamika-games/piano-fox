import { describe, expect, it } from "vitest";
import { Resampler } from "../src/hearing/resampler.ts";

const RATES = [44100, 48000, 96000, 32000, 22050, 16000];

function tone(frequency: number, rate: number, seconds = 0.5): Float32Array {
  return Float32Array.from({ length: Math.round(rate * seconds) }, (_, i) =>
    Math.sin((2 * Math.PI * frequency * i) / rate),
  );
}

// The level against a full sine, without the edges, where the tone starts and
// ends suddenly.
function decibels(samples: Float32Array): number {
  const inner = samples.subarray(1000, samples.length - 1000);
  return 10 * Math.log10((2 * inner.reduce((sum, x) => sum + x * x, 0)) / inner.length);
}

// The largest difference to the same tone, made at 16 kHz in the first place.
function worstDifference(samples: Float32Array, frequency: number): number {
  let worst = 0;
  for (let i = 1000; i < samples.length - 1000; i++) {
    worst = Math.max(worst, Math.abs(samples[i] - Math.sin((2 * Math.PI * frequency * i) / 16000)));
  }
  return worst;
}

function inBlocks(resampler: Resampler, input: Float32Array, sizes: number[]): Float32Array {
  const output: number[] = [];
  for (let at = 0, i = 0; at < input.length; at += sizes[i++ % sizes.length]) {
    output.push(...resampler.process(input.subarray(at, at + sizes[i % sizes.length])));
  }
  return Float32Array.from(output);
}

describe("Resampler", () => {
  // From the lowest key of the piano to the end of the range which passes.
  it.each(RATES.flatMap((rate) => [27.5, 440, 4186, 7000].map((frequency) => [rate, frequency])))(
    "keeps the level and the time of a tone, from %d Hz, at %d Hz",
    (rate, frequency) => {
      const output = new Resampler(rate, 16000).process(tone(frequency, rate));
      // -66 dB: also a shift of the time by 0.02 samples would be seen at 7 kHz.
      expect(worstDifference(output, frequency)).toBeLessThan(0.0005);
      // Against the same part of the true tone, as low tones do not fit in whole periods.
      const expected = decibels(tone(frequency, 16000).subarray(0, output.length));
      expect(Math.abs(decibels(output) - expected)).toBeLessThan(0.01);
    },
  );

  it.each([44100, 48000, 96000].flatMap((rate) => [8050, 9000, 12000, 15900, 20000].map((f) => [rate, f])))(
    "suppresses what is above the range, from %d Hz, at %d Hz",
    (rate, frequency) => {
      expect(decibels(new Resampler(rate, 16000).process(tone(frequency, rate)))).toBeLessThan(-75);
    },
  );

  it.each([8000, 11025])("also raises the rate, from %d Hz", (rate) => {
    expect(worstDifference(new Resampler(rate, 16000).process(tone(440, rate, 1)), 440)).toBeLessThan(0.0005);
  });

  it.each([44100, 48000])("does not depend on how the sound is cut into blocks, from %d Hz", (rate) => {
    const input = tone(1234, rate);
    const whole = new Resampler(rate, 16000).process(input);
    for (const sizes of [[1], [128], [512], [1, 700, 3, 5000, 128]]) {
      expect(inBlocks(new Resampler(rate, 16000), input, sizes)).toEqual(whole);
    }
  });

  it("waits no longer than it says", () => {
    const resampler = new Resampler(48000, 16000);
    expect(resampler.delayFrames / 48000).toBeLessThan(0.0035);
    resampler.process(new Float32Array(10000));
    expect(10000 - resampler.nextFrame).toBeLessThanOrEqual(resampler.delayFrames);
    expect(10000 - resampler.nextFrame).toBeGreaterThan(resampler.delayFrames - 3);
  });

  it("puts a click where it was, on the clock of the input", () => {
    const resampler = new Resampler(44100, 16000);
    resampler.reset(1_000_000);
    const input = new Float32Array(4000);
    input[2000] = 1;
    const first = resampler.nextFrame;
    const output = resampler.process(input);
    const peak = output.indexOf(Math.max(...output));
    expect(Math.abs(first + peak * resampler.framesPerSample - 1_002_000)).toBeLessThanOrEqual(1.5);
  });

  it("corrects a piano which is out of tune", () => {
    for (const cents of [-50, -20, 20, 50]) {
      const resampler = new Resampler(48000, 16000);
      resampler.setSpeed(2 ** (-cents / 1200));
      const output = resampler.process(tone(440 * 2 ** (cents / 1200), 48000));
      expect(worstDifference(output, 440)).toBeLessThan(0.0005);
    }
  });

  it("suppresses what the correction moves out of the range", () => {
    const resampler = new Resampler(48000, 16000);
    resampler.setSpeed(2 ** (50 / 1200));
    // 7900 Hz becomes 8131 Hz.
    expect(decibels(resampler.process(tone(7900, 48000)))).toBeLessThan(-75);
  });

  it("changes the speed without a break", () => {
    const resampler = new Resampler(48000, 16000);
    const input = tone(440, 48000, 1);
    const before = resampler.process(input.subarray(0, 24000));
    const frame = resampler.nextFrame;
    resampler.setSpeed(1.01);
    expect(resampler.nextFrame).toBe(frame);
    const after = resampler.process(input.subarray(24000));
    const largest = 2 * Math.sin((Math.PI * 440 * 1.01) / 16000);
    const joined = [...before.subarray(1000), ...after.subarray(0, -1000)];
    for (let i = 1; i < joined.length; i++) {
      expect(Math.abs(joined[i] - joined[i - 1])).toBeLessThan(largest + 0.001);
    }
    // The moment of each sample is still known.
    const at = frame + 5000 * resampler.framesPerSample;
    expect(after[5000]).toBeCloseTo(Math.sin((2 * Math.PI * 440 * at) / 48000), 3);
  });

  it("keeps the exact time, also after an hour", () => {
    const resampler = new Resampler(44100, 16000);
    const hour = 3600 * 44100;
    resampler.reset(hour);
    const output = inBlocks(resampler, tone(440, 44100), [512]);
    expect(resampler.nextFrame).toBeCloseTo(hour + (output.length * 44100) / 16000, 6);
    expect(worstDifference(output, 440)).toBeLessThan(0.0005);
  });

  it("refuses nonsense", () => {
    expect(() => new Resampler(0, 16000)).toThrow(RangeError);
    expect(() => new Resampler(NaN, 16000)).toThrow(RangeError);
    expect(() => new Resampler(48000, 16000).setSpeed(2)).toThrow(RangeError);
  });
});
