// How quickly a child reads, for a game which compares it with itself on an earlier day, as "Goose chase" does. It hurries nobody: it is only
// looked at when all is won. What is measured, and why it is fair: docs/REPETITION.md, "The pace". Knows no browser.

import type { Source } from "../input/played.ts";
import type { NoteVerdict } from "./try.ts";

/** What one played on. The microphone answers later than the others, and on a screen one looks for the keys: so each is only compared with itself. */
export type PlayedOn = "microphone" | "midi" | "keys";
const PLAYED_ON: Readonly<Record<Source, PlayedOn>> = { microphone: "microphone", midi: "midi", "computer keys": "keys", screen: "keys" };
export const WAYS_TO_PLAY: readonly PlayedOn[] = ["microphone", "midi", "keys"];

/** In seconds: whoever needs longer has done something else. It still counts as a long time. */
const LONGEST = 60;
/** With fewer notes, we do not know the pace. */
const LEAST_NOTES = 16;
/** More are not kept: whoever needs so many rounds is measured by the last ones. */
const MOST_NOTES = 200;
/** A note took long if it needed so many times the usual time, once so many are known. */
const SLOW = 1.6;
const KNOWN = 8;

/** Plain data, to be kept with the game. */
export interface TimesState {
  on: PlayedOn;
  /** In seconds, of each note in the phrases played to their end. */
  times: number[];
}

/** Where the pace of earlier days is kept. */
export interface PaceShelf {
  /** In seconds for a note, on the last day before today; `undefined`: there is none to compare with. */
  earlier(on: PlayedOn): number | undefined;
  add(on: PlayedOn, seconds: number): void;
}

/** Both in seconds for a note. */
export interface Compared {
  today: number;
  earlier?: number;
}

/** Joins the rules, which measure, the page, which knows the shelf, and the game, which shows it. */
export class PaceBook {
  /** What came of the last game; `undefined`: too little was heard clearly. */
  compared: Compared | undefined;
  private shelf: PaceShelf | undefined;

  /** Before the game begins. Without a shelf, nothing is compared. */
  open(shelf: PaceShelf | undefined): void {
    this.shelf = shelf;
  }

  /** All is won. */
  close(pace: { on: PlayedOn; seconds: number } | undefined): void {
    this.compared = pace && { today: pace.seconds, earlier: this.shelf?.earlier(pace.on) };
    if (pace !== undefined) this.shelf?.add(pace.on, pace.seconds);
  }
}

export function median(values: readonly number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const middle = sorted.length >> 1;
  return sorted.length % 2 === 1 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
}

/**
 * The time from one right strike to the next one. Both are moments of the strikes themselves, so it matters neither how late the microphone
 * answers, nor how slow the device is.
 */
export class Times {
  private on: PlayedOn;
  private times: number[];
  /** Of the present phrase: they count when it was played to its end, as after a pause the same notes come again. */
  private present: number[] = [];
  /** When the last note was right. `undefined`: from there on, nothing can be measured. */
  private last: number | undefined;

  /** `state`: from an earlier one. */
  constructor(state?: unknown) {
    const { on, times } = (typeof state === "object" && state !== null ? state : {}) as Partial<Record<keyof TimesState, unknown>>;
    const isUsable = Array.isArray(times) && times.every((one) => typeof one === "number" && one >= 0 && one <= LONGEST);
    this.on = WAYS_TO_PLAY.find((one) => one === on) ?? "microphone";
    this.times = isUsable ? times.slice(-MOST_NOTES) : [];
  }

  get state(): TimesState {
    return { on: this.on, times: [...this.times] };
  }

  /** The usual time, also if a few notes took very long; `undefined`: too few. */
  get pace(): { on: PlayedOn; seconds: number } | undefined {
    return this.times.length < LEAST_NOTES ? undefined : { on: this.on, seconds: Math.round(100 * median(this.times)) / 100 };
  }

  /** Returns whether this note was right, but took long. A wrong key before it costs the time which it took, and nothing else. */
  hear({ result, played, seconds }: NoteVerdict): boolean {
    // NOTE: The child may have been right long ago, so nobody knows how long it needed for this note.
    if (result === "not sure") this.last = undefined;
    if (result !== "right") return false;
    const [strike] = played;
    if (strike !== undefined && PLAYED_ON[strike.source] !== this.on) {
      this.on = PLAYED_ON[strike.source];
      this.times = [];
      this.present = [];
      this.last = undefined;
    }
    const { last } = this;
    this.last = seconds;
    if (last === undefined) return false;
    const time = Math.min(LONGEST, Math.max(0, Math.round(100 * (seconds - last)) / 100));
    const known = [...this.times, ...this.present];
    this.present.push(time);
    return known.length >= KNOWN && time > SLOW * median(known);
  }

  /** Until the next right note, nothing is measured: at the beginning of a try, or if the key is shown, as then nobody has to read. */
  skip(): void {
    this.last = undefined;
  }

  /** The try is over. */
  end(isComplete: boolean): void {
    if (isComplete) this.times = [...this.times, ...this.present].slice(-MOST_NOTES);
    this.present = [];
    this.last = undefined;
  }
}
