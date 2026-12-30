// The paths of the badger's sett, for "The badger's maze": they go up where the tune goes up, and down where it goes down. At each note is a fork: one
// turn goes on to the next note, and the other one is a dead end. Knows no browser. Why so: docs/GAMES.md.

import type { Note, Song } from "../music/song.ts";

/** How high the paths lie above the ground, in units of the lane. */
export const FLOORS = [0.2, 0.75, 1.3] as const;
const TOP = FLOORS.length - 1;

/** How bad it is if a path stays level though the tune moves, goes the other way, or lies one floor off from where the tone would be. */
const LEVEL = 1;
const WRONG_WAY = 100;
const OFF = 0.1;

/**
 * On which floor each of these tones is, from 0: the same tone again on the same one, a higher one never below the last, and level only where the floors
 * do not suffice.
 */
export function floorsOf(keys: readonly number[]): number[] {
  const [low, high] = [Math.min(...keys), Math.max(...keys)];
  const wish = (key: number) => (high === low ? 1 : (TOP * (key - low)) / (high - low));
  const stepCost = (move: number, floors: number) => (Math.sign(move) === Math.sign(floors) ? 0 : floors === 0 ? LEVEL : WRONG_WAY);
  let ways = FLOORS.map((): { cost: number; floors: number[] } => ({ cost: 0, floors: [] }));
  keys.forEach((key, i) => {
    ways = FLOORS.map((_, floor) => {
      const all = ways.map(({ cost, floors }) => ({ floors, cost: cost + (i === 0 ? 0 : stepCost(key - keys[i - 1], floor - floors[i - 1])) }));
      const best = all.reduce((one, other) => (other.cost < one.cost ? other : one));
      return { cost: best.cost + OFF * (floor - wish(key)) ** 2, floors: [...best.floors, floor] };
    });
  });
  return ways.reduce((one, other) => (other.cost < one.cost ? other : one)).floors;
}

/** For each note of the song; of what is struck together, the highest one counts. */
export function floorsIn(song: Song): Map<Note, number> {
  const found = new Map<Note, number>();
  for (const { notes } of song.phrases) {
    const starts = [...new Set(notes.map(({ start }) => start))];
    const groups = starts.map((at) => notes.filter(({ start }) => start === at));
    const floors = floorsOf(groups.map((group) => Math.max(...group.map(({ key }) => key))));
    groups.forEach((group, i) => group.forEach((note) => found.set(note, floors[i])));
  }
  return found;
}

/** A point of a path; `high` in units above the ground. */
export interface Turn {
  readonly x: number;
  readonly high: number;
}
export interface Fork {
  readonly x: number;
  /** From this note to the next one, or to the end of the line. */
  readonly on: readonly Turn[];
  /** Where a wrong tone leads; none where there is no room for it. */
  readonly astray?: readonly Turn[];
}

/** In parts of the way to the next note: the turn, and the dead end. */
const TURNS = [0.28, 0.42] as const;
const ENDS = 0.68;
/** In units: a dead end needs so much from its note to the next one, and is so long at most. */
const NEEDS = 3;
const LONGEST = 3.2;

/** `floors` for each of the notes; `right`: where the last path ends. */
export function forksOf(notes: readonly { readonly x: number }[], floors: readonly number[], right: number, unit: number): Fork[] {
  return notes.map(({ x }, i) => {
    const [floor, next] = [floors[i], floors[i + 1] ?? floors[i]];
    const end = notes[i + 1]?.x ?? right;
    const gap = Math.min(end - x, LONGEST * unit / ENDS);
    const [turns, turned] = TURNS.map((share) => x + share * gap);
    const along = (to: number, until: number): Turn[] => [
      { x, high: FLOORS[floor] },
      ...(to === floor ? [] : [{ x: turns, high: FLOORS[floor] }, { x: turned, high: FLOORS[to] }]),
      { x: until, high: FLOORS[to] },
    ];
    // Where the way goes straight on, the dead end turns off, and the other way round.
    const other = next !== floor ? floor : floor === 0 || (floor < TOP && i % 2 === 0) ? floor + 1 : floor - 1;
    return { x, on: along(next, end), ...(gap < NEEDS * unit ? {} : { astray: along(other, x + ENDS * gap) }) };
  });
}

/** How high one is at `x` on a way of such points, and level before and behind it. */
export function highAt(turns: readonly Turn[], x: number): number {
  const next = turns.findIndex((turn) => turn.x > x);
  if (next < 0) return turns.at(-1)?.high ?? FLOORS[0];
  if (next === 0) return turns[0].high;
  const [from, to] = [turns[next - 1], turns[next]];
  return from.high + ((to.high - from.high) * (x - from.x)) / (to.x - from.x);
}

/** The whole way of a line. */
export const wayOf = (forks: readonly Fork[]): Turn[] => forks.flatMap(({ on }) => on);

const LOUD = new Set(["ff", "sfz"]);
/** Where the badger wakes up: the first loud stroke of the song; if it has none, the last phrase begins with it. */
export function strokeIn(song: Song): { note: Note; phrase: number } {
  for (const [phrase, { written, notes }] of song.phrases.entries()) {
    for (const item of Object.values(song.written.phrases[written].items).flat()) {
      if (item.kind !== "notes" || !item.marks.some((mark) => LOUD.has(mark))) continue;
      const note = notes.find(({ places }) => item.notes.some(({ place }) => place.from === places[0].from));
      if (note !== undefined) return { note, phrase };
    }
  }
  return { note: song.phrases.at(-1)!.notes[0], phrase: song.phrases.length - 1 };
}
