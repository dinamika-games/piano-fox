import { describe, expect, it } from "vitest";
import { type ClapFeatures, ClapListener } from "../src/hearing/clapfeatures.ts";
import { CLAP_DELAY } from "../src/hearing/clapfinder.ts";
import { OnsetDetector } from "../src/hearing/onsets.ts";
import { withoutTone } from "../src/hearing/notch.ts";
import { TICK_HZ, tickSamples } from "../src/sound/tick.ts";
import { add, addClap, addNoise, addTone, addVoice, randomNumbers, silence } from "./sounds.ts";

const NOISE = 0.0001;
const START = 0.7;

/** The features of all onsets, with their times. */
function listen(sound: Float32Array, rate: number, block = 512, tick?: number): { features: ClapFeatures; seconds: number; told: number }[] {
  const found: ReturnType<typeof listen> = [];
  let heard = 0;
  const detector = new OnsetDetector(rate, (onset) => {
    if (onset.range === "claps") claps.addOnset(onset);
  });
  const claps = new ClapListener(rate, detector.sound, (features, { seconds }) => found.push({ features, seconds, told: heard / rate }));
  claps.setTick(tick);
  for (let at = 0; at < sound.length; at += block) {
    const samples = sound.subarray(at, at + block);
    heard = at + samples.length;
    detector.add(samples, at);
    claps.update();
  }
  return found;
}

/** The features of the only onset, or of the one at `START`. */
function featuresOf(sound: Float32Array, rate = 48000, block = 512): ClapFeatures {
  const near = listen(sound, rate, block).filter(({ seconds }) => Math.abs(seconds - START) < 0.005);
  expect(near).toHaveLength(1);
  return near[0].features;
}

function clap(rate = 48000, peak = 0.3, seed = 1): Float32Array {
  const sound = silence(1.2, rate);
  addClap(sound, rate, START, peak, randomNumbers(seed));
  addNoise(sound, NOISE * (peak / 0.3), randomNumbers(2));
  return sound;
}

/** A sine or noise which starts at once and fades by `fall` dB in 50 ms. */
function burst(fall: number, wave: (seconds: number) => number): ClapFeatures {
  const sound = silence(1.2, 48000);
  add(sound, 48000, START, 0.3, (t) => 0.2 * 10 ** ((-fall * t) / 0.05 / 20) * wave(t));
  addNoise(sound, NOISE, randomNumbers(3));
  return featuresOf(sound);
}
const sine = (frequency: number) => (t: number) => Math.sin(2 * Math.PI * frequency * t);

function expectClose(a: ClapFeatures, b: ClapFeatures, within: Partial<ClapFeatures> = {}): void {
  const limits: ClapFeatures = { jump: 1, early: 0.03, fade: 1.5, middle: 0.05, brightness: 0.1, peak: 1, pitch: 0.15, before: 2, after: 2, brightBefore: 2, level: Infinity, highest: Infinity, ...within };
  for (const name of Object.keys(limits) as (keyof ClapFeatures)[]) {
    expect(Math.abs(a[name] - b[name]), `${name}: ${a[name]} and ${b[name]}`).toBeLessThan(limits[name]);
  }
}

// NOTE: Some take seconds on a busy computer.
describe("ClapListener", { timeout: 60_000 }, () => {
  it("does not depend on the sample rate", () => {
    for (const rate of [16000, 44100, 96000]) expectClose(featuresOf(clap(rate), rate), featuresOf(clap()));
  });

  it("does not depend on the loudness, nor on how the sound is cut into blocks", () => {
    for (const peak of [0.9, 0.03, 0.003]) expectClose(featuresOf(clap(48000, peak)), featuresOf(clap()));
    for (const block of [128, 4096]) expect(featuresOf(clap(), 48000, block)).toEqual(featuresOf(clap()));
  });

  it("measures how suddenly a sound starts", () => {
    const swelling = silence(1.2, 48000);
    const random = randomNumbers(4);
    // By 1 dB each ms.
    add(swelling, 48000, START - 0.04, 0.3, (t) => 0.2 * 10 ** (Math.min(0, t - 0.06) * 50) * (2 * random() - 1));
    addNoise(swelling, NOISE, random);
    const [{ features }] = listen(swelling, 48000);
    expect(featuresOf(clap()).jump).toBe(20);
    expect(features.jump).toBeLessThan(15);
    expect(features.early).toBeLessThan(featuresOf(clap()).early);
  });

  it("measures how quickly it fades", () => {
    const random = randomNumbers(5);
    const noise = () => 2 * random() - 1;
    // Even noise is as loud after 10 ms as before.
    expect(Math.abs(burst(0, noise).fade)).toBeLessThan(1.5);
    expect(burst(20, noise).fade).toBeLessThan(-5);
    expect(burst(60, noise).fade).toBeLessThan(-14);
    expect(burst(60, noise).early).toBeGreaterThan(burst(0, noise).early + 0.3);
  });

  it("measures where the sound lies", () => {
    const [low, middle, high] = [500, 2500, 6000].map((frequency) => burst(20, sine(frequency)));
    expect(low.middle).toBeLessThan(0.1);
    expect(middle.middle).toBeGreaterThan(0.9);
    expect(high.middle).toBeLessThan(0.1);
    expect(low.brightness).toBeCloseTo(-1, 0);
    expect(middle.brightness).toBeCloseTo(Math.log2(2.5), 0);
    expect(high.brightness).toBeCloseTo(Math.log2(6), 0);
  });

  it("tells noise from a tone", () => {
    const random = randomNumbers(6);
    const noise = burst(20, () => 2 * random() - 1);
    const tone = burst(20, sine(700));
    expect(tone.peak).toBeGreaterThan(noise.peak + 4);
    expect(tone.pitch).toBeGreaterThan(0.9);
    expect(noise.pitch).toBeLessThan(0.6);
  });

  it("takes out what rings on or is sung from before", () => {
    const alone = featuresOf(clap());
    const key = clap();
    addTone(key, 48000, 0.1, 60, 0.1, 1.5);
    const voice = clap();
    addVoice(voice, 48000, 0, 1.2, 0.05, 62, 0.2);
    for (const sound of [key, voice]) {
      // NOTE: The jump is really smaller, if the voice reaches above 2 kHz.
      expectClose(featuresOf(sound), alone, { jump: 5, fade: 4, middle: 0.1, brightness: 0.25, peak: 2, pitch: 0.6, early: 0.1, before: 60, after: 60, brightBefore: 60 });
    }
  });

  it("measures the level, and what comes before and goes on", () => {
    const alone = featuresOf(clap());
    expect(featuresOf(clap(48000, 0.03)).level).toBeCloseTo(alone.level - 20, 0);
    expect(alone.before).toBeLessThan(-35);
    expect(alone.after).toBeLessThan(-25);
    const voiceAfter = clap();
    addVoice(voiceAfter, 48000, START + 0.02, 0.4, 0.3, 62, 0.02);
    expect(featuresOf(voiceAfter).after).toBeGreaterThan(-10);
    const voiceBefore = clap();
    addVoice(voiceBefore, 48000, START - 0.3, 0.29, 0.3, 62, 0.02);
    expect(featuresOf(voiceBefore).before).toBeGreaterThan(-10);
  });

  it("is within its ranges for whatever comes", () => {
    const random = randomNumbers(7);
    const sound = silence(4, 16000);
    for (let i = 0; i < 12; i++) {
      add(sound, 16000, 0.4 + 0.27 * i, 0.2, (t) => random() ** 3 * Math.sin(2 * Math.PI * (300 + 500 * i) * t) * Math.exp(-t * 60 * random()));
    }
    const found = listen(sound, 16000);
    expect(found.length).toBeGreaterThan(5);
    const ranges: Record<keyof ClapFeatures, [number, number]> = {
      jump: [0, 20], early: [0, 1], fade: [-30, 20], middle: [0, 1], brightness: [-2.4, 2.9], peak: [0, 17], pitch: [0, 1],
      before: [-40, 20], after: [-40, 20], brightBefore: [-40, 20], level: [-100, 0], highest: [0, 1.5],
    };
    for (const { features } of found) {
      for (const name of Object.keys(ranges) as (keyof ClapFeatures)[]) {
        expect(features[name]).toBeGreaterThanOrEqual(ranges[name][0]);
        expect(features[name]).toBeLessThanOrEqual(ranges[name][1]);
      }
    }
  });

  it("tells them at once, for each clap in a fast row", () => {
    const rate = 44100;
    const sound = silence(2, rate);
    const times = Array.from({ length: 8 }, (_, i) => 0.5 + 0.125 * i);
    for (const seconds of times) addClap(sound, rate, seconds, 0.2, randomNumbers(8));
    addNoise(sound, NOISE, randomNumbers(9));
    const found = listen(sound, rate);
    expect(found).toHaveLength(times.length);
    found.forEach(({ seconds, told }, i) => {
      expect(Math.abs(seconds - times[i])).toBeLessThan(0.002);
      expect(told - seconds).toBeLessThan(CLAP_DELAY);
    });
  });

  it("gives nothing where the sound before is not known", () => {
    const rate = 48000;
    const found: number[] = [];
    const detector = new OnsetDetector(rate, () => undefined);
    const claps = new ClapListener(rate, detector.sound, (_, { seconds }) => found.push(seconds));
    detector.add(clap().subarray(0, 24000), 100 * rate);
    claps.addOnset({ range: "claps", seconds: 100.01, strength: 10 });
    claps.addOnset({ range: "claps", seconds: 100.2, strength: 10 });
    claps.update();
    expect(found).toEqual([100.2]);
  });
});

describe("the tick of the game", () => {
  const rate = 48000;
  /** A tick, and a clap at the same time if it has a peak. */
  function withTick(clapPeak: number, tickPeak: number): Float32Array {
    const sound = clapPeak > 0 ? clap(rate, clapPeak) : silence(1.2, rate);
    if (clapPeak === 0) addNoise(sound, NOISE, randomNumbers(2));
    tickSamples(rate).forEach((value, i) => (sound[Math.round(START * rate) + i] += tickPeak * value));
    return sound;
  }
  const near = (sound: Float32Array, tick?: number) =>
    listen(sound, rate, 512, tick).filter(({ seconds }) => Math.abs(seconds - START) < 0.01)[0]?.features;

  it("is taken out from under a clap", () => {
    const alone = near(clap());
    const off = (features: ClapFeatures) => Math.abs(features.middle - alone.middle) + Math.abs(features.brightness - alone.brightness);
    const sound = withTick(0.3, 0.1);
    expect(off(near(sound, TICK_HZ))).toBeLessThan(0.5 * off(near(sound)));
  });

  it("stays as it is without a clap, so that what is left of it does not look like one", () => {
    const sound = withTick(0, 0.3);
    const [first] = listen(sound, rate);
    if (first !== undefined) expect(listen(sound, rate, 512, TICK_HZ)[0].features).toEqual(first.features);
  });

  it("is the only thing which the notch takes", () => {
    const loudness = (frequency: number) => {
      const wave = Float32Array.from({ length: 16000 }, (_, i) => Math.sin((2 * Math.PI * frequency * i) / 16000));
      const left = withoutTone(wave, TICK_HZ, 2, 16000).subarray(8000);
      return Math.sqrt((2 * left.reduce((sum, value) => sum + value * value, 0)) / left.length);
    };
    expect(loudness(TICK_HZ)).toBeLessThan(0.001);
    expect(loudness(300)).toBeGreaterThan(0.95);
    expect(loudness(3000)).toBeGreaterThan(0.95);
  });
});
