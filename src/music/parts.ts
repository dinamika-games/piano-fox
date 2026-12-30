// Songs made of a song, for the games which want only a part of it: each hand alone before both together, and the rhythm of
// both hands as one line to clap. They are songs as any other, so all rules, the stage and the games take them as they are.
// Knows no browser. Which game takes which one: docs/GAMES.md, "Songs with both hands".

import type { Hand, Place, WrittenItem, WrittenNotes, WrittenRest } from "./abc.ts";
import { barsOf } from "./notation.ts";
import type { Note, Phrase, Song } from "./song.ts";

/** The times in a song are sums of thirds and sixteenths of a beat. */
const NEAR = 1e-6;

/**
 * Each phrase in which the hands play together comes three times: the right hand alone, the left hand alone, then both. On the staff
 * the other hand stays where it is, and steps back. What only one hand plays comes once, and so does a phrase which was there before.
 */
export function eachHandFirst(song: Song): Song {
  const known = new Set<number>();
  const phrases = song.phrases.flatMap((phrase): Phrase[] => {
    const isNew = !known.has(phrase.written);
    known.add(phrase.written);
    if (!isNew || !isTogether(phrase)) return [phrase];
    // NOTE: The rules tell the notes apart by the objects, so each time has its own.
    const alone = (plays: Hand): Phrase => ({ ...phrase, plays, notes: phrase.notes.map((note) => ({ ...note })) });
    return [alone("right"), alone("left"), phrase];
  });
  return { ...song, phrases };
}

/** Whether both hands play at the same time somewhere in the phrase, and do not only take turns. */
export function isTogether({ notes }: Pick<Phrase, "notes">): boolean {
  return notes.some((one) => one.hand === "right" && notes.some((other) => other.hand === "left" && overlap(one, other)));
}

const overlap = (a: Pick<Note, "start" | "length">, b: Pick<Note, "start" | "length">) => a.start < b.start + b.length - NEAR && b.start < a.start + a.length - NEAR;

/**
 * What one claps of a song for both hands: one rhythm on one line. In each bar it is that of the right hand, which has the tune. Where
 * only the left hand plays, or the hands take turns within the bar, the left hand is clapped as well. So nothing of a song in which the
 * hands take turns is left out, and nobody has to clap two rhythms at once.
 *
 * All of it is then written for the right hand.
 */
export function rhythmOf(song: Song): Song {
  const { written } = song;
  const [first, second] = written.hands;
  if (second === undefined) return song;
  /** Which signs in the text of the song are left, and what they stand for. */
  const kept = new Set<number>();
  const phrases = written.phrases.map((phrase, i) => {
    const others = barsOf(written, i, second.hand);
    const items = barsOf(written, i, first.hand).flatMap((bar, n) => oneOf(bar, others[n]));
    for (const item of items) {
      if (item.kind === "notes") for (const { place } of item.notes) kept.add(place.from);
      else if (item.kind === "rest") kept.add(item.place.from);
    }
    return { ...phrase, items: { right: items.map(withoutLooseTies(kept)) } };
  });
  const lengths = new Map(phrases.flatMap(({ items }) => items.right.flatMap((item) => (item.kind === "notes" ? item.notes.map(({ place }) => [place.from, item.length / written.beat] as const) : []))));
  const isKept = ({ from }: Place) => kept.has(from);
  return {
    ...song,
    phrases: song.phrases.map((phrase) => ({
      ...phrase,
      notes: phrase.notes.filter(({ places }) => isKept(places[0])).map((note): Note => {
        const places = note.places.filter(isKept);
        return { key: note.key, hand: "right", start: note.start, length: places.reduce((sum, { from }) => sum + (lengths.get(from) ?? 0), 0), places };
      }),
      rests: phrase.rests.filter(({ place }) => isKept(place)).map((rest) => ({ ...rest, hand: "right" as const })),
    })),
    written: { ...written, hands: [{ hand: "right", clef: "treble" }], phrases },
  };
}

type Sounding = { item: WrittenNotes; start: number };

/** One bar of both hands as one. Its bar lines and endings are those of the right hand. */
function oneOf(right: readonly WrittenItem[], left: readonly WrittenItem[]): WrittenItem[] {
  const [ours, theirs] = [right, left].map(notesOf);
  if (theirs.length === 0) return [...right];
  const isApart = ours.every((one) => theirs.every((other) => !overlap(lasting(one), lasting(other))));
  if (!isApart) return [...right];
  const all = [...ours, ...theirs].sort((a, b) => a.start - b.start);
  const rests = right.find((item) => item.kind === "rest") ?? left.find((item) => item.kind === "rest");
  const end = right.reduce((sum, item) => sum + lengthOf(item), 0);
  const between: WrittenItem[] = [];
  let now = 0;
  for (const { item, start } of [...all, { item: undefined, start: end }]) {
    // Between the hands, there is only what both rest.
    if (start > now + NEAR) {
      if (rests?.kind !== "rest") return [...right];
      between.push(...restsOf(rests, start - now, now));
    }
    if (item === undefined) break;
    between.push(item);
    now = start + item.length;
  }
  const sounds = right.map((item) => item.kind !== "bar" && item.kind !== "ending");
  return [...right.slice(0, sounds.indexOf(true)), ...between, ...right.slice(sounds.lastIndexOf(true) + 1)];
}

const lengthOf = (item: WrittenItem) => (item.kind === "notes" || item.kind === "rest" ? item.length : 0);
const lasting = ({ item, start }: Sounding) => ({ start, length: item.length });

function notesOf(items: readonly WrittenItem[]): Sounding[] {
  let now = 0;
  return items.flatMap((item) => {
    const start = now;
    now += lengthOf(item);
    return item.kind === "notes" ? [{ item, start }] : [];
  });
}

/** The lengths which one sign can have, from the longest one. */
const LENGTHS = [1, 3 / 4, 1 / 2, 3 / 8, 1 / 4, 3 / 16, 1 / 8, 1 / 16];

function restsOf(like: WrittenRest, length: number, start: number): WrittenRest[] {
  const rests: WrittenRest[] = [];
  for (let [left, now] = [length, start]; left > NEAR; ) {
    // As one writes them: after a short note, first the rest up to the next beat.
    const own = LENGTHS.find((one) => one <= left + NEAR && (one <= 1 / 8 || Math.abs((now * 4) % 1) < NEAR)) ?? left;
    rests.push({ ...like, length: own, marks: [] });
    left -= own;
    now += own;
  }
  return rests;
}

/** A tie into a bar which the other hand has now would hang in the air. */
const withoutLooseTies = (kept: ReadonlySet<number>) => (item: WrittenItem, i: number, all: readonly WrittenItem[]): WrittenItem => {
  if (item.kind !== "notes" || !item.notes.some(({ tied }) => tied)) return item;
  const next = all.slice(i + 1).find(({ kind }) => kind === "notes" || kind === "rest");
  const goesOn = (key: number) => next === undefined || (next.kind === "notes" && next.notes.some((note) => note.key === key && kept.has(note.place.from)));
  return { ...item, notes: item.notes.map((note) => ({ ...note, tied: note.tied && goesOn(note.key) })) };
};
