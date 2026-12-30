// The turn of the child when it invents something: nothing is judged, and it is over when the child is, whether it says so or not. It begins
// with the first tone, whenever that comes. For "The fox's own song".

import type { Played } from "../input/played.ts";
import { endingOf, type Tell, type Try } from "./try.ts";

/** In seconds: after such a silence, the child has finished. It may look for the next key for a while; if it is slow all the time, for longer. */
const SILENCE = 4;
const LONGEST_SILENCE = 7;
/** So many times the usual step from tone to tone. */
const SILENT_STEPS = 2.5;
/** In seconds: after the last tone which fits, until the turn is over. */
const RINGS_OUT = 1;

export interface TurnOptions {
  /** When each tone or chord began, of all which was played so far, and counts. */
  startsOf(played: readonly Played[]): readonly number[];
  /** If there are so many, there is no more room. */
  most: number;
  /** In seconds: if nothing comes for so long, the turn is over, and the ending has nothing `played`. */
  patience: number;
}

export class Turn implements Try {
  readonly kind = "free";
  private readonly options: TurnOptions;
  private tell: Tell = () => {};
  private begin = 0;
  private time = -Infinity;
  private coming: Played[] = [];
  private readonly played: Played[] = [];
  private starts: readonly number[] = [];
  private ended = false;

  constructor(options: TurnOptions) {
    this.options = options;
  }

  start(seconds: number, tell: Tell): void {
    this.tell = tell;
    this.begin = seconds;
    this.time = seconds;
  }

  add(played: Played): void {
    if (played.seconds >= this.begin) this.coming.push(played);
  }

  addUnclear(): void {}

  addLost(): void {}

  setQuiet(): void {}

  advance(complete: number): void {
    if (this.ended) return;
    this.time = Math.max(this.time, complete);
    this.take(this.time);
    if (this.time >= this.until) this.end();
  }

  /** The child is done, or somebody stops it. */
  stop(): void {
    if (this.ended) return;
    this.take(Infinity);
    this.end();
  }

  private get until(): number {
    const { starts, options } = this;
    const last = starts.at(-1);
    if (last === undefined) return this.begin + options.patience;
    if (starts.length >= options.most) return last + RINGS_OUT;
    const steps = starts.slice(1).map((start, i) => start - starts[i]).sort((a, b) => a - b);
    const usual = steps[Math.floor(steps.length / 2)] ?? 0;
    return last + Math.min(LONGEST_SILENCE, Math.max(SILENCE, SILENT_STEPS * usual));
  }

  private take(until: number): void {
    const ready = this.coming.filter(({ seconds }) => seconds <= until).sort((a, b) => a.seconds - b.seconds);
    if (ready.length === 0) return;
    this.coming = this.coming.filter(({ seconds }) => seconds > until);
    this.played.push(...ready);
    this.starts = this.options.startsOf(this.played);
    for (const played of ready) this.tell({ what: "played", played });
  }

  private end(): void {
    this.ended = true;
    this.tell({ what: "end", ending: { ...endingOf([], [], Math.max(this.time, this.played.at(-1)?.seconds ?? this.time)), played: this.played } });
  }
}
