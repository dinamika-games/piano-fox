// Gets recorded tones of four pianos, all CC0, for measure.mjs:
//
//     node tools/decision/fetch.mjs [--speech]
//
// It writes about 250 MB to tools/decision/downloads/, which Git ignores. They are
// from VSCO 2 Community Edition and the Versilian Community Sample Library, both by
// Versilian Studios. Only the first seconds of each tone are needed.
//
// NOTE: The upright piano of the first library is the Knight of the second one: the same
// recordings, says our measurement of loudness and tuning. So they count as one piano;
// otherwise we would check with the same tones with which we chose the thresholds.
//
// With --speech, it also gets read speech (Panayotov et al., 2015, see
// docs/REFERENCES.md; CC BY 4.0), 126 MB: only to measure, never for the repository.

import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const DOWNLOADS = fileURLToPath(new URL("downloads/", import.meta.url));
const VSCO = "https://raw.githubusercontent.com/sgossner/VSCO-2-CE/52ceb8232052f43e60090dbdccc6eff7d0252ac2/Keys/Upright%20Piano/";
const VCSL = "https://raw.githubusercontent.com/sgossner/VCSL/7f9e4b50cf48d03092cbcb8091c77bc67cd81409/Chordophones/Zithers/";
const SPEECH = "https://www.openslr.org/resources/31/dev-clean-2.tar.gz";
const MOST_BYTES = 1_200_000;

// The names of the notes in the files, and as MIDI numbers. Their octaves are
// counted differently; `lowestC` is the key of C0.
const NAMES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];
const named = (lowestC, notes) =>
  notes.split(" ").map((note) => {
    const [, name, octave] = /^([A-G]#?)(\d)$/.exec(note);
    return { note, key: lowestC + 12 * Number(octave) + NAMES.indexOf(name) };
  });
const files = [];
const YAMAHA = `${VCSL}Upright%20Piano,%20Yamaha/Sustains/Upright1_Sus_`;
for (let number = 10; number <= 32; number += 2) {
  // The softest tones of the Knight are only in the first library, and only for every fourth key.
  files.push({ piano: "knight", key: 21 + 2 * number, layer: 1, url: `${VSCO}Player_dyn1_rr1_${String(number).padStart(3, "0")}.wav` });
}
// From here on, C0 is the key 24.
for (const { note, key } of named(24, "F1 G1 A1 B1 C#2 D#2 F2 G2 A2 B2 C#3 D#3 F3 G3 A3 B3 C#4 D#4 F4 G4 A4 B4")) {
  for (const layer of [2, 3]) {
    files.push({ piano: "knight", key, layer, url: `${VCSL}Upright%20Piano,%20Knight/Sustains/Player_vl${layer - 1}_rr1_${encodeURIComponent(note)}.wav` });
  }
}
for (const { note, key } of named(24, "G1 C2 G2 C3 G3 C4 G4 C5")) {
  for (const layer of [1, 2, 3]) files.push({ piano: "yamaha", key, layer, url: `${YAMAHA}${note}_vl${layer}_rr1.wav` });
}
for (const { note, key } of named(24, "F#1 A1 C2 D2 E2 F#2 G#2 A#2 C3 D3 E3 F#3 G#3 A#3 C4 D4 E4 F#4 G#4 C5")) {
  for (const layer of [1, 2, 3, 4]) {
    files.push({ piano: "kawai", key, layer, url: `${VCSL}Grand%20Piano,%20Kawai/Sustains/GPiano_sus_${encodeURIComponent(note)}_v${layer}_rr1_Player.wav` });
  }
}
// Here, C0 is the key 12.
for (let key = 42; key <= 84; key += 2) {
  const note = `${NAMES[key % 12]}${Math.floor(key / 12) - 1}`;
  for (const layer of [2, 3, 4]) {
    files.push({ piano: "steinway", key, layer: layer - 1, url: `${VCSL}Grand%20Piano,%20Steinway%20B/NoSus/JHPiano_NoSus_Close_${encodeURIComponent(note)}_vl${layer}_rr1.wav` });
  }
}

mkdirSync(DOWNLOADS, { recursive: true });
const waiting = [...files];
await Promise.all(
  Array.from({ length: 6 }, async () => {
    for (let next = waiting.shift(); next; next = waiting.shift()) {
      const path = `${DOWNLOADS}${next.piano}-${next.key}-${next.layer}.wav`;
      if (existsSync(path)) continue;
      const answer = await fetch(next.url, { headers: { Range: `bytes=0-${MOST_BYTES - 1}` } });
      if (!answer.ok) throw new Error(`${answer.status} ${next.url}`);
      writeFileSync(path, Buffer.from(await answer.arrayBuffer()));
    }
  }),
);
console.log(`${files.length} tones: ${DOWNLOADS}`);

if (process.argv.includes("--speech") && !existsSync(`${DOWNLOADS}speech.tar.gz`)) {
  const answer = await fetch(SPEECH);
  if (!answer.ok) throw new Error(`${answer.status} ${SPEECH}`);
  writeFileSync(`${DOWNLOADS}speech.tar.gz`, Buffer.from(await answer.arrayBuffer()));
}
