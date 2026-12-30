// Which tone calls in *Hide and seek* (DESIGN.md, sections 3 and 4): each of the eight white keys of an octave from a C on, once,
// in an order drawn by lot. The child guesses until it has found the key. The choices are in docs/REPETITION.md. Knows no browser.

import type { Passage } from "./passage.ts";
import type { RoundChange } from "./rounds.ts";
import type { News } from "./try.ts";

/** From middle C to the C above it, so with both. */
export const OCTAVE: readonly number[] = [60, 62, 64, 65, 67, 69, 71, 72];
/** The same for the left hand: from the C below middle C up to it. */
export const LOW_OCTAVE: readonly number[] = OCTAVE.map((key) => key - 12);
/** After so many wrong keys at one call, as many as there are burrows, the animal comes out by itself, so that nobody gets stuck. */
export const MOST_WRONG = OCTAVE.length;

export interface DrawnCallsOptions {
  /** Which ones call, from low to high. */
  tones: readonly number[];
  /** From 0 to 1, as `Math.random`. */
  random?: () => number;
}

/** Plain data, to be kept with the session of the child. */
export interface DrawnCallsState {
  /** The tones which have not been found yet, in the order in which they call. */
  open: number[];
}

/**
 * In beats: how long a tone sounds. The microphone does not count until 0.1 to 0.25 s after its end, so a longer one would hide the answer of a
 * quick child. With the time in which the damper falls, one hears it for nearly a second.
 */
const SOUNDS = 0.7;

/** What sounds, and is then to be found. */
export function callPassage(call: number): Passage {
  return { notes: [{ index: 0, keys: [call], start: 0, length: SOUNDS, notes: [], phrase: 0 }], length: 1, beatsPerBar: 4, upbeat: 0 };
}

export class DrawnCalls {
  private readonly tones: readonly number[];
  private open: number[];

  constructor({ tones, random = Math.random }: DrawnCallsOptions, state?: unknown) {
    if (tones.length === 0) throw new Error("There is no tone to call.");
    this.tones = tones;
    this.open = restored(state, tones) ?? shuffled(tones, random);
  }

  /** `undefined`: all are found. */
  get passage(): Passage | undefined {
    const [call] = this.open;
    return call === undefined ? undefined : callPassage(call);
  }

  /** From low to high. */
  get found(): readonly number[] {
    return this.tones.filter((key) => !this.open.includes(key));
  }

  get progress(): { won: number; of: number } {
    return { won: this.found.length, of: this.tones.length };
  }

  get state(): DrawnCallsState {
    return { open: [...this.open] };
  }

  hear(news: News): RoundChange | undefined {
    if (news.what !== "end") return undefined;
    const { open, mistakes } = news.ending;
    // Whoever only made a break hears the same call again.
    if (open.length > 0 && mistakes.length < MOST_WRONG) return "stopped";
    this.skip();
    return this.open.length === 0 ? "all won" : "won";
  }

  skip(): void {
    this.open.shift();
  }
}

/** NOTE: The first version (29 December 2026) kept something else, for fewer tones in several steps. Such a game begins anew, as does one which is damaged. */
function restored(state: unknown, tones: readonly number[]): number[] | undefined {
  const { open } = (typeof state === "object" && state !== null ? state : {}) as Partial<Record<keyof DrawnCallsState, unknown>>;
  return Array.isArray(open) && new Set(open).size === open.length && open.every((key) => tones.includes(key)) ? [...open] : undefined;
}

function shuffled(tones: readonly number[], random: () => number): number[] {
  const left = [...tones];
  return tones.map(() => left.splice(Math.floor(random() * left.length), 1)[0]);
}
