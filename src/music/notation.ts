// The text from which abcjs draws some phrases of a song. It is made of what was read, not cut
// out of the file: so the fingers can be left out, a phrase can be broken into shorter lines,
// and what abcjs draws in another way than we want is written differently. Knows no browser.
//
// The notation is that of the ABC standard 2.1 (Walshaw, 2011; see docs/REFERENCES.md).

import type { Hand, WrittenItem, WrittenNote, WrittenNotes, WrittenPhrase, WrittenSong } from "./abc.ts";

export interface NotationOptions {
  /** Which of `written.phrases`, in this order. Each begins a line of its own. */
  phrases: readonly number[];
  /** Break a phrase after so many full bars. Without it, a phrase is one line. */
  barsPerLine?: number;
  /** Whether the fingers are shown. */
  fingers: boolean;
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
  /** For each line of music, which of `written.phrases` it shows. */
  lines: number[];
}

/** In the text, a length without a number is a sixteenth. */
const UNIT = 1 / 16;
const KEYS = ["Cb", "Gb", "Db", "Ab", "Eb", "Bb", "F", "C", "G", "D", "A", "E", "B", "F#", "C#"];
const ACCIDENTALS: Record<number, string> = { [-2]: "__", [-1]: "_", 0: "=", 1: "^", 2: "^^" };

export function notate(written: WrittenSong, options: NotationOptions): Notation {
  const { meter, hands, sharps } = written;
  const bar = meter.count / meter.unit;
  let text = ["%abc-2.1", "X:1", `M:${meter.count}/${meter.unit}`, "L:1/16", ""].join("\n");
  if (hands.length === 2) text += "%%score {RH | LH}\n";
  for (const { hand, clef } of hands) text += `V:${nameOf(hand)} clef=${clef}\n`;
  text += `K:${KEYS[sharps + 7]}\n`;

  const items: NotatedItem[] = [];
  const lines: number[] = [];
  for (const phrase of options.phrases) {
    const parts = hands.map(({ hand }) => ({ hand, broken: broken(written.phrases[phrase], hand, bar, options.barsPerLine) }));
    parts[0].broken.forEach((_, n) => {
      for (const { hand, broken } of parts) {
        text += `[V:${nameOf(hand)}] `;
        let ending = false;
        for (const item of broken[n]) {
          const { before, core, after } = textOf(item, hand, options.fingers);
          text += before;
          items.push({ item, hand, line: lines.length, at: text.length });
          text += core + after;
          if (item.kind === "ending") ending = item.number === 2;
        }
        // NOTE: Otherwise the bracket of the second ending goes on over the following phrases.
        if (ending && n === broken.length - 1) text += "[|]";
        text += "\n";
      }
      lines.push(phrase);
    });
  }
  return { text, items, lines };
}

const nameOf = (hand: Hand): string => (hand === "right" ? "RH" : "LH");

/** The phrase of one hand in lines, which end at the same bar lines for both hands. */
function broken({ items }: WrittenPhrase, hand: Hand, bar: number, barsPerLine = Infinity): WrittenItem[][] {
  const all = items[hand] ?? [];
  let left = all.reduce((sum, item) => sum + lengthOf(item), 0);
  const lines: WrittenItem[][] = [[]];
  let inBar = 0;
  let bars = 0;
  all.forEach((item, i) => {
    lines[lines.length - 1].push(item);
    inBar += lengthOf(item);
    left -= lengthOf(item);
    if (item.kind !== "bar") return;
    if (inBar >= bar) bars++;
    inBar = 0;
    // An ending belongs to the bar line before it, and a rest of a bar stays on the line.
    if (bars >= barsPerLine && left >= bar && all[i + 1]?.kind !== "ending") {
      lines.push([]);
      bars = 0;
    }
  });
  return lines;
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
