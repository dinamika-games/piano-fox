// Can lost sound make a right tone wrong? Recorded pianos play phrases of "Stepping stones" through the real network, the
// decision and the rules, in exact time and without a browser. At each second tone, a piece of sound is lost: before the
// strike, in it, or after it. The child plays on in any case. What came of it: docs/DECISION.md, "Lost sound".
//
// Usage: node tools/decision/gaps.mjs [<phrases for each piano>]      (after tools/decision/fetch.mjs; 4 take about three minutes)

import { load, openNetwork } from "../tuning/network.mjs";
import { Piano, PIANOS } from "./tones.mjs";

const { NETWORK_DELAY } = await load("src/hearing/network.ts");
const { OnsetDetector } = await load("src/hearing/onsets.ts");
const { SoundStream, STEP_SIZE } = await load("src/hearing/soundstream.ts");
const { Evidence } = await load("src/hearing/evidence.ts");
const { Judge } = await load("src/judge/judge.ts");
const { Waiting } = await load("src/judge/waiting.ts");
const { DrawnNotes } = await load("src/judge/drawnnotes.ts");
const { randomNumbers } = await load("test/sounds.ts");

const RATE = 48000;
/** As `BLOCK_SIZE` in src/hearing/capture.worklet.ts: whole blocks are lost. */
const BLOCK = 512;
const APART = 1.2;
const PHRASES = Number(process.argv[2] ?? 4);
/** When the loss begins, in seconds after the strike, and how long it is. */
const GAPS = {
  "none": undefined,
  "10 ms, just before the strike": [-0.02, 0.01],
  "10 ms, just after it": [0.02, 0.01],
  "0.2 s before the strike, 0.1 s long": [-0.2, 0.1],
  "over the strike, 0.2 s long": [-0.1, 0.2],
  "0.1 s after it, 0.2 s long": [0.1, 0.2],
  "over the strike, 1 s long": [-0.5, 1],
  "10 ms of zeros just after it": [0.02, 0.01, "zeros"],
  "10 ms of zeros 0.5 s after it, as it rings": [0.5, 0.01, "zeros"],
  "10 ms of zeros 0.9 s after it, as it rings": [0.9, 0.01, "zeros"],
};

const network = await openNetwork();
console.log("| What is lost | Tones | right | not sure | wrong | not reached |\n|---|---|---|---|---|---|");
for (const [name, gap] of Object.entries(GAPS)) {
  const sum = { tones: 0, right: 0, "not sure": 0, wrong: 0 };
  for (const piano of Object.keys(PIANOS)) {
    for (let seed = 1; seed <= PHRASES; seed++) {
      const { results, tones } = await play(new Piano(piano), seed, gap);
      sum.tones += tones;
      for (const result of results) sum[result]++;
    }
  }
  console.log(`| ${name} | ${sum.tones} | ${sum.right} | ${sum["not sure"]} | ${sum.wrong} | ${sum.tones - sum.right} |`);
}

async function play(piano, seed, gap) {
  const { passage } = new DrawnNotes({ tones: [60, 62, 64, 65, 67], random: randomNumbers(seed) }).step;
  const sound = new Float32Array(Math.round((1 + APART * passage.notes.length + 1.5) * RATE));
  const lost = [];
  passage.notes.forEach(({ keys: [key] }, i) => {
    const seconds = 1 + APART * i;
    piano.play(sound, RATE, { seconds, key, layer: Math.min(3, piano.layers), held: 1 });
    if (gap !== undefined && i % 2 === 1) lost.push([seconds + gap[0], seconds + gap[0] + gap[1]]);
  });
  const gain = 0.1 / sound.reduce((most, value) => Math.max(most, Math.abs(value)), 0);
  const results = [];
  let heardUntil = -Infinity;
  const judge = new Judge((news) => {
    if (news.what === "verdict") results.push(news.verdict.result);
  });
  const evidence = new Evidence({
    onPlayed: (played) => judge.add(played),
    onUnclear: (seconds) => judge.addUnclear(seconds),
    onLost: (from, to) => judge.addLost(from, to),
    onComplete: (seconds) => (heardUntil = seconds),
  });
  judge.begin(new Waiting(passage), 0.5);
  network.reset();
  const steps = [];
  let isAfterGap = false;
  const detector = new OnsetDetector(RATE, (onset) => evidence.addOnset(onset));
  const stream = new SoundStream(RATE, {
    onSound: (samples, frame) => detector.add(samples, frame),
    onStep: (step, frame) => steps.push({ step, seconds: (frame + (STEP_SIZE - NETWORK_DELAY) * stream.resampler.framesPerSample) / RATE }),
    onGap() {
      network.reset();
      isAfterGap = true;
    },
  });
  for (let at = 0; at < sound.length; at += BLOCK) {
    const samples = sound.slice(at, at + BLOCK).map((value) => value * gain);
    if (lost.some(([from, to]) => at + BLOCK > from * RATE && at < to * RATE)) {
      if (gap[2] !== "zeros") continue;
      samples.fill(0);
    }
    stream.accept({ frame: at, length: samples.length, samples });
    for (const { step, seconds } of steps.splice(0)) {
      evidence.add({ ...(await network.step(step)), seconds, computeMs: 0, isAfterGap });
      isAfterGap = false;
    }
    judge.setTime(at / RATE, heardUntil);
  }
  return { results, tones: passage.notes.length };
}
