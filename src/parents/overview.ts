// What the stored data tell an adult about a child, for the page for the parents. Only what is really known: with too little, there is nothing. All numbers are
// our choice, and none of them is shown (docs/PARENTS.md). Knows no browser.

import type { Day } from "../game/stars.ts";
import type { Way } from "../hello/flow.ts";
import { median } from "../judge/pace.ts";
import { isPassed } from "../progress/levels.ts";
import type { NoteRecord } from "../progress/notes.ts";
import { PLACES, type Session } from "../progress/store.ts";
import type { GameName, StopName } from "../progress/sublevels.ts";

/** Days, with today. */
const LATELY = 7;
/** So many of the last times have to be known of a note before we say that it is read quickly, and so many of ten have to be right at once. */
const KNOWN = 5;
const RIGHT = 0.8;
/** In seconds, from one right note to the next. NOTE: Our guess: whoever counts the lines needs longer. */
const QUICK = 2;
/** Once is a slip. */
const MIXED = 2;
const MOST_PAIRS = 3;
/** In semitones: with an octave between, it may be the microphone which was wrong. */
const OCTAVE = 12;
const MOST_PHRASES = 4;

const dayBefore = (day: Day, count: number): Day => new Date(Date.parse(`${day}T00:00:00Z`) - count * 86_400_000).toISOString().slice(0, 10);

/** On how many of the last seven days it has played, and how long in all; `minutes` is 0 if it was not even one. */
export function playedLately({ days = [] }: Pick<Session, "days">, today: Day): { days: number; minutes: number } {
  const from = dayBefore(today, LATELY - 1);
  const lately = days.filter(({ day }) => day >= from && day <= today);
  const minutes = Math.round(lately.reduce((sum, { seconds }) => sum + seconds, 0) / 60);
  // It is told as "about", so 43 would only seem exact.
  return { days: lately.length, minutes: minutes < 10 ? minutes : 5 * Math.round(minutes / 5) };
}

/** In their order. */
export const wonLevels = ({ levels }: Pick<Session, "levels">, way: Way, all: readonly string[]): string[] =>
  all.filter((name) => levels[name] !== undefined && isPassed(levels[name], way));

/** From the lowest to the highest. */
export function quickNotes({ notes = [] }: Pick<Session, "notes">): number[] {
  const isQuick = ({ key, first, seconds }: NoteRecord) =>
    first.length >= KNOWN && first.filter((one) => one === key).length >= RIGHT * first.length && seconds.length >= KNOWN - 1 && median(seconds) <= QUICK;
  return notes.filter(isQuick).map(({ key }) => key);
}

/** Two notes of which the one was struck for the other, whichever way round; the lower one first, and the most frequent pair first. */
export function mixedNotes({ notes = [] }: Pick<Session, "notes">): [low: number, high: number][] {
  const counts = new Map<string, { pair: [number, number]; count: number }>();
  for (const { key, first } of notes) {
    for (const struck of first) {
      if (struck === key || Math.abs(struck - key) % OCTAVE === 0) continue;
      const pair: [number, number] = [Math.min(key, struck), Math.max(key, struck)];
      const known = counts.get(pair.join()) ?? { pair, count: 0 };
      counts.set(pair.join(), { pair, count: known.count + 1 });
    }
  }
  return [...counts.values()].filter(({ count }) => count >= MIXED).sort((a, b) => b.count - a.count || a.pair[0] - b.pair[0] || a.pair[1] - b.pair[1])
    .slice(0, MOST_PAIRS).map(({ pair }) => pair);
}

export interface HardPhrase {
  /** By `nameOfLevel`. */
  level: string;
  /** Which of `written.phrases`. */
  phrase: number;
}

/** Those which went badly the last time, or were let go; the latest first. */
export function hardPhrases({ levels }: Pick<Session, "levels">): HardPhrase[] {
  const all = Object.entries(levels).flatMap(([level, { phrases = [] }]) => phrases.filter(({ steady }) => steady === 0).map((one) => ({ level, ...one })));
  return all.sort((a, b) => (a.day > b.day ? -1 : a.day < b.day ? 1 : b.mistakes - a.mistakes || (a.level < b.level ? -1 : a.level > b.level ? 1 : a.phrase - b.phrase)))
    .slice(0, MOST_PHRASES).map(({ level, phrase }) => ({ level, phrase }));
}

/** A game in the midst of which the child is. */
export interface OpenGame {
  level: string;
  stop: StopName;
  game: GameName;
  /** How many of its parts are won, and of how many. */
  won: number;
  of: number;
}

/** Where an adult may help on; the latest first. In "Listen" and "The fox's own song", nothing can be hard. */
export function openGames({ levels }: Pick<Session, "levels">): OpenGame[] {
  const all = Object.entries(levels).flatMap(([level, { begun }]) => PLACES.flatMap(({ place, name, game }) => {
    const one = begun[place];
    if (one === undefined || one.isWon === true || name === "listen" || name === "extra") return [];
    const { progress } = one.state;
    if (progress === undefined || progress.won >= progress.of) return [];
    return [{ on: one.on, level, stop: name, game, ...progress }];
  }));
  return all.sort((a, b) => (a.on > b.on ? -1 : a.on < b.on ? 1 : a.level > b.level ? -1 : a.level < b.level ? 1 : 0)).map(({ on: _on, ...one }) => one);
}
