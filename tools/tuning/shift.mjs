// From which deviation on the tuning matters to the network, and what the
// correction brings back: a table of docs/TUNING.md.
//
//     node tools/tuning/shift.mjs [--offsets=<cents>,<cents>,...] [<name of a sound, such as scales-loud> ...]
//
// It needs the sounds of tools/network/sounds.py and the tones of
// tools/onsets/fetch.py. Each sound takes some ten minutes.

import { readFileSync } from "node:fs";
import { parseArgs } from "node:util";
import { count, file, listen, load, openNetwork, readWav, shifted } from "./network.mjs";
import { addRecorded, sounds } from "./tones.mjs";

const { ASKED_KEYS, combineKeys, correctionOf, measureKey, samplesNeeded } = await load("src/hearing/tuning.ts");
const { Resampler } = await load("src/hearing/resampler.ts");

const { values, positionals } = parseArgs({ options: { offsets: { type: "string" } }, allowPositionals: true });
const OFFSETS = (values.offsets ?? "-100,-50,-35,-20,-10,0,10,20,35,50,100").split(",").map(Number);
const RATE = 48000;
const downloads = (name) => file(`tools/network/downloads/${name}`);

/** As "Hello, piano!" finds it, on the same piano. */
function measured(cents) {
  const random = sounds.randomNumbers(1);
  const keys = ASKED_KEYS.map((key) => {
    const tone = sounds.silence(1.2, RATE);
    addRecorded(tone, RATE, 0, key, 2, 1, cents);
    sounds.addNoise(tone, 0.0001, random);
    return measureKey(tone.subarray(0, samplesNeeded(RATE)), RATE, key);
  });
  return combineKeys(keys).cents;
}

const network = await openNetwork();
const pieces = JSON.parse(readFileSync(downloads("sounds.json"), "utf8"));
const names = positionals.length > 0 ? positionals : ["scales-loud", "scales-soft", "hands-loud"];
console.log("| Sound | Off by | Found | A semitone too low | Too high | Invented | Measured | Found, corrected | Invented |");
console.log("|---|---|---|---|---|---|---|---|---|");
for (const name of names) {
  const { file: wav, strikes } = pieces.find((piece) => piece.file === `sound-${name}.wav`);
  const piano = readWav(downloads(wav));
  const near = (heard, semitones) => count(strikes.map((strike) => ({ ...strike, key: strike.key + semitones })), heard).found;
  for (const cents of OFFSETS) {
    const { sound, speed } = shifted(piano, cents);
    const heard = await listen(network, sound, speed);
    const { found, invented } = count(strikes, heard);
    const answer = measured(cents);
    const resampler = new Resampler(16000, 16000);
    resampler.setSpeed(correctionOf(answer));
    const corrected = count(strikes, await listen(network, resampler.process(sound), speed * correctionOf(answer)));
    const cells = [found, near(heard, -1), near(heard, 1), invented, answer.toFixed(1), corrected.found, corrected.invented];
    console.log(`| ${name} (${strikes.length}) | ${cents} | ${cells.join(" | ")} |`);
  }
}
