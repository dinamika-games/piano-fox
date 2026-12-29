// The way of the fox in "Hurdles": which hurdle belongs to which note, where it stands, and when the fox runs and leaps.
// Knows no browser. Why it is laid out so: docs/GAMES.md, "Hurdles".
//
// The notes stand still, as they are engraved, and the fox comes to them. So its speed follows the engraving, in which a half
// note is not twice as wide as a quarter: who only watches the way to the next hurdle cannot tell when it is due.

import type { Found, Leg, Point } from "../game/foxactor.ts";
import type { Track } from "../game/stageplan.ts";
import type { Beat } from "../judge/beat.ts";
import type { Expected, Passage } from "../judge/passage.ts";
import type { HeadPlace } from "../music/sheet.ts";

export type Obstacle = "small" | "hurdle" | "brook";

/** The stems go up 3.5 distances of the lines; the way of the fox is just above them. Below are the marks. */
const WAY = 4.4;
export const TRACK: Track = { above: 8.6, below: 3.3, fox: 2.8 };

/** In beats, from one leap to the next: so much of it the fox is in the air, if there is time. */
const FLIGHT = 0.56;
/** Of two eighths, so much of the time. Some steps must stay between two leaps. */
const SHORT_FLIGHT = 0.66;
/** In beats: a long leap ends so long before the next note. */
const BEFORE_NEXT = 0.44;
/** In beats. A whole note has a broader brook, but in a longer flight the fox would only hang in the air. */
const LONGEST_FLIGHT = 2.4;
/** In heights of the fox: how wide it leaps at most over a hurdle, and at least over a brook. */
const WIDEST = 1.9;
const NARROWEST_BROOK = 1.5;
const WIDEST_BROOK = 4.5;
/** In heights of the fox: the bank from which it leaps lies so far before the note. */
const BANK = 0.35;
/** In heights of the fox: room for half of it. */
const HALF = 0.65;
/** In beats: so long it runs up to the first note. */
const RUN_UP = 1.5;
/** In heights of the fox: so far it gallops in a beat (`travel` in public/fox/run.json). */
const GALLOP = 1.553;
/** In distances of the lines, if no two notes tell how wide a beat is. */
const USUAL_BEAT = 3.5;
/** In beats: so long before its first note, the fox comes in at the next line. */
const COMES_IN = 1;

/** By the length of the note alone. Longer than a hurdle: the brook, as long as the leap. */
export function obstacleOf({ length }: Pick<Expected, "length">): Obstacle {
  return length < 1 - 1e-6 ? "small" : length < 2 - 1e-6 ? "hurdle" : "brook";
}

/** In beats: how long the fox is in the air at this note. */
export function flightOf({ start, length }: Pick<Expected, "start" | "length">, next: Pick<Expected, "start"> | undefined): number {
  const free = next === undefined ? length : next.start - start;
  const own = Math.min(length, free);
  if (own < 1 - 1e-6) return SHORT_FLIGHT * own;
  return own < 2 - 1e-6 ? FLIGHT : Math.min(LONGEST_FLIGHT, own - BEFORE_NEXT);
}

export interface Spot {
  obstacle: Obstacle;
  /** The number of its line on the screen, from the top. */
  row: number;
  takeOff: Point;
  landing: Point;
  /** Where the obstacle stands: over the note, or for a brook, from the note on. */
  middle: Point;
}
export interface Row {
  start: Point;
  end: Point;
  /** Beyond the edges of the screen, for the way from one line to the next. */
  before: Point;
  after: Point;
}
export interface Course {
  /** How high the fox is, in pixels. */
  fox: number;
  spots: readonly Spot[];
  rows: readonly Row[];
}

/**
 * As far as the places of the notes are known: on a phone held upright, a later line may come only when the first one was left.
 * `undefined` if there is none. `width` is that of the screen, in the pixels of `heads`.
 */
export function courseOf({ notes, length }: Passage, heads: readonly (HeadPlace | undefined)[], width: number): Course | undefined {
  const hidden = heads.indexOf(undefined);
  const places = heads.slice(0, hidden < 0 ? heads.length : hidden) as HeadPlace[];
  if (places.length === 0) return undefined;
  const fox = TRACK.fox * places[0].lineDistance;
  const rowOf = places.map(() => 0);
  // Lines may lie next to each other, too.
  for (let i = 1; i < places.length; i++) rowOf[i] = rowOf[i - 1] + (Math.abs(places[i].y - places[i - 1].y) > 1 || places[i].x <= places[i - 1].x ? 1 : 0);
  const spots: Spot[] = [];
  const rows: Row[] = [];
  places.forEach(({ x, y, lineDistance }, i) => {
    const note = notes[i];
    const ground = y - WAY * lineDistance;
    const row = rowOf[i];
    const next = rowOf[i + 1] === row ? i + 1 : undefined;
    // How wide a beat is, from here or from the note before.
    const [from, to] = next !== undefined ? [i, next] : rowOf[i - 1] === row ? [i - 1, i] : [i, i];
    const beat = from === to ? USUAL_BEAT * lineDistance : (places[to].x - places[from].x) / (notes[to].start - notes[from].start);
    const following = notes[i + 1]?.start ?? length;
    const lasts = Math.min(note.length, following - note.start);
    const gap = next === undefined ? Math.min(beat * lasts, width - HALF * fox - x) : (places[next].x - x) * (lasts / (following - note.start));
    const obstacle = obstacleOf(note);
    const flight = (gap * flightOf(note, notes[i + 1])) / lasts;
    const wide = obstacle === "brook" ? Math.min(WIDEST_BROOK * fox, Math.max(NARROWEST_BROOK * fox, flight)) : Math.min(WIDEST * fox, flight);
    const before = spots.at(-1);
    const wanted = x - (obstacle === "brook" ? BANK * fox : wide / 2);
    const takeOff = before?.row === row ? Math.max(wanted, before.landing.x + 1) : wanted;
    const landing = Math.max(takeOff + 1, wanted + wide);
    spots.push({
      obstacle, row,
      takeOff: { x: takeOff, y: ground },
      landing: { x: landing, y: ground },
      middle: { x: obstacle === "brook" ? (takeOff + landing) / 2 : x, y: ground },
    });
    if (rows[row] === undefined) {
      const start = Math.max(HALF * fox, takeOff - RUN_UP * GALLOP * fox);
      rows[row] = { start: { x: Math.min(start, takeOff - 1), y: ground }, end: { x: 0, y: 0 }, before: { x: -fox, y: ground }, after: { x: width + fox, y: ground } };
    }
    const rest = following - note.start - lasts;
    rows[row].end = { x: Math.max(landing + 1, Math.min(width - HALF * fox, x + gap + beat * rest)), y: ground };
  });
  return { fox, spots, rows };
}

/**
 * The whole way of a try, by the beat alone: the fox leaves the ground when the note is due, whether somebody claps or not.
 * `now` tells the present course, as the places change with the size of the screen; only the lines must stay the same.
 */
export function legsOf({ notes, length }: Passage, beat: Beat, now: () => Course | undefined): Leg[] {
  const course = now();
  if (course === undefined) return [];
  const find = (what: (course: Course) => Point | undefined): Found => ({
    find: () => {
      const present = now();
      return present && what(present);
    },
  });
  const { fox, spots } = course;
  const legs: Leg[] = [];
  let still = find((one) => one.rows[0]?.start);
  let from = beat.secondsAt(notes[0].start - RUN_UP);
  spots.forEach(({ row, takeOff: up, landing: down }, i) => {
    const note = notes[i];
    const due = beat.secondsAt(note.start);
    if (i > 0 && row !== spots[i - 1].row) {
      const turn = due - Math.min(COMES_IN * beat.length, (due - from) / 2);
      legs.push({ how: "run", to: find((one) => one.rows[row - 1]?.after), from, until: turn, still });
      legs.push({ how: "appear", to: find((one) => one.rows[row]?.before), from: turn, until: turn, still });
      from = turn;
    }
    const takeOff = find((one) => one.spots[i]?.takeOff);
    legs.push({ how: "run", to: takeOff, from, until: due, still });
    still = takeOff;
    from = beat.secondsAt(note.start + flightOf(note, notes[i + 1]));
    const across = (down.x - up.x) / fox;
    legs.push({ how: "leap", to: find((one) => one.spots[i]?.landing), from: due, until: from, higher: Math.min(0.45, Math.max(0.12, 0.15 * across)), still });
  });
  const isAll = spots.length === notes.length;
  const until = Math.max(from + 0.01, beat.secondsAt(isAll ? length : notes[spots.length].start));
  const last = spots.at(-1)?.row ?? 0;
  legs.push({ how: "run", to: find((one) => (isAll ? one.rows[last]?.end : one.rows[last]?.after)), from, until, still });
  return legs;
}

/** Where on its line this beat of the passage would be: for a clap in a rest. */
export function placeAt({ notes }: Passage, heads: readonly (HeadPlace | undefined)[], beat: number, width: number): HeadPlace | undefined {
  const i = Math.max(0, notes.filter(({ start }) => start <= beat).length - 1);
  const [here, next] = [heads[i], heads[i + 1]];
  if (here === undefined) return undefined;
  const isSameLine = next !== undefined && next.y === here.y && next.x > here.x;
  const wide = isSameLine ? (next.x - here.x) / (notes[i + 1].start - notes[i].start) : USUAL_BEAT * here.lineDistance;
  return { ...here, x: Math.min(width - 2 * here.lineDistance, here.x + wide * (beat - notes[i].start)) };
}
