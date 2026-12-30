// The way of a big adventure: which scene belongs to which phrase, where its lane is on the screen, and where the guest is on it at each
// beat. Knows no browser. How it is used: docs/GAMES.md, "The big adventures".

import type { LinePlace } from "../music/sheet.ts";

/** A strip along a line of music where no note is, in CSS pixels. */
export interface Lane {
  readonly left: number;
  readonly right: number;
  readonly top: number;
  readonly bottom: number;
  /** All which stands on it is measured by this: the lane is `ROOM` of them high, or what its game has asked for. On a phone, it is the distance of the lines of the music. */
  readonly unit: number;
  /** The distance of the lines of the music, by which its signs are measured. */
  readonly d: number;
  /** It lies between the two staffs, and all on it is behind the notes. */
  readonly isBetween?: true;
}

/** In distances of the lines: so much a game has below the notes on one staff (`room` of *The run*). */
export const ROOM = 2.2;
/** Where the screen has room left, the lane is higher, up to this. */
const HIGHEST = 3.5;
/** A lower lane would be too small to make anything out. */
const LEAST = 1.5;
/** So much above its staff belongs to the next line: the fox stands there on the clef, and the fingers. */
const ABOVE = 5;
/** Between two staffs, in distances of the lines: how much is left free at each of them, and how large the unit of the lane is at most. */
const SHORE = 0.2;
const LARGEST = 1.6;

/** The scenes follow each other in even steps, as the friends of the concert do. With fewer phrases than scenes, some are left out. */
export const sceneOf = (phrase: number, phrases: number, scenes: number): number => Math.min(scenes - 1, Math.floor((scenes * phrase) / Math.max(1, phrases)));

/**
 * The lane below each of these lines, all equally high. On one staff, the game has asked for this room. With two staffs, nobody can: the notes come
 * first, so there is only a lane where the screen has room left below them, and else `undefined`. `floor`: here the ground begins. `room`: as `ROOM`, if the game has asked for more.
 *
 * `isBetween`: with two staffs, it lies between them instead. That is there on each screen, as they have to be apart anyway, by at least 5 distances of the lines.
 */
export function lanesOf(lines: readonly LinePlace[], floor: number, room = ROOM, isBetween = false): (Lane | undefined)[] {
  if (isBetween && lines.some(({ second }) => second !== undefined)) {
    return lines.map(({ left, right, top: upper, second, lineDistance: d }) => {
      if (second === undefined) return undefined;
      const [top, bottom] = [upper + (4 + SHORE) * d, second - SHORE * d];
      return { left, right, top, bottom, unit: Math.min(LARGEST * d, (bottom - top) / room), d, isBetween: true };
    });
  }
  const places = lines.map(({ left, right, end, second, lineDistance: d }) => {
    const top = second === undefined ? end - room * d : end;
    const next = lines.filter((other) => other.top > end && other.left < right && left < other.right).map((other) => other.top - ABOVE * d);
    const free = Math.min(top + Math.max(HIGHEST, room) * d, floor, ...next) - top;
    const height = second === undefined ? Math.max(room * d, free) : free;
    return height < LEAST * d ? undefined : { left, right, top, height, d };
  });
  const height = Math.min(...places.flatMap((place) => place?.height ?? []));
  return places.map((place) => place && { left: place.left, right: place.right, top: place.top, bottom: place.top + height, unit: height / room, d: place.d });
}

/** Where the guest is to be when a note is due. Without a lane, the note is not to be seen now. */
export interface Stop {
  readonly start: number;
  readonly x: number;
  readonly lane?: Lane;
}
export interface GuestPlace {
  readonly x: number;
  readonly lane: Lane;
  /** From 0 to 1 and back in each hop. */
  readonly high: number;
}

/** In beats: so long a hop takes at most, and which part of a short note. */
const HOP = 0.55;
const SHORT_HOP = 0.7;
/** How high it hops on its place with each beat of the count-in. */
const COUNTS = 0.3;

/**
 * One hop for each note, and it lands when this is due: so the guest is the beat which one sees, never faster and never slower. In the count-in it
 * hops where it stands, at `from`. `undefined`: nothing of its way is to be seen.
 */
export function guestAt(stops: readonly Stop[], beat: number, from: Omit<Stop, "start">): GuestPlace | undefined {
  const next = stops.findIndex(({ start }) => start > beat);
  const [here, there] = [next === 0 ? from : stops.at(next < 0 ? -1 : next - 1), next < 0 ? undefined : stops[next]];
  const stands = here?.lane && { x: here.x, lane: here.lane, high: 0 };
  if (there === undefined) return stands;
  const takes = next === 0 ? HOP : Math.min(HOP, SHORT_HOP * (there.start - stops[next - 1].start));
  const share = 1 - (there.start - beat) / takes;
  if (share < 0) {
    const counts = beat - Math.floor(beat);
    return next === 0 && stands !== undefined && counts < 0.5 ? { ...stands, high: COUNTS * Math.sin(2 * Math.PI * counts) } : stands;
  }
  return onTheWay(here, there, share, Math.sin(Math.PI * share));
}

/** In beats: so long before the first note a raft casts off. */
const CASTS_OFF = 1;

/** The same for who glides, as on a raft: evenly from note to note, and at each one when it is due. */
export function driftAt(stops: readonly Stop[], beat: number, from: Omit<Stop, "start">): GuestPlace | undefined {
  const next = stops.findIndex(({ start }) => start > beat);
  const there = stops.at(next);
  if (there === undefined) return undefined;
  if (next < 0) return there.lane && { x: there.x, lane: there.lane, high: 0 };
  const here = next === 0 ? { ...from, start: there.start - CASTS_OFF } : stops[next - 1];
  return onTheWay(here, there, Math.max(0, (beat - here.start) / (there.start - here.start)), 0);
}

function onTheWay(here: Omit<Stop, "start"> | undefined, there: Stop, share: number, high: number): GuestPlace | undefined {
  if (here?.lane === there.lane && here?.lane !== undefined) return { x: here.x + (there.x - here.x) * share, lane: here.lane, high };
  // To another line: out on the right, and in on the left.
  if (here?.lane !== undefined && (share < 0.5 || there.lane === undefined)) return { x: here.x + (here.lane.right - here.x) * Math.min(1, 2 * share), lane: here.lane, high };
  return there.lane && { x: there.lane.left + (there.x - there.lane.left) * Math.max(0, 2 * share - 1), lane: there.lane, high };
}

/** The middle of the gaps which have this width free between what stands at the notes; `taken` is that of a sign there. */
export function gapsBetween(notes: readonly { x: number }[], width: number, taken: number): number[] {
  return notes.slice(1).flatMap(({ x }, i) => (x - notes[i].x >= width + taken ? [(x + notes[i].x) / 2] : []));
}
