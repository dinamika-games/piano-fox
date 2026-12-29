// The concert in exact time, without a browser: recorded pianos (tools/decision/fetch.mjs) play the whole song at its own tempo,
// with the ticks of the game in the sound, through the real network, the decision and the rules. So unlike in concert.mjs, a
// busy computer changes nothing. Is any right strike called a mistake, also if all are too early or too late?
//
// Usage: node tools/game/wholesong.mjs [--piano knight] [--off -0.13,0,0.13]

import { readFileSync } from "node:fs";
import { parseArgs } from "node:util";
import { Piano, PIANOS } from "../decision/tones.mjs";
import { file, load, openNetwork } from "../tuning/network.mjs";

const { NETWORK_DELAY } = await load("src/hearing/network.ts");
const { OnsetDetector } = await load("src/hearing/onsets.ts");
const { SoundStream, STEP_SIZE } = await load("src/hearing/soundstream.ts");
const { Evidence } = await load("src/hearing/evidence.ts");
const { Judge } = await load("src/judge/judge.ts");
const { Repetition } = await load("src/judge/repetition.ts");
const { Timekeeper } = await load("src/judge/timekeeper.ts");
const { TICK_KEY, tickSamples } = await load("src/sound/tick.ts");
const { readSong } = await load("src/music/song.ts");
const { addNoise, randomNumbers } = await load("test/sounds.ts");

const { values } = parseArgs({ options: { piano: { type: "string" }, off: { type: "string", default: "-0.2,-0.13,-0.08,0,0.08,0.13,0.2" } } });
const RATE = 48000;
const BLOCK = 512;
/** Of full scale: the loudest tone of the piano, and the tick, as in tools/sounds/round.mjs. */
const LOUD = 0.4;
const TICK = 0.03;
const BEGIN = 1;
const OFFS = values.off.split(",").map(Number);

const song = readSong("song", readFileSync(file("songs/1-01-hot-cross-buns.abc"), "utf8"));
const network = await openNetwork();
let [struck, blamed] = [0, 0];
for (const name of values.piano?.split(",") ?? Object.keys(PIANOS)) {
  const piano = new Piano(name);
  // What the game knows of the child after one song in time.
  const known = new Timekeeper();
  await play(piano, { off: 0, keeper: known });
  for (const isKnown of [false, true]) for (const off of OFFS) tell(name, off, isKnown, await play(piano, { off, keeper: new Timekeeper(isKnown ? known.state : {}) }));
  tell(name, 0, true, await play(piano, { off: 0, keeper: new Timekeeper(known.state), wrong: 5 }), 5);
}
console.log(`${blamed} of ${struck} right strikes called a mistake`);
process.exitCode = blamed > 0 ? 1 : 0;

function tell(name, off, isKnown, { verdicts, change }, wrong) {
  // Too early or too late is no blame if it was.
  const isTrue = ({ result, offset = 0 }) => (result === "too early" && offset < 0) || (result === "too late" && offset > 0);
  const mistakes = verdicts.filter(({ isExcused, verdict }) => !isExcused && verdict.result !== "right");
  const bad = mistakes.filter(({ verdict }) => verdict.note?.index !== wrong && !(off !== 0 && isTrue(verdict)));
  struck += verdicts.filter(({ verdict }) => verdict.note?.index !== wrong).length;
  blamed += bad.length;
  const count = {};
  for (const { verdict, isExcused } of verdicts) count[`${verdict.result}${isExcused ? " (excused)" : ""}`] = (count[`${verdict.result}${isExcused ? " (excused)" : ""}`] ?? 0) + 1;
  const details = mistakes.map(({ verdict: { note, result, played, offset, timing } }) => `${note?.keys} at note ${note?.index}: ${result}, ${timing}, ${offset?.toFixed(3)}, heard ${played.map(({ what, seconds, certainty }) => `${what} at ${seconds.toFixed(3)} (${certainty.toFixed(2)})`).join(" + ")}`);
  console.log(`${bad.length > 0 ? "BAD " : "ok  "} ${name}, ${(1000 * off).toFixed(0)} ms${wrong === undefined ? "" : ", one wrong key"}, ${isKnown ? "after a song" : "for the first time"}: ${Object.entries(count).map(([what, n]) => `${n} ${what}`).join(", ")}; ${change}${details.length > 0 ? `; ${details.join("; ")}` : ""}`);
}

async function play(piano, { off, keeper, wrong }) {
  const repetition = new Repetition(song, { concert: true });
  const { passage, tempo } = repetition.step;
  const beat = 60 / tempo;
  const first = BEGIN + 4 * beat;
  const sound = new Float32Array(Math.round((first + passage.length * beat + 1) * RATE));
  for (const { index, keys: [key], start, length } of passage.notes) piano.play(sound, RATE, { seconds: first + start * beat + off, key: index === wrong ? key + 4 : key, layer: Math.min(3, piano.layers), held: 0.85 * length * beat });
  const gain = LOUD / sound.reduce((most, value) => Math.max(most, Math.abs(value)), 0);
  // As in a quiet room: without any noise, the silence after a tick looks like lost sound.
  addNoise(sound, 10 ** (-65 / 20) / gain, randomNumbers(7));
  const tick = tickSamples(RATE);
  const ticks = Array.from({ length: passage.length + 4 }, (_, i) => BEGIN + i * beat);
  for (const seconds of ticks) tick.forEach((value, i) => (sound[Math.round(seconds * RATE) + i] += (TICK / gain) * value));

  const verdicts = [];
  let change;
  let heardUntil = -Infinity;
  const judge = new Judge((news) => {
    if (news.what === "verdict") verdicts.push({ verdict: news.verdict, isExcused: repetition.isExcused(news.verdict) });
    const now = repetition.hear(news);
    if (news.what === "end") {
      change = now;
      keeper.learn(news.ending);
    }
  });
  const evidence = new Evidence({ onPlayed: (played) => judge.add(played), onUnclear: (seconds) => judge.addUnclear(seconds), onLost: (from, to) => judge.addLost(from, to), onComplete: (seconds) => (heardUntil = seconds) });
  keeper.setDevice({ microphone: 0, output: 0 });
  judge.begin(repetition.newTry(keeper.rule()), BEGIN);
  network.reset();
  const steps = [];
  const detector = new OnsetDetector(RATE, (onset) => evidence.addOnset(onset));
  const stream = new SoundStream(RATE, {
    onSound: (samples, frame) => detector.add(samples, frame),
    onStep: (step, frame) => steps.push({ step, seconds: (frame + (STEP_SIZE - NETWORK_DELAY) * stream.resampler.framesPerSample) / RATE }),
    onGap() {},
  });
  for (let at = 0; at < sound.length && change === undefined; at += BLOCK) {
    while (ticks[0] < (at + BLOCK) / RATE) evidence.addTick({ seconds: ticks.shift(), key: TICK_KEY });
    const samples = sound.slice(at, at + BLOCK).map((value) => value * gain);
    stream.accept({ frame: at, length: samples.length, samples });
    for (const { step, seconds } of steps.splice(0)) evidence.add({ ...(await network.step(step)), seconds, computeMs: 0 });
    judge.setTime(at / RATE, heardUntil);
  }
  return { verdicts, change };
}
