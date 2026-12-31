// How long a child needs for each note, for a game for reading as "Goose chase": a note which took long comes more often. It hurries nobody, and nothing of
// it is shown. What is measured: docs/REPETITION.md, "The pace". Knows no browser.

import type { Source } from "../input/played.ts";
import type { NoteVerdict } from "./try.ts";

/** What one played on. The microphone answers later than the others, and on a screen one looks for the keys: so each is only compared with itself. */
export type PlayedOn = "microphone" | "midi" | "keys";
const PLAYED_ON: Readonly<Record<Source, PlayedOn>> = { microphone: "microphone", midi: "midi", "computer keys": "keys", screen: "keys" };
export const WAYS_TO_PLAY: readonly PlayedOn[] = ["microphone", "midi", "keys"];

/** In seconds: whoever needs longer has done something else. It still counts as a long time. */
const LONGEST = 60;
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
