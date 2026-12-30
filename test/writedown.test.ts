// What the child plays in "The fox's own song", written down as notes, and the questions of the fox.

import { describe, expect, it } from "vitest";
import { HIGHEST_PLAYED, LOWEST_PLAYED, type Played } from "../src/input/played.ts";
import { type Music, placesIn, songOf, strokesOf, writeDown, type WritingOptions } from "../src/music/ownsong.ts";
import { finestIn, meterFor, questionFor } from "../src/music/question.ts";
import { LEVELS, loadSong } from "../src/music/songs.ts";
import { type OwnNote, readOwnSong } from "../src/progress/ownsongs.ts";
import { randomNumbers } from "./sounds.ts";

/** After a change of the writing, try more: `OWN_SONGS=300 npx vitest run test/writedown.test.ts`. */
const TRIES = Number(process.env.OWN_SONGS ?? 30);
const FOUR: WritingOptions = { beatsPerBar: 4, finest: 1, tempo: 80 };
const struck = (seconds: number, what: Played["what"], certainty = 1): Played => ({ what, seconds, certainty, source: "microphone" });
/** Each as [key, start, length]. */
const written = (played: readonly Played[], options = FOUR) => writeDown(played, options).map(({ key, start, length }) => [key, start, length]);
/** One tone after the other, at these seconds. */
const at = (...seconds: number[]) => seconds.map((one, i) => struck(10 + one, 60 + [0, 2, 4, 5, 7, 5, 4, 2][i % 8]));
const startsAt = (seconds: number[], options = FOUR) => writeDown(at(...seconds), options).map(({ start }) => start);

describe("writing down", () => {
  it("needs no counting: even tones are quarters, whether quick or slow", () => {
    for (const step of [0.4, 0.75, 1]) expect(startsAt([0, step, 2 * step, 3 * step]), String(step)).toEqual([0, 1, 2, 3]);
  });

  it("takes slow even tones for halves, if they last about as long as those of the fox", () => {
    expect(startsAt([0, 1.5, 3, 4.5])).toEqual([0, 2, 4, 6]);
  });

  it("keeps the rhythm, though a child is never exact", () => {
    expect(written(at(0, 0.8, 1.45, 3.05))).toEqual([[60, 0, 1], [62, 1, 1], [64, 2, 2], [65, 4, 4]]);
    const random = randomNumbers(3);
    let right = 0;
    for (let i = 0; i < 200; i++) {
      const beat = 0.5 + 0.6 * random();
      const wanted = [0, 1, 2, 4, 5, 6];
      const starts = startsAt(wanted.map((one) => beat * (one + 0.16 * (random() - 0.5))));
      if (JSON.stringify(starts) === JSON.stringify(wanted)) right++;
    }
    expect(right).toBeGreaterThan(190);
  });

  it("has eighths only for who can read them", () => {
    const seconds = [0, 0.75, 1.125, 1.5, 2.25];
    expect(startsAt(seconds, { ...FOUR, finest: 0.5 })).toEqual([0, 1, 1.5, 2, 3]);
    expect(startsAt(seconds).every(Number.isInteger)).toBe(true);
  });

  it("lets no note go over a bar line, and lets the last one sound on", () => {
    expect(written(at(0, 0.75, 1.5, 3.75))).toEqual([[60, 0, 1], [62, 1, 1], [64, 2, 2], [65, 5, 3]]);
    expect(written(at(0), { ...FOUR, beatsPerBar: 3 })).toEqual([[60, 0, 3]]);
  });

  it("does not write a long thought as a long rest", () => {
    expect(startsAt([0, 0.75, 1.5, 7, 7.75])).toEqual([0, 1, 2, 5, 6]);
  });

  it("leaves out what was no tone", () => {
    expect(written([])).toEqual([]);
    expect(written([struck(1, "clap"), struck(2, 60, 0.4)])).toEqual([]);
    // Heard twice; an overtone; and a real octave.
    expect(strokesOf([struck(1, 60), struck(1.05, 60, 0.8)]).map(({ keys }) => keys)).toEqual([[60]]);
    expect(strokesOf([struck(1, 60), struck(1.02, 72, 0.75), struck(1.03, 79, 0.8)]).map(({ keys }) => keys)).toEqual([[60]]);
    expect(strokesOf([struck(1, 60), struck(1.02, 72, 0.95)]).map(({ keys }) => keys)).toEqual([[60, 72]]);
    expect(strokesOf([struck(1, 60), struck(1.4, 60)]).length).toBe(2);
  });

  it("thins out a whole palm, and keeps the first tones if there are too many", () => {
    const palm = [60, 62, 64, 65, 67].map((key, i) => struck(1 + 0.01 * i, key));
    expect(strokesOf(palm).map(({ keys }) => keys)).toEqual([[60, 64, 67]]);
    const many = Array.from({ length: 40 }, (_, i) => struck(1 + 0.2 * i, 60 + (i % 12)));
    const notes = writeDown(many, FOUR);
    expect(notes.map(({ start }) => start)).toEqual([0, 1, 2, 3, 4, 5, 6, 7]);
    expect(notes.map(({ key }) => key)).toEqual([60, 61, 62, 63, 64, 65, 66, 67]);
  });

  it("gives each hand its staff, where one is not enough", () => {
    const low = writeDown([struck(0, 48), struck(0.02, 64), struck(0.75, 65), struck(1.5, 67), struck(2.25, 65)], FOUR);
    expect(low.map(({ key, start, length }) => [key, start, length])).toEqual([[48, 0, 4], [64, 0, 1], [65, 1, 1], [67, 2, 1], [65, 3, 1]]);
    expect(songOf({ ...QUESTION, answer: low }).written.hands.map(({ clef }) => clef)).toEqual(["treble", "bass"]);
    expect(songOf({ ...QUESTION, answer: writeDown(at(0, 1), FOUR) }).written.hands.map(({ clef }) => clef)).toEqual(["treble"]);
  });

  it("leaves the question on its staff, though the answer is low", () => {
    const answer = writeDown([struck(0, 48), struck(1, 52)], { ...FOUR, question: QUESTION.question });
    expect(songOf({ ...QUESTION, answer }).written.hands.map(({ clef }) => clef)).toEqual(["treble", "bass"]);
    expect(songOf({ ...QUESTION, question: [{ key: 50, start: 0, length: 4 }], answer }).written.hands.map(({ clef }) => clef)).toEqual(["bass"]);
  });

  it("keeps each tone and gives a song which can be drawn, whatever is played", () => {
    const random = randomNumbers(11);
    for (let i = 0; i < 10 * TRIES; i++) {
      const options: WritingOptions = { beatsPerBar: random() < 0.5 ? 3 : 4, finest: random() < 0.5 ? 1 : 0.5, tempo: 60 + Math.floor(40 * random()) };
      let seconds = 5;
      const played = Array.from({ length: 1 + Math.floor(30 * random()) }, () => {
        seconds += random() < 0.2 ? 0.03 * random() : random() < 0.2 ? 4 * random() : 0.15 + 0.6 * random();
        return struck(seconds, random() < 0.05 ? "clap" : LOWEST_PLAYED + Math.floor((HIGHEST_PLAYED - LOWEST_PLAYED + 1) * random()), random() < 0.8 ? 1 : random());
      });
      const question = [{ key: random() < 0.5 ? 64 : 50, start: 0, length: 3 }];
      const answer = writeDown(played, { ...options, question });
      const strokes = strokesOf(played).slice(0, placesIn(options));
      expect(answer.map(({ key }) => key)).toEqual(strokes.flatMap(({ keys }) => keys));
      expect(new Set(answer.map(({ start }) => start)).size).toBe(strokes.length);
      if (answer.length === 0) continue;
      const music = { ...QUESTION, beatsPerBar: options.beatsPerBar, sharps: Math.floor(15 * random()) - 7, question, answer };
      expect(readOwnSong({ made: 1, level: "1-08", ...music })).toEqual({ made: 1, level: "1-08", ...music });
      same(music);
    }
  });

  it("draws any notes which can be kept, also those which overlap", () => {
    const random = randomNumbers(5);
    for (let i = 0; i < 10 * TRIES; i++) {
      const beatsPerBar = random() < 0.5 ? 3 : 4;
      const some = () => Array.from({ length: 1 + Math.floor(20 * random()) }, (): OwnNote => {
        const start = Math.floor(4 * beatsPerBar * random()) / 2;
        return { key: 40 + Math.floor(42 * random()), start, length: 0.5 + Math.floor((2 * beatsPerBar - start) * 2 * random()) / 2 };
      });
      const song = songOf({ ...QUESTION, beatsPerBar, sharps: Math.floor(15 * random()) - 7, question: some(), answer: some() });
      expect(song.phrases.map(({ length }) => length)).toEqual([2 * beatsPerBar, 2 * beatsPerBar]);
    }
  });
});

const QUESTION: Music = { sharps: 0, beatsPerBar: 4, tempo: 80, question: [{ key: 60, start: 0, length: 2 }, { key: 67, start: 4, length: 4 }], answer: [] };

/** What is drawn and played is what was written down. */
function same(music: Music): void {
  const song = songOf(music);
  [music.question, music.answer].forEach((notes, i) => {
    const drawn = song.phrases[i].notes.map(({ key, start, length }) => ({ key, start, length }));
    const sorted = (all: readonly OwnNote[]) => [...all].sort((a, b) => a.start - b.start || a.key - b.key);
    expect(sorted(drawn)).toEqual(sorted(notes));
  });
}

describe("the question of the fox", () => {
  it("is of the tones of the song, two bars long, open at its end, and always another one", async () => {
    for (const { world, level } of LEVELS) {
      const song = await loadSong(world, level);
      const random = randomNumbers(world * 100 + level);
      const all = new Set<string>();
      const home = song.phrases.flatMap(({ notes }) => notes.filter(({ hand }) => hand === song.written.hands[0].hand)).at(-1)!.key % 12;
      for (let i = 0; i < 15; i++) {
        const question = questionFor(song, random);
        const { question: notes, beatsPerBar } = question;
        expect(notes.reduce((sum, { length }) => sum + length, 0)).toBe(2 * beatsPerBar);
        expect(new Set(notes.map(({ key }) => key)).size, `${world}-${level}`).toBeGreaterThan(1);
        expect(notes.at(-1)!.key % 12, `${world}-${level}`).not.toBe(home);
        for (const { key } of notes) expect(song.phrases.some((phrase) => phrase.notes.some((note) => note.key === key))).toBe(true);
        same({ ...question, answer: notes });
        // The bars of the child are empty.
        expect(songOf({ ...question, answer: [] }).phrases[1].notes).toEqual([]);
        all.add(JSON.stringify(notes));
      }
      expect(all.size, `${world}-${level}`).toBeGreaterThan(5);
    }
  });

  it("has the beat and the notes of the level", async () => {
    const of = async (world: number, level: number) => {
      const song = await loadSong(world, level);
      return [meterFor(song), finestIn(song)];
    };
    expect(await of(1, 8)).toEqual([4, 1]);
    expect(await of(1, 4)).toEqual([3, 1]);
    expect(await of(5, 7)).toEqual([4, 0.5]);
    expect(await of(4, 8)).toEqual([3, 0.5]);
  });
});
