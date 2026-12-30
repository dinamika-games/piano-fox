// The slope of "The sledge ride", without a browser: where the snow lies high, where the bumps are, and where the sledge flies over the brook.
// Why so: docs/GAMES.md.

import type { Expected } from "../judge/passage.ts";
import type { Lane } from "./stretches.ts";

/** In units of the lane: how high the mother of the fox is, and how high the seat of the sledge is above the snow. */
export const MOTHER = 1.5;
export const SEAT = 0.32;
/** So much the riders rise with a note of their hand. */
export const RISES = 0.12;
/** As `STANDS` in `adventure.ts`: from there each height is counted. */
const STANDS_ON = 0.08;
/** Between two high staffs, the hill is not higher than this, or it would be too steep. */
const HIGHEST = 1.5;
/** In distances of the lines, from the lower one: so far the treble clef hangs down. Below it, the sledge begins at the foot of the hill. */
const CLEF = 1.5;
/** Of the way between two notes: how wide the brook is; and in units, how wide at most, how wide the way has to be, and how high one flies over it. */
const BROOK = 0.5;
const WIDEST = 2.4;
const LEAST = 2;
const FLIES = 0.5;
/** Before the brook, the sledge takes off, and it lands behind it: so far, as a part of the way between the notes. */
const TAKES_OFF = 0.12;
const LANDS = 0.92;

export interface Placed {
  readonly x: number;
  readonly note: Pick<Expected, "start" | "notes">;
}

export interface Slope {
  /** How high the snow is at `x`, in units above where the guests stand. */
  readonly snow: (x: number) => number;
  /** How high the seat of the sledge is there, as `Scene.way`. */
  readonly way: (x: number) => number;
  /** From one bank to the other. */
  readonly brook?: { readonly from: number; readonly to: number };
}

/** How high the snow may be so that nobody on the sledge touches the staff above. */
export const roomOf = ({ top, bottom, unit }: Pick<Lane, "top" | "bottom" | "unit">): number => Math.max(0, Math.min(HIGHEST, (bottom - top) / unit - STANDS_ON - SEAT - MOTHER - RISES));

/** The beat at each `x`, evenly between the notes, as the sledge glides (`driftAt`). */
function beatAt(notes: readonly Placed[], x: number): number {
  const next = notes.findIndex((note) => note.x > x);
  if (next === 0) return notes[0].note.start;
  if (next < 0) return notes.at(-1)?.note.start ?? 0;
  const [here, there] = [notes[next - 1], notes[next]];
  return here.note.start + ((there.note.start - here.note.start) * (x - here.x)) / (there.x - here.x);
}

/**
 * From the clef up to the first note, and from there down to the last one. The bumps lie between the beats, so the sledge is down with each beat.
 * `bumps`: how high they are, in units. `hasBrook`: at the widest gap, the sledge flies over a brook, and lands before the next note is due.
 */
export function slopeOf(lane: Lane, notes: readonly Placed[], bumps: number, hasBrook = false): Slope {
  const { left, unit, d, isBetween } = lane;
  const room = roomOf(lane);
  const foot = isBetween ? Math.max(0, room - (CLEF * d) / unit) : 0;
  const [first, last] = [notes.at(0)?.x ?? left, notes.at(-1)?.x ?? left];
  const start = Math.min(left + 1.7 * unit, first);
  const snow = (x: number): number => {
    if (x < first) {
      const share = Math.max(0, x - start) / Math.max(1, first - start);
      return foot + (room - foot) * smooth(Math.min(1, share));
    }
    const base = room * (1 - smooth(Math.min(1, (x - first) / Math.max(1, last - first))));
    return Math.min(room, base + bumps * 0.5 * (1 - Math.cos(2 * Math.PI * beatAt(notes, x))));
  };
  const widest = notes.slice(1).map((note, i) => ({ from: notes[i].x, to: note.x })).reduce((one, other) => (other.to - other.from > one.to - one.from ? other : one), { from: 0, to: 0 });
  const wide = widest.to - widest.from;
  if (!hasBrook || wide < LEAST * unit) return { snow, way: (x) => snow(x) + SEAT };
  const [middle, half] = [(widest.from + widest.to) / 2, Math.min(WIDEST * unit, BROOK * wide) / 2];
  const [off, on] = [widest.from + TAKES_OFF * wide, widest.from + LANDS * wide];
  const way = (x: number) => {
    if (x <= off || x >= on) return snow(x) + SEAT;
    const share = (x - off) / (on - off);
    return Math.min(room, snow(off) + (snow(on) - snow(off)) * share + 4 * FLIES * share * (1 - share)) + SEAT;
  };
  return { snow, way, brook: { from: middle - half, to: middle + half } };
}

const smooth = (share: number) => share * share * (3 - 2 * share);

/** In beats: how long a rider is up after a note of its hand, and at most which part of the way to the next one. */
const UP = 0.45;
/**
 * How high the rider of this hand is at this beat, from 0 to 1: the mother rises with the left hand and pushes, the mouse with the right one.
 */
export function riseAt(starts: readonly number[], beat: number): number {
  const next = starts.findIndex((start) => start > beat);
  const last = starts[(next < 0 ? starts.length : next) - 1];
  if (last === undefined) return 0;
  const long = next < 0 ? UP : Math.min(UP, 0.9 * (starts[next] - last));
  const share = (beat - last) / long;
  return share >= 1 ? 0 : Math.sin(Math.PI * share);
}
export const startsOf = (notes: readonly Pick<Expected, "start" | "notes">[], hand: "left" | "right"): number[] => notes.filter((note) => note.notes.some((one) => one.hand === hand)).map(({ start }) => start);
