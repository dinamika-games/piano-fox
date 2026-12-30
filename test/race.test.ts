// "The race against the hare" and what all big adventures share, without a browser: the scenes, the lane, the way of the guest, and the robot.

import { describe, expect, it } from "vitest";
import { THINGS } from "../src/game/things.ts";
import { HARE, HOPS, raceIn } from "../src/games/race.ts";
import { STANDS } from "../src/games/adventure.ts";
import { gapsBetween, guestAt, type Lane, lanesOf, ROOM, sceneOf, type Stop } from "../src/games/stretches.ts";
import { theRun } from "../src/games/therun.ts";
import { gamesIn } from "../src/level/games.ts";
import { offerOf } from "../src/level/offers.ts";
import type { LinePlace } from "../src/music/sheet.ts";
import { loadSong } from "../src/music/songs.ts";
import { playLevel } from "./robot.ts";
import { BY_KEYS, BY_MIDI, FORGETS_A_HAND, GIVES_UP, HARDLY_HEARD, HESITATES, NONSENSE, PERFECT, SOMETIMES_UNHEARD, TOO_SLOW, WRONG_KEYS } from "./robots.ts";

const D = 12;
const SONG = await loadSong(1, 10);

describe("the scenes", () => {
  it("follow each other in even steps, from the first phrase on", () => {
    expect([0, 1, 2, 3].map((phrase) => sceneOf(phrase, 4, 4))).toEqual([0, 1, 2, 3]);
    expect([0, 1, 2, 3, 4, 5].map((phrase) => sceneOf(phrase, 6, 4))).toEqual([0, 0, 1, 2, 2, 3]);
    for (const phrases of [1, 2, 3, 5, 8, 24]) {
      const all = Array.from({ length: phrases }, (_, phrase) => sceneOf(phrase, phrases, 4));
      expect(all[0]).toBe(0);
      expect(all).toEqual([...all].sort());
      expect(Math.max(...all)).toBeLessThan(4);
    }
  });
});

/** `top`: the upper line. The place of a line ends with the room below its notes. */
const line = (top: number, below: number, more: Partial<LinePlace> = {}): LinePlace => ({ left: 20, right: 800, top, bottom: top + 4 * D, clef: top - 1.7 * D, end: top + (5.5 + below) * D, lineDistance: D, ...more });

describe("the lane", () => {
  it("is the room below the notes of one staff, and never higher up", () => {
    expect(ROOM).toBe(theRun.room!.below);
    const [lane] = lanesOf([line(100, ROOM)], 0);
    expect(lane).toMatchObject({ left: 20, right: 800, top: 100 + 5.5 * D });
    expect(lane!.bottom - lane!.top).toBeCloseTo(ROOM * D);
    expect(lane!.unit).toBeCloseTo(D);
  });

  it("gets higher where the screen has room, but reaches neither the ground nor the next line, and all are equal", () => {
    const [first, second] = lanesOf([line(100, ROOM), line(100 + 14.5 * D, ROOM)], 100 + 24 * D);
    expect(first!.bottom).toBeLessThanOrEqual(100 + 9.5 * D + 1e-6);
    expect(second!.bottom).toBeLessThanOrEqual(100 + 24 * D);
    expect(first!.bottom - first!.top).toBeCloseTo(second!.bottom - second!.top);
    expect(first!.unit).toBeGreaterThan(D);
  });

  it("is only there with two staffs if nothing has to give way", () => {
    const both = (top: number) => line(top, 0, { second: top + 9 * D, bottom: top + 13 * D, end: top + 15 * D });
    expect(lanesOf([both(50)], 50 + 16 * D)).toEqual([undefined]);
    const [lane] = lanesOf([both(50)], 50 + 17.2 * D);
    expect(lane!.top).toBe(50 + 15 * D);
    expect(lane!.bottom).toBeCloseTo(50 + 17.2 * D);
    // The fox on the next line needs its place.
    expect(lanesOf([both(50), both(50 + 21 * D)], 1000)[0]).toBeUndefined();
  });
});

describe("the hare", () => {
  const lane: Lane = { left: 20, right: 800, top: 200, bottom: 230, unit: 13, d: 12 };
  const below: Lane = { ...lane, top: 400, bottom: 430 };
  const stops: Stop[] = [{ start: 0, x: 100, lane }, { start: 1, x: 150, lane }, { start: 1.5, x: 180, lane }, { start: 2, x: 210, lane }, { start: 4, x: 120, lane: below }];
  const from = { x: 40, lane };

  it("is at each note exactly when this is due, whatever the length", () => {
    for (const { start, x, lane } of stops) {
      expect(guestAt(stops, start, from)).toMatchObject({ x, lane, high: 0 });
      const before = guestAt(stops, start - 0.02, from)!;
      expect(Math.abs(before.x - x)).toBeLessThan(15);
      expect(before.lane).toBe(lane);
    }
    expect(guestAt(stops, 9, from)).toMatchObject({ x: 120, high: 0 });
  });

  it("only goes forward, and in the count-in stays where it is", () => {
    let last = -Infinity;
    for (let beat = -4; beat < 2; beat += 0.05) {
      const { x } = guestAt(stops, beat, from)!;
      if (beat < -0.56) expect(x).toBe(40);
      expect(x).toBeGreaterThanOrEqual(last);
      last = x;
    }
  });

  it("leaves a line on the right, and comes in on the left of the next one, or waits until it is there", () => {
    expect(guestAt(stops, 3.7, from)).toMatchObject({ lane });
    expect(guestAt(stops, 3.8, from)!.lane).toBe(below);
    const unseen = stops.map((stop) => (stop.lane === below ? { ...stop, lane: undefined } : stop));
    expect(guestAt(unseen, 3.95, from)).toMatchObject({ x: 800, lane });
    expect(guestAt(unseen, 4, from)).toBeUndefined();
  });

  it("stays below the notes also in its highest hop", () => {
    for (const hop of HOPS) expect(HARE * (1 + hop) + STANDS).toBeLessThanOrEqual(ROOM + 1e-6);
    expect(THINGS.hare.anchor[1]).toBeLessThanOrEqual(THINGS.hare.size[1]);
  });

  it("finds hurdles only where they are beside the signs", () => {
    expect(gapsBetween([{ x: 0 }, { x: 50 }, { x: 70 }, { x: 130 }], 20, 15)).toEqual([25, 100]);
  });
});

describe("in the levels", () => {
  it("takes the place of the concert in level 1-10, with its rules, so that it brings its stars", () => {
    expect(gamesIn("concert", SONG, "piano")).toEqual(["race"]);
    expect(gamesIn("concert", SONG, "claps")).toEqual([]);
    expect(offerOf("race").make(SONG).rules).toMatchObject({ kind: "concert", encore: true });
    expect(raceIn(SONG).rules).toBe("concert");
  });
});

/** In milliseconds. */
const LIMIT = 120_000;
describe("the robot", () => {
  const WON = ["listen", "ear", "eye", "beat", "phrases"] as const;

  it.each([PERFECT, BY_KEYS, BY_MIDI, WRONG_KEYS, HESITATES, TOO_SLOW, SOMETIMES_UNHEARD, HARDLY_HEARD, GIVES_UP].map((robot) => [robot.name, robot] as const))("as a child which %s: it wins the race, and no promise is broken", (_, robot) => {
    for (const seed of [1, 2]) {
      const report = playLevel(robot, seed, { song: SONG, won: WON, games: { concert: "race" }, minutes: 600, days: 400, sitsAtMost: 400 });
      expect(report.problems).toEqual([]);
      expect(report.done).toContain("concert");
      if (robot === BY_KEYS) expect(report.stars.beat).toBeUndefined();
      else expect(report.stars.beat).toBeDefined();
      if (robot === PERFECT) expect(report.sittings[0]).toMatchObject({ isDone: true, mistakes: 0, offers: 0, most: 1 });
    }
  }, LIMIT);

  // Not offered there, but the adventures of the other worlds stand on the same rules.
  it.each([[2, 10], [3, 10], [4, 10], [5, 10]] as const)("with the song of level %i-%i", async (world, level) => {
    const song = await loadSong(world, level);
    for (const robot of [PERFECT, WRONG_KEYS, FORGETS_A_HAND]) {
      const report = playLevel(robot, 1, { song, only: "concert", games: { concert: "race" }, won: WON, minutes: 600 });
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
