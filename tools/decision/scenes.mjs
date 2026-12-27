// Made-up playing with known strikes, from the tones of real pianos: what a child
// might play, right and wrong, and what else a microphone hears.

import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readdirSync } from "node:fs";
import { file, load } from "../tuning/network.mjs";
import { Piano, PIANOS } from "./tones.mjs";

const sounds = await load("test/sounds.ts");
const { HighPass } = await load("src/hearing/highpass.ts");
const DOWNLOADS = file("tools/decision/downloads/");
export const RATE = 48000;
const START = 0.8;
const END = 1.2;

const power = (decibels) => 10 ** (decibels / 20);
const levelOf = (part) => 10 * Math.log10(part.reduce((sum, value) => sum + value * value, 1e-20) / part.length);
const pick = (random, items) => items[Math.floor(random() * items.length)];
/** About normal, with a spread of 1. */
const normal = (random) => (random() + random() + random() + random() - 2) * Math.sqrt(3);

// The keys which the songs use at most: G2 to A5.
const LOWEST = 43;
const HIGHEST = 81;
const SCALE = Array.from({ length: HIGHEST - LOWEST + 1 }, (_, i) => LOWEST + i).filter((key) => [0, 2, 4, 5, 7, 9, 11].includes(key % 12));
// The softest layer comes less often than the others.
const layerOf = (piano, random) => (random() < 0.15 ? 1 : 2 + Math.floor(random() * (piano.layers - 1)));

/**
 * Each strike is one answer: `{ seconds, keys }`, and the notes which make the sound.
 * A melody goes in steps and leaps, now and then with the same key again.
 */
function melody(piano, random, count = 160) {
  const answers = [];
  const notes = [];
  let at = 8 + Math.floor(random() * 6);
  let seconds = START;
  let direction = 1;
  for (let i = 0; i < count; i++) {
    const leap = random();
    if (leap >= 0.15) {
      if (random() < 0.35) direction = -direction;
      at += direction * (leap < 0.65 ? 1 : leap < 0.85 ? 2 : leap < 0.95 ? 3 : 4 + Math.floor(random() * 4));
      if (at < 0 || at >= SCALE.length) {
        direction = -direction;
        at = Math.max(0, Math.min(SCALE.length - 1, at + 6 * direction));
      }
    }
    // Now and then a black key.
    const key = SCALE[at] + (random() < 0.12 && SCALE[at] < HIGHEST ? 1 : 0);
    const pause = 0.33 + 0.4 * random();
    // The finger leaves the key about when the next one comes, sometimes later.
    const held = Math.max(0.12, pause - 0.09 + 0.15 * random() + (random() < 0.15 ? 0.35 : 0));
    const layer = layerOf(piano, random);
    notes.push({ seconds, key, layer, held });
    answers.push({ seconds, keys: [key], layer });
    seconds += pause;
  }
  // The same key again ends its tone.
  notes.forEach((note, i) => {
    const again = notes.slice(i + 1).find(({ key }) => key === note.key);
    if (again) note.held = Math.min(note.held, again.seconds - note.seconds - 0.05);
  });
  return { answers, notes, seconds: seconds + END };
}

/** The finger also touches the neighbouring key, at the same time. */
function touching(piano, random, count = 60) {
  const answers = [];
  const notes = [];
  for (let i = 0; i < count; i++) {
    const seconds = START + 0.8 * i + 0.05 * random();
    const key = pick(random, SCALE);
    const other = key + pick(random, [-2, -1, 1, 2]);
    const layer = layerOf(piano, random);
    const otherLayer = Math.max(1, layer - Math.floor(2 * random()));
    notes.push({ seconds, key, layer, held: 0.6 }, { seconds: seconds + 0.03 * random(), key: other, layer: otherLayer, held: 0.4 });
    answers.push({ seconds, keys: [key, other], layer });
  }
  return { answers, notes, seconds: START + 0.8 * count + END };
}

/** A wrong key, and soon the right one: `keys` has both, in this order. */
function corrected(piano, random, count = 60) {
  const answers = [];
  const notes = [];
  for (let i = 0; i < count; i++) {
    const seconds = START + 1.1 * i + 0.05 * random();
    const key = pick(random, SCALE);
    const wrong = key + pick(random, [-2, -1, 1, 2]);
    const later = 0.12 + 0.3 * random();
    const layer = layerOf(piano, random);
    notes.push({ seconds, key: wrong, layer, held: later }, { seconds: seconds + later, key, layer, held: 0.5 });
    answers.push({ seconds, keys: [wrong, key], later, layer });
  }
  return { answers, notes, seconds: START + 1.1 * count + END };
}

/** One or two keys for each hand, struck nearly together. */
function hands(piano, random, count = 120) {
  const answers = [];
  const notes = [];
  for (let i = 0; i < count; i++) {
    const seconds = START + 0.75 * i + 0.05 * random();
    const low = LOWEST + Math.floor(random() * 15); // up to A3
    const high = 60 + Math.floor(random() * 20); // from C4 on
    const keys = [low, high];
    if (random() < 0.4) keys.push(high + pick(random, [3, 4, 5, 7]));
    if (random() < 0.3) keys.push(low + pick(random, [3, 4, 5, 7, 12]));
    // Most children strike within 40 ms, some one key after the other.
    const spread = random() < 0.2 ? 0.12 : 0.04;
    const layer = layerOf(piano, random);
    const unique = [...new Set(keys)].filter((key) => key <= HIGHEST);
    const starts = unique.map((_, n) => (n === 0 ? 0 : spread * random()));
    unique.forEach((key, n) => {
      const own = Math.max(1, Math.min(piano.layers, layer + pick(random, [-1, 0, 0, 1])));
      notes.push({ seconds: seconds + starts[n], key, layer: own, held: 0.5 + 0.3 * random() });
    });
    answers.push({ seconds, keys: unique, layer });
  }
  return { answers, notes, seconds: START + 0.75 * count + END };
}

/** Read speech of many people, half of them for each part, without its long pauses between files. */
const speeches = new Map();
function speech(part, seconds) {
  if (!speeches.has(part)) {
    const directory = `${DOWNLOADS}speech/`;
    if (!existsSync(directory)) {
      mkdirSync(directory);
      execFileSync("tar", ["xzf", `${DOWNLOADS}speech.tar.gz`, "-C", directory]);
    }
    const files = readdirSync(directory, { recursive: true }).filter((path) => path.endsWith(".flac")).sort();
    const speakers = [...new Set(files.map((path) => path.split("/")[2]))];
    const chosen = speakers.filter((_, i) => i % 2 === (part === "tuning" ? 0 : 1));
    const pieces = chosen.map((speaker) => {
      const path = `${directory}${files.find((path) => path.split("/")[2] === speaker)}`;
      const bytes = execFileSync("ffmpeg", ["-v", "error", "-i", path, "-t", "12", "-ar", String(RATE), "-ac", "1", "-f", "f32le", "-"], { maxBuffer: 1e8 });
      const piece = new Float32Array(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length));
      const gain = power(-25 - levelOf(piece));
      return piece.map((value) => value * gain);
    });
    const joined = new Float32Array(pieces.reduce((sum, { length }) => sum + length, 0));
    pieces.reduce((at, piece) => (joined.set(piece, at), at + piece.length), 0);
    speeches.set(part, joined);
  }
  const whole = speeches.get(part);
  const result = new Float32Array(Math.round(seconds * RATE));
  for (let i = 0; i < result.length; i++) result[i] = whole[i % whole.length];
  return result;
}

/**
 * How it reaches the microphone. The median tone of the pianos is at about -25 dB, so
 * `noise` of -45 dB is 20 dB below. `off` is the tuning in cents, `measured` what "Hello,
 * piano!" would have said, and `uneven` the spread of the single keys around it.
 */
const CONDITIONS = {
  quiet: { noise: -75 },
  soft: { gain: -25, noise: -80 },
  noisy: { noise: -45 },
  room: { noise: -75, room: true },
  small: { noise: -65, small: true },
  detuned: { noise: -75, off: -35, uneven: 7, measured: -33.5 },
  ticks: { noise: -75, ticks: true },
  talking: { noise: -75, talking: -12 },
  gaps: { noise: -75, gaps: true },
};

const PLAYED = [
  ...Object.keys(CONDITIONS).filter((condition) => condition !== "gaps").map((condition) => ({ kind: "melody", condition, play: melody })),
  { kind: "touching", condition: "quiet", play: touching },
  { kind: "corrected", condition: "quiet", play: corrected },
  ...["quiet", "noisy", "room"].map((condition) => ({ kind: "hands", condition, play: hands })),
];

function render({ piano, play, condition, random }) {
  const { gain = 0, noise, room, small, off = 0, uneven = 0, measured = 0, ticks, talking, gaps } = CONDITIONS[condition];
  const { answers, notes, seconds } = play(piano, random);
  let samples = sounds.silence(seconds, RATE);
  const offs = new Map();
  for (const note of notes) {
    if (!offs.has(note.key)) offs.set(note.key, off + uneven * normal(random));
    piano.play(samples, RATE, { ...note, cents: offs.get(note.key) });
  }
  if (room) samples = sounds.inRoom(samples, RATE, 0.5, 0.7, random);
  // The microphone of a phone hears little of what is low.
  if (small) samples = new HighPass(400, RATE).process(samples);
  const levels = notes.map(({ seconds: at }) => levelOf(samples.subarray(at * RATE, (at + 0.2) * RATE))).sort((a, b) => a - b);
  const level = levels[levels.length >> 1];
  if (talking !== undefined) {
    speech(PIANOS[piano.name].part, seconds).forEach((value, i) => (samples[i] += value * power(level + 25 + talking)));
  }
  const tickTimes = [];
  if (ticks) {
    for (const { seconds: at } of answers) {
      tickTimes.push(at + 0.03 * normal(random));
      sounds.addTick(samples, RATE, tickTimes.at(-1), power(level - 5));
    }
  }
  if (gain !== 0) samples = samples.map((value) => value * power(gain));
  sounds.addNoise(samples, power(noise), random);
  // Every third time, the sound of up to 0.2 s is lost while the tone rings.
  const lost = [];
  if (gaps) {
    for (let i = 0; i < answers.length; i += 3) {
      const from = answers[i].seconds + 0.12 + 0.1 * random();
      lost.push([from, from + 0.05 + 0.15 * random()]);
    }
  }
  return { samples, answers, ticks: tickTimes, level: level + gain, cents: measured, lost };
}

// Nobody plays. `level` is what "Hello, piano!" measured before: a piano of usual loudness.
const HEARD_ONLY = {
  talking: (seconds, _, part) => speech(part, seconds),
  singing(seconds, random) {
    const samples = sounds.silence(seconds, RATE);
    for (let at = 0.8; at < seconds - 1.5; at += 0.5 + 0.8 * random()) {
      const key = pick(random, SCALE.filter((key) => key >= 57 && key <= 76));
      sounds.addVoice(samples, RATE, at, 0.4 + 0.6 * random(), power(-14), key, 0.03 + 0.12 * random());
    }
    return samples;
  },
  "ticks and claps"(seconds, random, part, ticks) {
    const samples = sounds.silence(seconds, RATE);
    for (let at = 0.8, i = 0; at < seconds - 0.5; at += 0.5 + 0.2 * random(), i++) {
      if (i % 2) {
        sounds.addTick(samples, RATE, at, power(-20));
        ticks.push(at);
      }
      if (i % 2 === 0) sounds.addClap(samples, RATE, at, power(-12), random);
    }
    return samples;
  },
  noise: (seconds) => sounds.silence(seconds, RATE),
};

/** All sounds by name; `make` computes one, always the same. */
export function listScenes() {
  const scenes = [];
  let seed = 100;
  for (const [name, { part }] of Object.entries(PIANOS)) {
    let piano;
    for (const { kind, condition, play } of PLAYED) {
      const random = sounds.randomNumbers(++seed);
      scenes.push({
        name: `${kind}-${condition}-${name}`, kind, condition, piano: name, part,
        make: () => render({ piano: (piano ??= new Piano(name)), play, condition, random }),
      });
    }
  }
  for (const part of ["tuning", "held out"]) {
    for (const [condition, make] of Object.entries(HEARD_ONLY)) {
      const random = sounds.randomNumbers(++seed);
      scenes.push({
        name: `alone-${condition}-${part}`.replaceAll(" ", "-"), kind: "alone", condition, piano: "none", part,
        make() {
          const ticks = [];
          const samples = make(condition === "talking" ? 150 : 60, random, part, ticks);
          sounds.addNoise(samples, power(condition === "noise" ? -50 : -75), random);
          return { samples, answers: [], ticks, level: -25, cents: 0, lost: [] };
        },
      });
    }
  }
  for (const [name, { part }] of Object.entries(PIANOS)) {
    const random = sounds.randomNumbers(++seed);
    scenes.push({
      name: `melody-gaps-${name}`, kind: "melody", condition: "gaps", piano: name, part,
      make: () => render({ piano: new Piano(name), play: melody, condition: "gaps", random }),
    });
  }
  return scenes;
}
