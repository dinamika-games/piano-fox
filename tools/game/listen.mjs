// From the sound to the picture: "Stepping stones" on the built page in Chrome, which hears a WAV file as its microphone,
// with the real network. A real piano (its recorded tones, tools/decision/fetch.mjs) plays the first phrase, once with a
// wrong tone in between. It plays fluently: it never looks at the screen, and goes on also when a tone was not heard.
// So this is the hardest child for the promise that a right tone is never called wrong.
//
// Usage: npm run build && node tools/game/listen.mjs [knight|steinway|yamaha|kawai ...] [--times 1] [--at-once 1]
//          [--busy 0] [--loading 15] [--right] [--picture picture.png]
//   --times     so many trials for each piano, each with other notes; all pianos if none is named
//   --busy      so many other programs compute all the time, to see what lost sound does
//   --loading   in seconds: the piano waits so long, as the file starts to play when the microphone opens
//   --right     without the wrong tone
// NOTE: Look at the load which is told: on a busy computer, the browser loses sound.

import { spawn } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { loadavg, tmpdir } from "node:os";
import { join } from "node:path";
import { parseArgs } from "node:util";
import { Piano, PIANOS } from "../decision/tones.mjs";
import { load } from "../tuning/network.mjs";
import { openPage, wait } from "./browser.mjs";

const number = (value) => ({ type: "string", default: String(value) });
const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: { times: number(1), "at-once": number(1), busy: number(0), loading: number(15), right: { type: "boolean", default: false }, picture: { type: "string" } },
});
const [times, atOnce, busy, loading] = [values.times, values["at-once"], values.busy, values.loading].map(Number);
const { DrawnNotes } = await load("src/judge/drawnnotes.ts");
const { measureKey, median, samplesNeeded } = await load("src/hearing/tuning.ts");
const { PIANO_STORAGE_KEY } = await load("src/hearing/pianostore.ts");
const { randomNumbers } = await load("src/games/seed.ts");
const RATE = 48000;
/** In seconds. */
const APART = 1.6;
/** Before this note of the phrase, the tone above it is played. */
const WRONG_AT = 5;
/** A strike which is told so near to one of the file is this one, in seconds. */
const NEAR = 0.12;

const others = Array.from({ length: busy }, () => spawn(process.execPath, ["-e", "for (;;);"], { stdio: "ignore" }));
const names = positionals.length > 0 ? positionals : Object.keys(PIANOS);
const waiting = names.flatMap((name) => Array.from({ length: times }, (_, i) => ({ name, seed: i + 1 })));
const all = [];
let isGood = true;
try {
  await Promise.all(
    Array.from({ length: atOnce }, async (_, i) => {
      for (let one = waiting.shift(); one !== undefined; one = waiting.shift()) {
        const result = await listen(one, 4393 + i);
        all.push({ ...one, ...result });
      }
    }),
  );
} finally {
  for (const other of others) other.kill();
}
for (const name of names) {
  const own = all.filter((one) => one.name === name);
  const sum = (what) => own.reduce((total, one) => total + one[what], 0);
  console.log(`${name}: ${own.filter(({ end }) => end !== undefined).length} of ${own.length} phrases came to their end; of ${sum("strikes")} right strikes, ${sum("falseWrong")} were called wrong, and ${sum("unheard")} not heard; the wrong tone was told in ${sum("trueWrong")} of ${values.right ? 0 : own.length}`);
}
process.exitCode = isGood ? 0 : 1;

async function listen({ name, seed }, port) {
  const { keys } = new DrawnNotes({ tones: [60, 62, 64, 65, 67], random: randomNumbers(seed) }).state;
  const strikes = keys.flatMap((key, i) => [
    ...(i === WRONG_AT && !values.right ? [{ key: key === 64 ? 65 : key + 2, isWrong: true }] : []),
    { key, isWrong: false },
  ]).map((strike, i) => ({ ...strike, seconds: loading + APART * i }));
  const sound = new Float32Array((loading + APART * strikes.length + 3) * RATE);
  const piano = new Piano(name);
  for (const { key, seconds } of strikes) piano.play(sound, RATE, { seconds, key, layer: Math.min(3, piano.layers), held: 1.2 });
  const folder = mkdtempSync(join(tmpdir(), "piano-fox-sound-"));
  const path = join(folder, "piano.wav");
  const gain = 0.4 / sound.reduce((most, value) => Math.max(most, Math.abs(value)), 0);
  writeFileSync(path, wavOf(sound, gain));

  const page = await openPage({ port, chrome: ["--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream", `--use-file-for-fake-audio-capture=${path}%noloop`] });
  try {
    await page.send("Page.addScriptToEvaluateOnNewDocument", { source: `(${watch})(${JSON.stringify(PIANO_STORAGE_KEY)}, ${JSON.stringify(helloPiano(piano, gain))})` });
    await page.open("computer", { game: "stones", player: "you", microphone: true, seed });
    const opened = performance.now();
    let isTaken = values.picture === undefined;
    while (performance.now() - opened < 1000 * (sound.length / RATE + 4)) {
      await wait(0.1);
      const hows = await page.run(`gameEvents.map(({ how }) => how)`);
      if (!isTaken && hows.includes("mistake")) {
        isTaken = true;
        await wait(0.3);
        writeFileSync(values.picture, await page.picture());
      }
      if (hows.includes("helped") || hows.includes("won")) break;
    }
    const events = await page.run("gameEvents");
    const verdicts = events.filter(({ event }) => event === "verdict").map(({ keys, how, why, heard }) => ({ keys, how, why, heard: heard.map(strikeOf) }));
    const { lost, behind, computeMs, lostAt } = await page.run("({ ...hearing, computeMs: hearing.computeMs.sort((a, b) => a - b)[hearing.computeMs.length >> 1] ?? 0 })");
    const problems = await page.run("problems");
    const message = await page.run(`[...document.querySelectorAll(".game-card, .game-message")].filter((one) => one.checkVisibility()).map(({ textContent }) => textContent).join(" | ")`);
    const end = events.find(({ event }) => event === "over")?.how;

    // The file began at some moment of the clock of the page: the one with which most strikes fit.
    const offsets = verdicts.flatMap(({ heard }) => heard).flatMap(({ key, seconds }) => strikes.filter((strike) => strike.key === key).map((strike) => seconds - strike.seconds));
    const fits = (offset) => offsets.filter((other) => Math.abs(other - offset) < NEAR / 2).length;
    const offset = offsets.reduce((best, one) => (fits(one) > fits(best) ? one : best), offsets[0] ?? 0);
    const began = events.find(({ event }) => event === "begin")?.at ?? Infinity;
    const isLate = began > offset + loading - 0.5;
    const gaps = lostAt.map((at) => at - offset);
    const strikeAt = ({ key, seconds }) => strikes.find((strike) => strike.key === key && Math.abs(strike.seconds + offset - seconds) < NEAR);
    const blamed = verdicts.filter(({ how }) => how === "mistake").map(({ heard }) => heard.map(strikeAt).find((strike) => strike !== undefined));
    const falseWrong = blamed.filter((strike) => strike?.isWrong !== true).length;
    const heard = new Set(verdicts.flatMap(({ how, heard }) => heard.filter(({ certainty }) => certainty >= 0.2).map(strikeAt)));
    const right = strikes.filter(({ isWrong }) => !isWrong);
    const unheard = right.filter((strike) => !heard.has(strike)).length;
    isGood &&= falseWrong === 0 && problems.length === 0 && !isLate;
    const told = verdicts.map(({ keys, how, why, heard }) => `${keys}: ${how}${how === "right" ? "" : `${why === undefined ? "" : ` (${why})`}, heard ${heard.map(({ key, certainty }) => `${key} (${certainty.toFixed(2)})`).join(" ")}`}`);
    console.log(`${falseWrong > 0 || problems.length > 0 ? "BAD " : "ok  "} ${name} ${seed} plays ${strikes.map(({ key }) => key).join(" ")}; load ${loadavg()[0].toFixed(1)}, a step in ${computeMs.toFixed(0)} ms, at most ${behind.toFixed(1)} s behind, ${(1000 * lost).toFixed(0)} ms lost${gaps.length > 0 ? ` (at ${gaps.map((at) => at.toFixed(1)).join(" ")} s of the file)` : ""}; ${told.join("; ")}; the end: ${end}${message === "" ? "" : `; on the screen: ${message}`}`);
    if (isLate) console.log("     The piano began before the game: give it more time with --loading.");
    if (problems.length > 0) console.log(`     ${problems.join("; ")}`);
    return { strikes: right.length, falseWrong, unheard, trueWrong: blamed.some((strike) => strike?.isWrong) ? 1 : 0, end };
  } finally {
    await page.close();
    rmSync(folder, { recursive: true });
  }
}

/** Runs in the page before all else: what "Hello, piano!" would have stored, and how the hearing goes. */
function watch(key, piano) {
  localStorage.setItem(key, JSON.stringify(piano));
  const hearing = (window.hearing = { lost: 0, lostAt: [], behind: 0, computeMs: [] });
  let least = Infinity;
  window.Worker = class extends Worker {
    constructor(...all) {
      super(...all);
      this.addEventListener("message", ({ data }) => {
        if (data.type === "report") {
          if (data.report.lostSeconds > hearing.lost) hearing.lostAt.push(data.report.seconds);
          hearing.lost = data.report.lostSeconds;
        }
        if (data.type !== "heard") return;
        // Against the least delay so far, as the clock of the sound began at another moment.
        const delay = performance.now() / 1000 - data.heard.seconds;
        least = Math.min(least, delay);
        hearing.behind = Math.max(hearing.behind, delay - least);
        hearing.computeMs.push(data.heard.computeMs);
      });
    }
  };
}

/** The five keys, as loud as in the file. */
function helloPiano(piano, gain) {
  const levels = [60, 62, 64, 65, 67].map((key) => {
    const tone = new Float32Array(samplesNeeded(RATE));
    piano.play(tone, RATE, { seconds: 0.005, key, layer: Math.min(3, piano.layers), held: 1.2 });
    return measureKey(tone.map((value) => value * gain), RATE, key).level;
  });
  return { version: 1, cents: 0, certainty: 1, level: median(levels.filter((level) => level !== undefined)), measuredAt: 0 };
}

/** From "64 at 12.34 (0.98)". */
function strikeOf(text) {
  const [key, , seconds, certainty] = text.split(" ");
  return { key: Number(key), seconds: Number(seconds), certainty: Number(certainty.slice(1, -1)) };
}

/** 16 bits, one channel, at a usual loudness. */
function wavOf(samples, gain) {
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
