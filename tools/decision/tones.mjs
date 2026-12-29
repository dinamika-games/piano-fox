// The recorded tones of fetch.mjs, struck when, how loudly and how out of tune we want.

import { readdirSync, readFileSync } from "node:fs";
import { file, load } from "../tuning/network.mjs";

const { Resampler } = await load("src/hearing/resampler.ts");
const DOWNLOADS = file("tools/decision/downloads/");
/** What is kept of each tone, in seconds after the strike. */
const LONGEST = 1.6;

/** The files are cut off, so the size in the header is more than there is. */
function readWav(path) {
  const bytes = readFileSync(path);
  let rate, channels, width, float;
  for (let at = 12; ; ) {
    const name = bytes.toString("latin1", at, at + 4);
    const size = bytes.readUInt32LE(at + 4);
    if (name === "fmt ") {
      channels = bytes.readUInt16LE(at + 10);
      rate = bytes.readUInt32LE(at + 12);
      width = bytes.readUInt16LE(at + 22) / 8;
      float = bytes.readUInt16LE(at + 8) === 3;
    } else if (name === "data") {
      const there = Math.min(size, bytes.length - at - 8);
      const samples = new Float32Array(Math.floor(there / width / channels));
      for (let i = 0; i < samples.length; i++) {
        for (let c = 0; c < channels; c++) {
          const from = at + 8 + (i * channels + c) * width;
          samples[i] += float ? bytes.readFloatLE(from) : bytes.readIntLE(from, width) / 2 ** (8 * width - 1);
        }
        samples[i] /= channels;
      }
      return { samples, rate };
    }
    at += 8 + size + (size % 2);
  }
}

// Where the level over 1 ms comes within 20 dB of the peak of the attack, as in
// tools/onsets/measure.mjs.
function startOf(samples, rate) {
  const width = Math.round(rate / 1000);
  const levels = [];
  let sum = 0;
  for (let i = 0; i < Math.min(samples.length, rate); i++) {
    sum += samples[i] ** 2 - (i >= width ? samples[i - width] ** 2 : 0);
    levels.push(sum);
  }
  const limit = levels.reduce((a, b) => Math.max(a, b)) / 100;
  return levels.findIndex((level) => level >= limit);
}

// NOTE: An upright and a grand piano to choose the thresholds, and another two to check
// them. The Steinway was recorded with all layers equally loud, so we give them back a
// difference of 9 dB each.
export const PIANOS = {
  knight: { part: "tuning", layerGain: 0 },
  steinway: { part: "tuning", layerGain: 9 },
  yamaha: { part: "held out", layerGain: 0 },
  kawai: { part: "held out", layerGain: 0 },
};

export class Piano {
  constructor(name) {
    this.name = name;
    this.files = readdirSync(DOWNLOADS).filter((path) => path.startsWith(`${name}-`));
    this.keys = [...new Set(this.files.map((path) => Number(path.split("-")[1])))].sort((a, b) => a - b);
    this.layers = Math.max(...this.files.map((path) => Number.parseInt(path.split("-")[2])));
    this.recordings = new Map();
    this.tones = new Map();
  }

  recording(key, layer) {
    const nearest = this.keys.reduce((best, other) => (Math.abs(other - key) < Math.abs(best - key) ? other : best));
    // Some tones were not recorded at each loudness.
    let from = layer;
    while (!this.files.includes(`${this.name}-${nearest}-${from}.wav`)) from++;
    const name = `${this.name}-${nearest}-${from}.wav`;
    if (!this.recordings.has(name)) {
      const { samples, rate } = readWav(`${DOWNLOADS}${name}`);
      const strike = startOf(samples, rate);
      const before = Math.min(strike, Math.round(0.004 * rate));
      const gain = 10 ** ((PIANOS[this.name].layerGain * (from - this.layers)) / 20);
      const tone = samples.slice(strike - before, strike + LONGEST * rate).map((value) => value * gain);
      this.recordings.set(name, { samples: tone, rate, before: before / rate });
    }
    return { ...this.recordings.get(name), semitones: key - nearest };
  }

  /** At `rate`, with the strike after `before` seconds. */
  tone(key, layer, rate, cents) {
    const id = `${key} ${layer} ${rate} ${cents}`;
    if (!this.tones.has(id)) {
      const { samples, rate: from, before, semitones } = this.recording(key, layer);
      const speed = 2 ** ((100 * semitones + cents) / 1200);
      // More than two semitones are too much for one resampler. The Yamaha needs up to three.
      const times = Math.abs(1200 * Math.log2(speed)) > 200 ? 2 : 1;
      let tone = samples;
      for (let n = 0; n < times; n++) {
        const resampler = new Resampler(n === 0 ? from : rate, rate);
        resampler.setSpeed(speed ** (1 / times));
        tone = resampler.process(tone);
      }
      this.tones.set(id, { tone, before: before / speed });
    }
    return this.tones.get(id);
  }

  /** The damper falls after `held` seconds, at the latest where the recording ends: broken off in the midst of the tone, it would count as lost sound. */
  play(target, rate, { seconds, key, layer, held: wanted, cents = 0 }) {
    const { tone, before } = this.tone(key, layer, rate, Math.round(cents));
    const held = Math.min(wanted, tone.length / rate - before - 0.35);
    const first = Math.round((seconds - before) * rate);
    const length = Math.min(tone.length, Math.round((held + 0.35) * rate), target.length - first);
    for (let i = 0; i < length; i++) {
      target[first + i] += tone[i] * Math.exp(-Math.max(0, i / rate - before - held) / 0.03);
    }
  }
}
