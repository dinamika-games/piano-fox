// Lets the game listen to a recording: the same classes, in the same order, as the web worker
// (src/hearing/worker.ts) and the page around it use them, only not in real time.

import { ClapListener } from "../../src/hearing/clapfeatures.ts";
import { CLAP_DELAY, ClapFinder, type ClapLevel, type SoundHeard } from "../../src/hearing/clapfinder.ts";
import { Evidence } from "../../src/hearing/evidence.ts";
import { ClapLevelFollower, type HandsProblem, HelloHands } from "../../src/hearing/hellohands.ts";
import { KeyListener } from "../../src/hearing/keylistener.ts";
import type { KeyProbabilities } from "../../src/hearing/keys.ts";
import { NETWORK_DELAY } from "../../src/hearing/network.ts";
import { type Onset, OnsetDetector } from "../../src/hearing/onsets.ts";
import { NETWORK_RATE, SoundStream, STEP_SIZE } from "../../src/hearing/soundstream.ts";
import { combineKeys, correctionOf, gainFor, type KeyTuning, MOST_CENTS, type PianoTuning, type TuningProblem } from "../../src/hearing/tuning.ts";
import type { Told } from "../decision/judge.ts";
import type { Recording, Sound } from "./recordings.ts";

/** As the audio thread sends them. */
const BLOCK = 512;

/** What the network is asked, in order; `null`: sound was lost, so it starts anew. */
export type Steps = (Float32Array | null)[];
/** Gives the answer to each step, but not to `null`. */
export type AskNetwork = (steps: Steps) => Promise<KeyProbabilities[]>;

/** Where the sound is not that of the room, in seconds. */
export interface Hole {
  from: number;
  to: number;
  /** Lost between the worklet and the file, so the label tells it; or zeros which the browser itself put there. */
  kind: "lost" | "zeros";
}

export interface Heard {
  seconds: number;
  holes: Hole[];
  onsets: Onset[];
  /** Only for clapping. */
  sounds: SoundHeard[];
  /** Only for the piano, for `judge` of tools/decision/judge.ts. */
  told: Told[];
  /** The claps got softer, and the level followed them. */
  lowered: boolean;
}

/** What "Hello, piano!" and "Hello, hands!" found out before. */
export interface Setting {
  piano?: Pick<PianoTuning, "cents" | "level">;
  claps?: ClapLevel;
}

/** NOTE: A real microphone hardly ever gives so many zeros in a row, in seconds. */
const LEAST_ZEROS = 0.003;

export function holesOf({ samples, sampleRate }: Sound, { sound }: Recording["label"]): Hole[] {
  const holes: Hole[] = (sound?.gaps ?? [])
    .filter(({ at, frames }) => frames > 0 && at < samples.length)
    .map(({ at, frames }) => ({ from: at / sampleRate, to: Math.min(samples.length, at + frames) / sampleRate, kind: "lost" as const }));
  const lost = [...holes];
  let start = 0;
  for (let i = 0; i <= samples.length; i++) {
    if (samples[i] === 0) continue;
    const [from, to] = [start / sampleRate, i / sampleRate];
    start = i + 1;
    if (to - from < LEAST_ZEROS) continue;
    // Zeros at the edge of a gap belong to it.
    if (!lost.some((gap) => from < gap.to && to > gap.from)) holes.push({ from, to, kind: "zeros" });
  }
  return holes.sort((a, b) => a.from - b.from);
}

/** The blocks as the worker gets them: what was lost is not there. */
function* blocksOf({ samples, sampleRate }: Sound, holes: readonly Hole[]) {
  let at = 0;
  const lost = holes.filter(({ kind }) => kind === "lost").map(({ from, to }) => ({ from: Math.round(from * sampleRate), to: Math.round(to * sampleRate) }));
  for (const { from, to } of [...lost, { from: samples.length, to: samples.length }]) {
    for (; at < from; at += BLOCK) {
      const block = samples.slice(at, Math.min(from, at + BLOCK));
      yield { frame: at, length: block.length, samples: block };
    }
    at = to;
  }
}

export async function hear(recording: Recording, { piano, claps }: Setting, askNetwork: AskNetwork | undefined): Promise<Heard> {
  const sound = recording.sound();
  const { sampleRate, samples } = sound;
  const { mode } = recording.label.task;
  const heard: Heard = { seconds: samples.length / sampleRate, holes: holesOf(sound, recording.label), onsets: [], sounds: [], told: [], lowered: false };

  // What happens, in the order in which the worker tells it.
  const events: ({ onset: Onset } | { seconds: number })[] = [];
  const steps: Steps = [];
  const follower = new ClapLevelFollower();
  const finder = new ClapFinder((one) => {
    heard.sounds.push(one);
    const lower = claps === undefined ? undefined : follower.add(one);
    if (lower === undefined) return;
    heard.lowered = true;
    finder.setLevel(lower);
  });
  finder.setLevel(claps);
  const detector = new OnsetDetector(sampleRate, (onset) => {
    heard.onsets.push(onset);
    events.push({ onset });
    if (mode === "clapping" && onset.range === "claps") clapListener.addOnset(onset);
  });
  const clapListener = new ClapListener(sampleRate, detector.sound, (features, onset) => finder.add(features, onset));
  const gain = piano === undefined ? 1 : gainFor(piano.level);
  const stream = new SoundStream(sampleRate, {
    onSound(samples, frame) {
      detector.add(samples, frame);
      clapListener.update();
    },
    onStep(step, frame) {
      const moment = frame + (STEP_SIZE - NETWORK_DELAY) * stream.resampler.framesPerSample;
      steps.push(gain === 1 ? step : step.map((value) => value * gain));
      events.push({ seconds: moment / sampleRate });
    },
    onGap: () => steps.push(null),
  });
  stream.resampler.setSpeed(correctionOf(piano?.cents ?? 0));
  for (const block of blocksOf(sound, heard.holes)) stream.accept(block);
  if (mode === "clapping" || askNetwork === undefined) return heard;

  const answers = await askNetwork(steps);
  let now = 0;
  const evidence = new Evidence({
    onPlayed: (played) => heard.told.push({ played, now }),
    onUnclear: (unclear) => heard.told.push({ unclear, now }),
    onComplete: (complete) => heard.told.push({ complete, now }),
  });
  let answer = 0;
  for (const event of events) {
    if ("onset" in event) {
      evidence.addOnset(event.onset);
      continue;
    }
    now = event.seconds + NETWORK_DELAY / NETWORK_RATE;
    evidence.add({ ...answers[answer++], seconds: event.seconds, computeMs: 0 });
  }
  return heard;
}

/** "Hello, piano!" with a recording of the five keys. */
export function helloPiano({ label, sound }: Recording): PianoTuning | TuningProblem {
  const recorded = sound();
  const { sampleRate } = recorded;
  const asked = label.asked.filter(({ play }) => play.length === 1 && typeof play[0] === "number");
  const measured = new Map<number, KeyTuning>();
  const listener = new KeyListener(sampleRate, (one) => {
    // NOTE: The page asks for an unclear key again. Here nobody can, so another onset has to do.
    if ("problem" in one || Math.abs(one.cents) > MOST_CENTS) return;
    measured.set(one.key, one);
    listener.expect(undefined);
  });
  const detector = new OnsetDetector(sampleRate, (onset) => listener.addOnset(onset));
  let next = 0;
  for (const { frame, samples } of blocksOf(recorded, holesOf(recorded, label))) {
    // People may strike a little before the light.
    if (next < asked.length && frame / sampleRate >= asked[next].seconds - 0.3 * label.task.beatSeconds) {
      listener.expect(asked[next++].play[0] as number);
    }
    detector.add(samples, frame);
    listener.addSound(samples, frame);
  }
  return combineKeys([...measured.values()]);
}

/** "Hello, hands!" with a recording of the four claps, at the first try. */
export function helloHands({ label, sound }: Recording): ClapLevel | HandsProblem {
  const recorded = sound();
  const { sampleRate, samples } = recorded;
  const hello = new HelloHands();
  const listens = () => hello.state.state === "asking" && hello.state.again === undefined;
  const finder = new ClapFinder((one) => void (listens() && hello.add(one)));
  const detector = new OnsetDetector(sampleRate, (onset) => {
    if (onset.range === "claps") listener.addOnset(onset);
  });
  const listener = new ClapListener(sampleRate, detector.sound, (features, onset) => finder.add(features, onset));
  // Not while the hands get ready.
  const start = Math.max(0, label.asked[0].seconds - 1);
  hello.setHeardUntil(start);
  for (const { frame, samples } of blocksOf(recorded, holesOf(recorded, label))) {
    detector.add(samples, frame);
    listener.update();
    const until = frame / sampleRate - CLAP_DELAY;
    if (until > start && listens()) hello.setHeardUntil(until);
  }
  // It would be quiet afterwards.
  if (listens()) hello.setHeardUntil(samples.length / sampleRate + 3);
  const { state } = hello;
  if (state.state === "done") return state.level;
  if (state.state === "failed") return state.problem;
  return state.again ?? "nothing";
}
