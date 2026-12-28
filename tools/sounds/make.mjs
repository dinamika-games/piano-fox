// Makes the piano of the game, public/sounds/piano.flac and src/sound/pianotones.ts, from
// recorded tones (CC0):
//
//     node tools/sounds/make.mjs
//
// Needs FFmpeg. It gets about 45 MB into tools/sounds/downloads/, which Git ignores. The tones
// are those of a Steinway B from the Versilian Community Sample Library by Versilian Studios, see
// docs/NOTICES.md; docs/SOUNDS.md tells what is done to them, and why.
//
// NOTE: Each version of the file stays in the storage of Git LFS for good, so commit a new one
// only for a good reason. Then its SHA-256 has to be entered in tools/recordings/rules.mjs, too:
// the check of the recordings lets only this very file through.

import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { file, load } from "../tuning/network.mjs";
import { loudnessOf, lowShelf, peakOf, RATE, throughPhone } from "./loudness.mjs";

const { measureKey, samplesNeeded } = await load("src/hearing/tuning.ts");

const COMMIT = "7f9e4b50cf48d03092cbcb8091c77bc67cd81409";
const SOURCE = `https://raw.githubusercontent.com/sgossner/VCSL/${COMMIT}/Chordophones/Zithers/Grand%20Piano,%20Steinway%20B/NoSus/JHPiano_NoSus_Close_`;
const DOWNLOADS = file("tools/sounds/downloads/");
const MADE = file("public/sounds/piano.flac");
const TABLE = file("src/sound/pianotones.ts");

/** Every fourth key, so none is shifted by more than two semitones, but A5 by three. */
const TONES = [
  { key: 42, note: "F#2", sha256: "cdfbe2db6e68fa942024b8fda35e98b15e93ecec2fccf588179dd08a44594c76" },
  { key: 46, note: "A#2", sha256: "fe69a9ecfb1e6cb25864ba60cc0461cbae781b7453aa775c5d27a29901f9c1be" },
  { key: 50, note: "D3", sha256: "9cf0436bb941433d15bb1686b337af231d8de0b22da5d046942b12614a5498c0" },
  { key: 54, note: "F#3", sha256: "d3ef8589520d933c6a0214456cd3d0b15f1520cfc6656a86d5a0254fa737ba5e" },
  { key: 58, note: "A#3", sha256: "c51e3fa1df64033a475ae3af13c7a0b9538a6201ee7071a81fb75bdbedda0d2c" },
  { key: 62, note: "D4", sha256: "821742374023797282d0ca15dcb525d6c4cbb074dda18494a568e445e373d405" },
  { key: 66, note: "F#4", sha256: "bd6cc480542e394575d34f7fcbbe359ab9b1f02427df77201f6f4759cdcbf569" },
  { key: 70, note: "A#4", sha256: "907e10f0c97058eba735a09759277666b89d8bbc8b19d66c973ee12283d891f7" },
  { key: 74, note: "D5", sha256: "8d94fdbf6a52fd010892b8855aeda8f6a2d605fa2b5d7b933725e768081a2f8f" },
  { key: 78, note: "F#5", sha256: "284811ea2aeea0099ccf0af601d487e1b1a51de8545bf9388594c0579918d676" },
];
/** The middle one of the three layers of loudness. */
const LAYER = "vl3";

/** Of the file. There is little above 12 kHz in the tones, and nothing which is missed. */
const FILE_RATE = 32000;
/** Bits of each sample. FLAC leaves out the other two, which saves a sixth; their noise is 66 dB below a tone. */
const BITS = 14;
/** Kept before the strike, so that nothing of it is cut off, in seconds. */
const LEAD = 0.005;
/** Between two tones. */
const GAP = 0.03;
/** The low strings sound longer. All are fading slowly over the last second. */
const lengthOf = (key) => 5.5 - (key - 42) / 18;
const FADE = 1;

/**
 * How loud: the mean of the loudness as it is and of that through the loudspeaker of a phone, in
 * LUFS. So the strongest tone stays below half of the full scale, and four at once just fit.
 */
const LOUDNESS = -23;
/** How much a phone may take away, in dB, and by how much the low part may be lowered for that. */
const MOST_LOST = 6;
const MOST_LOWERED = 9;
const SHELF = 600;

/** The mean of both channels. */
async function original({ note, sha256 }) {
  mkdirSync(DOWNLOADS, { recursive: true });
  const path = `${DOWNLOADS}${note}.wav`;
  if (!existsSync(path)) {
    const answer = await fetch(`${SOURCE}${encodeURIComponent(note)}_${LAYER}_rr1.wav`);
    if (!answer.ok) throw new Error(`${answer.status} ${answer.url}`);
    writeFileSync(path, Buffer.from(await answer.arrayBuffer()));
  }
  if (createHash("sha256").update(readFileSync(path)).digest("hex") !== sha256) throw new Error(`${path} is not the file which we know.`);
  const rate = Number(execFileSync("ffprobe", ["-v", "error", "-show_entries", "stream=sample_rate", "-of", "csv=p=0", path]));
  const bytes = execFileSync("ffmpeg", ["-v", "error", "-i", path, "-af", "pan=mono|c0=0.5*c0+0.5*c1", "-f", "f32le", "-"], { maxBuffer: 1e9 });
  return { rate, sound: new Float32Array(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length)) };
}

/** Where the level over 1 ms comes within 20 dB of the peak, as in tools/onsets/measure.mjs. */
function strikeOf(sound, rate) {
  const width = Math.round(rate / 1000);
  const levels = [];
  let sum = 0;
  for (let i = 0; i < Math.min(sound.length, rate); i++) {
    sum += sound[i] ** 2 - (i >= width ? sound[i - width] ** 2 : 0);
    levels.push(sum);
  }
  const limit = levels.reduce((a, b) => Math.max(a, b)) / 100;
  return levels.findIndex((level) => level >= limit);
}

/**
 * Every `step`-th sample from `from` on, also between two of them: the sinc function in Hann's
 * window, so that nothing is folded back.
 */
function resample(sound, from, step, length) {
  const cut = Math.min(1, 1 / step) * 0.97;
  const half = 48 / cut;
  return Float32Array.from({ length }, (_, n) => {
    const at = from + n * step;
    let value = 0;
    for (let i = Math.max(0, Math.ceil(at - half)); i <= Math.min(sound.length - 1, at + half); i++) {
      const x = i - at;
      const sinc = x === 0 ? cut : Math.sin(Math.PI * cut * x) / (Math.PI * x);
      value += sound[i] * sinc * (0.5 + 0.5 * Math.cos((Math.PI * x) / half));
    }
    return value;
  });
}

/** NOTE: The strike counts, but not the piece before it. */
const fromStrike = (tone) => tone.subarray(Math.round(LEAD * RATE));

function centsOf(tone, key) {
  const measured = measureKey(fromStrike(tone).subarray(0, samplesNeeded(RATE)), RATE, key);
  if (typeof measured === "string") throw new Error(`The tuning of the key ${key} cannot be measured: ${measured}`);
  return measured.cents;
}

const loudness = (tone) => {
  const plain = loudnessOf(fromStrike(tone));
  const phone = loudnessOf(fromStrike(throughPhone(tone)));
  return { plain, phone, mean: (plain + phone) / 2, lost: plain - phone };
};

/** Tuned, evenly bright and loud, at `RATE`. */
async function make(tone) {
  const { rate, sound } = await original(tone);
  const strike = strikeOf(sound, rate);
  const take = (cents) => {
    const step = (rate / RATE) * 2 ** (-cents / 1200);
    return resample(sound, strike - LEAD * RATE * step, step, Math.round((LEAD + lengthOf(tone.key)) * RATE));
  };
  const cents = centsOf(take(0), tone.key);
  const tuned = take(cents);
  let lowered = 0;
  while (lowered < MOST_LOWERED && loudness(lowShelf(tuned, SHELF, -lowered)).lost > MOST_LOST) lowered += 0.25;
  const even = lowShelf(tuned, SHELF, -lowered);
  const gain = LOUDNESS - loudness(even).mean;
  const made = even.map((value, i) => {
    const start = Math.min(1, i / (0.6 * LEAD * RATE));
    const end = Math.min(1, (even.length - 1 - i) / (FADE * RATE));
    return value * 10 ** (gain / 20) * (0.5 - 0.5 * Math.cos(Math.PI * start)) * (0.5 - 0.5 * Math.cos(Math.PI * end));
  });
  const { plain, phone } = loudness(made);
  console.log(
    `${tone.note.padEnd(4)}${tone.key}: was ${cents.toFixed(1)} cents off, now ${centsOf(made, tone.key).toFixed(2)}; ` +
      `below ${SHELF} Hz ${-lowered} dB; ${plain.toFixed(1)} LUFS, on a phone ${phone.toFixed(1)}; peak ${peakOf(made).toFixed(2)}`,
  );
  return made;
}

const pieces = [];
const table = [];
let frames = Math.round(GAP * FILE_RATE);
for (const tone of TONES) {
  const made = await make(tone);
  const length = Math.floor((made.length / RATE) * FILE_RATE);
  pieces.push({ frames, sound: resample(made, 0, RATE / FILE_RATE, length) });
  table.push({ key: tone.key, start: frames / FILE_RATE, length: length / FILE_RATE });
  frames += length + Math.round(GAP * FILE_RATE);
}
const all = Buffer.alloc(2 * frames);
const unit = 2 ** (16 - BITS);
for (const { frames: from, sound } of pieces) sound.forEach((value, i) => all.writeInt16LE(Math.round((value * 32768) / unit) * unit, 2 * (from + i)));

mkdirSync(file("public/sounds/"), { recursive: true });
mkdirSync(file("src/sound/"), { recursive: true });
// NOTE: "bitexact", so that nothing of this computer gets into the file, and it is the same each time.
const format = ["-f", "s16le", "-ar", String(FILE_RATE), "-ac", "1"];
execFileSync("ffmpeg", ["-v", "error", "-y", ...format, "-i", "-", "-fflags", "+bitexact", "-flags:a", "+bitexact", "-map_metadata", "-1", "-c:a", "flac", "-compression_level", "12", MADE], { input: all });
writeFileSync(
  TABLE,
  `// Written by tools/sounds/make.mjs: where each tone lies in public/sounds/piano.flac.

/** Kept before each strike, in seconds. */
export const LEAD = ${LEAD};

/** All in seconds. Each key is in tune, with A4 at 440 Hz. */
export const TONES = [
${table.map(({ key, start, length }) => `  { key: ${key}, start: ${start}, length: ${length} },`).join("\n")}
] as const;
`,
);
const made = readFileSync(MADE);
console.log(`${MADE}: ${made.length} bytes, ${(frames / FILE_RATE).toFixed(1)} s`);
console.log(`For tools/recordings/rules.mjs: ${createHash("sha256").update(made).digest("hex")}`);
