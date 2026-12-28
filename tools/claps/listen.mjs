// Finds the onsets in the recordings of fetch.py and measures their features, for measure.mjs:
//
//     node tools/claps/listen.mjs [--held]
//
// It writes one line for each onset to tools/claps/downloads/onsets-study.jsonl, or to
// onsets-held.jsonl with --held. That part is kept for the final check of the classifier:
// whoever looks at it to choose something has to find new sounds for the check.

import { writeFileSync } from "node:fs";
import { availableParallelism } from "node:os";
import { isMainThread, parentPort, Worker, workerData } from "node:worker_threads";
import { file, load } from "../tuning/network.mjs";
import { recordings } from "./sounds.mjs";

const PART = process.argv.includes("--held") ? "held" : "study";
const THREADS = Math.max(1, Math.ceil(availableParallelism() / 2));
// As the worker gets it.
const BLOCK = 512;
/** The loudest sample of each recording. */
const PEAK = 0.3;
/** Of the clips of single sounds, only the beginning, in seconds. */
const LONGEST = 5;

// What all recordings are played in. NOTE: The first one has 16 kHz, as the speech has no
// more; so no sound can be told by the frequencies which its recording lacks.
const CONDITIONS = [
  { name: "16 kHz", rate: 16000, gain: 1, noise: 0.0001 },
  { name: "48 kHz", rate: 48000, gain: 1, noise: 0.0001 },
  { name: "20 dB softer", rate: 16000, gain: 0.1, noise: 0.0001 },
];

if (isMainThread) {
  const parts = await Promise.all(
    Array.from({ length: THREADS }, (_, thread) => {
      const worker = new Worker(new URL(import.meta.url), { workerData: thread, argv: process.argv.slice(2) });
      return new Promise((resolve, reject) => worker.once("message", resolve).once("error", reject));
    }),
  );
  const path = file(`tools/claps/downloads/onsets-${PART}.jsonl`);
  const lines = parts.flat().map((line) => JSON.stringify(line));
  writeFileSync(path, `${lines.join("\n")}\n`);
  console.log(`${lines.length} lines: ${path}`);
} else {
  parentPort.postMessage(await listen(workerData));
}

async function listen(thread) {
  const { ClapListener } = await load("src/hearing/clapfeatures.ts");
  const { OnsetDetector } = await load("src/hearing/onsets.ts");
  const { Resampler } = await load("src/hearing/resampler.ts");
  const sounds = await load("test/sounds.ts");
  const lines = [];

  /** Adds the onsets in `sound`, or one line without features if there are none. */
  const hear = (recording, kind, condition, sound, random) => {
    const { rate, gain, noise } = condition;
    const samples = sound.map((value) => value * gain);
    sounds.addNoise(samples, noise, random);
    const strengths = [];
    const found = [];
    const detector = new OnsetDetector(rate, ({ range, seconds, strength }) => {
      if (range !== "claps") return;
      claps.addOnset(seconds);
      strengths.push(strength);
    });
    const claps = new ClapListener(rate, detector.sound, (features, seconds) => {
      const from = Math.round(seconds * rate);
      const level = 10 * Math.log10(samples.subarray(from, from + 0.02 * rate).reduce((sum, x) => sum + x * x, 1e-12) / (0.02 * rate));
      found.push({ seconds, level, features });
    });
    for (let at = 0; at < samples.length; at += BLOCK) {
      detector.add(samples.subarray(at, at + BLOCK), at);
      claps.update();
    }
    const { source, id } = recording;
    const common = { kind, source, id, condition: condition.name, length: recording.length };
    if (found.length === 0) lines.push(common);
    found.forEach((onset, i) => lines.push({ ...common, ...onset, strength: strengths[i] }));
  };

  const all = recordings(PART);
  for (let i = thread; i < all.length; i += THREADS) {
    const recording = all[i];
    const { samples, rate } = recording.load();
    const cut = recording.kind.startsWith("speech") ? samples : samples.subarray(0, LONGEST * rate);
    const peak = cut.reduce((most, value) => Math.max(most, Math.abs(value)), 1e-9);
    recording.length = cut.length / rate;
    for (const condition of CONDITIONS) {
      // The others are only to see whether the features stay the same.
      if (condition !== CONDITIONS[0] && i % 5 !== 0) continue;
      const random = sounds.randomNumbers(2026 + i);
      const resampled = rate === condition.rate ? cut : new Resampler(rate, condition.rate).process(cut);
      const before = 0.4 * condition.rate;
      const sound = new Float32Array(Math.round(before + resampled.length + 0.3 * condition.rate));
      resampled.forEach((value, n) => (sound[before + n] = (value * PEAK) / peak));
      hear(recording, recording.kind, condition, sound, random);
      if (recording.kind !== "clap, no room") continue;
      const room = sounds.inRoom(sound, condition.rate, 0.4, 0.7, random);
      hear(recording, "clap, in a room", condition, room, random);
      if (condition !== CONDITIONS[0]) continue;
      // Over what rings on or goes on from before, 15 dB softer than the clap: a key, or a voice.
      const ringing = room.slice();
      sounds.addTone(ringing, condition.rate, 0.1, 48 + (i % 30), 0.05, 2);
      hear(recording, "clap, a key rings on", condition, ringing, random);
      const voice = room.slice();
      sounds.addVoice(voice, condition.rate, 0, sound.length / condition.rate, 0.05, 55 + (i % 17), 0.2);
      hear(recording, "clap, a voice sings", condition, voice, random);
    }
  }
  return lines;
}
