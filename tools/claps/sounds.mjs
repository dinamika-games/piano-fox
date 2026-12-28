// The recordings of fetch.py, each with what it is, who made it, and whether it is held out.

import { readdirSync, readFileSync } from "node:fs";
import { file, load } from "../tuning/network.mjs";
import { Piano, PIANOS } from "../decision/tones.mjs";

const sounds = await load("test/sounds.ts");
const DOWNLOADS = file("tools/claps/downloads/");
// People from this number on are held out.
const HELD_CLAPPER = 12;
const HELD_SPEAKER = 31;
// listen.mjs takes no more; in seconds.
const LONGEST_NOISE = 5;

export function readWav(path) {
  const bytes = readFileSync(path);
  let rate, channels;
  for (let at = 12; ; ) {
    const name = bytes.toString("latin1", at, at + 4);
    const size = bytes.readUInt32LE(at + 4);
    if (name === "fmt ") {
      if (bytes.readUInt16LE(at + 22) !== 16) throw new Error(`Not 16 bits: ${path}`);
      channels = bytes.readUInt16LE(at + 10);
      rate = bytes.readUInt32LE(at + 12);
    } else if (name === "data") {
      // The file may be cut off.
      const there = Math.min(size, bytes.length - at - 8);
      const samples = new Float32Array(Math.floor(there / 2 / channels));
      for (let i = 0; i < samples.length; i++) {
        for (let c = 0; c < channels; c++) samples[i] += bytes.readInt16LE(at + 8 + 2 * (i * channels + c)) / 32768 / channels;
      }
      return { samples, rate };
    }
    at += 8 + size + (size % 2);
  }
}

/**
 * All of a part, "study" or "held". `source` is the person, piano or uploader. `load` gives
 * the samples and their rate.
 */
export function recordings(part) {
  const list = [];
  const add = (kind, itsPart, source, id, load) => {
    if (itsPart === part) list.push({ kind, source, id, load });
  };
  const wav = (path) => () => readWav(DOWNLOADS + path);

  for (const name of readdirSync(`${DOWNLOADS}handclaps`).sort()) {
    const person = name.slice(0, 2);
    add("clap, no room", person < HELD_CLAPPER ? "study" : "held", `person ${person}`, name, wav(`handclaps/${name}`));
  }
  for (const line of readFileSync(file("tools/claps/sounds.tsv"), "utf8").trim().split("\n").slice(1)) {
    const [kind, itsPart, , id, , uploader] = line.split("\t");
    add(kind, itsPart, `uploader ${uploader}`, id, wav(`fsd50k/${id}.wav`));
  }
  for (const name of readdirSync(`${DOWNLOADS}numbers`).sort()) {
    const speaker = Number(name.slice(2, 4));
    add("numbers", speaker < HELD_SPEAKER ? "study" : "held", `speaker ${speaker}`, name, wav(`numbers/${name}`));
  }
  for (const name of readdirSync(`${DOWNLOADS}speech`).sort()) {
    const [language, , itsPart] = name.split(/[_-]/);
    add(`speech, ${language}`, itsPart === "dev" ? "study" : "held", name, name, wav(`speech/${name}`));
  }
  for (const [name, { part: itsPart }] of Object.entries(PIANOS)) {
    const piano = new Piano(name);
    // NOTE: Not each key was recorded at each loudness.
    for (const path of piano.files) {
      const [key, layer] = path.split("-").slice(1).map((part) => Number.parseInt(part));
      add("piano", itsPart === "tuning" ? "study" : "held", `${name} ${key}`, path, () => piano.recording(key, layer));
    }
  }
  // Computed, as nobody recorded them: the tick of the game (section 8 of DESIGN.md), at about
  // 1 kHz, and noise which goes on.
  const RATE = 16000;
  for (let n = 0; n < 20; n++) {
    add("tick", "study", "computed", `tick ${n}`, () => {
      const samples = sounds.silence(0.5, RATE);
      const fade = (seconds) => Math.min(1, Math.max(0, seconds));
      const wave = (t) => Math.sin(2 * Math.PI * (960 + 20 * n) * t) * fade(t / 0.005) * fade((0.04 - t) / 0.02);
      sounds.add(samples, RATE, 0.1 + n / 7000, 0.04, wave);
      return { samples, rate: RATE };
    });
  }
  for (let n = 0; n < 6; n++) {
    add("even noise", "study", "computed", `noise ${n}`, () => {
      const samples = sounds.silence(LONGEST_NOISE, RATE);
      sounds.addNoise(samples, 0.1, sounds.randomNumbers(n));
      // Every second one is duller, as the noise of a fan.
      if (n % 2 === 1) for (let i = 1; i < samples.length; i++) samples[i] += 0.95 * samples[i - 1];
      return { samples, rate: RATE };
    });
  }
  return list;
}
