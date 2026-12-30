// What a game takes from the song of the level: for the files in `offers/`. Knows no browser.

import { LOW_OCTAVE, OCTAVE } from "../judge/drawncalls.ts";
import type { DrawnNotesOptions } from "../judge/drawnnotes.ts";
import type { Note, Song } from "../music/song.ts";
import { spellingsOf } from "../music/songofkeys.ts";

/** Of the calls in the ear games, in beats a minute. */
export const CALLS_TEMPO = 80;

/** With both hands, *Stepping stones* has an even number of phrases, as the hands take turns. */
const PHRASES_FOR_BOTH = 6;

/** For the ear, it is always one octave: from middle C up, or for the left hand from middle C down. Where both hands play, the levels take turns, the first one with the right hand. */
export function octaveOf({ written: { hands, level } }: Song): readonly number[] {
  const hand = hands.length === 1 ? hands[0].hand : level % 2 === 1 ? "right" : "left";
  return hand === "right" ? OCTAVE : LOW_OCTAVE;
}

/** Each hand reads its own tones, written as in the song and with its key signature. */
export function tonesOf(song: Song): DrawnNotesOptions {
  const all = song.phrases.flatMap(({ notes }) => notes);
  const sorted = (notes: readonly Note[]) => [...new Set(notes.map(({ key }) => key))].sort((a, b) => a - b);
  const hands = song.written.hands.map(({ hand }) => ({ hand, tones: sorted(all.filter((note) => note.hand === hand)) }));
  const isBoth = hands.length > 1;
  return { tones: sorted(all), sharps: song.written.sharps, spellings: spellingsOf(song), ...(isBoth ? { hands, phrases: PHRASES_FOR_BOTH } : {}) };
}

/** For a game about rests. NOTE: Also those of one hand while the other one plays; for what is clapped, see `silencesOf` in `games/cave.ts`. */
export const hasRests = (song: Song): boolean => song.phrases.some(({ rests }) => rests.length > 0);

/** For a game with two hands. */
export const hasBothHands = ({ written: { hands } }: Song): boolean => hands.length > 1;
