// A line of quarter notes for given keys, as a song, so that it is engraved and judged as any other: for games which
// choose their notes themselves. Knows no browser.

import type { Hand, WrittenNote } from "./abc.ts";
import { readSong, type Song } from "./song.ts";

const LETTERS: Readonly<Record<number, string>> = { 0: "C", 2: "D", 4: "E", 5: "F", 7: "G", 9: "A", 11: "B" };
const PITCHES: Readonly<Record<string, number>> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const SIGNS: Readonly<Record<number, string>> = { [-2]: "__", [-1]: "_", 0: "=", 1: "^", 2: "^^" };
/** By the sharps in the signature, from 7 flats to 7 sharps. */
export const KEYS = ["Cb", "Gb", "Db", "Ab", "Eb", "Bb", "F", "C", "G", "D", "A", "E", "B", "F#", "C#"];
/** In this order they come into the signature; the flats the other way round. */
const SHARPS = "FCGDAEB";
const MIDDLE_C = 60;
const PER_BAR = 4;

/** Where a key stands on the staff. */
export type Spelling = Pick<WrittenNote, "letter" | "octave">;

export interface SongOfKeysOptions {
  /** With its clef. Without it, the right one from the middle C up, otherwise the left one. */
  hand?: Hand;
  /** Sharps in the key signature; flats are negative. */
  sharps?: number;
  /** For the black keys, and wherever a song writes a key in its own way: see `spellingsOf`. */
  spellings?: ReadonlyMap<number, Spelling>;
}

/**
 * One phrase in 4/4, and only whole bars. There are no fingers: with the hand in one place, the finger would tell the note, and nobody
 * had to read it.
 */
export function songOfKeys(keys: readonly number[], { hand, sharps = 0, spellings }: SongOfKeysOptions = {}): Song {
  if (keys.length === 0 || keys.length % PER_BAR !== 0) throw new Error(`${keys.length} notes do not fill the bars.`);
  const isRight = hand === undefined ? Math.min(...keys) >= MIDDLE_C : hand === "right";
  /** What was written before a note counts until the end of its bar. */
  let signs = new Map<string, number>();
  const notes = keys.map((key, i) => {
    const isNewBar = i > 0 && i % PER_BAR === 0;
    if (isNewBar) signs = new Map();
    return `${isNewBar ? "| " : ""}${abcOf(key, spellings, sharps, signs)}`;
  });
  const text = [
    "%abc-2.1", "X:101", "T:Notes to read", "C:Trad.", "B:None, as the game draws the notes by lot", "Z:abc-copyright CC0 1.0",
    "%%piano-fox:world 1", "%%piano-fox:level 1", "%%piano-fox:slow-tempo 80", "M:4/4", "L:1/4", "Q:1/4=80",
    isRight ? "V:RH clef=treble" : "V:LH clef=bass", `K:${KEYS[sharps + 7]}`, `[V:${isRight ? "RH" : "LH"}] ${notes.join(" ")} |`, "",
  ];
  return readSong("notes to read", text.join("\n"));
}

/** How the song writes each of its keys. If it does so in two ways, the first one counts. */
export function spellingsOf({ written }: Song): Map<number, Spelling> {
  const spellings = new Map<number, Spelling>();
  for (const { items } of written.phrases) {
    for (const item of Object.values(items).flat()) {
      if (item.kind === "notes") for (const { key, letter, octave } of item.notes) if (!spellings.has(key)) spellings.set(key, { letter, octave });
    }
  }
  return spellings;
}

/** Its error tells that a key cannot be asked for. `signs`: what was written in this bar already, and it is kept there. */
export function abcOf(key: number, spellings: ReadonlyMap<number, Spelling> | undefined, sharps: number, signs: Map<string, number>): string {
  const { letter, octave } = spellings?.get(key) ?? { letter: LETTERS[key % 12], octave: Math.floor(key / 12) - 1 };
  if (letter === undefined) throw new Error(`${key} is a black key, and nobody tells how it is written.`);
  const alteration = key - (12 * (octave + 1) + PITCHES[letter]);
  const place = `${letter}${octave}`;
  const at = SHARPS.indexOf(letter);
  const usual = at < sharps ? 1 : 6 - at < -sharps ? -1 : 0;
  // In another octave of the bar, a sign does not count, but nobody is quite sure of that.
  const isElsewhere = [...signs].some(([other, sign]) => other !== place && other.startsWith(letter) && sign !== usual);
  const isClear = signs.has(place) ? alteration === signs.get(place) : alteration === usual && !isElsewhere;
  if (!isClear) signs.set(place, alteration);
  const sign = isClear ? "" : SIGNS[alteration];
  return sign + letter + (octave < 4 ? ",".repeat(4 - octave) : "'".repeat(octave - 4));
}
