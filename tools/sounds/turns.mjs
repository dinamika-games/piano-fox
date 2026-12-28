// How long may the microphone not count after the game itself sounded? For docs/BEAT.md. The piano of
// the game plays a tone, as from a loudspeaker in a room, and we see what the recognition still finds after
// the key was let go, and from when on it hears a child who answers at once. The same for spoken numbers and for knocking.
//
//     node tools/decision/fetch.mjs && python3 tools/claps/fetch.py    # once
//     node tools/sounds/turns.mjs [--others | index count]     # of `count` parts, only that one

import { createServer } from "vite";
import { file, load, openNetwork } from "../tuning/network.mjs";
import { Piano } from "../decision/tones.mjs";
import { openBrowser } from "./browser.mjs";
import { hear, levelOf, mix, power, RATE } from "./listening.mjs";
import { throughPhone } from "./loudness.mjs";

const sounds = await load("test/sounds.ts");
const { judge, resultOf } = await load("tools/decision/judge.ts");
const { ClapListener } = await load("src/hearing/clapfeatures.ts");
const { ClapFinder } = await load("src/hearing/clapfinder.ts");
const { OnsetDetector } = await load("src/hearing/onsets.ts");
const { Resampler } = await load("src/hearing/resampler.ts");

const KEYS = Array.from({ length: 20 }, (_, i) => 43 + 2 * i);
/** After the key was let go, the child strikes so many seconds later; `undefined`: never. */
const GAPS = [undefined, 0.02, 0.1, 0.2, 0.4];
const EACH = 2.6;
const LENGTH = 0.7;
const late = (all) => ({ count: all.length, latest: all.length === 0 ? undefined : Number(Math.max(...all).toFixed(3)) });

async function piano() {
  const server = await createServer({ root: file(""), logLevel: "error", server: { port: 0, host: "127.0.0.1" } });
  await server.listen();
  const browser = await openBrowser("chrome", `http://127.0.0.1:${server.httpServer.address().port}/notes.html`);
  const strikes = KEYS.map((key, i) => ({ key, seconds: i * EACH, length: LENGTH }));
  let game;
  try {
    const base64 = await browser.run(`(async () => {
      const { GamePiano } = await import("/src/sound/piano.ts");
      const { loadPianoSound } = await import("/src/sound/pianofile.ts");
      const context = new OfflineAudioContext(1, ${Math.round((KEYS.length * EACH + 1) * RATE)}, ${RATE});
      new GamePiano(context, await loadPianoSound(context)).play(${JSON.stringify(strikes)}, 0.5);
      const bytes = new Uint8Array((await context.startRendering()).getChannelData(0).buffer);
      let text = "";
      for (let i = 0; i < bytes.length; i += 32768) text += String.fromCharCode(...bytes.subarray(i, i + 32768));
      return btoa(text);
    })()`);
    const bytes = Buffer.from(base64, "base64");
    game = new Float32Array(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length));
  } finally {
    await browser.close();
    await server.close();
  }
  const network = await openNetwork();
  const child = new Piano("knight");
  const [index, count] = process.argv.length > 3 ? process.argv.slice(2).map(Number) : [0, 1];
  for (const [r, [room, loudspeaker]] of [[0.3, throughPhone(game)], [0.8, game]].entries()) {
    for (const [g, gap] of GAPS.entries()) {
      if ((r * GAPS.length + g) % count !== index) continue;
      const random = sounds.randomNumbers(3);
      let samples = loudspeaker.slice();
      const answers = strikes.map(({ key, seconds }, i) => ({ key: key + [2, 0, -1, -4][i % 4], seconds: 0.5 + seconds + LENGTH + (gap ?? 0) }));
      if (gap !== undefined) for (const { key, seconds } of answers) child.play(samples, RATE, { key, seconds, layer: 2, held: 0.6 });
      samples = sounds.inRoom(samples, RATE, room, 0.7, random);
      sounds.addNoise(samples, power(-65), random);
      const { told } = await hear(network, samples, levelOf(samples) + 3);
      if (gap === undefined) {
        // From the strike itself on: everything but the strike is false.
        const after = (seconds) => Math.min(...strikes.map((strike) => seconds - 0.5 - strike.seconds).filter((one) => one > 0.06));
        const all = (pick) => told.flatMap((one) => pick(one) ?? []).map(after).filter((one) => one < EACH - 0.1);
        console.log(JSON.stringify({ room, letGo: LENGTH, strikes: late(all(({ played }) => played?.seconds)), sure: late(all(({ played }) => (played?.certainty >= 0.2 ? played.seconds : undefined))), unclear: late(all(({ unclear }) => unclear)) }));
        continue;
      }
      const results = { right: 0, wrong: 0, "not sure": 0 };
      for (const { key, seconds } of answers) results[resultOf(judge(told, [key], seconds - 0.05, seconds + 0.6)).result]++;
      console.log(JSON.stringify({ room, gap, results }));
    }
  }
}

/** Spoken numbers, and knocking: what of them comes after their end? */
async function others() {
  const { recordings } = await import("../claps/sounds.mjs");
  const all = recordings("study");
  const network = await openNetwork();
  for (const kind of ["numbers", "knock"]) {
    const list = all.filter((one) => one.kind === kind);
    if (list.length === 0) throw new Error(`No ${kind}: ${[...new Set(all.map((one) => one.kind))]}`);
    const chosen = kind === "numbers" ? list.filter((_, i) => i % 13 === 0) : list;
    for (const room of [0.3, 0.8]) {
      const random = sounds.randomNumbers(4);
      const pieces = chosen.map(({ load }) => {
        const { samples, rate } = load();
        const heard = rate === RATE ? samples : new Resampler(rate, RATE).process(samples);
        const peak = heard.reduce((most, value) => Math.max(most, Math.abs(value)), 1e-9);
        const end = heard.findLastIndex((value) => Math.abs(value) > 0.03 * peak);
        // Of long clips only the last second and a half.
        return heard.subarray(Math.max(0, end - 1.5 * RATE), end).map((value) => (value * 0.3) / peak);
      });
      let samples = sounds.silence(1 + pieces.length * EACH, RATE);
      const ends = pieces.map((piece, i) => {
        mix(samples, piece, 0.5 + i * EACH, 1);
        return 0.5 + i * EACH + piece.length / RATE;
      });
      samples = sounds.inRoom(samples, RATE, room, 0.7, random);
      sounds.addNoise(samples, power(-65), random);
      const claps = [];
      const finder = new ClapFinder((sound) => sound.what === "clap" && claps.push(sound.seconds));
      const detector = new OnsetDetector(RATE, (onset) => onset.range === "claps" && listener.addOnset(onset));
      const listener = new ClapListener(RATE, detector.sound, (features, onset) => finder.add(features, onset));
      for (let at = 0; at < samples.length; at += 512) {
        detector.add(samples.subarray(at, at + 512), at);
        listener.update();
      }
      const after = (seconds) => ends.map((end) => seconds - end).filter((one) => one > 0 && one < EACH - 1.6);
      const { told } = await hear(network, samples, -25);
      const lateOf = (all) => late(all.flatMap(after));
      console.log(JSON.stringify({ kind, room, pieces: pieces.length, claps: claps.length, lateClaps: lateOf(claps), lateStrikes: lateOf(told.flatMap(({ played }) => (played === undefined ? [] : [played.seconds]))), lateUnclear: lateOf(told.flatMap(({ unclear }) => unclear ?? [])) }));
    }
  }
}

if (process.argv.includes("--others")) await others();
else await piano();
