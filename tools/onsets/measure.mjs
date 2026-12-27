// How exact the onset detector is, on sounds whose strikes are known: the table
// of docs/ONSETS.md.
//
//     node tools/onsets/measure.mjs [--network] [--only <part of a name>]
//
// It needs what fetch.py gets. With --network, it also gives the strikes which
// the network hears their exact times, which takes some minutes more.

import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { runnerImport } from "vite";

const file = (path) => fileURLToPath(new URL(`../../${path}`, import.meta.url));
const load = async (path) => (await runnerImport(file(path))).module;
const { OnsetDetector, SHORTEST_GAP } = await load("src/hearing/onsets.ts");
const { Resampler } = await load("src/hearing/resampler.ts");
const sounds = await load("test/sounds.ts");
const { values: options } = parseArgs({
  options: { network: { type: "boolean", default: false }, only: { type: "string", default: "" } },
});

const LOWEST = 43; // G2
const KEYS = 39; // up to A5
// As the worker gets it.
const BLOCK = 512;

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

// When the sound first comes within `below` dB of the peak of its attack, over
// 1 ms. This looks only at one clean tone from a silent start, and has nothing
// in common with the detector.
function startOf({ samples, rate }, below = 20) {
  const width = Math.round(rate / 1000);
  const levels = [];
  let sum = 0;
  for (let i = 0; i < 0.1 * rate; i++) {
    sum += samples[i] ** 2 - (i >= width ? samples[i - width] ** 2 : 0);
    levels.push(sum);
  }
  const limit = levels.reduce((a, b) => Math.max(a, b)) / 10 ** (below / 10);
  return levels.findIndex((level) => level >= limit) / rate;
}

const recordings = new Map();
function recording(key, loudness) {
  const number = Math.round((key - 21) / 4);
  const name = `Player_dyn${loudness}_rr1_${String(2 * number).padStart(3, "0")}.wav`;
  if (!recordings.has(name)) {
    const wav = readWav(file(`tools/onsets/downloads/upright/${name}`));
    recordings.set(name, { ...wav, start: startOf(wav), samples: wav.samples.subarray(0, 2.5 * wav.rate) });
  }
  return { ...recordings.get(name), speed: 2 ** ((key - 21 - 4 * number) / 12) };
}

const tones = new Map();
/** Adds a recorded tone which is struck at `start`; the damper falls after `held`. */
function addRecorded(target, rate, start, key, loudness, held) {
  const id = `${key} ${loudness} ${rate}`;
  if (!tones.has(id)) {
    const { samples, rate: from, start: silent, speed } = recording(key, loudness);
    const resampler = new Resampler(from, rate);
    resampler.setSpeed(speed);
    tones.set(id, { tone: resampler.process(samples), strike: silent / speed });
  }
  const { tone, strike } = tones.get(id);
  const first = Math.round((start - strike) * rate);
  const length = Math.min(tone.length, Math.round((held + 0.35) * rate), target.length - first);
  for (let i = 0; i < length; i++) {
    target[first + i] += tone[i] * Math.exp(-Math.max(0, i / rate - strike - held) / 0.03);
  }
}

// Each gives the length, what is to be found, and the function which adds the
// sound and returns the true times.
const claps = (step, count) => (target, rate, random) =>
  Array.from({ length: count }, (_, i) => {
    const start = 0.6 + i * step + 0.03 * random();
    sounds.addClap(target, rate, start, 0.3 * 10 ** -random(), random);
    return start;
  });
const melody = (ringing) => (target, rate, random) =>
  Array.from({ length: 120 }, (_, i) => {
    const start = 0.6 + 0.33 * i + 0.02 * random();
    const held = 0.33 + (random() < ringing ? 0.6 : 0);
    addRecorded(target, rate, start, LOWEST + Math.floor(KEYS * random()), 1 + Math.floor(3 * random()), held);
    return start;
  });
const single = (addOne) => (target, rate, random) =>
  Array.from({ length: KEYS }, (_, i) => {
    const start = 0.6 + 0.7 * i + 0.05 * random();
    addOne(target, rate, start, LOWEST + i);
    return start;
  });
const recorded = (loudness) => single((target, rate, start, key) => addRecorded(target, rate, start, key, loudness, 0.4));
const SCENES = [
  { name: "Single keys, soft", range: "keys", seconds: 28.5, play: recorded(1) },
  { name: "Single keys, middle", range: "keys", seconds: 28.5, play: recorded(2) },
  { name: "Single keys, loud", range: "keys", seconds: 28.5, play: recorded(3) },
  { name: "Computed tones", range: "keys", seconds: 28.5, play: single((t, r, s, k) => sounds.addTone(t, r, s, k, 0.2, 0.4)) },
  { name: "Melody", range: "keys", seconds: 41, play: melody(0) },
  { name: "Melody, some ring on", range: "keys", seconds: 41, play: melody(0.4) },
  { name: "Melody in a room", range: "keys", seconds: 41, play: melody(0), room: true },
  {
    name: "Same key, 125 to 225 ms",
    range: "keys",
    seconds: 36,
    play(target, rate, random) {
      const found = [];
      let start = 0.6;
      for (const key of [43, 48, 52, 55, 60, 64, 67, 72, 76, 81]) {
        for (let i = 0; i < 16; i++) {
          addRecorded(target, rate, start, key, 2, 0.1);
          found.push(start);
          start += 0.125 + 0.1 * random();
        }
        start += 0.5;
      }
      return found;
    },
  },
  {
    name: "2 to 4 keys within 30 ms",
    range: "keys",
    seconds: 37,
    play(target, rate, random) {
      const found = [];
      for (let i = 0; i < 60; i++) {
        const start = 0.6 + 0.6 * i;
        const more = 1 + Math.floor(3 * random());
        for (let n = 0; n <= more; n++) {
          found.push(start + (n === 0 ? 0 : 0.03 * random()));
          addRecorded(target, rate, found.at(-1), 45 + Math.floor(36 * random()), 1 + Math.floor(3 * random()), 0.55);
        }
      }
      return found.sort((a, b) => a - b);
    },
  },
  { name: "Claps", range: "claps", seconds: 19, play: claps(0.3, 60) },
  { name: "Claps, each 125 ms", range: "claps", seconds: 11.5, play: claps(0.125, 80) },
  { name: "Claps in a room", range: "claps", seconds: 19, play: claps(0.3, 60), room: true },
  {
    name: "Claps, tick within 40 ms",
    range: "claps",
    seconds: 19,
    play(target, rate, random) {
      const found = claps(0.3, 60)(target, rate, random);
      for (const start of found) sounds.addTick(target, rate, start + 0.08 * (random() - 0.5), 0.05);
      return found;
    },
  },
  {
    name: "Claps while singing",
    range: "claps",
    seconds: 19.5,
    play(target, rate, random) {
      for (let i = 0; i < 20; i++) sounds.addVoice(target, rate, 0.5 + 0.95 * i, 0.8, 0.15, 60 + (i % 8));
      return claps(0.3, 60)(target, rate, random);
    },
  },
  {
    name: "Tick alone, 20 times",
    seconds: 15,
    play(target, rate) {
      for (let i = 0; i < 20; i++) sounds.addTick(target, rate, 0.6 + 0.7 * i, 0.05);
      return [];
    },
  },
  {
    name: "Singing alone, 20 times",
    seconds: 24,
    play(target, rate, random) {
      for (let i = 0; i < 20; i++) sounds.addVoice(target, rate, 0.5 + 1.1 * i, 0.9, 0.2, 57 + (i % 15), 0.15 + 0.3 * random());
      return [];
    },
  },
  { name: "Noise alone, 30 s", seconds: 30, play: () => [] },
];

const CONDITIONS = [
  { name: "48 kHz, loud", rate: 48000, gain: 1, noise: 0.0001 },
  { name: "48 kHz, 20 dB softer, more noise", rate: 48000, gain: 0.1, noise: 0.0003 },
  { name: "48 kHz, 30 dB softer, more noise", rate: 48000, gain: 0.03, noise: 0.0003 },
  { name: "44.1 kHz, 10 dB softer", rate: 44100, gain: 0.3, noise: 0.0003 },
  { name: "16 kHz, 10 dB softer", rate: 16000, gain: 0.3, noise: 0.0003 },
];

function makeScene(scene, { rate, gain, noise }) {
  const random = sounds.randomNumbers(2026);
  let samples = sounds.silence(scene.seconds, rate);
  const truth = scene.play(samples, rate, random);
  if (scene.room) samples = sounds.inRoom(samples, rate, 0.5, 0.7, random);
  for (let i = 0; i < samples.length; i++) samples[i] *= gain;
  sounds.addNoise(samples, noise, random);
  return { samples, truth };
}

let heardSeconds = 0;
let computeMs = 0;
function detect(samples, rate) {
  const onsets = [];
  const detector = new OnsetDetector(rate, (onset) => onsets.push(onset));
  const start = performance.now();
  for (let at = 0; at < samples.length; at += BLOCK) detector.add(samples.subarray(at, at + BLOCK), at);
  computeMs += performance.now() - start;
  heardSeconds += samples.length / rate;
  return onsets;
}

// Strikes closer than the detector can tell apart count as one, at the first.
function groups(truth) {
  const firsts = [];
  for (const time of truth) if (!(time - firsts.at(-1) < SHORTEST_GAP)) firsts.push(time);
  return firsts;
}

/** Each true time gets the closest onset within 50 ms, which no other one has. */
function compare(truth, found) {
  const free = [...found];
  const errors = [];
  for (const time of truth) {
    const [closest] = [...free].sort((a, b) => Math.abs(a - time) - Math.abs(b - time));
    if (closest === undefined || Math.abs(closest - time) > 0.05) continue;
    free.splice(free.indexOf(closest), 1);
    errors.push(1000 * (closest - time));
  }
  return { errors, missed: truth.length - errors.length, invented: free.length };
}

const share = (sorted, part) => sorted[Math.ceil(part * sorted.length) - 1];
const ascending = (a, b) => a - b;
function row(name, truth, { errors, missed, invented }) {
  const sizes = errors.map(Math.abs).sort(ascending);
  const middle = errors.length ? share([...errors].sort(ascending), 0.5).toFixed(1) : "–";
  const [most, all] = errors.length ? [share(sizes, 0.95).toFixed(1), sizes.at(-1).toFixed(1)] : ["–", "–"];
  return `| ${name} | ${truth.length} | ${missed} | ${invented} | ${middle} | ${most} | ${all} |`;
}
const HEAD = "| Sound | Strikes | Missed | Invented | Error, median | 95% within | Largest |\n|---|---|---|---|---|---|---|";

const spread = [];
for (const loudness of [1, 2, 3]) {
  for (let key = LOWEST; key < LOWEST + KEYS; key += 4) {
    const { samples, rate } = recording(key, loudness);
    spread.push(1000 * (startOf({ samples, rate }, 10) - startOf({ samples, rate }, 40)));
  }
}
spread.sort(ascending);
console.log(`The recorded tones rise from -40 to -10 dB in ${share(spread, 0.5).toFixed(1)} ms (median), at most ${spread.at(-1).toFixed(1)} ms.`);

for (const condition of CONDITIONS) {
  const scenes = SCENES.filter(({ name }) => `${condition.name} ${name}`.includes(options.only));
  if (scenes.length === 0) continue;
  console.log(`\n${condition.name} (gain ${condition.gain}, noise ${(20 * Math.log10(condition.noise)).toFixed(0)} dB)\n\n${HEAD}`);
  for (const scene of scenes) {
    const { samples, truth } = makeScene(scene, condition);
    const onsets = detect(samples, condition.rate);
    for (const range of scene.range ? [scene.range] : ["keys", "claps"]) {
      const found = onsets.filter((onset) => onset.range === range).map(({ seconds }) => seconds);
      const firsts = groups(truth);
      console.log(row(scene.range ? scene.name : `${scene.name}, as ${range}`, firsts, compare(firsts, found)));
    }
  }
}

const played = ["2008", "2009", "2014", "2017", "2004", "2011"].filter((year) => `MAESTRO ${year}`.includes(options.only));
if (played.length > 0) console.log(`\nPlayed music (MAESTRO)\n\n${HEAD}`);
for (const year of played) {
  const path = file(`tools/onsets/downloads/played/${year}`);
  if (!existsSync(`${path}.wav`)) continue;
  const { samples, rate } = readWav(`${path}.wav`);
  const truth = groups(JSON.parse(readFileSync(`${path}.json`, "utf8")).map(({ seconds }) => seconds));
  const found = detect(samples, rate).filter(({ range }) => range === "keys");
  console.log(row(`MAESTRO ${year}`, truth, compare(truth, found.map(({ seconds }) => seconds))));
}
console.log(`\nComputing: ${(computeMs / heardSeconds).toFixed(1)} ms for each second of sound.`);

if (options.network) await withNetwork();

// The whole way of a strike: the network tells the key, the onset the time.
async function withNetwork() {
  const { env, InferenceSession } = await import("onnxruntime-web/wasm");
  const { Network, NETWORK_DELAY } = await load("src/hearing/network.ts");
  const { SoundStream, STEP_SIZE } = await load("src/hearing/soundstream.ts");
  const { StrikeFinder } = await load("src/hearing/strikes.ts");
  const { matchStrikes } = await load("src/hearing/matching.ts");
  env.wasm.wasmBinary = readFileSync(file("node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.wasm"));
  env.wasm.numThreads = 1;
  const network = new Network(await InferenceSession.create(readFileSync(file("public/network/piano.onnx"))));

  const keyScenes = SCENES.filter(({ range, name }) => range === "keys" && `${CONDITIONS[0].name} ${name}`.includes(options.only));
  if (keyScenes.length === 0) return;
  let networkMs = 0;
  let networkSeconds = 0;
  console.log("\nWith the network (48 kHz, loud): errors of the strikes in ms\n");
  console.log("| Sound | Strikes heard | Without an onset | Network alone: median | 95% within | Largest | With onset: median | 95% within | Largest |");
  console.log("|---|---|---|---|---|---|---|---|---|");
  for (const scene of keyScenes) {
    const condition = CONDITIONS[0];
    const { samples, truth } = makeScene(scene, condition);
    const steps = [];
    const stream = new SoundStream(condition.rate, {
      onSound() {},
      onStep(step, frame) {
        const moment = frame + (STEP_SIZE - NETWORK_DELAY) * stream.resampler.framesPerSample;
        steps.push({ step, seconds: moment / condition.rate });
      },
      onGap() {},
    });
    for (let at = 0; at < samples.length; at += BLOCK) {
      const block = samples.subarray(at, at + BLOCK);
      stream.accept({ frame: at, length: block.length, samples: block });
    }
    network.reset();
    const finder = new StrikeFinder();
    const strikes = [];
    const began = performance.now();
    for (const { step, seconds } of steps) {
      strikes.push(...finder.find({ ...(await network.step(step)), seconds, computeMs: 0 }));
    }
    networkMs += performance.now() - began;
    networkSeconds += samples.length / condition.rate;
    const onsets = detect(samples, condition.rate).filter(({ range }) => range === "keys");
    const matches = matchStrikes(strikes, onsets);
    // The error to the closest true strike; we do not look at the key here.
    const error = (seconds) => truth.map((time) => 1000 * (seconds - time)).sort((a, b) => Math.abs(a) - Math.abs(b))[0];
    const alone = [];
    const exact = [];
    strikes.forEach(({ seconds }, i) => {
      if (Math.abs(error(seconds)) > 100) return; // an invented strike
      alone.push(error(seconds));
      if (matches.onsets[i] !== undefined) exact.push(error(matches.onsets[i].seconds));
    });
    const columns = [alone, exact].map((errors) => {
      const sizes = errors.map(Math.abs).sort(ascending);
      return [share([...errors].sort(ascending), 0.5), share(sizes, 0.95), sizes.at(-1)].map((ms) => ms.toFixed(1)).join(" | ");
    });
    console.log(`| ${scene.name} | ${alone.length} | ${alone.length - exact.length} | ${columns.join(" | ")} |`);
  }
  console.log(`\nComputing: ${(networkMs / networkSeconds).toFixed(0)} ms for each second of sound, with 1 thread.`);
}
