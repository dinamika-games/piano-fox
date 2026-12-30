// Measures the band beside the child (docs/SOUNDS.md): a real browser computes the concert of each song with the code of the game, planned with
// pictures as in the game, and we look at how loud the band, the tune and the tick are, whether the start is in time, and at a mistake.
//
//     node tools/sounds/band.mjs [3-01 5-10 …] [--port 4392] [--keep DIRECTORY]    # keeps what it computed as WAV files, to listen to
//
// NOTE: The tune is played on the piano of the game, as for whoever plays on the screen. How loud a digital piano is, nobody knows.

import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { parseArgs } from "node:util";
import { createServer } from "vite";
import { file, load } from "../tuning/network.mjs";
import { openBrowser } from "./browser.mjs";
import { loudnessOf, peakOf, RATE, throughPhone } from "./loudness.mjs";

const { namesIn, SONGS } = await load("tools/songs/folder.ts");
const { values, positionals } = parseArgs({ allowPositionals: true, options: { port: { type: "string", default: "4392" }, keep: { type: "string" } } });
const NAMES = namesIn(SONGS).filter((name) => name.endsWith(".abc") && (positionals.length === 0 || positionals.some((one) => name.startsWith(one))));
/** In seconds: when the first beat of the count-in is, and how often there is a picture. */
const BEGIN = 0.5;
const PICTURE = 0.05;

/** `parts`: which of "tune", "band" and "ticks" sound. `mistakeAt`: in beats, then the try ends. One channel at 48 kHz. */
const render = (browser, name, parts, mistakeAt) => browser.run(`(async () => {
  const { GamePiano } = await import("/src/sound/piano.ts");
  const { loadPianoSound } = await import("/src/sound/pianofile.ts");
  const { Accompanist } = await import("/src/sound/accompanist.ts");
  const { tickPlayer } = await import("/src/sound/tickplayer.ts");
  const { rulesOf } = await import("/src/game/rules.ts");
  const { Beat } = await import("/src/judge/beat.ts");
  const { readSong } = await import("/src/music/song.ts");
  const { ALONG } = await import("/src/sound/bandsetting.ts");
  const { default: text } = await import(${JSON.stringify(`/songs/${name}?raw`)});
  const { passage, tempo, along } = rulesOf({ kind: "concert", song: readSong(${JSON.stringify(name)}, text) }).next;
  const parts = ${JSON.stringify(parts)};
  const COUNT_IN = 4;
  const beat = new Beat(${BEGIN} + (COUNT_IN * 60) / tempo, tempo);
  const context = new OfflineAudioContext(1, Math.round((beat.secondsAt(passage.length) + 1.5) * ${RATE}), ${RATE});
  const sound = await loadPianoSound(context);
  if (sound.problem !== undefined) throw new Error(sound.problem);
  const piano = new GamePiano(context, sound);
  if (parts.includes("tune")) {
    const strikes = passage.notes.flatMap(({ notes, start }) => notes.map(({ key, length, loudness }) => ({ key, seconds: beat.secondsAt(start) - beat.start, length: length * beat.length, loudness })));
    piano.play(strikes, beat.start);
  }
  if (parts.includes("ticks")) {
    const tick = tickPlayer(context);
    for (let at = (passage.upbeat % 1) - COUNT_IN; at < passage.length; at++) tick(beat.secondsAt(at), "beat");
  }
  if (parts.includes("band")) {
    const band = new Accompanist((notes, seconds, length) => piano.play(notes.map((note) => ({ key: note.key, seconds: 0, length: note.length * length, loudness: ALONG * (note.loudness ?? 1) })), seconds));
    band.begin(along, passage.notes.length);
    band.hear({ what: "beat", beat, from: -COUNT_IN, countIn: COUNT_IN });
    let stopsAt = ${mistakeAt === undefined ? "undefined" : `beat.secondsAt(${mistakeAt})`};
    for (let at = 0.01; at < context.length / ${RATE} - 0.05; at += ${PICTURE}) context.suspend(at).then(() => {
      if (context.currentTime >= stopsAt) {
        band.hear({ what: "end", ending: {} });
        stopsAt = undefined;
      }
      band.update(context.currentTime);
      context.resume();
    });
  }
  const bytes = new Uint8Array((await context.startRendering()).getChannelData(0).buffer);
  let base64 = "";
  for (let i = 0; i < bytes.length; i += 32766) base64 += btoa(String.fromCharCode(...bytes.subarray(i, i + 32766)));
  return { base64, start: beat.start, beat: beat.length, along: along.map(({ start }) => start), held: passage.notes.map(({ start, length }) => [start, start + length]), length: passage.length };
})()`).then(({ base64, ...told }) => {
  const bytes = Buffer.from(base64, "base64");
  return { ...told, sound: new Float32Array(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length)) };
});

const cut = (sound, from, to) => sound.subarray(Math.round(from * RATE), Math.round(to * RATE));
/** Of all of it, in LUFS: the mean of its blocks, without the silent ones. */
function wholeOf(sound) {
  const blocks = Array.from({ length: Math.floor(sound.length / (0.4 * RATE)) }, (_, i) => loudnessOf(sound.subarray(i * 0.4 * RATE))).filter((one) => one > -70);
  return 10 * Math.log10(blocks.reduce((sum, one) => sum + 10 ** (one / 10), 0) / blocks.length);
}
const levelOf = (sound) => 10 * Math.log10(sound.reduce((sum, value) => sum + value ** 2, 0) / sound.length + 1e-12);
/** How strong the pitch of the tick is, in dB. */
function atTick(sound) {
  let [re, im] = [0, 0];
  sound.forEach((value, i) => {
    const weighted = value * (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / sound.length));
    re += weighted * Math.cos((2 * Math.PI * 960 * i) / RATE);
    im += weighted * Math.sin((2 * Math.PI * 960 * i) / RATE);
  });
  return 10 * Math.log10((re * re + im * im) / sound.length ** 2 + 1e-14);
}
const middle = (all) => all.toSorted((a, b) => a - b)[all.length >> 1];
function wavOf(sound) {
  const wav = Buffer.alloc(44 + 2 * sound.length);
  wav.write("RIFF", 0);
  wav.writeUInt32LE(36 + 2 * sound.length, 4);
  wav.write("WAVEfmt ", 8);
  [[16, 4], [1, 2], [1, 2], [RATE, 4], [2 * RATE, 4], [2, 2], [16, 2]].reduce((at, [value, size]) => wav.writeUIntLE(value, at, size), 16);
  wav.write("data", 36);
  wav.writeUInt32LE(2 * sound.length, 40);
  sound.forEach((value, i) => wav.writeInt16LE(Math.round(32767 * Math.max(-1, Math.min(1, value))), 44 + 2 * i));
  return wav;
}

const server = await createServer({ root: file(""), logLevel: "error", server: { port: Number(values.port), host: "127.0.0.1" } });
let browser;
try {
  await server.listen();
  browser = await openBrowser("chrome", `http://127.0.0.1:${server.httpServer.address().port}/notes.html`);
  for (const name of NAMES) {
    const tune = await render(browser, name, ["tune"]);
    const band = await render(browser, name, ["band"]);
    const ticks = await render(browser, name, ["ticks"]);
    const all = await render(browser, name, ["tune", "band", "ticks"]);
    const { start, beat, length } = band;
    const end = start + length * beat;
    if (values.keep !== undefined) {
      mkdirSync(values.keep, { recursive: true });
      writeFileSync(join(values.keep, `${name}.wav`), wavOf(all.sound));
    }
    // By how much the tune is above the band, over half a beat after each start of the band: where the child strikes, too, and where its tone only fades.
    const starts = [...new Set(band.along)];
    const aboveAt = (at) => levelOf(cut(tune.sound, start + at * beat, start + (at + 0.5) * beat)) - levelOf(cut(band.sound, start + at * beat, start + (at + 0.5) * beat));
    const isHeld = (at) => band.held.some(([from, until]) => from < at - 1e-6 && until >= at + 0.5 - 1e-6);
    const isStruck = (at) => band.held.some(([from]) => Math.abs(from - at) < 1e-6);
    const struck = starts.filter(isStruck).map(aboveAt);
    const held = starts.filter((at) => isHeld(at) && !isStruck(at)).map(aboveAt);
    const phone = [tune, band].map(({ sound }) => wholeOf(throughPhone(cut(sound, start, end))));
    // Where the band is alone, its first sound tells whether it is in time.
    const first = start + starts[0] * beat;
    const begins = band.sound.findIndex((value) => Math.abs(value) > 0.01) / RATE;
    const before = peakOf(cut(band.sound, 0, first - 0.01));
    const tick = starts.map((at) => atTick(cut(ticks.sound, start + at * beat, start + at * beat + 0.04)) - atTick(cut(band.sound, start + at * beat, start + at * beat + 0.04)));
    const stopped = await render(browser, name, ["band"], starts[Math.min(6, starts.length - 1)] + 0.3);
    const stop = start + (starts[Math.min(6, starts.length - 1)] + 0.3) * beat;
    const silent = peakOf(cut(stopped.sound, stop + PICTURE + 0.025, stopped.sound.length / RATE));
    console.log(`${name.slice(0, 24).padEnd(25)} tune ${wholeOf(cut(tune.sound, start, end)).toFixed(1)} LUFS, band ${(wholeOf(cut(band.sound, start, end)) - wholeOf(cut(tune.sound, start, end))).toFixed(1)} (phone ${(phone[1] - phone[0]).toFixed(1)}); tune above it ${middle(struck).toFixed(1)}, least ${Math.min(...struck).toFixed(1)} dB at a strike${held.length === 0 ? "" : `, ${middle(held).toFixed(1)} and ${Math.min(...held).toFixed(1)} while it fades`}; tick above it ${middle(tick).toFixed(0)}, least ${Math.min(...tick).toFixed(0)} dB; peak ${peakOf(all.sound).toFixed(2)}, over 0.8: ${all.sound.reduce((count, value) => count + (Math.abs(value) > 0.8 ? 1 : 0), 0)}; starts ${(1000 * (begins - first)).toFixed(1)} ms after its beat, before it ${before.toFixed(4)}; after a mistake ${silent.toFixed(4)}`);
  }
} finally {
  await browser?.close();
  await server.close();
}
