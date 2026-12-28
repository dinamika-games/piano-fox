// Made-up children, and a made-up microphone, for the game of `game.ts`: who plays all right, who makes
// the same mistake each time, and who plays and is misheard by chance.

import type { Source } from "../src/input/played.ts";
import type { Expected } from "../src/judge/passage.ts";
import type { TimeRule } from "../src/judge/timing.ts";
import { type Child, type Game, go, isTry, type Sound } from "./game.ts";

export type Random = () => number;
const between = (random: Random, from: number, to: number) => from + (to - from) * random();
export function pick<T>(random: Random, all: readonly T[]): T {
  return all[Math.floor(random() * all.length)];
}

const keysOf = ({ keys }: Expected) => (keys === "clap" ? ["clap" as const] : keys);
/** The note as it should be, `seconds` later than due. */
const strike = (note: Expected, seconds = 0): Sound[] => keysOf(note).map((what) => ({ seconds, what }));
const other = (note: Expected, semitones: number, certainty?: number): Sound[] => (note.keys === "clap" ? [] : [{ seconds: 0, what: note.keys[0] + semitones, certainty }]);

/** What comes at one note instead of the right tone, in seconds from when it is due. */
export type Fault = (note: Expected, beat: number, random: Random) => Sound[];

/** With each of these, the tone was not played, not in time, or we cannot know it. */
export const FAULTS = {
  "left out": () => [],
  "another key": (note, _, random) => other(note, pick(random, [-5, -2, -1, 1, 2, 5])),
  "another key, not clearly": (note, _, random) => other(note, pick(random, [-2, -1, 1, 2]), between(random, 0.1, 0.85)),
  "an octave higher": (note) => other(note, 12),
  "too soft to be sure": (note) => strike(note).map((sound) => ({ ...sound, certainty: note.keys === "clap" ? 0.4 : 0.15 })),
  "something unclear": () => [{ seconds: 0 }],
  // NOTE: Less than 0.12 s is never too early, so these are at least 0.15 s at the quickest tempo here.
  "too early": (note, beat, random) => strike(note, -beat * between(random, 0.38, 0.9)),
  "too late": (note, beat, random) => strike(note, beat * between(random, 0.38, 2.5)),
} as const satisfies Record<string, Fault>;
/** Only for several keys together. */
export const ONE_HAND: Fault = (note) => strike(note).slice(1);

/** Who plays all right, but for what `instead` gives for a note; it gets the right strikes, too. */
export function child(instead: (note: Expected, beat: number, right: Sound[]) => Sound[] | undefined = () => undefined, { late = 0, source }: { late?: number; source?: Source } = {}): Child {
  return {
    inTime: ({ passage }, beat) =>
      passage.notes.flatMap((note) => (instead(note, beat.length, strike(note)) ?? strike(note)).map((sound) => ({ source, ...sound, seconds: beat.secondsAt(note.start) + late + sound.seconds }))),
    asked: (note) => (instead(note, 0.5, strike(note)) ?? strike(note)).map((sound) => ({ source, ...sound, seconds: Math.max(0.1, 0.5 + sound.seconds) })),
  };
}
export const RIGHT = child();
/** What was once told comes again, all at once. */
export function replay(sounds: readonly Sound[]): Child {
  let isTold = false;
  const all = () => {
    const now = isTold ? [] : [...sounds];
    isTold = true;
    return now;
  };
  return { inTime: all, asked: all };
}

/** Plays more or less well, while more or less else sounds. The microphone is right about it more or less often. */
export function byChance(random: Random, time: () => TimeRule): Child {
  const good = pick(random, [0.5, 0.8, 0.95]);
  const noise = pick(random, [0, 0, 0.5, 2]);
  const delay = between(random, 0, 0.1);
  const faults: Fault[] = [
    ...Object.values(FAULTS),
    FAULTS["something unclear"],
    ONE_HAND,
    // Once in time, and once more.
    (note, beat) => [...strike(note), ...strike(note, beat * between(random, 0.1, 0.9))],
  ];
  const play = (note: Expected, beat: number): Sound[] => {
    if (random() >= good) return pick(random, faults)(note, beat, random);
    const late = 0.8 * between(random, -1, 1) * time().tolerance(beat);
    return strike(note, late).map((sound) => ({ ...sound, seconds: sound.seconds + between(random, 0, 0.02), certainty: between(random, 0.55, 1) }));
  };
  const noises = (from: number, to: number): Sound[] =>
    Array.from({ length: Math.round((to - from) * noise * random()) }, () => ({
      seconds: between(random, from, to),
      ...pick<Partial<Sound>>(random, [{}, {}, {}, { what: 60 + Math.floor(random() * 12), certainty: between(random, 0.1, 0.4) }, { what: "clap", certainty: 0.3 }]),
    }));
  return {
    inTime: ({ passage }, beat) => [
      ...passage.notes.flatMap((note) => play(note, beat.length).map((sound) => ({ ...sound, seconds: beat.secondsAt(note.start) + sound.seconds + delay }))),
      ...noises(beat.secondsAt(-2), beat.secondsAt(passage.length)),
    ],
    asked: (note) => [...play(note, 0.5).map((sound) => ({ ...sound, seconds: 0.5 + Math.max(-0.3, sound.seconds) })), ...noises(0, 1)],
  };
}

/** All right from now on, until this phrase is won; so many tries it took. */
export function triesToWin(game: Game): number {
  const { phrase } = game.step;
  let tries = 0;
  for (let i = 0; i < 30 && !game.won.includes(phrase); i++) {
    if (isTry(game) && game.step.phrase === phrase) tries++;
    go(game, RIGHT, i);
  }
  if (!game.won.includes(phrase)) throw new Error("Never won, although all was right");
  return tries;
}

