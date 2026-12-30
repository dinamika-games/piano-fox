// "Mother and cub" without a browser: which hand plays when, who stumbles, how the mother moves, and that a child gets through.

import { describe, expect, it } from "vitest";
import { MOTHER, sizeOfMother, transformOf } from "../src/games/mother.ts";
import { handsAt, HANDS, missedBy, ownOf, turnsFirst, turnsOf } from "../src/games/turns.ts";
import { type Passage, passageOf } from "../src/judge/passage.ts";
import { gamesIn } from "../src/level/games.ts";
import { isTogether } from "../src/music/parts.ts";
import type { Song } from "../src/music/song.ts";
import { LEVELS, loadSong } from "../src/music/songs.ts";
import type { SublevelName } from "../src/progress/plan.ts";
import { nameOfLevel } from "../src/progress/store.ts";
import { playLevel, type Robot } from "./robot.ts";
import { BY_KEYS, BY_MIDI, ERRS_BY_MIDI, FORGETS_A_HAND, GIVES_UP, HESITATES, LEAVES_OUT, PERFECT, SOMETIMES_UNHEARD, WRONG_KEYS } from "./robots.ts";

const songs = await Promise.all(LEVELS.map(({ world, level }) => loadSong(world, level)));
const nameOf = ({ written: { world, level } }: Song) => nameOfLevel(world, level);
const both = songs.filter(({ written }) => written.hands.length > 1);
const passagesOf = (song: Song) => song.phrases.map((phrase) => passageOf(song, [phrase]));
const handsOf = ({ notes }: Pick<Passage, "notes">) => notes.map((note) => HANDS.filter((hand) => ownOf(note, hand) !== undefined));

describe("who plays when", () => {
  it("is offered from 3-05 on, and in no level before", () => {
    for (const song of songs) {
      const { world, level } = song.written;
      expect(gamesIn("phrases", song, "piano").includes("cub"), nameOf(song)).toBe(world > 3 || (world === 3 && level >= 5));
    }
  });

  it("each new phrase with both hands comes twice: in turns, and side by side", () => {
    for (const song of both) {
      const made = turnsFirst(song);
      const isNew = song.phrases.map((phrase, i) => isTogether(phrase) && song.phrases.findIndex(({ written }) => written === phrase.written) === i);
      expect(made.phrases, nameOf(song)).toHaveLength(song.phrases.length + isNew.filter(Boolean).length);
      let i = 0;
      song.phrases.forEach((phrase, n) => {
        if (isNew[n]) {
          const turn = made.phrases[i++];
          const hands = handsOf(passageOf(made, [turn]));
          // One hand at a time, and it changes once.
          expect(hands.every((one) => one.length === 1), nameOf(song)).toBe(true);
          if (turn.turnsAt !== undefined) expect(hands.filter((one, k) => k > 0 && one[0] !== hands[k - 1][0]), nameOf(song)).toHaveLength(1);
          // The other notes are still on the staff, and no object is there twice.
          expect(turn.notes).toHaveLength(phrase.notes.length);
          expect(turn.notes.some((note) => phrase.notes.includes(note))).toBe(false);
        }
        expect(made.phrases[i++]).toBe(phrase);
      });
    }
  });

  it("both hands begin about equally often", () => {
    const begins = both.flatMap((song) => turnsFirst(song).phrases.flatMap(({ plays }) => plays ?? []));
    const left = begins.filter((hand) => hand === "left").length / begins.length;
    expect(left).toBeGreaterThan(0.35);
    expect(left).toBeLessThan(0.65);
  });

  it("there is light on the staff of each note when it is due, and before", () => {
    for (const song of both) {
      for (const passage of passagesOf(turnsFirst(song))) {
        const turns = turnsOf(passage);
        passage.notes.forEach((note, i) => {
          for (const hand of handsOf(passage)[i]) {
            expect(handsAt(turns, note.start), `${nameOf(song)} ${note.start}`).toContain(hand);
            if (i > 0) expect(handsAt(turns, note.start - 0.95), `${nameOf(song)} ${note.start}`).toContain(hand);
          }
        });
        // Never nobody, also in a rest.
        const end = Math.max(...passage.notes.map(({ start, length }) => start + length));
        for (let beat = -4; beat < end; beat += 0.25) expect(handsAt(turns, beat).length, `${nameOf(song)} ${beat}`).toBeGreaterThan(0);
      }
    }
  });

  it("while they take turns, only one is lit, but for the call", () => {
    for (const song of both) {
      for (const phrase of turnsFirst(song).phrases.filter(({ turnsAt }) => turnsAt !== undefined)) {
        const passage = passageOf(song, [phrase]);
        const turns = turnsOf(passage);
        expect(turns, nameOf(song)).toHaveLength(2);
        expect(handsAt(turns, -1)).toEqual([phrase.plays]);
        const second = turns[1];
        expect(second.from - second.called).toBeGreaterThanOrEqual(1 - 1e-6);
        expect(second.from - second.called).toBeLessThanOrEqual(2 + 1e-6);
      }
    }
  });
});

describe("a mistake", () => {
  const note = { notes: [{ key: 60, hand: "right" }, { key: 48, hand: "left" }, { key: 52, hand: "left" }] } as unknown as Parameters<typeof missedBy>[0];
  it("makes only the one stumble whose key was missing", () => {
    expect(missedBy(note, [48, 52])).toEqual(["right"]);
    expect(missedBy(note, [60, 48])).toEqual(["left"]);
    expect(missedBy(note, [60, 48, 53], 52)).toEqual(["left"]);
    expect(missedBy(note, [])).toEqual(["right", "left"]);
  });
  it("in time only, is that of both", () => expect(missedBy(note, [60, 48, 52])).toEqual(["right", "left"]));
});

describe("the mother", () => {
  it("stands on the ground at the start and at the end of each movement", () => {
    // The run is in the middle of a bound at any time.
    for (const { name, frames } of [...MOTHER.values()].filter(({ name }) => name !== "run")) {
      for (const frame of [frames[0], frames[frames.length - 1]]) {
        expect(Math.abs(frame.shape![1]), name).toBeLessThan(0.07);
        expect(Math.abs(frame.shape![2]), name).toBeLessThan(3);
      }
    }
    expect(transformOf({ x: 10, y: 20, sprite: "stand", frame: 0, mirrored: false, isMoving: false } as Parameters<typeof transformOf>[0], 40)).toBe("translate(10.0px, 20.0px) rotate(0.0deg) scale(1.000, 1.000)");
  });

  it("gets smaller where a note to come is above her, and never smaller than she can be seen", () => {
    const stand = { x: 100, y: 100 };
    const head = (x: number, y: number) => ({ x, y, width: 12, height: 10 });
    expect(sizeOfMother(40, [stand], [head(20, 60), head(200, 60)])).toBe(40);
    expect(sizeOfMother(40, [stand], [head(108, 46)])).toBeLessThan(40);
    expect(sizeOfMother(40, [stand], [head(108, 80)])).toBeCloseTo(0.76 * 40);
  });
});

describe("a child gets through", () => {
  const SONGS = [[3, 5], [3, 8], [4, 4], [4, 9], [5, 5]] as const;
  const play = (robot: Robot, [world, level]: readonly [number, number], isWhole = false) => {
    const song = both.find(({ written }) => written.world === world && written.level === level)!;
    const before = LEVELS.filter((one) => one.world < world || (one.world === world && one.level < level)).map((one) => nameOfLevel(one.world, one.level)) as SublevelName[];
    // Those who err much need long, as in `robotsongs.test.ts`; in *The run* the same ones need longer.
    return playLevel(robot, 1, { song, only: isWhole ? undefined : "phrases", games: { phrases: "cub" }, won: before, minutes: 1200, days: 2000, sitsAtMost: 2000 });
  };

  it.each([PERFECT, BY_KEYS, BY_MIDI, HESITATES, WRONG_KEYS, FORGETS_A_HAND, LEAVES_OUT, SOMETIMES_UNHEARD, ERRS_BY_MIDI].map((robot) => [robot.name, robot] as const))("who %s", (_, robot) => {
    for (const song of SONGS) {
      const report = play(robot, song);
      expect(report.problems, song.join("-")).toEqual([]);
      expect(report.done, song.join("-")).toEqual(["phrases"]);
    }
  }, 300_000);

  it("who plays without mistakes sees no help and is never doubted", () => {
    for (const song of SONGS) {
      const { sittings, help } = play(BY_KEYS, song);
      expect([sittings.length, sittings[0].mistakes, sittings[0].unsure, sittings[0].offers, help.slower]).toEqual([1, 0, 0, 0, 0]);
    }
  });

  it("who gives up and comes back, in the whole level", () => {
    const report = play(GIVES_UP, [3, 5], true);
    expect(report.problems).toEqual([]);
    expect(report.done).toContain("phrases");
    expect(report.sittings.filter(({ sublevel }) => sublevel === "phrases").length).toBeGreaterThan(1);
  }, 300_000);
});
