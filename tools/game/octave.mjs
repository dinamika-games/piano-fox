// Does the hearing keep the burrows of "Hide and seek" apart, above all the two of middle C and the high C? Recorded pianos play each of the eight
// keys, and each of the eight may be the one which is looked for. The real recognition listens, and the real rules of the game decide. For docs/GAMES.md.
//
//     node tools/decision/fetch.mjs    # once
//     node tools/game/octave.mjs            # without a browser: only the two Cs are played; about five minutes
//     node tools/game/octave.mjs --all      # all eight keys; about a quarter of an hour

import { loadavg } from "node:os";
import { Piano, PIANOS } from "../decision/tones.mjs";
import { hear, power, RATE } from "../sounds/listening.mjs";
import { load, openNetwork } from "../tuning/network.mjs";

const { callPassage, MOST_WRONG, OCTAVE } = await load("src/judge/drawncalls.ts");
const { Waiting } = await load("src/judge/waiting.ts");
const { measureKey, median, samplesNeeded } = await load("src/hearing/tuning.ts");
const { addNoise, inRoom, randomNumbers } = await load("test/sounds.ts");

/** How far apart the strikes are, and how long each is held, in seconds. */
const EACH = 3;
const isAll = process.argv.includes("--all");
const PLAYED = isAll ? OCTAVE : [60, 72];
const HELD = isAll ? [0.15, 0.7] : [0.15, 0.4, 0.7, 1.2];
/** In decibels against full scale, and in seconds of echo. */
const PLACES = { quiet: { noise: -75, room: 0.3 }, noisy: { noise: -45, room: 0.8 } };

const network = await openNetwork();
const counts = {};
const seen = [];
/** Where the high C was played, and middle C heard as well. */
const below = [];
for (const name of Object.keys(PIANOS)) {
  const piano = new Piano(name);
  const alone = (key) => {
    const sound = new Float32Array(samplesNeeded(RATE));
    piano.play(sound, RATE, { seconds: 0.005, key, layer: Math.min(3, piano.layers), held: 0.7 });
    return sound;
  };
  const loudest = Math.max(...OCTAVE.map((key) => alone(key).reduce((most, value) => Math.max(most, Math.abs(value)), 0)));
  const gain = 0.4 / loudest;
  const level = median([60, 62, 64, 65, 67].map((key) => measureKey(alone(key).map((value) => value * gain), RATE, key).level).filter((one) => one !== undefined));
  for (const [place, { noise, room }] of Object.entries(PLACES)) {
    for (let layer = 1; layer <= piano.layers; layer++) {
      const strikes = HELD.flatMap((held) => PLAYED.map((key) => ({ key, held }))).map((one, i) => ({ ...one, seconds: 1 + i * EACH }));
      let samples = new Float32Array((1 + strikes.length * EACH) * RATE);
      for (const { key, held, seconds } of strikes) piano.play(samples, RATE, { seconds, key, layer, held });
      const random = randomNumbers(5);
      samples = inRoom(samples.map((value) => value * gain), RATE, room, 0.7, random);
      addNoise(samples, power(noise), random);
      const { told } = await hear(network, samples, level);
      for (const { key, seconds, held } of strikes) {
        if (key === 72 && told.some(({ played }) => played?.what === 60 && Math.abs(played.seconds - seconds) < 0.1)) below.push(told.flatMap(({ played }) => (played && Math.abs(played.seconds - seconds) < 0.1 ? `${played.what} (${played.certainty.toFixed(2)})` : [])).join(" "));
        for (const asked of OCTAVE) {
          const how = answer(told, asked, seconds - 0.2, seconds + EACH - 0.5);
          const pair = key === asked ? (key === 60 || key === 72 ? `right, ${key}` : "right, the others") : Math.abs(key - asked) === 12 ? `${asked} is looked for, ${key} is played` : "another key";
          ((counts[pair] ??= {})[how] ??= 0);
          counts[pair][how]++;
          if ((key === asked && how === "wrong") || (key !== asked && how === "right")) seen.push(`${name}, ${place}, layer ${layer} of ${piano.layers}, held ${held}: asked ${asked}, played ${key}, ${how}: ${told.flatMap(({ played }) => (played && Math.abs(played.seconds - seconds) < 1 ? `${played.what} (${played.certainty.toFixed(2)}, ${(played.seconds - seconds).toFixed(2)} s)` : [])).join(" ")}`);
        }
      }
    }
  }
}
console.log(seen.join("\n"));
console.log(`The high C was played, and middle C heard, too: ${below.join("; ") || "never"}`);
console.table(counts);
console.log(`load ${loadavg()[0].toFixed(1)}`);

/** The first answer which is sure, as the game takes it. */
function answer(told, asked, from, until) {
  let how = "nothing";
  const waiting = new Waiting(callPassage(asked), { mostWrong: MOST_WRONG });
  waiting.start(from, ({ what, verdict }) => {
    if (what === "verdict" && (how === "nothing" || how === "not sure")) how = verdict.result;
  });
  for (const { played, unclear, complete } of told) {
    const seconds = played?.seconds ?? unclear ?? complete;
    if (seconds < from || (seconds > until && complete === undefined)) continue;
    if (played) waiting.add(played);
    else if (unclear !== undefined) waiting.addUnclear(unclear);
    else if (complete <= until + 0.4) waiting.advance(complete);
  }
  return how;
}
