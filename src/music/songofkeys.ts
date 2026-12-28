// A line of quarter notes for given keys, as a song, so that it is engraved and judged as any other: for games which
// choose their notes themselves. Knows no browser.

import { readSong, type Song } from "./song.ts";

const LETTERS: Readonly<Record<number, string>> = { 0: "C", 2: "D", 4: "E", 5: "F", 7: "G", 9: "A", 11: "B" };
const MIDDLE_C = 60;
const PER_BAR = 4;

/**
 * One phrase in 4/4 without a key signature: from the middle C up for the right hand and the treble clef, otherwise for
 * the left hand and the bass clef. Only white keys, and only whole bars. There are no fingers: with the hand in one place,
 * the finger would tell the note, and nobody had to read it.
 */
export function songOfKeys(keys: readonly number[]): Song {
  if (keys.length === 0 || keys.length % PER_BAR !== 0) throw new Error(`${keys.length} notes do not fill the bars.`);
  const isRight = Math.min(...keys) >= MIDDLE_C;
  const notes = keys.map((key, i) => `${i > 0 && i % PER_BAR === 0 ? "| " : ""}${abcOf(key)}`);
  const text = [
    "%abc-2.1", "X:101", "T:Notes to read", "C:Trad.", "B:None, as the game draws the notes by lot", "Z:abc-copyright CC0 1.0",
    "%%piano-fox:world 1", "%%piano-fox:level 1", "%%piano-fox:slow-tempo 80", "M:4/4", "L:1/4", "Q:1/4=80",
    isRight ? "V:RH clef=treble" : "V:LH clef=bass", "K:C", `[V:${isRight ? "RH" : "LH"}] ${notes.join(" ")} |`, "",
  ];
  return readSong("notes to read", text.join("\n"));
}

/** Its error tells that a key cannot be asked for. */
function abcOf(key: number): string {
  const letter = LETTERS[key % 12];
  if (letter === undefined) throw new Error(`${key} is a black key.`);
  const octave = Math.floor(key / 12) - 5;
  return letter + (octave < 0 ? ",".repeat(-octave) : "'".repeat(octave));
}
