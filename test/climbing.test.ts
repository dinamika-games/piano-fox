// "Climbing tree": which distances are asked for in each song, that they grow, that a missed one comes again, and that whoever plays comes to the end.
// The robot plays all songs with more children with ROBOT_ALL=1, as in `robotsongs.test.ts`.

import { describe, expect, it } from "vitest";
import { rulesOf } from "../src/game/rules.ts";
import { climbOf, DISTANCES, drawWay, keyOn, leapsOf, numberOf, sizesAfter } from "../src/games/climb.ts";
import { randomNumbers } from "../src/games/seed.ts";
import { lineOf } from "../src/judge/distance.ts";
import { DrawnNotes, NOTES } from "../src/judge/drawnnotes.ts";
import type { Expected } from "../src/judge/passage.ts";
import { offerOf } from "../src/level/offers.ts";
import { gamesIn } from "../src/level/games.ts";
import { LEVELS, loadSong } from "../src/music/songs.ts";
import { playLevel, type Robot } from "./robot.ts";
import { BY_KEYS, BY_MIDI, ERRS_BY_MIDI, GIVES_UP, HARDLY_HEARD, LEAVES_OUT, NONSENSE, PERFECT, WRONG_KEYS } from "./robots.ts";

const songs = await Promise.all(LEVELS.filter(({ world, level }) => world > 2 || (world === 2 && level >= 3)).map(({ world, level }) => loadSong(world, level)));
const TWINKLE = songs[0];
const NONE = Array<number>(DISTANCES).fill(0);
const keyOf = ({ keys }: Expected) => (keys as readonly number[])[0];

/** Plays the present phrase; `misses`: at which notes another key comes first. */
function climb(drawn: DrawnNotes, misses: (index: number) => boolean = () => false): void {
  const { step } = drawn;
  if (step.do !== "ask") throw new Error(step.do);
  const { notes } = step.passage;
  let seconds = 0;
  for (const note of notes) {
    if (misses(note.index)) drawn.hear({ what: "verdict", verdict: { result: "wrong", note, played: [], seconds: seconds++ } });
    drawn.hear({ what: "verdict", verdict: { result: "right", note, played: [], seconds: seconds++ } });
  }
  drawn.hear({ what: "end", ending: { open: [], won: !notes.some(({ index }) => misses(index)) } as never });
}
/** The keys of the present phrase, and how far each is from the one before, in steps of the staff. */
function wayOf(drawn: DrawnNotes, song: (typeof songs)[number]): { keys: number[]; steps: number[] } {
  if (drawn.step.do !== "ask") throw new Error(drawn.step.do);
  const keys = drawn.step.passage.notes.map(keyOf);
  const lines = keys.map((key) => lineOf(key, song.written.sharps < 0));
  return { keys, steps: lines.slice(1).map((line, i) => line - lines[i]) };
}

describe("the way of the fox", () => {
  it("knows the keys of the lines and spaces with their signature", () => {
    expect([28, 29, 30, 31].map((place) => keyOn(place, 0))).toEqual([60, 62, 64, 65]);
    expect(keyOn(31, 1)).toBe(66);
    expect(keyOn(34, -1)).toBe(70);
    expect(keyOn(21, 0)).toBe(48);
  });

  it("grows from steps to skips, and then to the leaps of the song; later worlds begin with skips", () => {
    expect(leapsOf(TWINKLE)).toEqual([3, 4]);
    expect([0, 1, 2, 3, 4].map((won) => sizesAfter(won, 5, [3, 4], 2))).toEqual([[0, 1], [0, 1, 2], [0, 1, 2, 3], [0, 1, 2, 3, 4], [0, 1, 2, 3, 4]]);
    expect(sizesAfter(0, 6, [3, 4, 5], 4)).toEqual([0, 1, 2]);
    expect(sizesAfter(5, 6, [3, 4, 5], 4)).toEqual([0, 1, 2, 4, 5]);
  });

  it.each(songs.map((song) => [song.file, song] as const))("%s: each climb has all its distances, ups and downs, and lies in the reach of the hand", (_, song) => {
    const { world, sharps, hands } = song.written;
    const leaps = leapsOf(song);
    for (const seed of [1, 2, 3]) {
      const options = climbOf(song);
      const drawn = new DrawnNotes({ ...options, random: randomNumbers(seed) });
      for (let won = 0; won < options.phrases!; won++) {
        const { keys, steps } = wayOf(drawn, song);
        const own = options.hands![won % hands.length].tones;
        const sizes = sizesAfter(won, options.phrases!, leaps.filter((size) => size < own.length), world);
        expect(keys).toHaveLength(NOTES);
        expect(new Set(steps.map(Math.abs)), `phrase ${won}: ${steps}`).toEqual(new Set(sizes));
        expect(steps.filter((step) => step < 0).length).toBeGreaterThanOrEqual(2);
        expect(steps.filter((step) => step === 0).length).toBeLessThanOrEqual(2);
        expect(keys[keys.length - 1]).toBe(Math.max(...keys));
        expect(Math.max(...keys) - Math.min(...keys)).toBeLessThanOrEqual(12);
        // The hands take turns, each with its own clef, and there is no sign but those at the clef.
        const { written, phrases } = drawn.song;
        expect(written.hands.map(({ hand }) => hand)).toEqual([hands[won % hands.length].hand]);
        expect(written.sharps).toBe(sharps);
        expect(phrases[0].notes.every(({ key }) => own.includes(key))).toBe(true);
        climb(drawn);
      }
      expect(drawn.step.do).toBe("done");
    }
  });

  it("goes over every line and space, so that a step always leads somewhere", () => {
    for (const song of songs) {
      for (const { tones } of climbOf(song).hands!) {
        const lines = tones.map((key) => lineOf(key, song.written.sharps < 0));
        expect(lines.length).toBeGreaterThanOrEqual(5);
        expect(lines.slice(1).every((line, i) => line === lines[i] + 1), song.file).toBe(true);
      }
    }
  });

  it("brings a missed distance again, and not the missed tone", () => {
    const missed = NONE.map((_, i) => (i === numberOf(-2) ? 2 : 0));
    const places = [21, 22, 23, 24, 25, 26];
    const count = (weights: number[]) => {
      const random = randomNumbers(4);
      return Array.from({ length: 200 }, () => drawWay(places, NOTES, [0, 1, 2], weights, random).filter((place, i, way) => i > 0 && place - way[i - 1] === -2).length);
    };
    expect(Math.min(...count(missed))).toBeGreaterThanOrEqual(1);
    const sum = (all: number[]) => all.reduce((a, b) => a + b, 0);
    expect(sum(count(missed))).toBeGreaterThan(1.3 * sum(count(NONE)));
  });

  it("remembers which way was wrong, forgets it when it was learned, and never counts the first key", () => {
    const drawn = new DrawnNotes({ ...climbOf(TWINKLE), random: randomNumbers(5) });
    const { keys, steps } = wayOf(drawn, TWINKLE);
    climb(drawn, (index) => index === 0);
    expect(drawn.state.missed).toEqual(NONE);
    expect(drawn.state.keys).not.toEqual(keys);
    const next = wayOf(drawn, TWINKLE).steps;
    climb(drawn, (index) => index === NOTES - 1);
    expect(drawn.state.missed[numberOf(next[NOTES - 2])]).toBeGreaterThan(0);
    expect(drawn.progress.won).toBe(0);
    expect(steps).toHaveLength(NOTES - 1);
  });

  it("goes on at the same place, and begins anew if what was kept is of another game or damaged", () => {
    const { drawn: options } = offerOf("climbing").make(TWINKLE).rules as { drawn: ReturnType<typeof climbOf> };
    const drawn = new DrawnNotes({ ...options, random: randomNumbers(6) });
    climb(drawn);
    const kept = JSON.parse(JSON.stringify(drawn.state));
    expect(new DrawnNotes(options, kept).state).toEqual(drawn.state);
    for (const state of [undefined, 5, { ...kept, missed: [0, 0, 0] }, { ...kept, keys: [1, 2] }, { rounds: { open: [9] } }]) {
      const again = rulesOf({ kind: "reading", drawn: options }, state);
      expect(again.next.do).toBe("find");
    }
  });
});

describe("the robot in the tree", () => {
  const isAll = process.env.ROBOT_ALL !== undefined;
  const SOME = ["2-03", "2-06", "3-09", "4-08", "5-02", "5-06"];
  const played = songs.filter(({ file }) => isAll || SOME.some((name) => file.includes(`/${name}`)));
  const play = (robot: Robot, song: (typeof songs)[number], minutes = 60) => playLevel(robot, 1, { song, only: "eye", won: ["listen", "ear"], games: { eye: "climbing" }, minutes });

  it("finds it in its first level", () => {
    expect(gamesIn("eye", TWINKLE, "piano")[0]).toBe("climbing");
    expect(gamesIn("eye", TWINKLE, "claps")).toEqual([]);
  });

  it.each(played.map((song) => [song.file, song] as const))("%s: comes to the end without a mistake, on each kind of keys", (_, song) => {
    for (const robot of [PERFECT, BY_KEYS, BY_MIDI]) {
      const { problems, done, sittings, help } = play(robot, song);
      expect(problems, robot.name).toEqual([]);
      expect(done).toContain("eye");
      expect(sittings.reduce((sum, { mistakes }) => sum + mistakes, 0)).toBe(0);
      expect(help.keys).toBe(0);
    }
  });

  it.each(played.flatMap((song) => [WRONG_KEYS, LEAVES_OUT, HARDLY_HEARD, ERRS_BY_MIDI].map((robot) => [song.file, robot.name, song, robot] as const)))("%s as a child which %s: reaches the top", (_, __, song, robot) => {
    const { problems, done } = play(robot, song, 600);
    expect(problems).toEqual([]);
    expect(done).toContain("eye");
  });

  it("gives up and comes back at the same place", () => {
    const { problems, done } = playLevel(GIVES_UP, 1, { song: TWINKLE, won: ["listen", "ear"], games: { eye: "climbing" }, minutes: 600 });
    expect(problems).toEqual([]);
    expect(done).toContain("eye");
  });

  it.each(NONSENSE.map((robot) => [robot.name, robot] as const))("is not won by %s", (_, robot) => {
    const { problems, done } = play(robot, TWINKLE, 4);
    expect(problems).toEqual([]);
    expect(done).not.toContain("eye");
  });
});
