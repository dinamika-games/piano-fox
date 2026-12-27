// Runs the network and the onset detector on the sounds of scenes.mjs, as the worker
// of the page does, and keeps what they heard in tools/decision/downloads/heard/. It takes
// long: with `node tools/decision/listen.mjs 0 4`, `1 4`, …, four processes share the work.
// A part of a name after the two numbers takes only these sounds.

import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { file, load, openNetwork } from "../tuning/network.mjs";
import { listScenes, RATE } from "./scenes.mjs";

const { NETWORK_DELAY } = await load("src/hearing/network.ts");
const { OnsetDetector } = await load("src/hearing/onsets.ts");
const { SoundStream, STEP_SIZE } = await load("src/hearing/soundstream.ts");
const { correctionOf, gainFor } = await load("src/hearing/tuning.ts");

const HEARD = file("tools/decision/downloads/heard/");
const BLOCK = 512;
/** What is less likely than this counts as zero. */
const LEAST = 0.01;

const [index = 0, count = 1] = process.argv.slice(2, 4).map(Number);
const only = process.argv[4] ?? ""; // a part of the names
mkdirSync(HEARD, { recursive: true });
const network = await openNetwork();
const scenes = listScenes().filter(({ name }, i) => i % count === index && name.includes(only));
for (const { name, make } of scenes) {
  if (existsSync(`${HEARD}${name}.json`)) continue;
  const { samples, answers, ticks, level, cents, lost } = make();
  const onsets = [];
  const detector = new OnsetDetector(RATE, (onset) => onsets.push(onset));
  const gain = gainFor(level);
  const steps = [];
  const stream = new SoundStream(RATE, {
    onSound: (sound, frame) => detector.add(sound, frame),
    onStep(step, frame) {
      const moment = frame + (STEP_SIZE - NETWORK_DELAY) * stream.resampler.framesPerSample;
      steps.push({ step: step.map((value) => value * gain), seconds: moment / RATE });
    },
    onGap: () => steps.push(undefined),
  });
  stream.resampler.setSpeed(correctionOf(cents));
  for (let at = 0; at < samples.length; at += BLOCK) {
    if (lost.some(([from, to]) => at / RATE >= from && at / RATE < to)) continue;
    const block = samples.slice(at, at + BLOCK);
    stream.accept({ frame: at, length: block.length, samples: block });
  }
  network.reset();
  const heard = [];
  const began = performance.now();
  for (const next of steps) {
    if (next === undefined) {
      network.reset();
      continue;
    }
    const { step, seconds } = next;
    const { struck, sounding } = await network.step(step);
    const keys = [];
    struck.forEach((value, i) => {
      if (value >= LEAST || sounding[i] >= LEAST) keys.push([i, Number(value.toFixed(3)), Number(sounding[i].toFixed(3))]);
    });
    heard.push([Number(seconds.toFixed(4)), keys]);
  }
  writeFileSync(`${HEARD}${name}.json`, JSON.stringify({ answers, ticks, lost, level, onsets, heard }));
  console.log(`${name}: ${answers.length} answers, ${(samples.length / RATE).toFixed(0)} s, level ${level.toFixed(0)} dB, ${((performance.now() - began) / steps.length).toFixed(0)} ms a step`);
}
