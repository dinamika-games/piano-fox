// What was heard instead of the right tone, and how far off (DESIGN.md, section 4): "That was E.
// We need D, one step down." Only the numbers: the words and the names of the notes are elsewhere.

import type { WrittenSong } from "../music/abc.ts";
import type { NoteVerdict } from "./try.ts";

export interface Distance {
  /** As MIDI numbers. */
  heard: number;
  wanted: number;
  /** From the heard one to the wanted one on the staff, a line to the next space is 1; negative: down. */
  steps: number;
  /** The same in keys of the piano, with the black ones: 1 or -1 if `steps` is 0, as from F♯ to F. */
  semitones: number;
}

const LETTERS = "CDEFGAB";
/** For each key of the octave, the letter of a white key, or of the one below a black key. */
const LETTER_AT = [0, 0, 1, 1, 2, 3, 3, 4, 4, 5, 5, 6];
const BLACK = [1, 3, 6, 8, 10];

/** `undefined` if no wrong key was heard. With `written`, black keys stand where the song has them. */
export function distanceOf({ result, note, played }: NoteVerdict, written?: WrittenSong): Distance | undefined {
  if (result !== "wrong" || note === undefined || note.keys === "clap") return undefined;
  const { keys } = note;
  const heardKeys = played.flatMap(({ what }) => (what === "clap" ? [] : [what]));
  const missing = keys.filter((key) => !heardKeys.includes(key));
  const pairs = heardKeys
    .filter((heard) => !keys.includes(heard))
    // In a chord, the wrong finger is most likely the one beside the right key.
    .flatMap((heard) => (missing.length > 0 ? missing : keys).map((wanted) => ({ heard, wanted, semitones: wanted - heard })))
    .sort((a, b) => Math.abs(a.semitones) - Math.abs(b.semitones));
  const closest = pairs.at(0);
  if (closest === undefined) return undefined;
  const { heard, wanted } = closest;
  const place = note.notes.find(({ key }) => key === wanted)?.places[0];
  const isFlat = written !== undefined && written.sharps < 0;
  const steps = (writtenLine(written, place?.from) ?? lineOf(wanted, isFlat)) - lineOf(heard, isFlat);
  return { ...closest, steps };
}

/** Counted in lines and spaces of the staff, from below. */
export function lineOf(key: number, isFlat = false): number {
  const inOctave = key % 12;
  const letter = LETTER_AT[inOctave] + (isFlat && BLACK.includes(inOctave) ? 1 : 0);
  return (Math.floor(key / 12) - 1) * 7 + letter;
}

function writtenLine(written: WrittenSong | undefined, from: number | undefined): number | undefined {
  if (written === undefined || from === undefined) return undefined;
  const items = written.phrases.flatMap((phrase) => Object.values(phrase.items).flat());
  const note = items.flatMap((item) => (item.kind === "notes" ? item.notes : [])).find(({ place }) => place.from === from);
  return note && note.octave * 7 + LETTERS.indexOf(note.letter.toUpperCase());
}
