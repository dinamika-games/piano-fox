// Made-up recordings in the format of the page (docs/RECORDINGS.md), by its own code, whose strikes
// and mistakes are known: to test the evaluation while there are no real ones, and after that, too.

import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { folderOf, FORMAT, FORMAT_VERSION, idOf, type Label, writeLabel } from "../src/recording/label.ts";
import { type Action, type Task, timesOf } from "../src/recording/plan.ts";
import { TakeWriter } from "../src/recording/take.ts";
import { addClap, addNoise, addTone, randomNumbers } from "./sounds.ts";

export interface MadeUp {
  label: Label;
  wav: Buffer;
  /** When something was struck, in seconds from the start of the file. */
  strikes: number[];
}

type Play = (target: Float32Array, rate: number, seconds: number, action: Action, random: () => number) => void;

export interface Wish {
  rate?: number;
  at?: Date;
  /** What is really played for each light, instead of what was asked. */
  played?: (play: readonly Action[], index: number) => readonly Action[];
  /** How much later than the light, in seconds. */
  late?: (index: number) => number;
  play?: Play;
  /** Adds whatever else sounds, or takes something away. */
  change?: (target: Float32Array, rate: number) => void;
  /** Sound which never reaches the file, from and to, in seconds. */
  lost?: [number, number][];
  noise?: number;
  label?: Partial<Label>;
}

export const playComputed: Play = (target, rate, seconds, action, random) => {
  if (typeof action === "number") addTone(target, rate, seconds, action, 0.2, 0.5);
  else if (action === "clap") addClap(target, rate, seconds, 0.3, random);
};

const BLOCK = 512;

export function makeUp(task: Task, wish: Wish = {}): MadeUp {
  const { rate = 16000, at = new Date(2026, 11, 28, 15), played = (play) => play, late = () => 0.05, play = playComputed, lost = [], noise = 0.0002 } = wish;
  const { cues, end } = timesOf(task);
  const random = randomNumbers(3);
  const sound = new Float32Array(Math.round(end * rate));
  const strikes: number[] = [];
  cues.forEach((light, i) => {
    const actions = played(task.cues[i].play, i);
    const seconds = light + late(i);
    if (actions.length > 0) strikes.push(seconds);
    for (const action of actions) play(sound, rate, seconds, action, random);
  });
  addNoise(sound, noise, random);
  wish.change?.(sound, rate);

  const pieces: Uint8Array[] = [];
  let size = 0;
  const file = {
    write(bytes: Uint8Array, { at }: { at: number }) {
      if (at === 0) pieces[0] = bytes.slice();
      else pieces.push(bytes.slice());
      size = Math.max(size, at + bytes.length);
      return bytes.length;
    },
    flush() {},
    close() {},
  };
  const take = new TakeWriter(file, rate, 0, sound.length);
  for (let frame = 0; frame < sound.length; frame += BLOCK) {
    if (lost.some(([from, to]) => frame >= from * rate && frame < to * rate)) continue;
    const samples = sound.slice(frame, frame + BLOCK);
    take.add({ frame, length: samples.length, samples });
  }
  const { id, part, mode, touch, voice, noise: noisy, beat, by } = task;
  const label: Label = {
    ...{ format: FORMAT, version: FORMAT_VERSION, id: idOf(task, at), recordedAt: at.toISOString() },
    app: { version: "0.0.0", commit: "madeup" },
    task: { id, part, mode, touch, voice, noise: noisy, title: "Made up", text: "Made up", beatSeconds: beat },
    by,
    asked: cues.map((seconds, i) => ({ seconds, play: task.cues[i].play, expected: task.cues[i].expected })),
    ...{ ending: "complete", asAsked: true, voices: voice !== "none", note: "" },
    sound: { ...take.close(), sampleRate: rate },
    microphone: {
      applied: { device: "Microphone", echoCancellation: "off", noiseSuppression: "off", autoGainControl: "off", sampleRate: rate, channelCount: 1 },
      settings: {},
      fellBack: false,
    },
    audio: { sampleRate: rate, baseLatency: 0.01 },
    device: "Chrome 159.0.1; Android 16.0.0; SM-A155F",
    ...{ piano: null, clapLevel: null },
    ...wish.label,
  };
  return { label, wav: Buffer.concat(pieces, size), strikes };
}

/** As they lie in the archive. Gives the path of the sound. */
export function save(folder: string, { label, wav }: Pick<MadeUp, "label" | "wav">): string {
  const place = join(folder, folderOf(label));
  mkdirSync(place, { recursive: true });
  const path = join(place, `${label.id}.wav`);
  writeFileSync(path, wav);
  writeFileSync(join(place, `${label.id}.json`), writeLabel(label));
  return path;
}
