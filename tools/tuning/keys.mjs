// How well single keys and five of them tell how far a piano is off: the first
// tables of docs/TUNING.md. It takes a few minutes.
//
//     node tools/tuning/keys.mjs [--quick] [--five]
//
// With --quick, it takes fewer pianos; with --five, it gives only the last table.
// It needs the tones which tools/onsets/fetch.py gets.

import { load } from "./network.mjs";
import { addRecorded, sounds } from "./tones.mjs";

const { ASKED_KEYS, combineKeys, measureKey, samplesNeeded } = await load("src/hearing/tuning.ts");
const { HighPass } = await load("src/hearing/highpass.ts");

const RATE = 48000;
const STRIKE = 0.1; // seconds
const OFFSETS = process.argv.includes("--quick") ? [-35, 10, 100] : [-120, -100, -60, -30, -10, 0, 15, 40, 80, 100];

const recorded =
  (loudness, held = 1.5) =>
  (target, rate, key, cents) =>
    addRecorded(target, rate, STRIKE, key, loudness, held, cents);
/** Each string of a key is off by so many cents, besides. */
const computed =
  (strings, held = 1.5) =>
  (target, rate, key, cents) => {
    for (const off of strings) sounds.addTone(target, rate, STRIKE, key + (cents + off) / 100, 0.1 / strings.length, held);
  };
const level = (decibels) => 10 ** (decibels / 20);

const CONDITIONS = {
  "Computed tones": { play: computed([0]) },
  "Computed, 3 strings, 2 cents apart": { play: computed([-2, 0, 2]) },
  "Computed, 3 strings, off by -8, 0 and +5": { play: computed([-8, 0, 5]) },
  "Computed, 3 strings, off by -20, 0 and +15": { play: computed([-20, 0, 15]) },
  "Recorded, soft": { play: recorded(1) },
  "Recorded, middle": { play: recorded(2) },
  "Recorded, loud": { play: recorded(3) },
  "Middle, 20 dB less": { play: recorded(2), gain: level(-20) },
  "Middle, 40 dB less": { play: recorded(2), gain: level(-40) },
  "Middle, 40 dB less, much noise": { play: recorded(2), gain: level(-40), noise: level(-70) },
  "Middle, noise as loud as 20 dB below": { play: recorded(2), noise: level(-52) },
  "Middle, noise as loud as 10 dB below": { play: recorded(2), noise: level(-42) },
  "Middle, small microphone": { play: recorded(2), highPass: 500 },
  "Middle, in a room": { play: recorded(2), room: true },
  "Middle, held for 0.3 s": { play: recorded(2, 0.3) },
  "Middle, held for 0.15 s": { play: recorded(2, 0.15) },
  "Middle, somebody sings": { play: recorded(2), voice: 0.02 },
  "Middle, at 44.1 kHz": { play: recorded(2), rate: 44100 },
  "Middle, at 16 kHz": { play: recorded(2), rate: 16000 },
  "Noise alone": { play: () => {}, noise: level(-50) },
  "Singing alone": { play: () => {}, voice: 0.1 },
};

function record({ play, gain = 1, noise = level(-80), highPass, room, voice, rate = RATE }, key, cents, random) {
  let sound = sounds.silence(STRIKE + 1.5, rate);
  play(sound, rate, key, cents);
  if (room) sound = sounds.inRoom(sound, rate, 0.5, 0.7, random);
  if (voice) sounds.addVoice(sound, rate, 0, STRIKE + 1.5, voice, 55 + 12 * random(), 0.05);
  // Two filters of second order: 24 dB for each octave.
  if (highPass) sound = new HighPass(highPass, rate).process(new HighPass(highPass, rate).process(sound));
  for (let i = 0; i < sound.length; i++) sound[i] *= gain;
  sounds.addNoise(sound, noise, random);
  const start = Math.round(STRIKE * rate);
  return sound.subarray(start, start + samplesNeeded(rate));
}

const number = (value) => (value === undefined ? "–" : value.toFixed(1));
const percentile = (values, part) => values.sort((a, b) => a - b)[Math.max(0, Math.ceil(part * values.length) - 1)];

/** How far each tone is off by itself, as the recorded piano is not perfect, either. */
const own = new Map();
function ownCents(name, condition, key) {
  if (name.startsWith("Computed")) return 0;
  const id = `${key} ${condition.play}`;
  if (!own.has(id)) {
    const measured = measureKey(record({ play: recorded(2) }, key, 0, sounds.randomNumbers(1)), RATE, key);
    own.set(id, measured.cents);
  }
  return own.get(id);
}

function table(keys) {
  console.log("| Sound | Keys | No answer | Wrong by a semitone or more | Error, median | 95% within | Largest | Certainty |");
  console.log("|---|---|---|---|---|---|---|---|");
  for (const [name, condition] of Object.entries(CONDITIONS)) {
    const random = sounds.randomNumbers(7);
    const errors = [];
    const certainties = [];
    let refused = 0;
    let far = 0;
    for (const cents of OFFSETS) {
      for (const key of keys) {
        const measured = measureKey(record(condition, key, cents, random), condition.rate ?? RATE, key);
        if (typeof measured === "string") refused++;
        else {
          const error = Math.abs(measured.cents - cents - ownCents(name, condition, key));
          certainties.push(measured.certainty);
          if (error >= 90) far++;
          else errors.push(error);
        }
      }
    }
    const count = OFFSETS.length * keys.length;
    const values = [percentile(errors, 0.5), percentile(errors, 0.95), errors.at(-1)].map(number);
    const certainty = percentile(certainties, 0.5)?.toFixed(2) ?? "–";
    console.log(`| ${name} | ${count} | ${refused} | ${far} | ${values.join(" | ")} | ${certainty} |`);
  }
}

if (!process.argv.includes("--five")) {
  console.log("\nSingle keys, the five which are asked for:\n");
  table(ASKED_KEYS);
  console.log("\nSingle keys from G2 to B3:\n");
  table([43, 45, 47, 48, 50, 52, 53, 55, 57, 59]);
}

console.log("\nFive keys together:\n");
console.log("| Sound | Pianos | No answer | Error, median | Largest | Spread | Certainty | To confirm, below and from 50 cents |");
console.log("|---|---|---|---|---|---|---|---|");
/** Each piano is off by an amount of its own, and each of its keys by up to `uneven` more. */
function pianos(name, condition, uneven = 0, wrong = () => 0) {
  const random = sounds.randomNumbers(11);
  const errors = [];
  const spreads = [];
  const certainties = [];
  const reasons = {};
  const confirmed = [0, 0];
  for (const cents of OFFSETS) {
    const keys = ASKED_KEYS.map((key, i) => {
      const played = key + wrong(i, random);
      const off = cents + uneven * (2 * random() - 1);
      return measureKey(record(condition, played, off, random), condition.rate ?? RATE, key);
    }).filter((measured) => typeof measured !== "string");
    const tuning = combineKeys(keys);
    if (typeof tuning === "string") {
      reasons[tuning] = (reasons[tuning] ?? 0) + 1;
      continue;
    }
    errors.push(Math.abs(tuning.cents - cents));
    spreads.push(tuning.spread);
    certainties.push(tuning.certainty);
    if (tuning.needsConfirmation) confirmed[Number(Math.abs(cents) >= 50)]++;
  }
  const why = Object.entries(reasons).map(([reason, count]) => `${count} ${reason}`).join(", ") || "0";
  const values = [percentile(errors, 0.5), errors.at(-1), percentile(spreads, 0.5)].map(number);
  const certainty = percentile(certainties, 0.5)?.toFixed(2) ?? "–";
  console.log(`| ${name} | ${OFFSETS.length} | ${why} | ${values.join(" | ")} | ${certainty} | ${confirmed.join(", ")} |`);
}
for (const name of [
  "Computed, 3 strings, off by -8, 0 and +5",
  "Computed, 3 strings, off by -20, 0 and +15",
  "Recorded, soft",
  "Recorded, middle",
  "Recorded, loud",
  "Middle, 40 dB less, much noise",
  "Middle, small microphone",
  "Middle, in a room",
  "Middle, held for 0.15 s",
  "Middle, somebody sings",
  "Noise alone",
  "Singing alone",
]) {
  pianos(name, CONDITIONS[name]);
}
const middle = CONDITIONS["Recorded, middle"];
pianos("Middle, keys uneven by ±10 cents", middle, 10);
pianos("Middle, keys uneven by ±20 cents", middle, 20);
pianos("Middle, keys uneven by ±40 cents", middle, 40);
pianos("One key wrong by a semitone", middle, 0, (i) => Number(i === 2));
pianos("Two keys wrong by a semitone", middle, 0, (i) => Number(i === 2 || i === 3));
pianos("The hand one white key too high", middle, 0, (i) => [2, 2, 1, 2, 2][i]);
pianos("The hand one white key too low", middle, 0, (i) => [-1, -2, -2, -1, -2][i]);
pianos("All an octave too low", middle, 0, () => -12);
pianos("All an octave too high", middle, 0, () => 12);
pianos("Any key of the octave", middle, 0, (_, random) => Math.floor(12 * random()) - 6);
