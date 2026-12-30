// What does the hearing of the game make of its own voice, and does it still hear a child who plays or claps while the voice speaks?
// For docs/VOICE.md. The real files, a computed room, and the real network, without a browser.
//
//     node tools/decision/fetch.mjs && python3 tools/claps/fetch.py    # once
//     node tools/voice/listen.mjs alone | child | claps [language] [index count]   # English, if none is named; of `count` parts, only that one

import { execFileSync } from "node:child_process";
import { file, load, openNetwork } from "../tuning/network.mjs";
import { Piano } from "../decision/tones.mjs";
import { hear, levelOf, mix, power, RATE } from "../sounds/listening.mjs";
import { throughPhone } from "../sounds/loudness.mjs";

const sounds = await load("test/sounds.ts");
const { ClapListener } = await load("src/hearing/clapfeatures.ts");
const { ClapFinder } = await load("src/hearing/clapfinder.ts");
const { OnsetDetector } = await load("src/hearing/onsets.ts");

const [what = "alone", language = "en", index = "0", count = "1"] = process.argv.slice(2);
const { says } = (await load(`src/texts/${language}.ts`)).default;
const GAP = 0.6;
/** Loudest sample of a tone of the child, at the microphone, where the voice has up to 0.8 before the room. */
const NOISE = -65;

export const voiceOf = (name) => {
  const bytes = execFileSync("ffmpeg", ["-loglevel", "error", "-i", file(`public/voice/${language}/${name}.mp3`), "-f", "f32le", "-ar", String(RATE), "-ac", "1", "-"], { maxBuffer: 1e8 });
  return new Float32Array(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length));
};
const all = Object.keys(says).map((name) => ({ name, sound: voiceOf(name) })).filter((_, i) => i % Number(count) === Number(index));

/** One after the other; `starts` in seconds. */
function inARow() {
  const samples = sounds.silence(1 + all.reduce((sum, { sound }) => sum + sound.length / RATE + GAP, 0), RATE);
  let at = 0.5;
  const spans = all.map(({ name, sound }) => {
    mix(samples, sound, at, 1);
    const span = { name, from: at, until: at + sound.length / RATE };
    at = span.until + GAP;
    return span;
  });
  return { samples, spans };
}
const inside = (spans, seconds, after = 0.1) => spans.find(({ from, until }) => seconds >= from - 0.03 && seconds <= until + after);

function clapsIn(samples) {
  const claps = [];
  const finder = new ClapFinder((sound) => claps.push(sound));
  const detector = new OnsetDetector(RATE, (onset) => onset.range === "claps" && listener.addOnset(onset));
  const listener = new ClapListener(RATE, detector.sound, (features, onset) => finder.add(features, onset));
  for (let at = 0; at < samples.length; at += 512) {
    detector.add(samples.subarray(at, at + 512), at);
    listener.update();
  }
  return claps;
}
const steps = [0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9];
const above = (values) => Object.fromEntries(steps.map((step) => [step, values.filter((value) => value >= step).length]));
/** `loudness`: of the voice at the microphone, in dB beside the file. */
function scene(voice, { room, phone, loudness }, random) {
  let samples = phone ? throughPhone(voice) : voice.slice();
  samples = samples.map((value) => value * power(loudness));
  return sounds.inRoom(samples, RATE, room, 0.7, random);
}
const SCENES = [
  { room: 0.3, phone: false, loudness: -6 },
  { room: 0.3, phone: true, loudness: -6 },
  { room: 0.8, phone: false, loudness: -20 },
];

if (what === "alone") {
  const network = await openNetwork();
  const { samples: voice, spans } = inARow();
  const minutes = spans.reduce((sum, { from, until }) => sum + until - from, 0) / 60;
  for (const one of SCENES) {
    const samples = scene(voice, one, sounds.randomNumbers(5));
    sounds.addNoise(samples, power(NOISE), sounds.randomNumbers(6));
    // As if the piano were as loud as this at the microphone, so the network gets it amplified accordingly.
    for (const piano of [-18, -35]) {
      const { told, onsets } = await hear(network, samples, piano);
      const played = told.flatMap(({ played }) => played ?? []);
      const late = played.filter(({ seconds }) => !inside(spans, seconds));
      const five = played.filter(({ what }) => what >= 60 && what <= 67);
      const loudest = five.sort((a, b) => b.certainty - a.certainty).slice(0, 4).map(({ what, seconds, certainty }) => `${what} ${certainty.toFixed(2)} in ${inside(spans, seconds)?.name}`);
      console.log(JSON.stringify({ ...one, piano, minutes: Number(minutes.toFixed(1)), onsets: onsets.filter(({ range }) => range === "keys").length, strikes: above(played.map(({ certainty }) => certainty)), fiveKeys: above(five.map(({ certainty }) => certainty)), later: above(late.map(({ certainty }) => certainty)), loudest }));
    }
    const claps = clapsIn(samples);
    console.log(JSON.stringify({ ...one, claps: above(claps.map(({ certainty }) => certainty)), later: claps.filter(({ seconds, certainty }) => certainty >= 0.5 && !inside(spans, seconds)).length }));
  }
}

if (what === "child") {
  const network = await openNetwork();
  for (const name of ["knight", "yamaha"]) {
    const piano = new Piano(name);
    for (const one of SCENES) for (const louder of [0, -10]) {
      const { samples: voice, spans } = inARow();
      const samples = scene(voice, one, sounds.randomNumbers(5));
      // In the midst of each sentence a tone; its loudest sample beside that of the voice.
      const own = sounds.silence(samples.length / RATE, RATE);
      const strikes = spans.map(({ from, until }, i) => ({ key: [60, 62, 64, 65, 67][i % 5], seconds: from + (until - from) * [0.3, 0.5, 0.7][i % 3] }));
      for (const { key, seconds } of strikes) piano.play(own, RATE, { key, seconds, layer: 2, held: 0.6 });
      const loudest = (sound) => sound.reduce((most, value) => Math.max(most, Math.abs(value)), 0);
      const gain = (loudest(samples) / loudest(own)) * power(louder);
      const heard = own.map((value) => value * gain);
      const level = levelOf(heard) + 3;
      const both = heard.map((value, i) => value + samples[i]);
      sounds.addNoise(both, power(NOISE), sounds.randomNumbers(6));
      const { told } = await hear(network, both, level);
      const played = told.flatMap(({ played }) => played ?? []);
      const near = (seconds) => played.filter((other) => Math.abs(other.seconds - seconds) < 0.08);
      const right = strikes.map(({ key, seconds }) => Math.max(0, ...near(seconds).filter(({ what }) => what === key).map(({ certainty }) => certainty)));
      const others = played.filter(({ what, seconds }) => !strikes.some((strike) => strike.key === what && Math.abs(strike.seconds - seconds) < 0.08));
      console.log(JSON.stringify({ piano: name, ...one, louder, strikes: strikes.length, right: above(right), others: above(others.map(({ certainty }) => certainty)) }));
    }
  }
}

if (what === "claps") {
  const { recordings } = await import("../claps/sounds.mjs");
  const claps = recordings("study").filter(({ kind }) => kind === "clap, no room");
  for (const one of SCENES) for (const louder of [6, 0, -10]) {
    const { samples: voice, spans } = inARow();
    const samples = scene(voice, one, sounds.randomNumbers(5));
    const loudest = samples.reduce((most, value) => Math.max(most, Math.abs(value)), 0);
    const strikes = spans.map(({ from, until }, i) => from + (until - from) * [0.3, 0.5, 0.7][i % 3]);
    strikes.forEach((seconds, i) => {
      const { samples: clap, rate } = claps[(i * 7) % claps.length].load();
      const sound = Float32Array.from({ length: Math.floor((clap.length * RATE) / rate) }, (_, at) => clap[Math.min(clap.length - 1, Math.floor((at * rate) / RATE))]);
      const peak = sound.reduce((most, value) => Math.max(most, Math.abs(value)), 0);
      mix(samples, sound, seconds, (loudest / peak) * power(louder));
    });
    sounds.addNoise(samples, power(NOISE), sounds.randomNumbers(6));
    const heard = clapsIn(samples);
    const right = strikes.map((seconds) => Math.max(0, ...heard.filter((other) => other.seconds > seconds - 0.02 && other.seconds < seconds + 0.2).map(({ certainty }) => certainty)));
    const others = heard.filter(({ seconds }) => !strikes.some((strike) => seconds > strike - 0.02 && seconds < strike + 0.2));
    console.log(JSON.stringify({ ...one, louder, claps: strikes.length, right: above(right), others: above(others.map(({ certainty }) => certainty)) }));
  }
}
process.exit();
