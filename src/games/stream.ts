// The river of "The rapids", without a browser: which hand plays on which bank, and where the raft drifts between the two. Why so: docs/GAMES.md.

import type { Expected } from "../judge/passage.ts";
import type { Lane } from "./stretches.ts";

/** The right hand plays on the upper bank, as its staff is there, and the left hand on the lower one. */
export type Bank = "upper" | "lower" | "both";

/** In units of the lane: how high the raft would be beside the fox of "The raft", whose deck is 1.6 times as wide; and how high the hedgehog is. */
export const RAFT = 1.45;
export const HEDGEHOG = 1.05;
/** In units, from the deck: how far down the paddle reaches, and up to where the lantern and the feathers are. */
export const BELOW = 0.56 * RAFT;
export const TOP = 1.32;
/** As `STANDS` in `adventure.ts`: from there each height is counted. */
const STANDS_ON = 0.08;
/** In distances of the lines, from the left end: so far the treble clef hangs down into the river. */
const CLEF = 3.2;
/** So many feathers find room on his back. */
export const FEATHERS = 8;

export interface Placed {
  readonly x: number;
  readonly note: Pick<Expected, "notes">;
}

export function bankOf({ notes }: Pick<Expected, "notes">): Bank {
  const [right, left] = (["right", "left"] as const).map((hand) => notes.some((note) => note.hand === hand));
  return right && left ? "both" : left ? "lower" : "upper";
}

/** The notes one after the other on the same bank, from the first to the last. */
export function turnsOn(notes: readonly Placed[]): { bank: Bank; from: number; to: number }[] {
  const turns: { bank: Bank; from: number; to: number }[] = [];
  for (const { x, note } of notes) {
    const bank = bankOf(note);
    const last = turns.at(-1);
    if (last?.bank === bank) last.to = x;
    else turns.push({ bank, from: x, to: x });
  }
  return turns;
}

/**
 * How high the deck is at each `x`, in units, as `Scene.way`. The raft drifts on the side of the hand which rests: there is no note in its way, and the fox on
 * its bank does not hide it. If both play, it keeps to the middle; so it does below one staff. At the beginning of a line it passes below the clef.
 */
export function courseOf({ left, top, bottom, unit, d, isBetween }: Lane, notes: readonly Placed[]): (x: number) => number {
  const low = BELOW - STANDS_ON;
  const high = Math.max(low, (bottom - top) / unit - TOP - STANDS_ON);
  const middle = (low + high) / 2;
  if (!isBetween) return () => middle;
  const turns = [
    { from: left, to: left + CLEF * d, high: low },
    ...turnsOn(notes).map(({ bank, ...turn }) => ({ ...turn, high: { upper: low, lower: high, both: middle }[bank] })),
  ];
  return (x) => {
    const next = turns.findIndex(({ from }) => from > x);
    const [here, there] = [turns.at(next < 0 ? -1 : Math.max(0, next - 1))!, next < 0 ? undefined : turns[next]];
    if (there === undefined || x <= here.to) return here.high;
    const share = (x - here.to) / (there.from - here.to);
    return here.high + (there.high - here.high) * share * share * (3 - 2 * share);
  };
}

/** One for each phrase which is won; if a song has more phrases than he can carry, in even steps. */
export const feathersAfter = (won: number, phrases: number): number => (phrases <= FEATHERS ? won : Math.floor((FEATHERS * won) / phrases));
