// Is the last tone of a phrase heard? E, D and C, the first phrase of Hot Cross Buns, from recorded pianos through the real
// network, the decision and the rules, in exact time and without a browser. What came of it: docs/GAMES.md, "What we measured".
//
// Usage: node tools/decision/lasttone.mjs      (after tools/decision/fetch.mjs; about four minutes)

import { readFileSync } from "node:fs";
import { file, load, openNetwork } from "../tuning/network.mjs";
import { Piano, PIANOS } from "./tones.mjs";

const { NETWORK_DELAY } = await load("src/hearing/network.ts");
const { OnsetDetector } = await load("src/hearing/onsets.ts");
const { SoundStream, STEP_SIZE } = await load("src/hearing/soundstream.ts");
const { Evidence } = await load("src/hearing/evidence.ts");
const { Judge } = await load("src/judge/judge.ts");
const { InTime } = await load("src/judge/intime.ts");
const { Waiting } = await load("src/judge/waiting.ts");
const { passageOf } = await load("src/judge/passage.ts");
const { readSong } = await load("src/music/song.ts");
const { addTone } = await load("test/sounds.ts");

const RATE = 48000;
const BLOCK = 512;
const TEMPO = 80;
/** In seconds. */
const BEGIN = 1;
/** `after`: how long the sound goes on after the last strike; `soft`: 20 dB less, with the softest layer. */
const CASES = [
  { name: "as written" },
  { name: "softly", soft: true },
  { name: "short tones", held: 0.3 },
  { name: "without a beat", waiting: true },
  { name: "0.6 s late", late: 0.6 },
  { name: "the sound ends 0.5 s after the last strike", after: 0.5 },
  { name: "the sound ends 0.2 s after the last strike", after: 0.2 },
  { name: "at 100 instead of 80 beats a minute", apart: 1.2 },
];

const song = readSong("song", readFileSync(file("songs/1-01-hot-cross-buns.abc"), "utf8"));
const passage = passageOf(song, [song.phrases[0]]);
const network = await openNetwork();
for (const name of ["computed", ...Object.keys(PIANOS)]) {
  const piano = name === "computed" ? undefined : new Piano(name);
  for (const one of CASES) {
    const { verdicts, isOver } = await play(piano, one);
    console.log(`${name}, ${one.name}: ${verdicts.join(", ")}${isOver ? "" : " … it still waits"}`);
  }
}

async function play(piano, { soft = false, held = 1.3, waiting = false, late = 0, after = 3, apart = (2 * 60) / TEMPO }) {
  const first = BEGIN + (4 * 60) / TEMPO + late;
  const sound = new Float32Array(Math.round((first + 2 * apart + after) * RATE));
  passage.notes.forEach(({ keys: [key] }, i) => {
    const seconds = first + i * apart;
    if (piano === undefined) addTone(sound, RATE, seconds, key, 0.4, held);
    else piano.play(sound, RATE, { seconds, key, layer: soft ? 1 : Math.min(3, piano.layers), held });
  });
  const gain = (soft ? 0.04 : 0.4) / sound.reduce((most, value) => Math.max(most, Math.abs(value)), 0);
  const verdicts = [];
  let isOver = false;
  let heardUntil = -Infinity;
  const judge = new Judge((news) => {
    if (news.what === "verdict") verdicts.push(`${news.verdict.note?.keys} ${news.verdict.result}`);
    if (news.what === "end") isOver = true;
  });
  const evidence = new Evidence({ onPlayed: (played) => judge.add(played), onUnclear: (seconds) => judge.addUnclear(seconds), onLost: (from, to) => judge.addLost(from, to), onComplete: (seconds) => (heardUntil = seconds) });
  judge.begin(waiting ? new Waiting(passage) : new InTime(passage, { tempo: TEMPO, countIn: 4, waits: true }), BEGIN);
  network.reset();
  const steps = [];
  const detector = new OnsetDetector(RATE, (onset) => evidence.addOnset(onset));
  const stream = new SoundStream(RATE, {
    onSound: (samples, frame) => detector.add(samples, frame),
    onStep: (step, frame) => steps.push({ step, seconds: (frame + (STEP_SIZE - NETWORK_DELAY) * stream.resampler.framesPerSample) / RATE }),
    onGap() {},
  });
  for (let at = 0; at < sound.length; at += BLOCK) {
    const samples = sound.slice(at, at + BLOCK).map((value) => value * gain);
    stream.accept({ frame: at, length: samples.length, samples });
    for (const { step, seconds } of steps.splice(0)) evidence.add({ ...(await network.step(step)), seconds, computeMs: 0 });
    judge.setTime(at / RATE, heardUntil);
  }
  return { verdicts, isOver };
}
