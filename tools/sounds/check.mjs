// Measures what the piano of the game plays (docs/SOUNDS.md): a real browser computes the sound
// with the code of the game, and we look at pitch, time, loudness, peaks and silence, and let
// our own network listen.
//
//     node tools/sounds/check.mjs [chrome|firefox] [--no-network]
//     node tools/sounds/check.mjs --songs    # only the songs in songs/, slow and fast
//
// NOTE: It does not hear what a loudspeaker makes of it. Only people can.

import { readFileSync } from "node:fs";
import { join } from "node:path";
import { createServer } from "vite";
import { count, file, listen, load, openNetwork } from "../tuning/network.mjs";
import { openBrowser } from "./browser.mjs";
import { loudnessOf, peakOf, RATE, throughPhone } from "./loudness.mjs";

const { measureKey, samplesNeeded, frequencyOfKey } = await load("src/hearing/tuning.ts");
const { Resampler } = await load("src/hearing/resampler.ts");
const { NETWORK_RATE } = await load("src/hearing/soundstream.ts");
const { strikesOf, isSounded, LOWEST_SOUNDED, HIGHEST_SOUNDED } = await load("src/sound/strike.ts");
const { readSong } = await load("src/music/song.ts");
const { EXAMPLES } = await load("src/notes/examples.ts");
const { hear: hearAsGame } = await load("tools/evaluate/hear.ts");
const { askAll } = await load("tools/evaluate/network.ts");
const { judge, resultOf } = await load("tools/decision/judge.ts");
const { namesIn, SONGS } = await load("tools/songs/folder.ts");
const random = (await load("test/sounds.ts")).randomNumbers(1);

const name = process.argv.includes("firefox") ? "firefox" : "chrome";
const KEYS = Array.from({ length: HIGHEST_SOUNDED - LOWEST_SOUNDED + 1 }, (_, i) => LOWEST_SOUNDED + i);

const server = await createServer({ root: file(""), logLevel: "error", server: { port: 0, host: "127.0.0.1" } });
await server.listen();
const browser = await openBrowser(name, `http://127.0.0.1:${server.httpServer.address().port}/notes.html`);

/** One channel at 48 kHz. `stopAt`: then all is stopped, in seconds. */
async function render(strikes, { cents = 0, computed = false, seconds, stopAt } = {}) {
  const length = seconds ?? Math.max(...strikes.map((strike) => strike.seconds + strike.length)) + 1.5;
  const { base64, ...told } = await browser.run(`(async () => {
    const { GamePiano } = await import("/src/sound/piano.ts");
    const { loadPianoSound, computedPiano } = await import("/src/sound/pianofile.ts");
    const context = new OfflineAudioContext(1, ${Math.round(length * RATE)}, ${RATE});
    const sound = ${computed} ? computedPiano(context, "asked for") : await loadPianoSound(context);
    if (!${computed} && sound.problem !== undefined) throw new Error(sound.problem);
    const piano = new GamePiano(context, sound, ${cents});
    const playing = piano.play(${JSON.stringify(strikes)}, ${START});
    let quietAt;
    playing.quiet.then(() => (quietAt = context.currentTime));
    ${stopAt === undefined ? "" : `context.suspend(${stopAt}).then(() => { piano.stop(); context.resume(); });`}
    const bytes = new Uint8Array((await context.startRendering()).getChannelData(0).buffer);
    await new Promise((resolve) => setTimeout(resolve, 20));
    let text = "";
    for (let i = 0; i < bytes.length; i += 32768) text += String.fromCharCode(...bytes.subarray(i, i + 32768));
    return { base64: btoa(text), start: playing.start, silentAt: playing.silentAt, isSounding: piano.isSounding };
  })()`);
  const bytes = Buffer.from(base64, "base64");
  return { ...told, sound: new Float32Array(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length)) };
}
/** When the pieces begin, on the clock of the context. */
const START = 0.25;

/** As in make.mjs: where the level over 1 ms comes within 20 dB of the peak. In seconds. */
function strikeTime(sound) {
  const width = RATE / 1000;
  const levels = [];
  let sum = 0;
  for (let i = 0; i < Math.min(sound.length, RATE); i++) levels.push((sum += sound[i] ** 2 - (i >= width ? sound[i - width] ** 2 : 0)));
  const limit = levels.reduce((a, b) => Math.max(a, b)) / 100;
  return levels.findIndex((level) => level >= limit) / RATE;
}

/**
 * The lowest partial, by another way than measureKey, which already tuned the tones: the
 * frequency at which a piece of one second correlates best with a sine. In cents.
 */
function lowestPartial(sound, key) {
  const piece = sound.subarray(0.05 * RATE, 1.05 * RATE);
  const strength = (cents) => {
    const angle = (2 * Math.PI * frequencyOfKey(key) * 2 ** (cents / 1200)) / RATE;
    let [re, im] = [0, 0];
    piece.forEach((value, i) => {
      const weighted = value * (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / piece.length));
      re += weighted * Math.cos(angle * i);
      im += weighted * Math.sin(angle * i);
    });
    return re * re + im * im;
  };
  let best = 0;
  for (const step of [10, 2, 0.4, 0.1]) {
    const around = Array.from({ length: 13 }, (_, i) => best + (i - 6) * step);
    const strengths = around.map(strength);
    best = around[strengths.indexOf(Math.max(...strengths))];
  }
  return best;
}

const span = (values, digits = 1) => `${Math.min(...values).toFixed(digits)} to ${Math.max(...values).toFixed(digits)}`;
const after = (sound, seconds) => sound.subarray(Math.round(seconds * RATE));

async function keys(cents, computed) {
  const rows = [];
  for (const key of KEYS) {
    const { sound } = await render([{ key, seconds: 0, length: 1.2 }], { cents, computed });
    const tone = after(sound, START);
    const measured = measureKey(tone.subarray(0, samplesNeeded(RATE)), RATE, key);
    rows.push({
      key,
      time: 1000 * (strikeTime(sound) - START),
      fitted: typeof measured === "string" ? NaN : measured.cents - cents,
      lowest: lowestPartial(after(sound, START), key) - cents,
      plain: loudnessOf(tone),
      phone: loudnessOf(after(throughPhone(sound), START)),
      // Other phones, as nobody measured ours.
      ...Object.fromEntries([500, 1000].map((resonance) => [resonance, loudnessOf(after(throughPhone(sound, resonance), START))])),
      peak: peakOf(sound),
    });
  }
  console.log(`\nAll ${KEYS.length} keys, ${computed ? "computed" : "recorded"} tones, ${cents} cents:`);
  console.log(`  pitch, by the fit of all partials: off by ${span(rows.map(({ fitted }) => fitted))} cents`);
  console.log(`  pitch of the lowest partial alone: off by ${span(rows.map(({ lowest }) => lowest))} cents`);
  console.log(`  struck ${span(rows.map(({ time }) => time))} ms after the asked moment`);
  console.log(`  loudness ${span(rows.map(({ plain }) => plain))} LUFS, on a phone ${span(rows.map(({ phone }) => phone))} (with 500 Hz ${span(rows.map((row) => row[500]))}, with 1000 Hz ${span(rows.map((row) => row[1000]))})`);
  console.log(`  peak ${span(rows.map(({ peak }) => peak), 2)}`);
  if (process.argv.includes("--all")) console.table(rows);
}

/** Slow as for the first star, and fast as for the second. */
function songPieces(name) {
  const { phrases } = readSong(name, readFileSync(join(SONGS, name), "utf8"));
  return ["slow", "song"].map((which) => {
    let start = 0;
    const strikes = phrases.flatMap((phrase) => {
      const from = start;
      start += (phrase.length * 60) / phrase.tempo[which];
      return strikesOf(phrase, phrase.tempo[which]).map((strike) => ({ ...strike, seconds: strike.seconds + from }));
    });
    return { title: `${name}, ${Math.round(phrases[0].tempo[which])} a minute`, strikes };
  });
}

/** What our network finds of each piece: as it is, through a phone, and with computed tones. */
async function hear(pieces) {
  const network = process.argv.includes("--no-network") ? undefined : await openNetwork();
  const totals = new Map();
  for (const { title, strikes } of pieces) {
    const { sound, start } = await render(strikes);
    const row = [`peak ${peakOf(sound).toFixed(2)}`];
    const expected = strikes.map(({ key, seconds }) => ({ key, seconds: seconds + start }));
    const { sound: computed } = network === undefined ? {} : await render(strikes, { computed: true });
    for (const [how, heard] of network === undefined ? [] : [["as it is", sound], ["phone, with noise", throughPhone(sound).map((value) => value + 0.002 * (random() - 0.5))], ["computed", computed]]) {
      const resampler = new Resampler(RATE, NETWORK_RATE);
      const { found, invented } = count(expected, await listen(network, resampler.process(heard)));
      row.push(`${how}: ${found} of ${expected.length}, ${invented} invented`);
      const total = totals.get(how) ?? [0, 0, 0];
      totals.set(how, [total[0] + found, total[1] + expected.length, total[2] + invented]);
    }
    console.log(`  ${title}: ${row.join("; ")}`);
  }
  for (const [how, [found, expected, invented]] of totals) console.log(`  All, ${how}: ${found} of ${expected} heard, ${invented} invented`);
}

/**
 * What the game itself would say to each strike, if it asks for just this key: with the onset
 * detector and the decision, for which an expected key needs less certainty than above.
 */
async function judgeSongs(pieces) {
  const network = await openNetwork();
  for (const { title, strikes } of pieces) {
    const { sound, start } = await render(strikes);
    for (const [how, samples] of [["as it is", sound], ["phone, with noise", throughPhone(sound).map((value) => value + 0.002 * (random() - 0.5))]]) {
      const recording = { label: { task: { mode: "piano" } }, sound: () => ({ samples, sampleRate: RATE }) };
      const { told } = await hearAsGame(recording, {}, (steps) => askAll(network, steps));
      const results = strikes.map(({ key, seconds }, i) => {
        const at = seconds + start;
        const next = strikes[i + 1] === undefined ? at + 1 : strikes[i + 1].seconds + start;
        return { key, seconds, result: resultOf(judge(told, [key], at - AROUND, next - AROUND)).result };
      });
      const others = results.filter(({ result }) => result !== "right");
      console.log(`  ${title}, ${how}: ${results.length - others.length} of ${results.length} right${others.map(({ key, seconds, result }) => `; key ${key} at ${seconds.toFixed(2)} s: ${result}`).join("")}`);
    }
  }
}
/** A strike may be heard so much too early, in seconds. */
const AROUND = 0.1;

async function piano() {
  const decoded = await browser.run(`(async () => {
    const context = new OfflineAudioContext(1, 1, 32000);
    const { buffer, problem } = await (await import("/src/sound/pianofile.ts")).loadPianoSound(context);
    return { problem, length: buffer.length, rate: buffer.sampleRate, channels: buffer.numberOfChannels };
  })()`);
  console.log(`${name}: the file gives ${JSON.stringify(decoded)}`);
  // It is kept from now on at 32 kHz, as if it were loaded for another context.

  for (const cents of [0, -35, 60]) await keys(cents, false);
  await keys(0, true);

  console.log("\nChords, held for a second:");
  for (const chord of [[60, 64, 67], [48, 60, 64, 67], [43, 55, 59, 62, 67], [40, 47, 52, 64, 68, 71], [40, 52, 64, 76]]) {
    const { sound } = await render(chord.map((key) => ({ key, seconds: 0, length: 1 })));
    console.log(`  ${chord.join(" ")}: peak ${peakOf(sound).toFixed(2)}, loudness ${loudnessOf(after(sound, START)).toFixed(1)} LUFS`);
  }

  console.log("\nThe end:");
  const held = [{ key: 45, seconds: 0, length: 1 }, { key: 64, seconds: 0, length: 1 }];
  const whole = await render(held);
  const lastSound = (sound) => (sound.findLastIndex((value) => value !== 0) + 1) / RATE;
  const level = (sound, from, to) => 20 * Math.log10(peakOf(sound.subarray(Math.round(from * RATE), Math.round(to * RATE))) + 1e-9);
  console.log(`  let go at ${(START + 1).toFixed(3)} s, silent at ${whole.silentAt.toFixed(3)} s as told, last sample which is not 0 at ${lastSound(whole.sound).toFixed(3)} s`);
  console.log(`  the last 10 ms reach ${level(whole.sound, whole.silentAt - 0.01, whole.silentAt).toFixed(0)} dB of the full scale; told to be over: ${!whole.isSounding}`);
  const stopAt = 0.6;
  // NOTE: Firefox cannot halt an offline context, so there nobody can press "stop".
  const canHalt = await browser.run(`typeof OfflineAudioContext.prototype.suspend === "function"`);
  if (canHalt) {
    const stopped = await render([...held, { key: 60, seconds: 0.7, length: 1 }], { stopAt });
    const steepest = (sound, from, to) => {
      let most = 0;
      for (let i = Math.round(from * RATE); i < to * RATE; i++) most = Math.max(most, Math.abs(sound[i] - sound[i - 1]));
      return most;
    };
    console.log(`  stopped at ${stopAt} s: last sample which is not 0 at ${lastSound(stopped.sound).toFixed(4)} s; told to be over: ${!stopped.isSounding}`);
    console.log(`  largest step between two samples: ${steepest(stopped.sound, 0.5, 0.6).toFixed(4)} in the 0.1 s before, ${steepest(stopped.sound, 0.6, 0.65).toFixed(4)} from then on`);
  }

  console.log("\nThe made-up music, at the tempo of the song:");
  await hear(
    Object.entries(EXAMPLES).flatMap(([title, text]) =>
      readSong(title, text)
        // Some of it goes lower than any song.
        .phrases.flatMap((phrase, i) => (phrase.notes.every(({ key }) => isSounded(key)) ? [{ title: `${title}, ${i + 1}`, strikes: strikesOf(phrase, phrase.tempo.song) }] : [])),
    ),
  );
}

try {
  if (process.argv.includes("--songs")) {
    console.log("The songs, each as a whole:");
    const pieces = namesIn(SONGS).filter((song) => song.endsWith(".abc")).sort().flatMap(songPieces);
    await hear(pieces);
    if (!process.argv.includes("--no-network")) {
      console.log("\nWhat the game says when it asks for each strike of them:");
      await judgeSongs(pieces);
    }
  } else await piano();
} finally {
  await browser.close();
  await server.close();
}
