// The song of "The mill": the tune as in the song, but with rests to clap, as the tunes of worlds 4 and 5 have few of their own. Each sign on
// the staff is one sound: a note is played, and a rest is clapped once, where it begins. Knows no browser. Why so: docs/GAMES.md, "The mill".

import type { Place, WrittenItem, WrittenNotes, WrittenRest } from "../music/abc.ts";
import { type Note, type Phrase, type Song, struckTogether } from "../music/song.ts";

/** Thirds of a beat are not exact. */
const NEAR = 1e-6;
/** In beats: a shorter rest is only a rest, as nobody claps so quickly between two keys. */
const SHORTEST = 0.5;
/** In beats: from here on, a note is long enough to end with a rest. */
const LONG = 2;
/** So many claps a phrase should have; if it has fewer, repeated tones are clapped as well. */
const ENOUGH = 2;
/** With less than this, it would be no game for two. */
const LEAST = { phrases: 2, claps: 4 } as const;
/** The lengths which one sign can have, in whole notes. */
const LENGTHS = [1, 3 / 4, 1 / 2, 3 / 8, 1 / 4, 3 / 16, 1 / 8, 1 / 16];
/** As a clap has no key. Nobody may ask for it: it is in `Phrase.claps`, and never in `notes`. */
const NO_KEY = 0;

type Rest = { start: number; length: number; place: Place };
/** What becomes of a sign in the text, by where it is written: it is left out for a rest, or a rest follows it. In whole notes. */
type Change = { head: number; rest: number };

const near = (a: number, b: number) => Math.abs(a - b) < NEAR;
const isWhole = (beats: number) => near(beats, Math.round(beats));

/** Only the right hand, which has the tune, and only the phrases with something to clap. */
export function millSongOf(song: Song): Song {
  const { written } = song;
  const { hand } = written.hands[0];
  const changes = changesOf(song);
  /** A place of its own for a rest behind a note: nothing else is written between two letters. */
  const placeOf = (place: Place): Place => (changes.get(place.from)?.head === 0 ? place : { from: place.from + 0.5, to: place.to });
  const lengths = new Map(written.phrases.flatMap(({ items }) => (items[hand] ?? []).flatMap((item) => (item.kind === "notes" ? item.notes.map(({ place }) => [place.from, item.length / written.beat] as const) : []))));

  const phrases = song.phrases.map((phrase): Phrase => {
    const rests: Rest[] = phrase.rests.filter((rest) => rest.hand === hand && rest.length >= SHORTEST - NEAR);
    const notes = phrase.notes.filter((note) => note.hand === hand).flatMap((note): Note[] => {
      let length = 0;
      const places: Place[] = [];
      for (const place of note.places) {
        const change = changes.get(place.from);
        const own = lengths.get(place.from) ?? 0;
        const head = change === undefined ? own : change.head / written.beat;
        if (head > 0) places.push(place);
        length += head;
        if (change !== undefined) rests.push({ start: note.start + length, length: change.rest / written.beat, place: placeOf(place) });
      }
      return places.length === 0 ? [] : [{ ...note, length, places }];
    });
    // The keys of a chord leave one rest together, and that has the place of the first one in the text.
    rests.sort((a, b) => a.start - b.start || a.place.from - b.place.from);
    const all = rests.filter(({ start }, i) => i === 0 || !near(start, rests[i - 1].start));
    return {
      ...phrase, notes,
      rests: all.map((rest) => ({ ...rest, hand })),
      claps: all.map(({ start, length, place }): Note => ({ key: NO_KEY, hand, start, length, places: [place] })),
    };
  });
  return {
    ...song,
    phrases: phrases.filter(({ notes, claps = [] }) => claps.length > 0 && notes.length > 0),
    written: { ...written, hands: [written.hands[0]], phrases: written.phrases.map((phrase) => ({ ...phrase, items: { [hand]: withRests(phrase.items[hand] ?? [], changes, placeOf) } })) },
  };
}

/** Whether there is enough to clap. */
export function hasMill({ phrases }: Pick<Song, "phrases">): boolean {
  return phrases.length >= LEAST.phrases && phrases.reduce((sum, { claps = [] }) => sum + claps.length, 0) >= LEAST.claps;
}

/**
 * Which notes give their end, or all of their time, to a rest. All other tones begin where they did, so the tune is still to be heard:
 *
 * 1. A note of two beats or more loses its last beat; one which is held by a tie, all behind its last tie.
 * 2. If a phrase has too few claps even so, a tone of one beat which only repeats the one before it is clapped, as in the song "Bingo".
 */
function changesOf({ phrases, written }: Song): Map<number, Change> {
  const { beat, hands: [{ hand }] } = written;
  const changes = new Map<number, Change>();
  const itemOf = new Map(written.phrases.flatMap(({ items }) => (items[hand] ?? []).flatMap((item) => (item.kind === "notes" ? item.notes.map(({ place }) => [place.from, item] as const) : []))));
  const known = new Set<number>();
  for (const phrase of phrases) {
    // NOTE: One which is repeated is written once.
    if (known.has(phrase.written)) continue;
    known.add(phrase.written);
    const isOnBeat = (at: number) => isWhole(at - phrase.upbeat);
    const strikes = struckTogether(phrase.notes.filter((note) => note.hand === hand));
    let claps = phrase.rests.filter((rest) => rest.hand === hand && rest.length >= SHORTEST - NEAR).length;
    const change = (notes: readonly Note[], place: (note: Note) => Place, to: Change) => {
      for (const note of notes) changes.set(place(note).from, to);
      claps++;
    };

    for (const notes of strikes) {
      const [{ start, length, places }] = notes;
      if (notes.some((note) => !near(note.length, length) || note.places.length !== places.length)) continue;
      const last = itemOf.get(places[places.length - 1].from);
      // Another key of it may be held on.
      if (last === undefined || last.notes.length !== notes.length) continue;
      const tail = last.length / beat;
      if (places.length > 1) {
        if (tail >= SHORTEST - NEAR && isOnBeat(start + length - tail)) change(notes, (note) => note.places[note.places.length - 1], { head: 0, rest: last.length });
      } else if (length >= LONG - NEAR && isOnBeat(start + length) && LENGTHS.some((one) => near(one, last.length - beat))) {
        change(notes, (note) => note.places[0], { head: last.length - beat, rest: beat });
      }
    }

    for (let i = 1; i < strikes.length - 1 && claps < ENOUGH; i++) {
      const [before, notes, after] = [strikes[i - 1], strikes[i], strikes[i + 1]];
      const isRepeated = notes.length === before.length && notes.every(({ key }, n) => key === before[n].key);
      const isPlain = notes.every(({ start, length, places }) => places.length === 1 && near(length, 1) && isOnBeat(start) && near(after[0].start, start + length));
      const isKept = [...notes, ...before].every(({ places }) => places.every(({ from }) => !changes.has(from)));
      if (isRepeated && isPlain && isKept) change(notes, (note) => note.places[0], { head: 0, rest: beat });
    }
  }
  return changes;
}

/** NOTE: Without slurs, as they would go on over a clap. */
function withRests(items: readonly WrittenItem[], changes: ReadonlyMap<number, Change>, placeOf: (place: Place) => Place): WrittenItem[] {
  const all = items.flatMap((item): WrittenItem[] => {
    if (item.kind !== "notes") return [item];
    const [{ place }] = item.notes;
    const plain: WrittenNotes = { ...item, slursOpened: 0, slursClosed: 0 };
    const change = changes.get(place.from);
    if (change === undefined) return [plain];
    const rest: WrittenRest = { kind: "rest", length: change.rest, marks: [], place: placeOf(place) };
    return change.head === 0 ? [rest] : [{ ...plain, length: change.head, beamed: false }, rest];
  });
  return all.map((item, i) => {
    if (item.kind !== "notes") return item;
    const next = all.slice(i + 1).find(({ kind }) => kind === "notes" || kind === "rest");
    if (next?.kind !== "rest") return item;
    return { ...item, beamed: false, notes: item.notes.map((note) => ({ ...note, tied: false })) };
  });
}
