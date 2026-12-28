// Made-up children who clap or play, as unsteady as real ones in published studies. For
// `simulate.mjs`; docs/TIMING.md tells what is taken from where, and what we assume.

import { randomNumbers } from "../../test/sounds.ts";

/** Kertész and Honbolygó (2023), table 1: first graders, tapping with a metronome; mean and standard deviation. */
const FIRST_GRADE = {
  80: { consistency: [0.864, 0.079], asynchrony: [0.126, 0.053] },
  120: { consistency: [0.874, 0.066], asynchrony: [0.157, 0.068] },
  150: { consistency: [0.728, 0.212], asynchrony: [0.147, 0.068] },
} as const;
export type Tempo = keyof typeof FIRST_GRADE;

/** Nave et al. (2024), table 3 of the manuscript, children of 6 and 7 years: -18.57 ms on average, and 61.37 between the children. */
const EARLY = 0.62;

export interface Child {
  /** In seconds: the standard deviation around its own habit, and the habit, negative if early. */
  spread: number;
  habit: number;
}

export class Chance {
  private readonly next: () => number;
  constructor(seed: number) {
    this.next = randomNumbers(seed);
  }
  uniform(): number {
    return this.next();
  }
  /** Box and Muller (1958). */
  normal(mean = 0, deviation = 1): number {
    return mean + deviation * Math.sqrt(-2 * Math.log(1 - this.next())) * Math.cos(2 * Math.PI * this.next());
  }
}

/** The length of the mean vector tells the spread, if the taps are spread normally around the circle (Mardia and Jupp, 1999). */
export function spreadOf(consistency: number): number {
  return Math.sqrt(-2 * Math.log(consistency)) / (2 * Math.PI);
}

const density = (x: number) => Math.exp((-x * x) / 2) / Math.sqrt(2 * Math.PI);
function below(x: number): number {
  let sum = 0;
  for (let i = 0; i < 400; i++) sum += density((x * (i + 0.5)) / 400);
  return 0.5 + (sum * x) / 400;
}

/** The mean distance from the beat, without the sign, is known; this is the habit which explains it. */
export function habitOf(asynchrony: number, spread: number): number {
  const distance = (habit: number) => 2 * spread * density(habit / spread) + habit * (2 * below(habit / spread) - 1);
  if (distance(0) >= asynchrony) return 0;
  let [low, high] = [0, 0.5];
  for (let i = 0; i < 40; i++) {
    const middle = (low + high) / 2;
    if (distance(middle) < asynchrony) low = middle;
    else high = middle;
  }
  return low;
}

/** `steadiness`: so many standard deviations above the average of the class; without it, any child of the class. */
export function childAt(tempo: Tempo, chance: Chance, steadiness?: number): Child {
  const { consistency, asynchrony } = FIRST_GRADE[tempo];
  const beat = 60 / tempo;
  const vector = consistency[0] + consistency[1] * (steadiness ?? chance.normal());
  const spread = spreadOf(Math.min(0.99, Math.max(0.5, vector)));
  const habit = habitOf(Math.max(0, chance.normal(asynchrony[0], asynchrony[1])), spread);
  return { spread: spread * beat, habit: habit * beat * (chance.uniform() < EARLY ? -1 : 1) };
}
