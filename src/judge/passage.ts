// What is to be played in one try: a phrase, several of them, or a few tones for the ear.

import { type Note, type Phrase, type Song, struckTogether } from "../music/song.ts";

/** What is struck at one moment: a note, several together, or a clap. */
export interface Expected {
  /** Its number in the passage, from 0. */
  index: number;
  /** As MIDI numbers, each once. A clap stands for any strike: a clap, a tap or any one key. */
  keys: readonly number[] | "clap";
  /** In beats from the start of the passage. */
  start: number;
  length: number;
  /** The notes of the song, for drawing; empty if there is no song. */
  notes: readonly Note[];
  /** Which of the phrases given to `passageOf` it belongs to. */
  phrase: number;
}

export interface Passage {
  notes: readonly Expected[];
  /** In beats, with the rests at the end. */
  length: number;
  beatsPerBar: number;
  /** The beats before the first bar line, if it begins with an upbeat; otherwise 0. */
  upbeat: number;
}

/** These phrases, one after the other, to be played on the keys or only clapped. */
export function passageOf({ beatsPerBar }: Pick<Song, "beatsPerBar">, phrases: readonly Phrase[], as: "keys" | "claps" = "keys"): Passage {
  const all: Omit<Expected, "index">[] = [];
  let length = 0;
  phrases.forEach((phrase, i) => {
    for (const notes of struckTogether(phrase.notes)) {
      all.push({
        keys: as === "claps" ? "clap" : notes.map(({ key }) => key),
        start: length + notes[0].start,
        length: Math.max(...notes.map((note) => note.length)),
        notes,
        phrase: i,
      });
    }
    length += phrase.length;
  });
  return { notes: all.map((note, index) => ({ index, ...note })), length, beatsPerBar, upbeat: phrases.at(0)?.upbeat ?? 0 };
}

/** Tones without a song, one beat each, e.g., for *Hide and seek*. */
export function passageOfKeys(...keys: readonly number[]): Passage {
  const notes = keys.map((key, index): Expected => ({ index, keys: [key], start: index, length: 1, notes: [], phrase: 0 }));
  return { notes, length: keys.length, beatsPerBar: 4, upbeat: 0 };
}
