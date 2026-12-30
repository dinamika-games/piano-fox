// "The concert under the northern lights", without a browser: the lights, the wing, the guests, the levels, and the robot.

import { describe, expect, it } from "vitest";
import { STANDS } from "../src/games/adventure.ts";
import { flightOf, foldOf, heightsIn, raysOf, skyOf, swayAt, whoComes, wingAt } from "../src/games/lights.ts";
import { GOOSE, northernLightsIn, TRIPS } from "../src/games/northernlights.ts";
import { ROOM } from "../src/games/stretches.ts";
import { theRun } from "../src/games/therun.ts";
import { passageOf } from "../src/judge/passage.ts";
import { gamesIn } from "../src/level/games.ts";
import { offerOf } from "../src/level/offers.ts";
import type { Note } from "../src/music/song.ts";
import { loadSong } from "../src/music/songs.ts";
import { playLevel } from "./robot.ts";
import { BY_KEYS, BY_MIDI, FORGETS_A_HAND, GIVES_UP, HESITATES, NONSENSE, PERFECT, SOMETIMES_UNHEARD, TOO_SLOW, WRONG_KEYS } from "./robots.ts";

const SONG = await loadSong(5, 10);

describe("the lights", () => {
  const note = (hand: Note["hand"], key: number, start: number, length = 1): Note => ({ key, hand, start, length, places: [] });
  const phraseOf = (...notes: Note[]) => ({ phrases: [{ ...SONG.phrases[0], notes, length: 4 }] });

  it("are as high as the tune, also where only the left hand strikes", () => {
    const [low, high, bass, alone, middle] = [note("right", 60, 0), note("right", 72, 1, 1.5), note("left", 40, 2), note("left", 48, 2.5), note("right", 60, 3)];
    const heights = heightsIn(phraseOf(low, high, bass, alone, middle));
    // The high tone still sounds with the bass; in the rest of the right hand, the left one is the lowest.
    expect([low, high, bass, alone, middle].map((one) => heights.get(one))).toEqual([0.5, 1, 1, 0, 0.5]);
  });

  it("are in the middle if there is only one tone, and are there for each strike of each song", async () => {
    const one = note("right", 60, 0);
    expect(heightsIn(phraseOf(one)).get(one)).toBe(0.5);
    for (const [world, level] of [[1, 1], [3, 8], [4, 10], [5, 9], [5, 10]] as const) {
      const song = await loadSong(world, level);
      const heights = heightsIn(song);
      for (const { notes } of passageOf(song, song.phrases).notes) {
        expect(heights.get(notes[0])).toBeGreaterThanOrEqual(0);
        expect(heights.get(notes[0])).toBeLessThanOrEqual(1);
      }
    }
  });

  it("have folds from note to note, whose rays stay within them", () => {
    const [from, to] = [{ x: 10, y: 20 }, { x: 40, y: 50 }];
    expect(foldOf(from, to, 100, 5)).toBe("M10.0 100.0L10.0 20.0C25.0 20.0 25.0 50.0 40.0 50.0L40.0 100.0Q25.0 105.0 10.0 100.0Z");
    const tops = [...raysOf(from, to, 100, 10).matchAll(/V([\d.]+)/g)].map(([, y]) => Number(y));
    expect(tops).toHaveLength(3);
    for (const top of tops) {
      expect(top).toBeGreaterThan(20);
      expect(top).toBeLessThan(100);
    }
  });

  it("are all in the sky at the end: one curtain for each phrase, from the left to the right", () => {
    const box = { left: -12, top: 48, width: 854, height: 150 };
    const sky = skyOf(SONG, box);
    expect(sky).toHaveLength(SONG.phrases.length);
    for (const { points, base } of sky) {
      expect(base).toBeLessThanOrEqual(box.top + box.height);
      for (const [i, { x, y }] of points.entries()) {
        expect(y).toBeGreaterThan(box.top);
        expect(y).toBeLessThan(base);
        if (i > 0) expect(x).toBeGreaterThan(points[i - 1].x);
      }
    }
    // They leave no gap.
    for (const [i, { points }] of sky.entries()) if (i > 0) expect(points[0].x).toBeLessThan(sky[i - 1].points.at(-1)!.x);
  });
});

describe("the goose", () => {
  it("has her wing down with each beat, also in the count-in, and up between them, without a jerk", () => {
    for (const beat of [-3, -1, 0, 1, 7]) expect(wingAt(beat)).toBeCloseTo(0);
    expect(wingAt(-0.4)).toBeCloseTo(1);
    expect(wingAt(2.6)).toBeCloseTo(1);
    for (let beat = -2; beat < 2; beat += 0.01) expect(Math.abs(wingAt(beat + 0.01) - wingAt(beat))).toBeLessThan(0.05);
  });

  it("flies up where the left hand plays alone for a while, and goes on the snow else", () => {
    const placed = (...all: [x: number, ...hands: Note["hand"][]][]) => all.map(([x, ...hands]) => ({ x, note: { notes: hands.map((hand): Note => ({ key: 60, hand, start: 0, length: 1, places: [] })) } }));
    const high = flightOf(placed([100, "right"], [200, "left"], [220, "left"], [240, "left"], [400, "right", "left"], [500, "left"], [600, "right"]), 3, 20);
    expect([200, 220, 240].map(high)).toEqual([3, 3, 3]);
    // A single stroke of the left hand is not worth it.
    expect([100, 400, 500, 600].map(high)).toEqual([0, 0, 0, 0]);
    expect(high(184)).toBeCloseTo(1.5);
    expect(flightOf([], 3, 20)(50)).toBe(0);
  });

  it("stays below the notes of one staff, and the lights take no room from the notes", () => {
    expect(STANDS + GOOSE * (1 + TRIPS)).toBeLessThan(ROOM);
    expect(northernLightsIn(SONG).room).toEqual(theRun.room);
  });
});

describe("the guests", () => {
  it("come one with each phrase, the bear with the last one", () => {
    expect(SONG.phrases).toHaveLength(5);
    expect([0, 1, 2, 3, 4].map((phrase) => whoComes(phrase, 5, 5))).toEqual([0, 1, 2, 3, 4]);
    for (const phrases of [1, 3, 4, 8, 24]) {
      const all = Array.from({ length: phrases }, (_, phrase) => whoComes(phrase, phrases, 5)).filter((one) => one !== undefined);
      expect(all.at(-1)).toBe(4);
      expect(new Set(all).size).toBe(all.length);
    }
    expect(Array.from({ length: 8 }, (_, phrase) => whoComes(phrase, 8, 5))).toContain(undefined);
  });

  it("hop after each beat, and not before the music", () => {
    expect([-0.7, 0, 1, 1.8].map(swayAt)).toEqual([0, 0, 0, 0]);
    expect(swayAt(1.3)).toBeCloseTo(1);
  });
});

describe("in the levels", () => {
  it("takes the place of the concert in level 5-10, and only there", async () => {
    expect(gamesIn("concert", SONG, "piano")).toEqual(["northernlights"]);
    expect(gamesIn("concert", SONG, "claps")).toEqual([]);
    expect(gamesIn("concert", await loadSong(5, 9), "piano")).not.toContain("northernlights");
    expect(offerOf("northernlights").make(SONG).rules).toMatchObject({ kind: "concert", encore: true });
    expect(northernLightsIn(SONG).rules).toBe("concert");
  });
});

/** In milliseconds. */
const LIMIT = 240_000;
describe("the robot", () => {
  const WON = ["listen", "ear", "eye", "beat", "phrases"] as const;

  // Whoever is often not heard is left out, as in all of world 5: with 1 tone in 10 not heard, these phrases take hours (docs/LEVEL.md, "The robot").
  it.each([PERFECT, BY_KEYS, BY_MIDI, WRONG_KEYS, HESITATES, TOO_SLOW, SOMETIMES_UNHEARD, FORGETS_A_HAND, GIVES_UP].map((robot) => [robot.name, robot] as const))("as a child which %s: it comes to the end, and no promise is broken", (_, robot) => {
    const report = playLevel(robot, 1, { song: SONG, won: WON, games: { concert: "northernlights" }, minutes: 600, days: 400, sitsAtMost: 400 });
    expect(report.problems).toEqual([]);
    expect(report.done).toContain("concert");
    if (robot === BY_KEYS) expect(report.stars.beat).toBeUndefined();
    else expect(report.stars.beat).toBeDefined();
    if (robot === PERFECT) {
      expect(report.sittings[0]).toMatchObject({ isDone: true, mistakes: 0, offers: 0, most: 1 });
      expect(report.stars.heart).toBeDefined();
    }
  }, LIMIT);

  // Not offered there, but nothing in it may need just this song: one staff, upbeats, 3/4 and 6/8.
  it.each([[1, 10], [3, 6], [4, 8], [5, 1], [5, 9]])("with the song of level %i-%i", async (world, level) => {
    const song = await loadSong(world, level);
    for (const robot of [PERFECT, WRONG_KEYS]) {
      const report = playLevel(robot, 1, { song, only: "concert", games: { concert: "northernlights" }, won: WON, minutes: 600 });
      expect(report.problems).toEqual([]);
      expect(report.done).toContain("concert");
    }
  }, LIMIT);

  it.each(NONSENSE.map((robot) => [robot.name, robot] as const))("nobody wins who %s", (_, robot) => {
    const report = playLevel(robot, 1, { song: SONG, only: "concert", won: WON, minutes: 6 });
    expect(report.problems).toEqual([]);
    expect(report.done).not.toContain("concert");
  }, LIMIT);
});
