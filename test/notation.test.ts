// What we tell abcjs to draw, against what it understands. What it draws needs a browser.

import abcjs from "abcjs";
import { describe, expect, it } from "vitest";
import { notate, type Notation } from "../src/music/notation.ts";
import { readSong } from "../src/music/song.ts";
import { EXAMPLES } from "../src/notes/examples.ts";

const written = (name: string) => readSong(name, EXAMPLES[name]).written;
const names = Object.keys(EXAMPLES);
const all = (name: string) => written(name).phrases.map((_, i) => i);
const music = ({ text }: Notation) => text.split("\n").filter((line) => line.startsWith("[V:"));

interface Understood {
  line: number;
  startChar: number;
  endChar: number;
  el_type: string;
  duration?: number;
  pitches?: { pitch: number; accidental?: string }[];
}

function understood({ text }: Notation): { items: Understood[]; warnings: unknown } {
  const [tune] = abcjs.parseOnly(text);
  const items = tune.lines.flatMap(({ staff = [] }, line) =>
    staff.flatMap(({ voices = [] }) => voices.flat().map((item) => ({ ...item, line }) as unknown as Understood)),
  );
  return { items, warnings: tune.warnings };
}

describe.each(names)("the text for abcjs: %s", (name) => {
  it.each([undefined, 1, 2])("is understood with %s bars in a line, and each note is found", (barsPerLine) => {
    for (const fingers of [true, false]) {
      const notation = notate(written(name), { phrases: all(name), fingers, barsPerLine });
      const { items, warnings } = understood(notation);
      expect(warnings).toBeUndefined();
      const found = new Set<Understood>();
      for (const { item, line, at } of notation.items) {
        if (item.kind === "ending") continue;
        const here = items.filter(({ startChar, endChar }) => startChar <= at && at < endChar);
        expect(here).toHaveLength(1);
        found.add(here[0]);
        expect(here[0].line).toBe(line);
        expect(here[0].el_type).toBe(item.kind === "bar" ? "bar" : "note");
        if (item.kind === "bar") continue;
        expect(here[0].duration).toBe(item.length);
        if (item.kind === "rest") continue;
        // abcjs counts the lines and spaces from the middle C.
        const signs = ["dblflat", "flat", "natural", "sharp", "dblsharp"];
        const wanted = item.notes.map(({ letter, octave, accidental }) => [
          (octave - 4) * 7 + "CDEFGAB".indexOf(letter),
          accidental === undefined ? undefined : signs[accidental + 2],
        ]);
        const got = here[0].pitches?.map(({ pitch, accidental }) => [pitch, accidental]);
        const byPitch = (a: unknown[], b: unknown[]) => Number(a[0]) - Number(b[0]);
        expect(got?.sort(byPitch)).toEqual(wanted.sort(byPitch));
      }
      expect(items.filter((item) => item.el_type === "note" && !found.has(item))).toEqual([]);
    }
  });
});

describe("the text for abcjs", () => {
  const bothHands = names[2];

  it("has one line for each phrase and hand", () => {
    const notation = notate(written(bothHands), { phrases: [0, 1], fingers: true });
    expect(music(notation)).toHaveLength(4);
    expect(notation.lines).toEqual([0, 1]);
  });

  it("shows only the phrases asked for, in their order", () => {
    const notation = notate(written(bothHands), { phrases: [1, 0, 1], fingers: true });
    expect(notation.lines).toEqual([1, 0, 1]);
    const lines = music(notation);
    expect(lines[0]).toBe(lines[4]);
    expect(lines[0]).not.toBe(lines[2]);
  });

  it("breaks a phrase after full bars, at the same place for both hands, and leaves no part of a bar alone", () => {
    const notation = notate(written(bothHands), { phrases: [0], fingers: false, barsPerLine: 2 });
    // An upbeat, three bars and the rest of the fourth.
    expect(music(notation).map((line) => line.split("|").length - 1)).toEqual([3, 3, 1, 1]);
    expect(notation.lines).toEqual([0, 0]);
  });

  it("keeps an ending at its bar line", () => {
    for (const line of music(notate(written(names[1]), { phrases: [0], fingers: false, barsPerLine: 1 }))) {
      expect(line).not.toMatch(/\] \[[12]/);
    }
  });

  it("writes the rest of a bar with its length, as abcjs takes Z for several bars", () => {
    const { text } = notate(written(bothHands), { phrases: [0], fingers: true });
    expect(text).not.toContain("Z");
    expect(text).toContain("z12 |");
  });

  it("puts the fingers of the left hand below, the highest note first, or leaves all out", () => {
    const song = written(bothHands);
    expect(notate(song, { phrases: [0], fingers: true }).text).toContain('"_1""_5"[G,,D,]12');
    expect(notate(song, { phrases: [0], fingers: true }).text).toContain("[!1!G-!3!B-]8");
    expect(notate(song, { phrases: [0], fingers: false }).text).not.toMatch(/!\d!|"/);
  });
});
