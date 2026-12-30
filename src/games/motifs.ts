// Which tones of a song the fox calls in "Echo valley": two at first, up to five in the end, all of one hand and one after the other. What makes a
// motif good for the ear is told in docs/GAMES.md. Knows no browser.

import { type Expected, type Passage, partOf, passageOf } from "../judge/passage.ts";
import type { EchoesOptions, Motif } from "../judge/echoes.ts";
import type { Song } from "../music/song.ts";

/** So many tones has each call, in their order. After help, the call which comes in its place has one less. */
export const LENGTHS = [2, 3, 3, 4, 5] as const;
const LEAST = 2;
/** In seconds, at the slow tempo: quicker tones run together, and with longer ones one forgets the first. */
const QUICKEST = 0.3;
const LONGEST = 6;
/** In beats: the last tone need not sound to its end, so that the child has its turn soon. */
const LAST = 1.5;
/** In keys. A short call has no wide leap. */
const LEAP = { short: 7, long: 12 } as const;
const SHORT = 3;
const NEAR = 1e-6;

interface Named extends Motif {
  name: string;
  /** The keys, to tell the same tones from other ones. */
  tones: string;
}

const keyOf = ({ keys }: Expected) => (keys as readonly number[])[0];

/** All which is good, each only once, though a song repeats itself. */
export function motifsOf(song: Song, hand: "left" | "right"): Named[] {
  const found = new Map<string, Named>();
  song.phrases.forEach((phrase, number) => {
    const { plays: _, ...whole } = phrase;
    const passage = passageOf(song, [{ ...whole, notes: phrase.notes.filter((note) => note.hand === hand) }]);
    for (let from = 0; from < passage.notes.length; from++) {
      for (const count of new Set<number>([LEAST, ...LENGTHS])) {
        const notes = passage.notes.slice(from, from + count);
        if (notes.length < count || !isGood(notes, passage, 60 / phrase.tempo.slow)) continue;
        const tones = notes.map(keyOf).join(" ");
        if (!found.has(tones)) found.set(tones, { name: `${number} ${from} ${count}`, tones, phrase: number, passage: cut(passage, notes) });
      }
    }
  });
  return [...found.values()];
}

function isGood(notes: readonly Expected[], { upbeat }: Passage, beat: number): boolean {
  const [first] = notes;
  const last = notes[notes.length - 1];
  const isOnBeat = first.index === 0 || Math.abs(first.start - upbeat - Math.round(first.start - upbeat)) < NEAR;
  if (!isOnBeat || notes.some(({ keys }) => keys.length !== 1) || (last.start - first.start) * beat > LONGEST) return false;
  const most = notes.length <= SHORT ? LEAP.short : LEAP.long;
  let moves = 0;
  for (const [i, note] of notes.slice(1).entries()) {
    const before = notes[i];
    const way = Math.abs(keyOf(note) - keyOf(before));
    // Within a rest, one would not know whether the call is over.
    if (note.start - before.start - before.length > NEAR || (note.start - before.start) * beat < QUICKEST - NEAR || way > most) return false;
    if (way > 0) moves++;
  }
  // The same tone again and again is no tune.
  return 2 * moves >= notes.length - 1;
}

function cut(passage: Passage, notes: readonly Expected[]): Passage {
  const last = notes[notes.length - 1];
  const length = Math.min(LAST, last.length);
  const part = partOf(passage, notes[0].start, last.start + length);
  return { ...part, notes: part.notes.map((note, i) => (i === part.notes.length - 1 ? { ...note, length } : note)) };
}

/** Of each length there are so many that nothing has to be called twice. */
const isEnough = (all: readonly Named[]) =>
  [...new Set(LENGTHS)].every((count) => all.filter(({ passage }) => passage.notes.length === count).length >= LENGTHS.filter((one) => one === count).length);

/** Of one hand. If both have enough, the levels take turns, the first one with the right hand, as in *Hide and seek* (`octaveOf`). */
function called(song: Song): Named[] {
  const { hands, level } = song.written;
  const all = hands.map(({ hand }) => motifsOf(song, hand));
  if (level % 2 === 0) all.reverse();
  return all.find(isEnough) ?? all[0];
}

export const hasMotifs = (song: Song): boolean => isEnough(called(song));

export function motifs(song: Song): EchoesOptions {
  const all = called(song);
  return {
    count: LENGTHS.length,
    keys: [...new Set(all.flatMap(({ passage }) => passage.notes.map(keyOf)))].sort((a, b) => a - b),
    draw({ number, helped, past }, random) {
      const count = Math.max(LEAST, LENGTHS[number] - helped);
      const fitting = all.filter(({ passage }) => passage.notes.length === count);
      // What was called longest ago may come again, if there is nothing else.
      const since = ({ name }: Named) => past.lastIndexOf(name);
      const oldest = Math.min(...fitting.map(since));
      const chosen = fitting.filter((one) => since(one) === oldest);
      return chosen[Math.floor(random() * chosen.length)].name;
    },
    motifOf: (name) => all.find((one) => one.name === name),
  };
}
