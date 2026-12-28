// Lets the recognition of the game listen to made-up sounds: for ticks.mjs and turns.mjs.

import { load } from "../tuning/network.mjs";

const { Evidence } = await load("src/hearing/evidence.ts");
const { NETWORK_DELAY } = await load("src/hearing/network.ts");
const { OnsetDetector } = await load("src/hearing/onsets.ts");
const { SoundStream, STEP_SIZE } = await load("src/hearing/soundstream.ts");
const { gainFor } = await load("src/hearing/tuning.ts");

export const RATE = 48000;
const BLOCK = 512;
export const power = (decibels) => 10 ** (decibels / 20);
export const levelOf = (part) => 10 * Math.log10(part.reduce((sum, value) => sum + value * value, 1e-20) / part.length);

export function mix(target, samples, seconds, gain) {
  const at = Math.round(seconds * RATE);
  for (let i = 0; i < samples.length && at + i < target.length; i++) target[at + i] += gain * samples[i];
}

/** What the worker and the page make of a sound, as in tools/evaluate/hear.ts: `told` if the page tells of the ticks, `untold` if not. */
export async function hear(network, samples, level, ticks = [], key) {
  const onsets = [];
  const steps = [];
  const gain = level === undefined ? 1 : gainFor(level);
  const detector = new OnsetDetector(RATE, (onset) => onsets.push(onset));
  const stream = new SoundStream(RATE, {
    onSound: (sound, frame) => detector.add(sound, frame),
    onStep: (step, frame) => steps.push({ step: step.map((value) => value * gain), seconds: (frame + (STEP_SIZE - NETWORK_DELAY) * stream.resampler.framesPerSample) / RATE }),
    onGap() {},
  });
  for (let at = 0; at < samples.length; at += BLOCK) stream.accept({ frame: at, length: Math.min(BLOCK, samples.length - at), samples: samples.slice(at, at + BLOCK) });
  network.reset();
  const heard = [];
  for (const { step, seconds } of steps) heard.push({ ...(await network.step(step)), seconds, computeMs: 0 });
  const tell = (isTold) => {
    const told = [];
    let now = 0;
    const evidence = new Evidence({
      onPlayed: (played) => told.push({ played, now }),
      onUnclear: (unclear) => told.push({ unclear, now }),
      onComplete: (complete) => told.push({ complete, now }),
    });
    let [onset, tick] = [0, 0];
    for (const one of heard) {
      now = one.seconds + 0.16;
      while (onsets[onset]?.seconds < now - 0.06) evidence.addOnset(onsets[onset++]);
      while (isTold && ticks[tick] < now) evidence.addTick({ seconds: ticks[tick++], key });
      evidence.add(one);
    }
    return told;
  };
  return { onsets, told: tell(true), untold: tell(false) };
}
