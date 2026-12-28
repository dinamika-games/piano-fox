// Does the tick of the game disturb the microphone? For docs/BEAT.md: melodies on recorded pianos
// with a tick at each strike and between them, ticks alone, and claps with ticks.
//
//     node tools/decision/fetch.mjs && python3 tools/claps/fetch.py    # once
//     node tools/sounds/ticks.mjs [index count] [--claps]
//
// With `0 4`, `1 4`, …, four processes share the work; each prints lines of JSON.
// With --claps, the claps only, in one process.

import { load, openNetwork } from "../tuning/network.mjs";
import { Piano } from "../decision/tones.mjs";
import { hear, levelOf, mix, power, RATE } from "./listening.mjs";

const sounds = await load("test/sounds.ts");
const { TICK_HZ, tickSamples } = await load("src/sound/tick.ts");
const { OnsetDetector } = await load("src/hearing/onsets.ts");
const { judge, resultOf } = await load("tools/decision/judge.ts");
const { ClapListener } = await load("src/hearing/clapfeatures.ts");
const { ClapFinder } = await load("src/hearing/clapfinder.ts");
const { Resampler } = await load("src/hearing/resampler.ts");

const BLOCK = 512;
/** In Hz, and what the recognition is told: the closest key. Two lie between two keys. */
const PITCHES = { "A♯5": [932.33, 82], "960 Hz": [960, 82], "960 Hz, told as B5": [960, 83], B5: [987.77, 83], "1017 Hz": [1016.71, 84], C6: [1046.5, 84], "C♯6": [1108.73, 85] };
const args = process.argv.slice(2).filter((arg) => !arg.startsWith("--")).map(Number);
const [index = 0, count = 1] = args;

const SCALE = Array.from({ length: 39 }, (_, i) => 43 + i);

/** Each key from G2 to A5 once, in a mixed order, in a computed room. `loud`: dB, of the piano. */
function melody(piano, layer, loud) {
  const random = sounds.randomNumbers(5);
  const keys = SCALE.map((key) => [random(), key]).sort((a, b) => a[0] - b[0]).map(([, key]) => key);
  const strikes = keys.map((key, i) => ({ key, seconds: 1 + 0.6 * i + 0.04 * (random() - 0.5) }));
  let samples = sounds.silence(1 + 0.6 * keys.length + 1, RATE);
  for (const { key, seconds } of strikes) piano.play(samples, RATE, { seconds, key, layer, held: 0.55 });
  samples = sounds.inRoom(samples, RATE, 0.5, 0.5, random).map((value) => value * power(loud));
  const levels = strikes.map(({ seconds: at }) => levelOf(samples.subarray(at * RATE, (at + 0.2) * RATE))).sort((a, b) => a - b);
  return { strikes, samples, level: levels[levels.length >> 1] };
}

async function pianos() {
  const network = await openNetwork();
  const jobs = [];
  const only = process.env.PITCH;
  for (const name of ["knight", "steinway"]) {
    for (const layer of [1, 3]) {
      jobs.push({ name, layer });
      for (const pitch of Object.keys(PITCHES)) for (const louder of [-10, 5]) jobs.push({ name, layer, pitch, louder });
    }
  }
  for (const pitch of Object.keys(PITCHES)) jobs.push({ alone: true, pitch });
  const made = new Map();
  for (const job of jobs.filter(({ pitch }) => only === undefined || only.split(";").includes(pitch)).filter((_, i) => i % count === index)) {
    const { name, layer, pitch, louder, alone } = job;
    const [hertz, key] = PITCHES[pitch] ?? [];
    const tick = hertz && tickSamples(RATE, hertz);
    const random = sounds.randomNumbers(9);
    if (alone) {
      // 60 ticks, each peak from -50 to -12 dB, in the room; the network amplifies nothing, or much.
      let samples = sounds.silence(1 + 0.4 * 60, RATE);
      const ticks = Array.from({ length: 60 }, (_, i) => 0.8 + 0.4 * i);
      ticks.forEach((at, i) => mix(samples, tick, at, power(-50 + 2 * (i % 20))));
      samples = sounds.inRoom(samples, RATE, 0.5, 0.5, random);
      sounds.addNoise(samples, power(-75), random);
      for (const level of [undefined, -45]) {
        const { onsets, told, untold } = await hear(network, samples, level, ticks, key);
        const strikes = (all) => all.flatMap(({ played }) => (played === undefined ? [] : [`${played.what}:${played.certainty.toFixed(2)}`]));
        const offs = onsets.filter(({ range }) => range === "keys").map(({ seconds }) => 1000 * Math.min(...ticks.map((at) => Math.abs(at - seconds))));
        console.log(JSON.stringify({ ...job, level, onsets: offs.length, mostOff: Math.max(...offs).toFixed(1), claps: onsets.filter(({ range }) => range === "claps").length, strikes: strikes(told), unclear: told.filter(({ unclear }) => unclear !== undefined).length, untold: strikes(untold), untoldUnclear: untold.filter(({ unclear }) => unclear !== undefined).length }));
      }
      continue;
    }
    const id = `${name} ${layer}`;
    if (!made.has(id)) made.set(id, melody(new Piano(name), layer, layer === 1 ? -6 : 0));
    const { strikes, samples: dry, level } = made.get(id);
    const samples = dry.slice();
    const ticks = [];
    // One near each strike, as the child is early or late, and one between.
    if (tick) strikes.forEach((_, i) => ticks.push(1 + 0.6 * i, 1.3 + 0.6 * i));
    if (tick) for (const at of ticks) mix(samples, tick, at, power(level + louder + 3));
    sounds.addNoise(samples, power(-75), random);
    const { onsets, told, untold } = await hear(network, samples, level, ticks, key);
    const results = { right: 0, wrong: 0, "not sure": 0 };
    const other = { right: 0, wrong: 0, "not sure": 0 };
    const missed = [];
    const offs = [];
    strikes.forEach(({ key, seconds }, i) => {
      const result = resultOf(judge(told, [key], seconds - 0.1, seconds + 0.45));
      results[result.result]++;
      if (result.result === "right") offs.push(1000 * (result.seconds - seconds));
      else missed.push(`${key}:${result.result}`);
      // Another key is expected.
      other[resultOf(judge(told, [key + [1, -1, 2, -2][i % 4]], seconds - 0.1, seconds + 0.45)).result]++;
    });
    // Between the strikes, nobody plays.
    const invented = (all) => all.filter(({ played }) => played !== undefined && !strikes.some(({ seconds }) => Math.abs(seconds - played.seconds) < 0.1)).map(({ played }) => `${played.what}:${played.certainty.toFixed(2)}`);
    offs.sort((a, b) => a - b);
    console.log(JSON.stringify({ ...job, results, other, missed, offs: [0, 0.05, 0.5, 0.95, 1].map((q) => Number(offs[Math.round(q * (offs.length - 1))].toFixed(1))), invented: invented(told), untold: invented(untold).length, onsets: onsets.length }));
  }
}

/** The recorded claps for study, a third of the people and their ways of clapping, in phrases of eight, without a tick and with ticks. */
async function claps() {
  const { recordings } = await import("../claps/sounds.mjs");
  const groups = [...Map.groupBy(recordings("study").filter(({ kind }) => kind === "clap, no room"), ({ source, id }) => `${source} ${id.split("_")[1]}`).values()].filter((_, i) => i % (Number(process.env.EVERY) || 3) === 0);
  const setups = [false, true].flatMap((takenOut) => [{ takenOut }, ...[-15, -5, 5].map((louder) => ({ takenOut, pitch: "960 Hz", louder }))]);
  for (const setup of setups.filter((_, i) => i % count === index)) {
    const totals = { claps: 0, missed: 0, extra: 0, offs: [] };
    groups.forEach((list, g) => {
      const random = sounds.randomNumbers(100 + g);
      const times = Array.from({ length: 8 }, (_, i) => 1 + 0.6 * i + 0.1 * (random() - 0.5));
      let samples = sounds.silence(7.5, RATE);
      times.forEach((at, i) => {
        const { samples: clap, rate } = list[i % list.length].load();
        const heard = rate === RATE ? clap : new Resampler(rate, RATE).process(clap);
        const peak = heard.reduce((most, value) => Math.max(most, Math.abs(value)), 1e-9);
        const first = heard.findIndex((value) => Math.abs(value) > 0.1 * peak);
        mix(samples, heard.subarray(first), at, (0.3 / peak) * power(8 * random() - 4));
      });
      // Quarters on the beat, and the eighths between them; two of count-in, and two in the rest.
      if (setup.pitch) for (let i = -1; i < 20; i++) mix(samples, tickSamples(RATE, PITCHES[setup.pitch][0]), 1 + 0.3 * i, 0.3 * power(setup.louder));
      samples = sounds.inRoom(samples, RATE, 0.4, 0.7, random);
      sounds.addNoise(samples, 0.0005, random);
      const found = [];
      const finder = new ClapFinder((sound) => sound.what === "clap" && found.push(sound.seconds));
      const detector = new OnsetDetector(RATE, (onset) => onset.range === "claps" && listener.addOnset(onset));
      const listener = new ClapListener(RATE, detector.sound, (features, onset) => finder.add(features, onset));
      if (setup.takenOut) listener.setTick(TICK_HZ);
      for (let at = 0; at < samples.length; at += BLOCK) {
        detector.add(samples.subarray(at, at + BLOCK), at);
        listener.update();
      }
      totals.claps += 8;
      const left = [...found];
      for (const at of times) {
        const near = left.findIndex((seconds) => Math.abs(seconds - at) < 0.05);
        if (near < 0) totals.missed++;
        else totals.offs.push(1000 * (left.splice(near, 1)[0] - at));
      }
      totals.extra += left.length;
    });
    const offs = totals.offs.sort((a, b) => a - b);
    console.log(JSON.stringify({ ...setup, claps: totals.claps, missed: totals.missed, extra: totals.extra, offs: [0, 0.05, 0.5, 0.95, 1].map((q) => Number(offs[Math.round(q * (offs.length - 1))].toFixed(1))) }));
  }
}

if (process.argv.includes("--claps")) await claps();
else await pianos();
