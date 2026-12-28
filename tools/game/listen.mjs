// From the sound to the picture: "Stepping stones" on the built page in Chrome, which hears a WAV file as its microphone,
// with the real network. A real piano (its recorded tones, tools/decision/fetch.mjs) plays the first phrase, once with a
// wrong tone in between.
//
// Usage: npm run build && node tools/game/listen.mjs [knight|steinway|yamaha|kawai] [picture.png]
// NOTE: The file starts to play when the microphone opens, so the piano waits until the network is loaded. If other programs
// keep the computer busy, the browser loses sound and tones are not heard: look at the load which is told.

import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { loadavg, tmpdir } from "node:os";
import { join } from "node:path";
import { Piano } from "../decision/tones.mjs";
import { load } from "../tuning/network.mjs";
import { openPage, wait } from "./browser.mjs";

const [name = "knight", picture] = process.argv.slice(2);
const { DrawnNotes } = await load("src/judge/drawnnotes.ts");
const { randomNumbers } = await load("src/games/seed.ts");
const SEED = 1;
const RATE = 48000;
/** In seconds. */
const LOADING = 20;
const APART = 1.6;
/** Before this note of the phrase, the tone above it is played. */
const WRONG_AT = 5;

const { keys } = new DrawnNotes({ tones: [60, 62, 64, 65, 67], random: randomNumbers(SEED) }).state;
const played = keys.flatMap((key, i) => (i === WRONG_AT ? [key === 64 ? 65 : key + 2, key] : [key]));
const sound = new Float32Array((LOADING + APART * played.length + 3) * RATE);
const piano = new Piano(name);
played.forEach((key, i) => piano.play(sound, RATE, { seconds: LOADING + APART * i, key, layer: Math.min(3, piano.layers), held: 1.2 }));
const folder = mkdtempSync(join(tmpdir(), "piano-fox-sound-"));
const path = join(folder, "piano.wav");
writeFileSync(path, wavOf(sound));

const page = await openPage({ port: 4393, chrome: ["--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream", `--use-file-for-fake-audio-capture=${path}%noloop`] });
try {
  await page.open("computer", { game: "stones", player: "you", microphone: true, seed: SEED });
  const opened = performance.now();
  let isTaken = picture === undefined;
  while (performance.now() - opened < 1000 * (sound.length / RATE + 8)) {
    await wait(0.1);
    const hows = await page.run(`gameEvents.map(({ how }) => how)`);
    if (!isTaken && hows.includes("mistake")) {
      isTaken = true;
      await wait(0.3);
      writeFileSync(picture, await page.picture());
    }
    if (hows.includes("helped") || hows.includes("won")) break;
  }
  const events = await page.run("gameEvents");
  const verdicts = events.filter(({ event }) => event === "verdict").map(({ keys, how, heard }) => `${keys}: ${how}${how === "right" ? "" : `, heard ${heard.join(" ")}`}`);
  const end = events.find(({ event }) => event === "over")?.how;
  const wrong = verdicts.filter((one) => one.includes(": mistake")).length;
  const isGood = end === "helped" && wrong === 1;
  console.log(`${name} plays ${played.join(" ")}; the load is ${loadavg()[0].toFixed(1)}`);
  console.log(`${isGood ? "ok  " : "BAD "} the game heard ${verdicts.join("; ")}; the end: ${end}`);
  const problems = await page.run("problems");
  if (problems.length > 0) console.log(`BAD  ${problems.join("; ")}`);
  process.exitCode = isGood && problems.length === 0 ? 0 : 1;
} finally {
  await page.close();
  rmSync(folder, { recursive: true });
}

/** 16 bits, one channel, at a usual loudness. */
function wavOf(samples) {
  const gain = 0.4 / samples.reduce((most, value) => Math.max(most, Math.abs(value)), 0);
  const bytes = Buffer.alloc(44 + 2 * samples.length);
  bytes.write("RIFF", 0);
  bytes.writeUInt32LE(36 + 2 * samples.length, 4);
  bytes.write("WAVEfmt ", 8);
  [[16, 4], [1, 2], [1, 2], [RATE, 4], [2 * RATE, 4], [2, 2], [16, 2]].reduce((at, [value, size]) => bytes.writeUIntLE(value, at, size), 16);
  bytes.write("data", 36);
  bytes.writeUInt32LE(2 * samples.length, 40);
  samples.forEach((value, i) => bytes.writeInt16LE(Math.round(32767 * gain * value), 44 + 2 * i));
  return bytes;
}
