// The recorded piano tones of tools/onsets/fetch.py, struck when and how out of
// tune we want, for the other tools here.

import { readFileSync } from "node:fs";
import { file, load } from "./network.mjs";

const { Resampler } = await load("src/hearing/resampler.ts");
export const sounds = await load("test/sounds.ts");

function readWav(path) {
  const bytes = readFileSync(path);
  let rate, channels, width;
  for (let at = 12; ; ) {
    const name = bytes.toString("latin1", at, at + 4);
    const size = bytes.readUInt32LE(at + 4);
    if (name === "fmt ") {
      channels = bytes.readUInt16LE(at + 10);
      rate = bytes.readUInt32LE(at + 12);
      width = bytes.readUInt16LE(at + 22) / 8;
    } else if (name === "data") {
      const samples = new Float32Array(Math.floor(size / width / channels));
      for (let i = 0; i < samples.length; i++) {
        for (let c = 0; c < channels; c++) samples[i] += bytes.readIntLE(at + 8 + (i * channels + c) * width, width);
        samples[i] /= channels * 2 ** (8 * width - 1);
      }
      return { samples, rate };
    }
    at += 8 + size + (size % 2);
  }
}

/** What is needed of a tone, in seconds: the window of the measurement, and some more. */
const LONGEST = 1.2;
const recordings = new Map();
/** The key itself or its nearest neighbour, as every fourth key was recorded. */
function recording(key, loudness) {
  const number = Math.round((key - 21) / 4);
  const name = `Player_dyn${loudness}_rr1_${String(2 * number).padStart(3, "0")}.wav`;
  if (!recordings.has(name)) {
    const { samples, rate } = readWav(file(`tools/onsets/downloads/upright/${name}`));
    const peak = samples.reduce((most, value) => Math.max(most, Math.abs(value)), 0);
    const strike = samples.findIndex((value) => Math.abs(value) > 0.1 * peak);
    recordings.set(name, { samples: samples.subarray(Math.max(0, strike - 40), strike + LONGEST * rate), rate });
  }
  return { ...recordings.get(name), semitones: key - 21 - 4 * number };
}

/** Adds a tone which starts at `start`; the damper falls after `held`. */
export function addRecorded(target, rate, start, key, loudness, held, cents = 0, gain = 1) {
  const { samples, rate: from, semitones } = recording(key, loudness);
  const resampler = new Resampler(from, rate);
  // More than two semitones are too much for one resampler.
  resampler.setSpeed(2 ** ((100 * semitones + cents) / 2400));
  const twice = new Resampler(rate, rate);
  twice.setSpeed(2 ** ((100 * semitones + cents) / 2400));
  const tone = twice.process(resampler.process(samples));
  const first = Math.round(start * rate);
  const length = Math.min(tone.length, Math.round((held + 0.35) * rate), target.length - first);
  for (let i = 0; i < length; i++) target[first + i] += gain * tone[i] * Math.exp(-Math.max(0, i / rate - held) / 0.03);
}
