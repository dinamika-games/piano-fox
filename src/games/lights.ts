// The lights of "The northern lights", without a browser: how high they are at each note, their folds, and the wing which gives the beat. Why so:
// docs/GAMES.md.

import { type Note, type Song, struckTogether } from "../music/song.ts";
import { type Placed, turnsOn } from "./stream.ts";

export interface Point {
  readonly x: number;
  readonly y: number;
}

/**
 * How high the light is at each strike, from 0 to 1, found by its first note: 0 is the lowest tone of the tune in this phrase, 1 the highest. The tune is the
 * right hand. Where only the left one strikes, the tone of the right hand which still sounds counts, and in its rests that of the left one.
 */
export function heightsIn({ phrases }: Pick<Song, "phrases">): Map<Note, number> {
  const heights = new Map<Note, number>();
  for (const { notes } of phrases) {
    const strikes = struckTogether(notes).map((all) => {
      const [{ start }] = all;
      const sounding = notes.filter((note) => note.hand === "right" && note.start <= start && start < note.start + note.length);
      return { first: all[0], key: Math.max(...(sounding.length > 0 ? sounding : all).map(({ key }) => key)) };
    });
    const keys = strikes.map(({ key }) => key);
    const [low, high] = [Math.min(...keys), Math.max(...keys)];
    for (const { first, key } of strikes) heights.set(first, high === low ? 0.5 : (key - low) / (high - low));
  }
  return heights;
}

const at = ({ x, y }: Point) => `${x.toFixed(1)} ${y.toFixed(1)}`;

/** A piece of a curtain from one note to the next: its upper edge swings from the one height to the other, and its lower one hangs down in a wave. */
export function foldOf(from: Point, to: Point, base: number, hangs: number): string {
  const middle = (from.x + to.x) / 2;
  return `M${at({ x: from.x, y: base })}L${at(from)}C${at({ x: middle, y: from.y })} ${at({ x: middle, y: to.y })} ${at(to)}L${at({ x: to.x, y: base })}Q${at({ x: middle, y: base + hangs })} ${at({ x: from.x, y: base })}Z`;
}

/** The rays in it, `apart` from each other, from the lower edge up to a part of its height. */
export function raysOf(from: Point, to: Point, base: number, apart: number): string {
  const count = Math.max(1, Math.round((to.x - from.x) / apart));
  return Array.from({ length: count }, (_, i) => {
    const share = i / count;
    const top = from.y + (to.y - from.y) * smooth(share);
    return `M${at({ x: from.x + (to.x - from.x) * share, y: base })}V${(base + (top - base) * (i % 2 === 0 ? 0.92 : 0.7)).toFixed(1)}`;
  }).join("");
}

/** In strikes: for fewer of them it is not worth to fly up. */
const FLIES_FOR = 3;
/** In units of the lane: so far before and behind the notes of the left hand the goose needs to get up and down again. */
const RISES_IN = 1.6;
/**
 * How high the goose is at `x`, up to `highest`, in units of the lane: she goes on the snow, just above the staff of the left hand. Where only that plays, the
 * fox is there and would hide her, so she flies up into the light.
 */
export function flightOf(notes: readonly Placed[], highest: number, unit: number): (x: number) => number {
  const turns = notes.length === 0 ? [] : turnsOn(notes).filter(({ bank, from, to }) => bank === "lower" && notes.filter(({ x }) => x >= from && x <= to).length >= FLIES_FOR);
  return (x) => highest * Math.max(0, ...turns.map(({ from, to }) => smooth(Math.max(0, 1 - Math.max(from - x, x - to, 0) / (RISES_IN * unit)))));
}
const smooth = (share: number) => share * share * (3 - 2 * share);

/** Of a beat: so long the wing goes up. */
const UP = 0.6;
/** How high the wing is at this beat, from 0 to 1: it is down exactly when the beat comes, also in the count-in. */
export function wingAt(beat: number): number {
  const part = beat - Math.floor(beat);
  const share = part < UP ? part / UP : (1 - part) / (1 - UP);
  return smooth(share);
}

/** How high everybody hops in the encore, from 0 to 1: up after each beat, and down before the next one. */
export const swayAt = (beat: number): number => {
  const part = beat - Math.floor(beat);
  return beat < 0 || part > 0.6 ? 0 : Math.sin((Math.PI * part) / 0.6);
};

/** Who comes with this phrase; they are shared out in even steps, and the last one comes with the last phrase. `undefined`: nobody new. */
export function whoComes(phrase: number, phrases: number, guests: number): number | undefined {
  const come = (won: number) => Math.floor((guests * won) / phrases);
  const last = come(phrase + 1) - 1;
  return come(phrase) > last ? undefined : last;
}

/** The whole song in the sky, one curtain for each phrase, from the left to the right. They overlap, and hang higher in the middle. */
export function skyOf(song: Pick<Song, "phrases">, box: { left: number; top: number; width: number; height: number }): { points: Point[]; base: number }[] {
  const heights = heightsIn(song);
  const { length } = song.phrases;
  const step = box.width / length;
  return song.phrases.map((phrase, i) => {
    const middle = (i + 0.5) / length;
    const base = box.top + box.height * (1 - 0.28 * Math.sin(Math.PI * middle));
    const highest = 0.92 * (base - box.top);
    const [left, width] = [box.left + (i - 0.12) * step, 1.24 * step];
    const notes = struckTogether(phrase.notes).map(([first]) => ({ x: left + (width * first.start) / phrase.length, y: base - (0.6 + 0.4 * heights.get(first)!) * highest }));
    return { base, points: [...notes, { x: left + width, y: base - 0.36 * highest }] };
  });
}
