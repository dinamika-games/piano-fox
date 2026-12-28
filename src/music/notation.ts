// The text from which abcjs draws some phrases of a song. It is made of what was read, not cut
// out of the file: so the fingers can be left out, a phrase can be broken into shorter lines,
// and what abcjs draws in another way than we want is written differently. Knows no browser.
//
// The notation is that of the ABC standard 2.1 (Walshaw, 2011; see docs/REFERENCES.md).

import type { Hand, WrittenItem, WrittenNote, WrittenNotes, WrittenSong } from "./abc.ts";

/** Some bars of a phrase, which stand on one line of music. */
export interface MusicLine {
  /** Which of `written.phrases`. */
  phrase: number;
  /** Which of its bars (see `barsOf`), from 0. `to` is the first one after the line. */
  from: number;
  to: number;
}

export interface NotationOptions {
  lines: readonly MusicLine[];
  /** Whether the fingers are shown. */
  fingers: boolean;
  /**
   * Only the rhythm of this hand, on one line and without pitch: for the clapping games. A
   * chord is one note head then, and there are no fingers, slurs, dynamics or accidentals.
   */
  rhythm?: Hand;
  /** The least distance between the staffs of both hands, in distances of their lines. */
  gap?: number;
}

/** A note, rest or bar line of the song, and where it is in the text for abcjs. */
export interface NotatedItem {
  item: WrittenItem;
  hand: Hand;
  /** Counts the lines of music, from 0. Both hands together are one. */
  line: number;
  /** A character inside of it. */
  at: number;
}

export interface Notation {
  text: string;
  items: NotatedItem[];
  lines: readonly MusicLine[];
}

/** From one line of the staff to the next, in the units of abcjs. */
export const LINE_DISTANCE = 7.75;
/** In the text, a length without a number is a sixteenth. */
const UNIT = 1 / 16;
const KEYS = ["Cb", "Gb", "Db", "Ab", "Eb", "Bb", "F", "C", "G", "D", "A", "E", "B", "F#", "C#"];
const ACCIDENTALS: Record<number, string> = { [-2]: "__", [-1]: "_", 0: "=", 1: "^", 2: "^^" };

/** abcjs takes the least distance of the staffs in points, a point being 4/3 of its units. */
const POINTS_PER_LINE_DISTANCE = (LINE_DISTANCE * 3) / 4;

export function notate(written: WrittenSong, options: NotationOptions): Notation {
  const { meter, sharps } = written;
  const { rhythm, lines, gap } = options;
  const hands = rhythm === undefined ? written.hands : written.hands.filter(({ hand }) => hand === rhythm);
  let text = ["%abc-2.1", "X:1", `M:${meter.count}/${meter.unit}`, "L:1/16", ""].join("\n");
  if (gap !== undefined) text += `%%sysstaffsep ${(gap * POINTS_PER_LINE_DISTANCE).toFixed(2)}\n`;
  if (hands.length === 2) text += "%%score {RH | LH}\n";
  for (const { hand, clef } of hands) {
    text += `V:${nameOf(hand)} ${rhythm === undefined ? `clef=${clef}` : "clef=perc stafflines=1 stem=up"}\n`;
  }
  text += `K:${KEYS[(rhythm === undefined ? sharps : 0) + 7]}\n`;

  const items: NotatedItem[] = [];
  lines.forEach(({ phrase, from, to }, line) => {
    for (const { hand } of hands) {
      text += `[V:${nameOf(hand)}] `;
      const bars = barsOf(written, phrase, hand);
      let ending = false;
      for (const item of bars.slice(from, to).flat()) {
        const { before, core, after } = rhythm === undefined ? textOf(item, hand, options.fingers) : rhythmOf(item);
        text += before;
        items.push({ item, hand, line, at: text.length });
        text += core + after;
        if (item.kind === "ending") ending = item.number === 2;
      }
      // NOTE: Otherwise the bracket of the second ending goes on over the following phrases.
      if (ending && to >= bars.length) text += "[|]";
      text += "\n";
    }
  });
  return { text, items, lines };
}

const nameOf = (hand: Hand): string => (hand === "right" ? "RH" : "LH");

/**
 * The bars of a phrase, for one hand: the same number for both. An upbeat belongs to the first
 * one, and the rest of a bar at the end of the phrase to the last.
 */
export function barsOf(written: WrittenSong, phrase: number, hand: Hand = written.hands[0].hand): WrittenItem[][] {
  const { meter } = written;
  const bar = meter.count / meter.unit;
  const all = written.phrases[phrase].items[hand] ?? [];
  let left = all.reduce((sum, item) => sum + lengthOf(item), 0);
  const bars: WrittenItem[][] = [[]];
  let inBar = 0;
  for (const item of all) {
    bars[bars.length - 1].push(item);
    inBar += lengthOf(item);
    left -= lengthOf(item);
    if (item.kind !== "bar") continue;
    if (inBar >= bar && left >= bar) bars.push([]);
    inBar = 0;
  }
  return bars;
}

/** Breaks phrases after so many bars at most, into lines which are about equally long. */
export function linesOf(written: WrittenSong, phrases: readonly number[], barsPerLine = Infinity): MusicLine[] {
  return phrases.flatMap((phrase) => {
    const { length } = barsOf(written, phrase);
    const perLine = Math.ceil(length / Math.ceil(length / barsPerLine));
    const lines: MusicLine[] = [];
    for (let from = 0; from < length; from += perLine) lines.push({ phrase, from, to: Math.min(from + perLine, length) });
    return lines;
  });
}

const lengthOf = (item: WrittenItem): number => (item.kind === "notes" || item.kind === "rest" ? item.length : 0);

function textOf(item: WrittenItem, hand: Hand, fingers: boolean): { before: string; core: string; after: string } {
  const marks = item.marks.map((mark) => (mark === "staccato" ? "." : `!${mark}!`)).join("");
  switch (item.kind) {
    case "bar":
      return { before: marks, core: item.sign, after: " " };
    case "ending":
      return { before: marks, core: `[${item.number}`, after: " " };
    case "rest":
      // NOTE: Never "Z": abcjs draws it as a rest of several bars with a "1" above, and in 3/4
      // takes it for too long, so that the bar lines of the two hands drift apart.
      return { before: marks, core: `z${item.length / UNIT}`, after: " " };
    case "notes":
      return notesOf(item, hand, fingers, marks);
  }
}

/** Only how long it is. All notes stand on the one line, which is that of the B. */
function rhythmOf(item: WrittenItem): { before: string; core: string; after: string } {
  if (item.kind !== "notes") return textOf({ ...item, marks: [] }, "right", false);
  const { length, notes, beamed } = item;
  // A chord is held if one of its notes is.
  const tied = notes.some((note) => note.tied) ? "-" : "";
  return { before: "", core: `B${length / UNIT}${tied}`, after: beamed ? "" : " " };
}

function notesOf(item: WrittenNotes, hand: Hand, fingers: boolean, marks: string) {
  // From the lowest note up.
  const notes = [...item.notes].sort((a, b) => heightOf(a) - heightOf(b));
  // NOTE: abcjs puts "!1!" always above the staff. For the left hand, whose fingers belong
  // below, we write them as text below, the highest note first.
  const below =
    fingers && hand === "left"
      ? [...notes].reverse().map(({ finger }) => (finger === undefined ? "" : `"_${finger}"`)).join("")
      : "";
  const heads = notes.map((note) => {
    const finger = fingers && hand === "right" && note.finger !== undefined ? `!${note.finger}!` : "";
    return `${finger}${pitchOf(note)}${note.tied ? "-" : ""}`;
  });
  const length = `${item.length / UNIT}`;
  let core: string;
  if (heads.length > 1) core = `[${heads.join("")}]${length}`;
  else core = heads[0].endsWith("-") ? `${heads[0].slice(0, -1)}${length}-` : `${heads[0]}${length}`;
  return {
    before: below + marks + "(".repeat(item.slursOpened),
    core,
    after: ")".repeat(item.slursClosed) + (item.beamed ? "" : " "),
  };
}

/** Counts the lines and spaces of the staff. */
export function heightOf({ letter, octave }: WrittenNote): number {
  return octave * 7 + "CDEFGAB".indexOf(letter);
}

function pitchOf({ letter, octave, accidental }: WrittenNote): string {
  const sign = accidental === undefined ? "" : ACCIDENTALS[accidental];
  return sign + (octave >= 5 ? letter.toLowerCase() + "'".repeat(octave - 5) : letter + ",".repeat(4 - octave));
}
