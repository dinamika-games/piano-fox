// Whether the network hears more when soft sound is amplified before it, and
// what it then invents: the last tables of docs/TUNING.md.
//
//     node tools/tuning/gain.mjs [<part of a name>]
//
// It needs the sounds of tools/network/sounds.py.

import { readFileSync } from "node:fs";
import { count, file, listen, load, openNetwork, readWav } from "./network.mjs";

const sounds = await load("test/sounds.ts");
const RATE = 16000;
const STEP = 512;
const downloads = (name) => file(`tools/network/downloads/${name}`);
const pieces = JSON.parse(readFileSync(downloads("sounds.json"), "utf8"));
const power = (decibels) => 10 ** (decibels / 20);
const only = process.argv[2] ?? "";

/** The median level of the tones, over 0.2 s from each strike on, as `measureKey` takes it. */
function levelOf(sound, strikes) {
  const levels = strikes.map(({ seconds }) => {
    const part = sound.subarray(seconds * RATE, (seconds + 0.2) * RATE);
    return 10 * Math.log10(part.reduce((sum, value) => sum + value * value, 0) / part.length);
  });
  return levels.sort((a, b) => a - b)[levels.length >> 1];
}

// The gain follows the loudest moment of late, which fades by 1 dB each second,
// so in silence it slowly rises to the most.
function adapting(sound, target, most) {
  const result = new Float32Array(sound.length);
  let loudest = -Infinity;
  let before = 1;
  for (let at = 0; at < sound.length; at += STEP) {
    const part = sound.subarray(at, at + STEP);
    const level = 10 * Math.log10(part.reduce((sum, value) => sum + value * value, 1e-12) / part.length);
    loudest = Math.max(level, loudest - STEP / RATE);
    const gain = power(Math.min(most, Math.max(0, target - loudest)));
    part.forEach((value, i) => (result[at + i] = value * (before + ((gain - before) * (i + 1)) / part.length)));
    before = gain;
  }
  return result;
}

const network = await openNetwork();
async function row(name, sound, strikes, gain) {
  const changed = typeof gain === "number" ? sound.map((value) => value * power(gain)) : adapting(sound, gain.target, gain.most);
  const { found, invented } = count(strikes, await listen(network, changed));
  const label = typeof gain === "number" ? `${gain.toFixed(0)} dB` : `adapting, at most ${gain.most} dB`;
  console.log(`| ${name} | ${label} | ${strikes.length} | ${found} | ${invented} |`);
}
const noisy = (sound, decibels) => {
  const random = sounds.randomNumbers(5);
  const result = sound.slice();
  sounds.addNoise(result, power(decibels), random);
  return result;
};

console.log("| Sound | Gain | Strikes | Found | Invented |");
console.log("|---|---|---|---|---|");
// The loudness at which the network heard most, by the first rows.
const TARGET = -35;
for (const [kind, levels, noises] of [
  ["scales", [-50, -60], [40, 20]],
  ["hands", [-55], [30]],
]) {
  const piece = pieces.find(({ file }) => file === `sound-${kind}-loud.wav`);
  const loud = readWav(downloads(piece.file));
  const middle = levelOf(loud, piece.strikes);
  for (const level of [-60, -50, -40, -35, -30, -25, -20, -15, -10]) {
    const name = `${kind}, tones at ${level} dB, no noise`;
    if (kind === "scales" && name.includes(only)) await row(name, loud, piece.strikes, level - middle);
  }
  for (const level of levels) {
    for (const below of noises) {
      const name = `${kind}, tones at ${level} dB, noise ${below} dB below`;
      if (!name.includes(only)) continue;
      const sound = noisy(loud.map((value) => value * power(level - middle)), level - below);
      for (const gain of [0, TARGET - level]) await row(name, sound, piece.strikes, gain);
      await row(name, sound, piece.strikes, { target: TARGET + 5, most: 40 });
    }
  }
}

const silence = sounds.silence(30, RATE);
const talking = silence.slice();
const random = sounds.randomNumbers(3);
for (let i = 0; i < 25; i++) sounds.addVoice(talking, RATE, 1 + 1.15 * i, 0.3 + 0.7 * random(), 1, 50 + 20 * random(), 0.03 + 0.1 * random());
const ticking = silence.slice();
for (let i = 0; i < 40; i++) {
  if (i % 2) sounds.addTick(ticking, RATE, 1 + 0.7 * i, 1);
  else sounds.addClap(ticking, RATE, 1 + 0.7 * i, 1, random);
}
for (const [name, sound] of [["Noise alone, at", undefined], ["Singing, peaks at", talking], ["Ticks and claps, peaks at", ticking]]) {
  for (const level of [-70, -40]) {
    const label = `${name} ${level} dB`;
    if (!label.includes(only)) continue;
    const played = sound === undefined ? noisy(silence, level) : noisy(sound.map((value) => value * power(level)), -90);
    for (const gain of [0, 20, 35]) await row(label, played, [], gain);
    await row(label, played, [], { target: TARGET + 5, most: 40 });
  }
}
