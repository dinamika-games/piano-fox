// Which notes "Stepping stones" asks for: by lot, and more often those which were wrong. And its words for a wrong tone.

import { describe, expect, it } from "vitest";
import { rulesOf } from "../src/game/rules.ts";
import { wrongToneText } from "../src/games/wrongtone.ts";
import { distanceOf } from "../src/judge/distance.ts";
import { DrawnNotes, drawKeys, NOTES, PHRASES } from "../src/judge/drawnnotes.ts";
import { Judge } from "../src/judge/judge.ts";
import { Waiting } from "../src/judge/waiting.ts";
import { songOfKeys } from "../src/music/songofkeys.ts";
import { randomNumbers } from "./sounds.ts";

const TONES = [60, 62, 64, 65, 67];
const NONE = TONES.map(() => 0);

/** A child plays the present phrase. `misses` tells whether it first plays another key at this note. */
function play(notes: DrawnNotes, misses: (key: number, index: number) => boolean = () => false): string | undefined {
  const { step } = notes;
  if (step.do !== "ask") throw new Error(step.do);
  let change: string | undefined;
  const judge = new Judge((news) => (change = notes.hear(news) ?? change));
  judge.begin(new Waiting(step.passage), 0);
  let seconds = 1;
  const strike = (what: number) => {
    judge.add({ what, seconds, certainty: 1, source: "computer keys" });
    judge.setTime((seconds += 1));
  };
  step.passage.notes.forEach(({ keys, index }) => {
    const [key] = keys as readonly number[];
    if (misses(key, index)) strike(key + 1);
    strike(key);
  });
  return change;
}

describe("the notes drawn by lot", () => {
  it("has each tone in each phrase, never one three times in a row, and never the last phrase again", () => {
    for (const tones of [TONES, [60, 62, 64]]) {
      const random = randomNumbers(5);
      let last: number[] = [];
      for (let i = 0; i < 500; i++) {
        const keys = drawKeys(tones, NOTES, tones.map(() => 0), last, random);
        expect(keys).toHaveLength(NOTES);
        expect(new Set(keys)).toEqual(new Set(tones));
        expect(keys.some((key, n) => n > 1 && key === keys[n - 1] && key === keys[n - 2])).toBe(false);
        expect(keys).not.toEqual(last);
        last = keys;
      }
    }
  });

  it("begins with each tone about as often, so that no order can be learned by heart", () => {
    const random = randomNumbers(1);
    const orders = Array.from({ length: 1000 }, () => drawKeys(TONES, NOTES, NONE, [], random));
    for (const tone of TONES) expect(orders.filter(([first]) => first === tone).length).toBeGreaterThan(140);
    expect(new Set(orders.map(String)).size).toBeGreaterThan(950);
  });

  it("asks for a missed note twice or more", () => {
    const random = randomNumbers(2);
    const count = (missed: number[]) => Array.from({ length: 500 }, () => drawKeys(TONES, NOTES, missed, [], random).filter((key) => key === 65).length);
    const missed = count([0, 0, 0, 1, 0]);
    const usual = count(NONE);
    const sum = (all: number[]) => all.reduce((a, b) => a + b, 0);
    expect(Math.min(...missed)).toBeGreaterThanOrEqual(2);
    expect(sum(missed)).toBeGreaterThan(1.3 * sum(usual));
  });

  it("is won when each phrase was once without a mistake", () => {
    const notes = new DrawnNotes({ tones: TONES, random: randomNumbers(3) });
    const changes = Array.from({ length: PHRASES }, () => play(notes));
    expect(changes).toEqual([...Array(PHRASES - 1).fill("won"), "all won"]);
    expect(notes.step.do).toBe("done");
    expect(notes.progress).toEqual({ won: PHRASES, of: PHRASES });
  });

  it("brings a phrase with a mistake again, with other notes and more of the missed one, until it was learned", () => {
    const notes = new DrawnNotes({ tones: TONES, phrases: 1, random: randomNumbers(4) });
    const before = notes.state.keys;
    expect(play(notes, (key) => key === 65)).toBe("helped");
    const { missed } = notes.state;
    expect(missed[3]).toBeGreaterThan(0);
    expect(notes.state.keys).not.toEqual(before);
    expect(notes.state.keys.filter((key) => key === 65).length).toBeGreaterThan(1);
    expect(play(notes)).toBe("all won");
    expect(notes.state.missed[3]).toBeLessThan(missed[3]);
  });

  it("does not count what we did not hear clearly", () => {
    const notes = new DrawnNotes({ tones: TONES, random: randomNumbers(4) });
    const { step } = notes;
    if (step.do !== "ask") throw new Error(step.do);
    const [note] = step.passage.notes;
    for (let i = 0; i < 5; i++) notes.hear({ what: "verdict", verdict: { result: "not sure", note, played: [], seconds: i } });
    expect(notes.state.missed).toEqual(NONE);
  });

  it("goes on with the same notes after a break, also from what was kept", () => {
    const notes = new DrawnNotes({ tones: TONES, random: randomNumbers(6) });
    play(notes);
    const kept = JSON.parse(JSON.stringify(notes.state));
    const again = new DrawnNotes({ tones: TONES, random: randomNumbers(7) }, kept);
    expect(again.state).toEqual(notes.state);
    const { keys } = notes.state;
    notes.hear({ what: "end", ending: { open: [{}], won: false } as never });
    expect(notes.state.keys).toEqual(keys);
  });

  it.each([undefined, 5, {}, { keys: [1, 2], missed: ["a"], rounds: { open: [9] } }])("begins anew if what was kept is damaged: %j", (state) => {
    const notes = new DrawnNotes({ tones: TONES, random: randomNumbers(6) }, state);
    expect(notes.progress.won).toBe(0);
    expect(notes.state.keys).toHaveLength(NOTES);
  });

  it("gives the frame another song for each phrase, engraved with the right clef and without fingers", () => {
    const rules = rulesOf({ kind: "reading", drawn: { tones: TONES, phrases: 2, random: randomNumbers(8) } });
    const { next } = rules;
    if (next.do !== "find" || next.song === undefined) throw new Error("There is no phrase.");
    expect(next.progress).toEqual({ won: 0, of: 2 });
    expect(next.song.phrases[0].notes.every(({ finger }) => finger === undefined)).toBe(true);
    expect(rules.next).toMatchObject({ song: next.song });
    expect(songOfKeys([48, 50, 52, 53]).written.hands[0].hand).toBe("left");
    expect(() => songOfKeys([60, 61, 62, 64])).toThrow("black");
    expect(() => songOfKeys([60, 62])).toThrow("bars");
  });
});

describe("the words for a wrong tone", () => {
  const textOf = (heard: number, wanted: number) => {
    const song = songOfKeys([wanted, 60, 62, 64]);
    const [first] = song.phrases[0].notes;
    const note = { index: 0, keys: [wanted], start: 0, length: 1, notes: [first], phrase: 0 };
    return wrongToneText(distanceOf({ result: "wrong", note, seconds: 0, played: [{ what: heard, seconds: 0, certainty: 1, source: "microphone" }] }, song.written)!);
  };
  it.each([
    [64, 62, "That was E. We need D, one step down."],
    [60, 67, "That was C. We need G, 4 steps up."],
    [66, 67, "That was F♯. We need G, one step up."],
    [68, 67, "That was G♯. We need G, the very next key down."],
    [72, 60, "That was another C. We need the lower one."],
    [48, 60, "That was another C. We need the higher one."],
  ])("%i instead of %i: %s", (heard, wanted, text) => expect(textOf(heard, wanted)).toBe(text));
});
