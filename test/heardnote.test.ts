// Beside which note the wrong key is drawn, without a browser.

import { describe, expect, it } from "vitest";
import { meantOf } from "../src/games/heardnote.ts";
import { distanceOf } from "../src/judge/distance.ts";
import { passageOf } from "../src/judge/passage.ts";
import { TWO_HANDS } from "./game.ts";

describe("a wrong key in a chord", () => {
  it("is drawn beside the note which was missed, also if it is a lower one", () => {
    const chords = passageOf(TWO_HANDS, TWO_HANDS.phrases).notes.filter(({ notes }) => notes.length > 1);
    expect(chords.length).toBeGreaterThan(0);
    for (const note of chords) {
      for (const missed of note.notes) {
        const wrong = [missed.key + 1, missed.key - 1].find((key) => !note.notes.some((other) => other.key === key));
        if (wrong === undefined) continue;
        const struck = note.notes.map(({ key }) => (key === missed.key ? wrong : key));
        const played = struck.map((what) => ({ what, seconds: 0, certainty: 1, source: "midi" as const }));
        const distance = distanceOf({ result: "wrong", note, played, seconds: 0 } as Parameters<typeof distanceOf>[0])!;
        expect(distance.wanted).toBe(missed.key);
        expect(meantOf(note, distance).notes).toEqual([missed]);
      }
    }
  });

  it("is beside all of it, if we do not know", () => {
    const [note] = passageOf(TWO_HANDS, TWO_HANDS.phrases).notes;
    expect(meantOf(note, { wanted: 1 })).toBe(note);
  });
});
