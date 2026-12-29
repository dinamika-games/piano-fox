// Which tones call in *Hide and seek* (DESIGN.md, sections 3 and 4): at first from two burrows, the lowest and the highest
// tone of the song, then from more, until each tone has its own. They are drawn by lot, and those which were missed come more often.
// All else is as in `Rounds`, for each number of burrows anew. The choices are in docs/REPETITION.md. Knows no browser.

import type { Expected, Passage } from "./passage.ts";
import { STUCK } from "./repetition.ts";
import { type Round, type RoundChange, Rounds, type RoundsState } from "./rounds.ts";
import type { News } from "./try.ts";

/** So many burrows there are at most: as many as fingers. */
export const MOST_BURROWS = 5;
/** So many burrows one after the other, as far as there are tones, and at last all. */
const STEPS = [2, 3];
/** How many calls are to be won with so many burrows. */
const callsFor = (burrows: number) => (burrows <= 2 ? 6 : burrows === 3 ? 8 : 10);
/** As for the notes of `DrawnNotes`: what a tone weighs more for each time it was missed, how often is remembered, and what is forgotten when it is right. */
const MISSED = 2;
const MOST_MISSED = 3;
const LEARNED = 0.5;
/** The same tone never comes more often in a row. With two burrows, a shorter row would tell the next one. */
const IN_A_ROW = 2;
const IN_A_ROW_OF_TWO = 3;

export interface DrawnCallsOptions {
  /** The keys of the song, as `tonesToCall` gives them. */
  tones: readonly number[];
  /** From 0 to 1, as `Math.random`. */
  random?: () => number;
}

/** Plain data, to be kept with the session of the child. */
export interface DrawnCallsState {
  /** How many steps to more burrows were made. */
  stage: number;
  rounds: RoundsState;
  /** The last tones with these burrows, the present one at the end. */
  keys: number[];
  /** For each of the tones, how often it was missed lately. */
  missed: number[];
}

/** The keys of a song from low to high, each once. If there are too many: the most frequent ones. */
export function tonesToCall(keys: readonly number[]): number[] {
  const count = new Map<number, number>();
  for (const key of keys) count.set(key, (count.get(key) ?? 0) + 1);
  return [...count].sort(([, a], [, b]) => b - a).slice(0, MOST_BURROWS).map(([key]) => key).sort((a, b) => a - b);
}

/** Which tones have a burrow, step by step: the outer ones first, as far apart as can be, then those between. */
export function stagesOf(tones: readonly number[]): number[][] {
  const all = [...new Set(tones)].sort((a, b) => a - b);
  const counts = [...STEPS.filter((count) => count < all.length), all.length];
  return counts.map((count) => Array.from({ length: count }, (_, i) => all[count === 1 ? 0 : Math.round((i * (all.length - 1)) / (count - 1))]));
}

/**
 * In beats: how long a tone sounds. The microphone does not count until 0.1 to 0.25 s after its end, so a longer one would hide the answer of a
 * quick child. With the time in which the damper falls, one hears it for nearly a second.
 */
const SOUNDS = 0.7;

/** What sounds: first each of `shown`, one after the other, and after a rest the call, which is always the last note. */
export function callPassage(shown: readonly number[], call: number): Passage {
  const noteOf = (key: number, index: number, start: number): Expected => ({ index, keys: [key], start, length: SOUNDS, notes: [], phrase: 0 });
  const at = shown.length === 0 ? 0 : shown.length + 1;
  return { notes: [...shown.map((key, i) => noteOf(key, i, i)), noteOf(call, shown.length, at)], length: at + 1, beatsPerBar: 4, upbeat: 0 };
}

export class DrawnCalls {
  private readonly stages: readonly number[][];
  private readonly random: () => number;
  private readonly all: readonly number[];
  private stage: number;
  private rounds: Rounds;
  private keys: number[];
  private missed: number[];
  /** Nobody has heard these burrows yet, or not since a break. */
  private isNew = true;
  /** Wrong tones at this call. */
  private wrong = 0;

  constructor({ tones, random = Math.random }: DrawnCallsOptions, state?: unknown) {
    if (tones.length === 0) throw new Error("There is no tone to call.");
    this.stages = stagesOf(tones);
    this.all = this.stages[this.stages.length - 1];
    this.random = random;
    // Whatever is damaged begins anew.
    const kept = (typeof state === "object" && state !== null ? state : {}) as Partial<Record<keyof DrawnCallsState, unknown>>;
    const { stage, keys, missed } = kept;
    const isStage = typeof stage === "number" && this.stages[stage] !== undefined;
    this.stage = isStage ? stage : 0;
    this.rounds = this.newRounds(isStage ? kept.rounds : undefined);
    const isMissed = Array.isArray(missed) && missed.length === this.all.length && missed.every((one) => typeof one === "number" && one >= 0 && one <= MOST_MISSED);
    this.missed = isMissed ? [...missed] : this.all.map(() => 0);
    const isKeys = isStage && Array.isArray(keys) && keys.length > 0 && keys.length <= IN_A_ROW_OF_TWO + 1 && keys.every((key) => this.tones.includes(key));
    this.keys = isKeys ? [...keys] : [];
    if (!isKeys) this.draw();
  }

  /** As that of `Rounds`; its passage is the answer. */
  get step(): Round {
    const { step } = this.rounds;
    return step.do === "ask" ? { ...step, passage: callPassage([], this.call) } : step;
  }

  /** What the game sounds first. The burrows tell their tones when they are new, after a break, and as a help. */
  get sounds(): Passage {
    const { step } = this.rounds;
    const tells = this.isNew || (step.do === "ask" && step.showKeys);
    return callPassage(tells ? this.tones : [], this.call);
  }

  /** Which tones have a burrow now, and which will have one in the end; from low to high. */
  get tones(): readonly number[] {
    return this.stages[this.stage];
  }
  get allTones(): readonly number[] {
    return this.all;
  }

  /** The child has looked so often in vain: now show the right burrow. */
  get reveals(): boolean {
    return this.wrong >= STUCK;
  }

  /** How many calls are won, and of how many, with all numbers of burrows. */
  get progress(): { won: number; of: number } {
    const count = (stages: readonly number[][]) => stages.reduce((sum, { length }) => sum + callsFor(length), 0);
    return { won: count(this.stages.slice(0, this.stage + 1)) - this.rounds.state.open.length, of: count(this.stages) };
  }

  get state(): DrawnCallsState {
    return { stage: this.stage, rounds: this.rounds.state, keys: [...this.keys], missed: [...this.missed] };
  }

  hear(news: News): RoundChange | undefined {
    if (news.what === "verdict") this.learn(news.verdict.result);
    const change = this.rounds.hear(news);
    if (news.what !== "end") {
      // Also if the burrows have told their tones before this call.
      return change ?? (news.what === "verdict" && news.verdict.result === "wrong" && this.wrong === STUCK ? "show keys" : undefined);
    }
    this.wrong = 0;
    this.isNew = change === "stopped";
    // Whoever only made a break hears the same call again.
    if (change === undefined || change === "stopped") return change;
    return this.next() ? "won" : change;
  }

  goOn(): void {
    this.rounds.goOn();
    this.isNew = true;
  }

  skip(): void {
    this.rounds.skip();
    this.wrong = 0;
    this.next();
  }

  private get call(): number {
    return this.keys[this.keys.length - 1];
  }

  private newRounds(state?: unknown): Rounds {
    // They need to know only how many there are.
    return new Rounds(Array.from({ length: callsFor(this.tones.length) }, () => callPassage([], this.all[0])), state);
  }

  /** The next call. Returns whether there are more burrows now. */
  private next(): boolean {
    const isMore = this.rounds.step.do === "done" && this.stage + 1 < this.stages.length;
    if (isMore) {
      this.stage++;
      this.rounds = this.newRounds();
      this.keys = [];
      this.isNew = true;
    }
    this.draw();
    return isMore;
  }

  private learn(result: string): void {
    const i = this.all.indexOf(this.call);
    // NOTE: What we did not hear clearly tells nothing about the child. And a call which is wrong several times is missed once.
    if (result === "wrong" && ++this.wrong === 1) this.missed[i] = Math.min(MOST_MISSED, this.missed[i] + 1);
    if (result === "right" && this.wrong === 0) this.missed[i] = Math.max(0, this.missed[i] - LEARNED);
  }

  private draw(): void {
    const { tones, keys } = this;
    const most = tones.length === 2 ? IN_A_ROW_OF_TWO : IN_A_ROW;
    const row = keys.slice(-most);
    const isDull = (key: number) => tones.length > 1 && row.length === most && row.every((one) => one === key);
    const open = tones.filter((key) => !isDull(key));
    const weightOf = (key: number) => 1 + MISSED * this.missed[this.all.indexOf(key)];
    let at = this.random() * open.reduce((sum, key) => sum + weightOf(key), 0);
    const drawn = open.find((key) => (at -= weightOf(key)) < 0) ?? open[open.length - 1];
    this.keys = [...keys.slice(-IN_A_ROW_OF_TWO), drawn];
  }
}
