// "The rapids", and the lane between two staffs, without a browser: the course of the raft, the feathers, and the robot.

import { describe, expect, it } from "vitest";
import { STANDS } from "../src/games/adventure.ts";
import { rapidsIn } from "../src/games/rapids.ts";
import { bankOf, BELOW, courseOf, FEATHERS, feathersAfter, HEDGEHOG, TOP, turnsOn } from "../src/games/stream.ts";
import { driftAt, type Lane, lanesOf, ROOM, type Stop } from "../src/games/stretches.ts";
import { theRun } from "../src/games/therun.ts";
import { gamesIn } from "../src/level/games.ts";
import { offerOf } from "../src/level/offers.ts";
import { planLayout } from "../src/music/layout.ts";
import type { LinePlace } from "../src/music/sheet.ts";
import type { Note } from "../src/music/song.ts";
import { loadSong } from "../src/music/songs.ts";
import { playLevel } from "./robot.ts";
import { BY_KEYS, BY_MIDI, FORGETS_A_HAND, GIVES_UP, HARDLY_HEARD, HESITATES, NONSENSE, PERFECT, SOMETIMES_UNHEARD, TOO_SLOW, WRONG_KEYS } from "./robots.ts";

const D = 12;
const SONG = await loadSong(3, 10);

/** Two staffs which are `gap` apart. */
const both = (gap: number): LinePlace => ({ left: 20, right: 420, top: 100, bottom: 100 + (8 + gap) * D, clef: 80, second: 100 + (4 + gap) * D, end: 100 + (11 + gap) * D, lineDistance: D });
const one: LinePlace = { left: 20, right: 420, top: 100, bottom: 148, clef: 80, end: 100 + (5.5 + ROOM) * D, lineDistance: D };
const placed = (...all: [x: number, ...hands: Note["hand"][]][]) => all.map(([x, ...hands]) => ({ x, note: { notes: hands.map((hand): Note => ({ key: 60, hand, start: 0, length: 1, places: [] })) } }));

describe("the lane between two staffs", () => {
  it("is there also where the screen has no room below the notes, and touches neither staff", () => {
    for (const gap of [5, 6, 8.5, 11.5]) {
      const line = both(gap);
      expect(lanesOf([line], line.end)).toEqual([undefined]);
      const [lane] = lanesOf([line], line.end, ROOM, true);
      expect(lane!.isBetween).toBe(true);
      expect(lane!.top).toBeGreaterThan(line.top + 4 * D);
      expect(lane!.bottom).toBeLessThan(line.second!);
      expect(lane!.unit).toBeGreaterThan(D);
      expect((lane!.bottom - lane!.top) / lane!.unit).toBeGreaterThanOrEqual(ROOM);
    }
  });

  it("is below the notes of one staff, as in the other adventures", () => {
    expect(lanesOf([one], 0, ROOM, true)).toEqual(lanesOf([one], 0));
  });

  it("finds room in each song with two staffs on a phone, which gives nothing for it", async () => {
    for (const [world, level] of [[3, 1], [3, 5], [3, 10], [4, 1], [4, 10], [5, 1], [5, 10]] as const) {
      const song = await loadSong(world, level);
      const { gap } = planLayout(song, { phrases: song.phrases.map((_, i) => i), fingers: true, room: theRun.room, device: "phone", width: 830, height: 300 });
      expect(gap).toBeGreaterThanOrEqual(5);
    }
    expect(rapidsIn(SONG).room).toEqual(theRun.room);
  });
});

describe("the raft", () => {
  const [lane] = lanesOf([both(6)], 0, ROOM, true) as [Lane];
  const tall = (lane.bottom - lane.top) / lane.unit;

  it("drifts on the side of the hand which rests, and crosses the river between two turns", () => {
    const notes = placed([100, "right"], [140, "right"], [180, "left"], [220, "left"], [260, "right"]);
    expect(turnsOn(notes)).toEqual([{ bank: "upper", from: 100, to: 140 }, { bank: "lower", from: 180, to: 220 }, { bank: "upper", from: 260, to: 260 }]);
    const course = courseOf(lane, notes);
    const [low, high] = [course(100), course(200)];
    expect(high).toBeGreaterThan(low + 0.5);
    expect(course(140)).toBeCloseTo(low);
    expect(course(180)).toBeCloseTo(high);
    expect(course(160)).toBeCloseTo((low + high) / 2);
    expect(course(400)).toBeCloseTo(low);
  });

  it("keeps to the middle if both play, and passes below the clef", () => {
    const course = courseOf(lane, placed([100, "right", "left"], [140, "right", "left"]));
    expect(bankOf(placed([1, "left", "right"])[0].note)).toBe("both");
    const middle = course(140);
    expect(middle).toBeGreaterThan(courseOf(lane, placed([100, "right"]))(100));
    expect(middle).toBeLessThan(courseOf(lane, placed([100, "left"]))(100));
    expect(courseOf(lane, placed([100, "left"]))(lane.left + D)).toBeCloseTo(courseOf(lane, placed([100, "right"]))(100));
  });

  it("stays in the river with its paddle, its lantern and the feathers, with one staff nearly so", () => {
    expect(TOP).toBeGreaterThan(HEDGEHOG);
    for (const gap of [5, 6, 11.5]) {
      const [lane] = lanesOf([both(gap)], 0, ROOM, true) as [Lane];
      const tall = (lane.bottom - lane.top) / lane.unit;
      for (const hand of ["right", "left"] as const) {
        const deck = STANDS + courseOf(lane, placed([100, hand]))(100);
        expect(deck - BELOW).toBeGreaterThanOrEqual(-1e-9);
        expect(deck + TOP).toBeLessThanOrEqual(tall + 1e-9);
      }
    }
    const [below] = lanesOf([one], 0) as [Lane];
    expect(STANDS + courseOf(below, placed([100, "right"]))(100) + HEDGEHOG).toBeLessThanOrEqual(ROOM);
    expect(tall).toBeGreaterThan(ROOM);
  });

  it("is at each note when this is due, goes evenly, and never back: hurrying gains nothing", () => {
    const next: Lane = { ...lane, left: 500, right: 900 };
    const stops: Stop[] = [{ start: 0, x: 100, lane }, { start: 1, x: 150, lane }, { start: 1.5, x: 180, lane }, { start: 3, x: 560, lane: next }];
    const from = { x: 40, lane };
    for (const { start, x, lane } of stops) expect(driftAt(stops, start, from)).toMatchObject({ x, lane, high: 0 });
    expect(driftAt(stops, 0.5, from)!.x).toBeCloseTo(125);
    expect(driftAt(stops, -3, from)).toMatchObject({ x: 40 });
    expect(driftAt(stops, 9, from)).toMatchObject({ x: 560 });
    let last = -Infinity;
    for (let beat = -2; beat <= 3; beat += 0.05) {
      const { x } = driftAt(stops, beat, from)!;
      expect(x).toBeGreaterThanOrEqual(last);
      last = x;
    }
    const unseen = stops.map((stop) => (stop.lane === next ? { ...stop, lane: undefined } : stop));
    expect(driftAt(unseen, 2.9, from)).toMatchObject({ x: lane.right, lane });
    expect(driftAt(unseen, 3, from)).toBeUndefined();
    expect(driftAt([], 0, from)).toBeUndefined();
  });
});

describe("the feathers", () => {
  it("are one for each phrase, and never more than find room", () => {
    expect(SONG.phrases).toHaveLength(FEATHERS);
    expect([0, 1, 8].map((won) => feathersAfter(won, 8))).toEqual([0, 1, 8]);
    expect(feathersAfter(4, 4)).toBe(4);
    expect([0, 12, 24].map((won) => feathersAfter(won, 24))).toEqual([0, 4, 8]);
  });
});

describe("in the levels", () => {
  it("takes the place of the concert in level 3-10, and only there", async () => {
    expect(gamesIn("concert", SONG, "piano")).toEqual(["rapids"]);
    expect(gamesIn("concert", SONG, "claps")).toEqual([]);
    expect(gamesIn("concert", await loadSong(3, 9), "piano")).not.toContain("rapids");
    expect(offerOf("rapids").make(SONG).rules).toMatchObject({ kind: "concert", encore: true });
    expect(rapidsIn(SONG).rules).toBe("concert");
  });
});

/** In milliseconds. */
const LIMIT = 120_000;
describe("the robot", () => {
  const WON = ["listen", "ear", "eye", "beat", "phrases"] as const;

  it.each([PERFECT, BY_KEYS, BY_MIDI, WRONG_KEYS, HESITATES, TOO_SLOW, SOMETIMES_UNHEARD, HARDLY_HEARD, FORGETS_A_HAND, GIVES_UP].map((robot) => [robot.name, robot] as const))("as a child which %s: it comes to the farm, and no promise is broken", (_, robot) => {
    const report = playLevel(robot, 1, { song: SONG, won: WON, games: { concert: "rapids" }, minutes: 600, days: 400, sitsAtMost: 400 });
    expect(report.problems).toEqual([]);
    expect(report.done).toContain("concert");
    if (robot === BY_KEYS) expect(report.stars.beat).toBeUndefined();
    else expect(report.stars.beat).toBeDefined();
    if (robot === PERFECT) expect(report.sittings[0]).toMatchObject({ isDone: true, mistakes: 0, offers: 0, most: 1 });
  }, LIMIT);

  // Not offered there, but nothing in it may need just this song: upbeats, 3/4, 6/8, one staff, and both hands at once.
  it.each([[1, 10], [3, 6], [3, 8], [4, 8], [4, 10], [5, 9]])("with the song of level %i-%i", async (world, level) => {
    const song = await loadSong(world, level);
    for (const robot of [PERFECT, WRONG_KEYS]) {
      const report = playLevel(robot, 1, { song, only: "concert", games: { concert: "rapids" }, won: WON, minutes: 600 });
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
