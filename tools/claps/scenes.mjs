// Puts the recordings of fetch.py together as they may come in the game, and finds the onsets
// in them, for train.mjs and check.mjs:
//
//     node tools/claps/scenes.mjs [--held | --hands]
//
// * Phrases of eight claps, each of one person who claps in one way: alone, and while somebody
//   counts aloud. We know when each clap is, so we see also those which made no onset.
// * Counting aloud alone, one number on each beat, and reading.
// * The other sounds as they are.
//
// All with noise, and the voices and claps in a computed room, always the same ones. It writes
// tools/claps/downloads/scenes-study.jsonl, or scenes-held.jsonl with --held: that part is for
// one final check, see docs/CLAPS.md.
//
// With --hands, it makes other scenes instead, for hands.mjs: "Hello, hands!" and then a phrase, as
// loud and as uneven as the people really clapped one after the other. Only of the part for study.

import { readFileSync, writeFileSync } from "node:fs";
import { availableParallelism } from "node:os";
import { isMainThread, parentPort, Worker, workerData } from "node:worker_threads";
import { file, load } from "../tuning/network.mjs";
import { recordings } from "./sounds.mjs";

const HANDS = process.argv.includes("--hands");
const PART = process.argv.includes("--held") && !HANDS ? "held" : "study";
const THREADS = Math.max(1, Math.ceil(availableParallelism() / 2));
const FOLDS = 5;
/** Of the mixing, as the recorded speech has no more. */
const RATE = 16000;
/** What microphones mostly give. The `strength` of an onset depends a little on it, as its window does. */
const HEARD_RATE = 48000;
const BLOCK = 512;
/** The loudest sample of a clap, and of all which comes alone. */
const PEAK = 0.3;
/** Of the clips of single sounds, only the beginning, in seconds. */
const LONGEST = 5;
const NOISES = [0.0001, 0.0005, 0.002];
/** How long the echo takes to fade by 60 dB, in seconds, and how loud it is. */
const ROOMS = [[0.3, 0.4], [0.4, 0.7], [0.7, 1]];
/** How much louder the peak of a clap is than that of the voice, in dB. */
const LOUDER = [20, 14, 8, 2];
/** Seconds between the claps of a phrase: quarters, eighths, and sixteenths at 120 beats a minute. */
const RHYTHMS = [
  [0.6, 0.6, 0.6, 0.6, 0.6, 0.6, 0.6],
  [0.5, 0.25, 0.25, 0.5, 0.25, 0.25, 0.5],
  [0.25, 0.125, 0.125, 0.25, 0.125, 0.125, 0.5],
];
/** Nobody claps equally loud each time: so many dB louder or softer at most. */
const UNEVEN = 4;
/** The numbers come one on each beat of 100 a minute, and miss it by so much at most. */
const BEAT = 0.6;
const LATE = 0.05;
// Only for --hands. In dB as `level` in clapfeatures.ts: the usual clap of each person and way, which
// has its peak at about 0.15, so that even much louder ones are not cut off.
const USUAL = -28;
const USUAL_PEAK = 0.15;
/** Seconds between the four claps, and between them and the phrase. */
const HELLO_GAP = 0.6;
const REST = 2;
/** What else the scenes are tried with: more noise, or all amplified by so many dB, so that the microphone comes to its limit. */
const LOUD_NOISES = [0.004, 0.016];
const AMPLIFIED = [12, 24];

if (isMainThread) {
  const parts = await Promise.all(
    Array.from({ length: THREADS }, (_, thread) => {
      const worker = new Worker(new URL(import.meta.url), { workerData: thread, argv: process.argv.slice(2) });
      return new Promise((resolve, reject) => worker.once("message", resolve).once("error", reject));
    }),
  );
  // In an order which does not depend on the number of threads, so that the training gives the same.
  const scenes = parts.flat().sort((a, b) => a.number - b.number);
  const path = file(`tools/claps/downloads/scenes-${HANDS ? "hands" : PART}.jsonl`);
  writeFileSync(path, `${scenes.map((scene) => JSON.stringify(scene)).join("\n")}\n`);
  console.log(`${scenes.length} scenes: ${path}`);
} else {
  parentPort.postMessage(await listen(workerData));
}

async function listen(thread) {
  const { ClapListener } = await load("src/hearing/clapfeatures.ts");
  const { OnsetDetector } = await load("src/hearing/onsets.ts");
  const { Resampler } = await load("src/hearing/resampler.ts");
  const sounds = await load("test/sounds.ts");
  const all = recordings(PART);
  const kept = new Map();
  /** At 16 kHz, with its loudest sample at 1. */
  const samplesOf = (recording) => {
    const known = kept.get(recording);
    if (known !== undefined) return known;
    const { samples, rate } = recording.load();
    const cut = recording.kind.startsWith("speech") ? samples : samples.subarray(0, LONGEST * rate);
    const resampled = rate === RATE ? cut : new Resampler(rate, RATE).process(cut);
    const peak = resampled.reduce((most, value) => Math.max(most, Math.abs(value)), 1e-9);
    const result = resampled.map((value) => value / peak);
    if (recording.kind === "numbers" || recording.kind === "clap, no room") kept.set(recording, result);
    return result;
  };
  const mix = (target, samples, at, gain) => {
    for (let i = Math.max(0, -at); i < samples.length && at + i < target.length; i++) target[at + i] += gain * samples[i];
  };

  function hear(mixed) {
    const samples = new Resampler(RATE, HEARD_RATE).process(mixed);
    const onsets = [];
    const detector = new OnsetDetector(HEARD_RATE, (onset) => {
      if (onset.range === "claps") claps.addOnset(onset);
    });
    const claps = new ClapListener(HEARD_RATE, detector.sound, (features, { seconds, strength }) => onsets.push({ seconds, strength, features }));
    for (let at = 0; at < samples.length; at += BLOCK) {
      detector.add(samples.subarray(at, at + BLOCK), at);
      claps.update();
    }
    return onsets;
  }

  const scenes = [];
  let number = 0;
  const groupOf = (kind) => Map.groupBy(all.filter((one) => one.kind === kind), ({ source }) => source);
  /** Each scene has its own random numbers, so they do not depend on the threads. */
  const scene = (make) => {
    const mine = number++;
    if (mine % THREADS !== thread) return;
    const random = sounds.randomNumbers(7919 * mine + 1);
    const { samples, claps = [], noise: chosen, tooLoud = 0, ...rest } = make(random, mine);
    // Any loudness of the noise with any kind of sound.
    const noise = chosen ?? NOISES[Math.floor(3 * random())];
    sounds.addNoise(samples, noise, random);
    if (tooLoud > 0) {
      samples.forEach((value, i) => (samples[i] = Math.min(1, Math.max(-1, value * 10 ** (tooLoud / 20)))));
      rest.tooLoud = tooLoud;
    }
    scenes.push({ number: mine, ...rest, noise, minutes: samples.length / RATE / 60, claps, onsets: hear(samples) });
  };
  const roomed = (samples, random) => {
    const [length, strength] = ROOMS[Math.floor(3 * random())];
    return sounds.inRoom(samples, RATE, length, strength, random);
  };
  /** Counts from one on, a number on each beat, from `start` on. */
  const count = (target, speaker, start, many, gain, random) => {
    for (let i = 0; i < many; i++) {
      const digit = speaker.find(({ id }) => id.startsWith(String((i % 8) + 1)));
      const samples = samplesOf(digit);
      // The word begins where it first gets loud.
      const first = samples.findIndex((value) => Math.abs(value) > 0.05);
      mix(target, samples, Math.round((start + i * BEAT + (2 * random() - 1) * LATE) * RATE) - first, gain);
    }
  };

  const speakers = [...groupOf("numbers").entries()];
  // NOTE: Who claps and who counts are in the same fold, so that both are new at the trial.
  const foldOf = (index) => index % FOLDS;
  if (HANDS) {
    makeHands();
    return scenes;
  }
  [...groupOf("clap, no room")].forEach(([person, files], p) => {
    const ways = [...Map.groupBy(files, ({ id }) => id.split("_")[1]).entries()];
    const partners = speakers.filter((_, s) => foldOf(s) === foldOf(p));
    ways.forEach(([way, list], w) => {
      [undefined, ...LOUDER].forEach((louder, v) => {
        scene((random) => {
          const rhythm = RHYTHMS[(w + p + v) % 3];
          const claps = [];
          let at = 0.8;
          for (const gap of [0, ...rhythm]) claps.push((at += gap));
          const dry = new Float32Array(Math.round((at + 1) * RATE));
          for (const seconds of claps) {
            const samples = samplesOf(list[Math.floor(list.length * random())]);
            const first = samples.findIndex((value) => Math.abs(value) > 0.1);
            mix(dry, samples, Math.round(seconds * RATE) - first, PEAK * 10 ** ((UNEVEN * (2 * random() - 1)) / 20));
          }
          const partner = partners[(w + v) % partners.length];
          if (louder !== undefined) count(dry, partner[1], 0.8, Math.ceil((at - 0.8) / BEAT) + 1, PEAK * 10 ** (-louder / 20), random);
          return { samples: roomed(dry, random), claps, kind: louder === undefined ? "clapping" : "clapping, counting", louder, source: `${person} ${way}`, person, fold: foldOf(p) };
        });
      });
    });
  });
  speakers.forEach(([person, list], s) => {
    for (let n = 0; n < 3; n++) {
      scene((random) => {
        const dry = new Float32Array((16 * BEAT + 1) * RATE);
        count(dry, list, 0.5, 16, PEAK, random);
        return { samples: roomed(dry, random), kind: "counting", source: person, person, fold: foldOf(s) };
      });
    }
  });
  const sources = new Map();
  for (const recording of all) {
    if (recording.kind === "clap, no room") continue;
    const { kind, source, id } = recording;
    if (!sources.has(source)) sources.set(source, sources.size);
    // Reading also in a room, as the microphones there are close.
    for (const inRoom of kind.startsWith("speech") ? [false, true] : [false]) {
      scene((random) => {
        const samples = samplesOf(recording);
        const sound = new Float32Array(Math.round(0.4 * RATE) + samples.length + Math.round(0.3 * RATE));
        mix(sound, samples, Math.round(0.4 * RATE), PEAK);
        return { samples: inRoom ? roomed(sound, random) : sound, kind, id, inRoom, source, person: source, fold: foldOf(kind === "numbers" ? Number(source.split(" ")[1]) - 1 : sources.get(source)) };
      });
    }
  }
  return scenes;

  /** Each person in each way: twelve claps in the order in which they were recorded. */
  function makeHands() {
    const [, ...rows] = readFileSync(file("tools/claps/downloads/levels.tsv"), "utf8").trim().split("\n").map((line) => line.split("\t"));
    const levels = Map.groupBy(rows, ([person, way]) => `${person} ${way}`);
    /** The first 10 ms from where it gets loud, in dB. */
    const levelOf = (samples) => {
      const first = samples.findIndex((value) => Math.abs(value) > 0.3);
      const body = samples.subarray(first, first + RATE / 100);
      return 10 * Math.log10(body.reduce((sum, value) => sum + value * value, 0) / body.length);
    };
    const versions = [{}, ...LOUDER.slice(1).map((louder) => ({ louder })), ...LOUD_NOISES.map((noise) => ({ noise })), ...AMPLIFIED.map((tooLoud) => ({ tooLoud }))];
    [...groupOf("clap, no room")].forEach(([person, files], p) => {
      const partners = speakers.filter((_, s) => foldOf(s) === foldOf(p));
      [...Map.groupBy(files, ({ id }) => id.split("_")[1])].forEach(([way, list], w) => {
        const mine = levels.get(`${person.split(" ")[1]} ${way}`).map(([, , , level]) => Number(level));
        const usual = mine.toSorted((a, b) => a - b)[mine.length >> 1];
        versions.forEach((version, v) => {
          scene((random) => {
            const claps = [];
            let at = 0.8;
            for (const gap of [0, HELLO_GAP, HELLO_GAP, HELLO_GAP, REST, ...RHYTHMS[(w + p + v) % 3]]) claps.push((at += gap));
            const dry = new Float32Array(Math.round((at + 1) * RATE));
            const natural = claps.map((_, i) => mine[i % mine.length] - usual);
            claps.forEach((seconds, i) => {
              const samples = samplesOf(list[Math.floor(list.length * random())]);
              const first = samples.findIndex((value) => Math.abs(value) > 0.1);
              mix(dry, samples, Math.round(seconds * RATE) - first, 10 ** ((USUAL + natural[i] - levelOf(samples)) / 20));
            });
            const { louder } = version;
            const partner = partners[(w + v) % partners.length];
            if (louder !== undefined) count(dry, partner[1], 0.8, Math.ceil((at - 0.8) / BEAT) + 1, USUAL_PEAK * 10 ** (-louder / 20), random);
            return { samples: roomed(dry, random), claps, natural, kind: "hello", ...version, source: `${person} ${way}`, person, fold: foldOf(p) };
          });
        });
      });
    });
  }
}
