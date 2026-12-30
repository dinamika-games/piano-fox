// The two bars with which the fox asks in "The fox's own song": made anew each time, from the tones of the song of the level, so all of them are
// known, and with an end which sounds open. Knows no browser.

import { nameOfLevel } from "../progress/store.ts";
import type { OwnNote, OwnSong } from "../progress/ownsongs.ts";
import type { Song } from "./song.ts";

/** A song without its answer. */
export type Question = Omit<OwnSong, "made" | "answer">;

/** In beats a minute: calm enough to listen, whatever the song has. */
const [SLOWEST, FASTEST] = [66, 96];
/** Where the song counts eighths or dotted quarters. */
const USUAL = 76;
/** The tones are at most so many keys apart, so that one hand can stay where it is. */
const WIDEST = 12;
/** The first bar, and the last one, which comes to rest. */
const RHYTHMS = {
  4: { first: [[1, 1, 1, 1], [1, 1, 2], [2, 1, 1]], last: [[1, 1, 2], [2, 2]] },
  3: { first: [[1, 1, 1], [2, 1]], last: [[1, 2], [3]] },
} as const;
/** From tone to tone in the scale; most often the next one. */
const STEPS = [1, 1, 1, -1, -1, -1, 2, -2, 0];

/**
 * NOTE: What has three beats, or three parts, is in 3/4, and all else in 4/4. Two bars of 2/4 or 3/8 would be over at once, and 6/8 is too
 * hard to write down for who is only beginning with it.
 */
export function meterFor({ written: { meter } }: Song): 3 | 4 {
  return meter.count % 3 === 0 ? 3 : 4;
}

/** Whether the child reads eighths in this song. */
export function finestIn({ phrases, written: { beat } }: Song): 1 | 0.5 {
  // In quarters.
  return phrases.some(({ notes }) => notes.some(({ length }) => length * beat * 4 < 1)) ? 0.5 : 1;
}

export function questionFor(song: Song, random: () => number): Question {
  const { world, level, sharps, beat, hands } = song.written;
  const pick = <T>(all: readonly T[]): T => all[Math.floor(random() * all.length)];
  const beatsPerBar = meterFor(song);
  const tune = song.phrases.flatMap(({ notes }) => notes.filter(({ hand }) => hand === hands[0].hand));
  const home = tune[tune.length - 1].key % 12;
  const tones = tonesFor(tune.map(({ key }) => key), sharps);
  /** How far above the home tone. */
  const above = (key: number) => (key - home + 12) % 12;
  const isOf = (...wanted: number[]) => tones.flatMap((key, i) => (wanted.includes(above(key)) ? [i] : []));
  const all = tones.map((_, i) => i);
  const begins = isOf(0, 3, 4, 7);
  // The second or the fifth tone of the scale waits for an answer; the home tone would be the end.
  const open = isOf(2, 7);
  const others = all.filter((i) => above(tones[i]) !== 0);
  const ends = open.length > 0 ? open : others.length > 0 ? others : all;
  const { first, last } = RHYTHMS[beatsPerBar];
  const lengths = [...pick<readonly number[]>(first), ...pick<readonly number[]>(last)];
  const way = [pick(begins.length > 0 ? begins : all)];
  while (way.length < lengths.length - 1) {
    const at = way[way.length - 1] + pick(STEPS);
    way.push(at < 0 ? Math.min(1, tones.length - 1) : at >= tones.length ? Math.max(0, tones.length - 2) : at);
  }
  // The nearest one, but not the same tone again.
  const before = way[way.length - 1];
  const far = (i: number) => (i === before ? 100 : Math.abs(i - before));
  way.push(ends.reduce((one, other) => (far(other) < far(one) ? other : one)));

  let start = 0;
  const question = way.map((at, i): OwnNote => {
    const note = { key: tones[at], start, length: lengths[i] };
    start += note.length;
    return note;
  });
  const tempo = beat === 1 / 4 ? Math.min(FASTEST, Math.max(SLOWEST, song.phrases[0].tempo.slow)) : USUAL;
  return { level: nameOfLevel(world, level), sharps, beatsPerBar, tempo, question };
}

/** Those of the tune which belong to its scale, from the lowest up, around its middle. */
function tonesFor(keys: readonly number[], sharps: number): number[] {
  const scale = [0, 2, 4, 5, 7, 9, 11].map((tone) => (tone + 7 * sharps + 84) % 12);
  const all = [...new Set(keys)].filter((key) => scale.includes(key % 12)).sort((a, b) => a - b);
  const middle = [...keys].sort((a, b) => a - b)[Math.floor(keys.length / 2)];
  while (all[all.length - 1] - all[0] > WIDEST) {
    if (middle - all[0] > all[all.length - 1] - middle) all.shift();
    else all.pop();
  }
  return all;
}

/** The keys on the screen, for whoever has no piano: always an octave from the middle C up, and what the right hand plays in this song. */
export function keysToInvent({ phrases }: Song): readonly number[] {
  const keys = phrases.flatMap(({ notes }) => notes.flatMap(({ hand, key }) => (hand === "right" ? [key] : [])));
  return [60, 72, ...new Set(keys)];
}
