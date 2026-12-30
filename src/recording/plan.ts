// What to record at the real piano: the list of tasks, the most valuable first. Each answers a
// question which only real recordings can answer; docs/RECORDINGS.md tells which, and how many
// cases each goal needs. Knows no browser.
//
// The page lights up what to play, one after the other. So nobody has to read music, a mistake
// can be asked for without confusing anybody, and we know about when each key was struck.

import type { Mode } from "../input/played.ts";

/** A key as a MIDI number, a clap, or a knock on the table. */
export type Action = number | "clap" | "knock";

/** What lights up at one moment. */
export interface Cue {
  /** What to do. Several keys are struck together; empty: a rest. */
  play: readonly Action[];
  /** What the game would expect here. Differs from `play` where a mistake is asked for. */
  expected: readonly Action[];
  /** In beats, until the next one. */
  beats: number;
}

export type PartId = "keys" | "claps" | "tunes" | "child" | "sounds" | "hands" | "moreTones" | "moreClaps";
export type Voice = "none" | "counting" | "talking" | "singing";

export interface Task {
  /** Never changes its meaning, as the recordings name it. */
  id: string;
  part: PartId;
  /** What the game listens for. */
  mode: Mode;
  /** Which words describe it, in `TASK_TEXTS` of `src/developertexts.ts`. */
  text: string;
  /** In seconds. */
  beat: number;
  cues: readonly Cue[];
  touch: "usual" | "soft" | "loud";
  voice: Voice;
  /** Steps, dishes and the like. */
  noise: boolean;
  by: "adult" | "child";
}

const cue = (play: readonly Action[], expected = play, beats = 1): Cue => ({ play, expected, beats });
const tones = (keys: readonly number[]) => keys.map((key) => cue([key]));
const claps = (count: number) => Array.from({ length: count }, () => cue(["clap"]));
/** Nothing to play or clap: silence, or somebody who counts, one number for each. */
const nothing = (count = 1) => Array.from({ length: count }, () => cue([]));
const repeat = <T>(count: number, items: readonly T[]) => Array.from({ length: count }, () => items).flat();
/** The tone of the score, and another one, none or one more in its place. */
const wrong = (played: number, expected: number) => cue([played], [expected]);
const leftOut = (expected: number) => cue([], [expected]);
const added = (played: number) => cue([played], []);

const isWhite = (key: number) => [0, 2, 4, 5, 7, 9, 11].includes(key % 12);
const keysFrom = (low: number, high: number) => Array.from({ length: high - low + 1 }, (_, i) => low + i);

/** All worlds together, E2 to A5 (DESIGN.md, section 6). */
export const LOWEST = 40;
export const HIGHEST = 81;
const whites = keysFrom(LOWEST, HIGHEST).filter(isWhite);

const [C3, D3, E3, F3, G3, A3] = [48, 50, 52, 53, 55, 57];
const [C4, D4, E4, F4, G4, A4] = [60, 62, 64, 65, 67, 69];
const FIVE = [C4, D4, E4, F4, G4];

// NOTE: Written from memory and with even notes. That does no harm: what counts is what lit up.
/** Hot Cross Buns, English, traditional. */
const BUNS = [E4, D4, C4, E4, D4, C4, C4, C4, C4, C4, D4, D4, D4, D4, E4, D4, C4];
/** Ode to Joy, L. van Beethoven, 1824. */
const ODE = [E4, E4, F4, G4, G4, F4, E4, D4, C4, C4, D4, E4, E4, D4, D4];
/** Twinkle, Twinkle, Little Star, French, 18th century. */
const TWINKLE = [C3, C3, G3, G3, A3, A3, G3, F3, F3, E3, E3, D3, D3, C3];

// Neighbours, white and black, a third, an octave, a tone left out, one too many.
const BUNS_WRONG = [
  ...[cue([E4]), wrong(E4, D4), cue([C4]), cue([E4]), wrong(63, D4), cue([C4]), cue([C4]), wrong(D4, C4), cue([C4])],
  ...[leftOut(C4), cue([D4]), cue([D4]), added(E4), cue([D4]), wrong(F4, D4), cue([E4]), cue([D4]), wrong(72, C4)],
];
const ODE_WRONG = [
  ...[cue([E4]), wrong(F4, E4), cue([F4]), cue([G4]), wrong(A4, G4), cue([F4]), wrong(63, E4), cue([D4]), cue([C4])],
  ...[leftOut(C4), cue([D4]), wrong(G4, E4), cue([E4]), added(F4), cue([D4]), wrong(C4, D4)],
];
const TWINKLE_WRONG = [
  ...[cue([C3]), wrong(47, C3), cue([G3]), wrong(54, G3), cue([A3]), wrong(G3, A3), cue([G3]), wrong(E3, F3)],
  ...[cue([F3]), leftOut(E3), cue([E3]), wrong(51, D3), cue([D3]), added(E3), wrong(C4, C3)],
];

// One key for each hand; the hands stay where they are.
const PAIRS: readonly [number, number][] = [
  ...([[C3, E4], [C3, G4], [G3, D4], [G3, F4], [C3, C4], [E3, G4], [F3, F4], [G3, E4]] as [number, number][]),
  ...([[D3, F4], [E3, C4], [C3, D4], [F3, D4], [E3, E4], [G3, G4], [D3, D4], [C3, C4]] as [number, number][]),
];
const PAIRS_WRONG = [
  ...[cue([C3, E4]), cue([C3, F4], [C3, G4]), cue([G3], [G3, D4]), cue([G3, F4]), cue([D3, C4], [C3, C4])],
  ...[cue([G4], [E3, G4]), cue([F3, F4, G4], [F3, F4]), cue([G3, D4], [G3, E4]), cue([D3, F4]), cue([E3], [E3, C4])],
  ...[cue([C3, D3, D4], [C3, D4]), cue([E3, D4], [F3, D4]), cue([E3, E4]), cue([G3, F4, G4], [G3, G4])],
  ...[cue([D4], [D3, D4]), cue([C3, E3, C4], [C3, C4])],
];
const THREE = [
  ...[[C3, G3, E4], [C3, G3, C4], [C3, G3, G4], [D3, G3, F4], [D3, G3, D4], [C3, E3, G4]],
  ...[[C3, E3, C4], [C3, G3, E4], [C3, C4, E4], [G3, D4, F4], [E3, C4, G4], [C3, E4, G4]],
];

/** Quarter, quarter, two eighths, quarter. */
const RHYTHM = [1, 1, 0.5, 0.5, 1].map((beats) => cue(["clap"], ["clap"], beats));

/** Up and down over five white keys. */
const upAndDown = (from: number) => {
  const five = whites.slice(whites.indexOf(from), whites.indexOf(from) + 5);
  return repeat(7, tones([...five, ...five.slice(1, 4).reverse()]));
};

const defaults = { mode: "piano", beat: 0.8, touch: "usual", voice: "none", noise: false, by: "adult" } as const;
type Given = Pick<Task, "id" | "cues"> & Partial<Task>;
const part = (id: PartId, tasks: readonly Given[], shared: Partial<Task> = {}): Task[] =>
  tasks.map((task) => ({ ...defaults, part: id, text: task.id, ...shared, ...task }));

const clapping = { mode: "clapping", beat: 0.6 } as const;

export const TASKS: readonly Task[] = [
  ...part("keys", [
    { id: "silence", cues: nothing(), beat: 20 },
    { id: "five-keys", cues: tones(FIVE), beat: 2.4 },
    { id: "keys-high", cues: tones(keysFrom(C4, HIGHEST)), beat: 1.4 },
    { id: "keys-low", cues: tones(keysFrom(LOWEST, C4 - 1)), beat: 1.4 },
    { id: "keys-soft", cues: tones(whites), beat: 1.2, touch: "soft" },
    { id: "keys-loud", cues: tones(whites), beat: 1.2, touch: "loud" },
  ]),
  ...part(
    "claps",
    [
      { id: "four-claps", cues: claps(4), beat: 1 },
      { id: "claps", cues: claps(32) },
      { id: "claps-counting", cues: claps(32), voice: "counting" },
      { id: "counting", cues: nothing(100), voice: "counting" },
      { id: "claps-rhythm", cues: repeat(6, RHYTHM) },
      { id: "claps-rhythm-counting", cues: repeat(6, RHYTHM), voice: "counting" },
      { id: "knocking", cues: repeat(16, [cue(["knock"], ["clap"])]) },
    ],
    clapping,
  ),
  ...part("tunes", [
    { id: "buns", cues: tones(BUNS), text: "tune" },
    { id: "buns-mistakes", cues: BUNS_WRONG, text: "mistakes" },
    { id: "ode", cues: tones(ODE), text: "tune" },
    { id: "ode-mistakes", cues: ODE_WRONG, text: "mistakes" },
    { id: "twinkle", cues: tones(TWINKLE), text: "tune" },
    { id: "twinkle-mistakes", cues: TWINKLE_WRONG, text: "mistakes" },
  ]),
  ...part(
    "child",
    [
      { id: "child-four-claps", cues: claps(4), ...clapping, beat: 1, text: "four-claps" },
      { id: "child-claps", cues: claps(16), ...clapping, text: "claps" },
      { id: "child-claps-counting", cues: claps(32), ...clapping, voice: "counting", text: "claps-counting" },
      { id: "child-counting", cues: nothing(50), ...clapping, voice: "counting", text: "counting" },
      { id: "child-five-keys", cues: tones(FIVE), beat: 2.4, text: "five-keys" },
      { id: "child-buns", cues: tones(BUNS), beat: 1.4, text: "tune" },
    ],
    { by: "child" },
  ),
  ...part("sounds", [
    { id: "buns-talking", cues: tones(BUNS), voice: "talking", text: "tune-talking" },
    { id: "ode-talking", cues: tones(ODE), voice: "talking", text: "tune-talking" },
    { id: "talking", cues: nothing(), beat: 60, voice: "talking" },
    { id: "singing", cues: nothing(), beat: 30, voice: "singing" },
    { id: "ode-noise", cues: tones(ODE), noise: true, text: "tune-noise" },
    { id: "noise", cues: nothing(), beat: 30, noise: true },
  ]),
  ...part("hands", [
    { id: "pairs", cues: PAIRS.map((pair) => cue(pair)), beat: 2 },
    { id: "pairs-mistakes", cues: PAIRS_WRONG, beat: 2 },
    { id: "three-keys", cues: THREE.map((keys) => cue(keys)), beat: 2.5 },
  ]),
  ...part(
    "moreTones",
    [60, 48, 67, 55, 62, 50, 72, 43, 64, 57].map((from) => ({ id: `up-and-down-${from}`, cues: upAndDown(from) })),
    { beat: 0.6, text: "up-and-down" },
  ),
  ...part(
    "moreClaps",
    [
      { id: "claps-2", cues: claps(52), text: "claps" },
      { id: "claps-3", cues: claps(52), text: "claps" },
      { id: "claps-counting-2", cues: claps(48), voice: "counting", text: "claps-counting" },
      { id: "claps-counting-3", cues: claps(48), voice: "counting", text: "claps-counting" },
      { id: "counting-2", cues: nothing(100), voice: "counting", text: "counting" },
    ],
    clapping,
  ),
];

export const PARTS: readonly PartId[] = [...new Set(TASKS.map(({ part }) => part))];
export const tasksOf = (id: PartId) => TASKS.filter(({ part }) => part === id);

/** In seconds: to get the hands ready, and to let the last tone ring. */
export const LEAD = 3;
export const TAIL = 1.5;
/** To read what to do, to press the buttons, and to say how it went. A guess. */
export const BETWEEN = 12;

/** How long one takes who needs more time for the keys. */
export const SLOWER = 1.6;

/** When each cue lights up, and when the recording ends, in seconds from its start. */
export function timesOf(task: Task, slowness = 1): { cues: number[]; end: number } {
  let at = LEAD;
  const cues = task.cues.map(({ beats }) => {
    const start = at;
    at += beats * task.beat * slowness;
    return start;
  });
  return { cues, end: at + TAIL };
}

/** In seconds: of sound, and of the time of the people. */
export function lengthOf(tasks: readonly Task[]): { sound: number; all: number } {
  const sound = tasks.reduce((sum, task) => sum + timesOf(task).end, 0);
  return { sound, all: sound + BETWEEN * tasks.length };
}

/** How many cases the tasks give for the goals of DESIGN.md, section 9, if all goes as asked. */
export interface Cases {
  /** Single tones which are right, while nobody talks. */
  rightTones: number;
  rightTonesTalking: number;
  /** Single tones where the game expects another one, or none. */
  wrongTones: number;
  rightHands: number;
  wrongHands: number;
  claps: number;
  clapsCounting: number;
  /** In minutes: with and without claps. */
  countingMinutes: number;
  onlyCountingMinutes: number;
}

export function casesOf(tasks: readonly Task[]): Cases {
  const cases: Cases = {
    ...{ rightTones: 0, rightTonesTalking: 0, wrongTones: 0, rightHands: 0, wrongHands: 0 },
    ...{ claps: 0, clapsCounting: 0, countingMinutes: 0, onlyCountingMinutes: 0 },
  };
  for (const task of tasks) {
    const { cues, voice, mode } = task;
    const isCounting = voice === "counting";
    if (isCounting) {
      const { cues: starts, end } = timesOf(task);
      const minutes = (end - TAIL - starts[0]) / 60;
      cases.countingMinutes += minutes;
      if (cues.every(({ play }) => play.length === 0)) cases.onlyCountingMinutes += minutes;
    }
    for (const { play, expected } of cues) {
      if (play.length === 0) continue;
      const isRight = play.join() === expected.join();
      if (mode === "clapping") {
        if (play[0] === "clap") cases[isCounting ? "clapsCounting" : "claps"]++;
      } else if (play.length > 1 || expected.length > 1) cases[isRight ? "rightHands" : "wrongHands"]++;
      else if (!isRight) cases.wrongTones++;
      else cases[voice === "none" ? "rightTones" : "rightTonesTalking"]++;
    }
  }
  return cases;
}
