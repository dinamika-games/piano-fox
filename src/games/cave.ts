// The cave of the "Sleeping bear": where a bear sleeps, how large it is, when the fox hops, and whether a clap wakes a bear. Knows no browser.
// Why it is laid out so: docs/GAMES.md, "Sleeping bear".

import type { Found, Leg, Point } from "../game/foxactor.ts";
import { THINGS } from "../game/things.ts";
import type { Beat } from "../judge/beat.ts";
import type { Passage } from "../judge/passage.ts";
import type { NoteVerdict } from "../judge/try.ts";
import type { HeadPlace } from "../music/sheet.ts";

/** The stems go up 3.5 distances of the lines; the ground of the cave is just above them. As the way in "Hurdles". */
const WAY = 4.4;
/** In distances of the lines: how high the fox is. */
export const FOX = 2.8;

/** Beats are not exact. */
const EXACT = 1e-6;
/** In beats: a shorter rest is only the end of a tone. At the end of a phrase, nothing counts in the last half beat (`InTime`), so a rest has to be longer there. */
const SHORTEST = 0.5;
/** In beats: a clap so close to a note belongs to it, and wakes nobody. As far as a clap may be off the beat (`WIDE` in `../judge/timing.ts`). */
const CLOSE = 0.25;

/** In beats: so long a hop takes at most, and which part of a short note. What is left of the note, the fox stands still already. */
const HOP = 0.56;
const SHORT_HOP = 0.66;
/** In beats: so long before its first note, the fox is in the next line, so that the eyes are there in time. */
const COMES_IN = 1;

/** By the length of the rest in beats: how large the bear is, 1 for its usual size beside the fox. */
const sizeFor = (beats: number) => (beats < 1 - EXACT ? 0.7 : beats < 2 - EXACT ? 0.9 : 1.1);
/** If there is little room, it is smaller, but never less than this. */
const SMALLEST = 0.45;
/** In heights of the fox: from its middle to the tip of its nose, and room for half of it. */
const NOSE = 0.55;
const HALF = 0.65;
/** In heights of the fox: so far before the first note of a line it begins. */
const BEFORE = 1.3;

/** A rest, as one hears it: signs next to each other are one. In beats of the passage. */
export interface Silence {
  from: number;
  until: number;
  /** The numbers of the notes beside it; `undefined` at the start and at the end. */
  after?: number;
  before?: number;
}

/** All rests of a passage in which one could clap by mistake. NOTE: By the notes and not by the signs, as those of two hands are mixed in `rhythmOf`. */
export function silencesOf({ notes, length }: Pick<Passage, "notes" | "length">): Silence[] {
  const silences: Silence[] = [];
  let [from, after] = [0, undefined as number | undefined];
  for (const { index, start, length: lasts } of notes) {
    if (start - from >= SHORTEST - EXACT) silences.push({ from, until: start, after, before: index });
    [from, after] = [start + lasts, index];
  }
  if (length - from > SHORTEST + EXACT) silences.push({ from, until: length, after });
  return silences;
}

/** In which of them this beat is, if it is not close to a note. So a clap which is early or late, or a double one, wakes no bear. */
export function silenceAt(silences: readonly Silence[], { notes }: Pick<Passage, "notes">, beat: number): number | undefined {
  const found = silences.findIndex(({ from, until, after, before }) => {
    const first = after === undefined ? -Infinity : Math.max(from - CLOSE, notes[after].start + CLOSE);
    return beat >= first - EXACT && beat < (before === undefined ? Infinity : until - CLOSE + EXACT);
  });
  return found < 0 ? undefined : found;
}

/**
 * The beat of the passage on which a clap was. `delay`: in seconds, so much later than it should be a clap is heard; only for one after the last note, as the
 * judge does not take it out there.
 */
export function beatOfClap({ note, offset, seconds }: Pick<NoteVerdict, "note" | "offset" | "seconds">, beat: Beat, delay: number): number {
  return note !== undefined && offset !== undefined ? note.start + offset / beat.length : beat.beatAt(seconds - delay);
}

/** Where a silence is written. If that is at the end of a line and at the start of the next one, these are two of them, and each has a bear. */
export interface Signs {
  silence: number;
  places: readonly HeadPlace[];
  /** On the line of the note before it, and on that of the note after it. */
  isAfter: boolean;
  isBefore: boolean;
}

export interface Bear extends Point {
  /** Which of the `signs`. */
  signs: Signs;
  /** As `foxHeight` of `createThing`. */
  height: number;
  /** Its rest: the middle of the signs, on the height of the notes; and how far they reach down from there. */
  sign: Point;
  bottom: number;
}
export interface Cave {
  /** How high the fox is, in pixels. */
  fox: number;
  lineDistance: number;
  /** For each note as far as they are known, where the fox lands when it is clapped. */
  spots: readonly (Point & { row: number })[];
  /** Where the fox begins in each line; and the height of the notes. */
  rows: readonly (Point & { notes: number })[];
  bears: readonly Bear[];
}

/** `heads`: as far as they are known, see `courseOf`. `width` is that of the screen. */
export function caveOf(silences: readonly Silence[], heads: readonly (HeadPlace | undefined)[], signs: readonly Signs[], width: number): Cave | undefined {
  const hidden = heads.indexOf(undefined);
  const places = heads.slice(0, hidden < 0 ? heads.length : hidden) as HeadPlace[];
  if (places.length === 0) return undefined;
  const { lineDistance } = places[0];
  const fox = FOX * lineDistance;
  const spots: (Point & { row: number })[] = [];
  const rows: (Point & { notes: number })[] = [];
  const isOnLine = (one: HeadPlace, other: HeadPlace) => Math.abs(one.y - other.y) <= lineDistance;
  places.forEach((place, i) => {
    const ground = place.y - WAY * lineDistance;
    if (i === 0 || !isOnLine(place, places[i - 1]) || place.x <= places[i - 1].x) {
      // If the line begins with a rest, the fox stands before the bear.
      const isRest = signs.some(({ silence, isBefore }) => isBefore && silences[silence].before === i);
      rows.push({ x: isRest ? HALF * fox : Math.max(HALF * fox, place.x - BEFORE * fox), y: ground, notes: place.y });
    }
    spots.push({ x: place.x, y: ground, row: rows.length - 1 });
  });

  const wide = THINGS["bear-asleep"].size[0];
  const bears = signs.flatMap((own): Bear[] => {
    const { from, until, after, before } = silences[own.silence];
    const row = spots[(own.isBefore ? before : after) ?? -1]?.row;
    if (row === undefined) return [];
    const all = own.places.map(({ x }) => x);
    const x = (Math.min(...all) + Math.max(...all)) / 2;
    /** Lines may lie next to each other, too: then the fox goes on along both of them. */
    const beside = (i: number | undefined, side: number) => (i !== undefined && spots[i]?.row === row && Math.sign(spots[i].x - x) === side ? spots[i].x : undefined);
    const left = (beside(after, -1) ?? rows[row].x) + NOSE * fox;
    const right = beside(before, 1) ?? width;
    const height = fox * Math.max(SMALLEST, Math.min(sizeFor(until - from), (right - left) / (wide * fox)));
    const half = (wide * height) / 2;
    const { y, notes } = rows[row];
    const bottom = Math.max(...own.places.map((sign) => sign.y + sign.height / 2)) - notes;
    return [{ signs: own, height, x: Math.max(left + half, Math.min(right - half, x)), y, sign: { x, y: notes }, bottom }];
  });
  return { fox, lineDistance, spots, rows, bears };
}

/** In beats: how long the fox is in the air at this note. */
export function hopOf({ notes, length }: Pick<Passage, "notes" | "length">, index: number): number {
  const { start, length: lasts } = notes[index];
  return Math.min(HOP, SHORT_HOP * Math.min(lasts, (notes[index + 1]?.start ?? length) - start));
}

/**
 * The whole way of a try, by the beat alone: when a note is due, the fox hops onto it, whether somebody claps or not. Else it stands, and so it is still in each
 * rest. `now` tells the present cave. `still`: for who asked for less motion, it is simply there.
 */
export function hopsOf(passage: Passage, beat: Beat, now: () => Cave | undefined, still = false): Leg[] {
  const cave = now();
  if (cave === undefined) return [];
  const find = (what: (cave: Cave) => Point | undefined): Found => ({
    find: () => {
      const present = now();
      return present && what(present);
    },
  });
  const legs: Leg[] = [];
  let here = find((one) => one.rows[0]);
  let free = -Infinity;
  cave.spots.forEach(({ row, x }, i) => {
    const due = beat.secondsAt(passage.notes[i].start);
    const lands = due + hopOf(passage, i) * beat.length;
    if (i > 0 && row !== cave.spots[i - 1].row) {
      const comes = Math.max(free, due - COMES_IN * beat.length);
      const start = find((one) => one.rows[row]);
      legs.push({ how: "appear", to: start, from: comes, until: comes, still: here });
      here = start;
    }
    const from = i > 0 && row === cave.spots[i - 1].row ? cave.spots[i - 1].x : cave.rows[row].x;
    const to = find((one) => one.spots[i]);
    legs.push(still ? { how: "appear", to, from: due, until: due, still: here } : { how: "leap", to, from: due, until: lands, higher: Math.min(0.3, Math.max(0, 0.1 * ((x - from) / cave.fox - 1))), still: here });
    here = to;
    free = lands;
  });
  return legs;
}
