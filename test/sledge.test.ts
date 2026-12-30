// "The sledge ride", without a browser: the slope, the bumps, the jump over the brook, the riders, the levels, and the robot.

import { describe, expect, it } from "vitest";
import { STANDS } from "../src/games/adventure.ts";
import { MOTHER, RISES, riseAt, roomOf, SEAT, slopeOf, startsOf, type Placed } from "../src/games/slope.ts";
import { sledgeIn } from "../src/games/sledge.ts";
import { type Lane, lanesOf, ROOM } from "../src/games/stretches.ts";
import { theRun } from "../src/games/therun.ts";
import { gamesIn } from "../src/level/games.ts";
import { offerOf } from "../src/level/offers.ts";
import type { LinePlace } from "../src/music/sheet.ts";
import type { Note } from "../src/music/song.ts";
import { loadSong } from "../src/music/songs.ts";
import { playLevel } from "./robot.ts";
import { BY_KEYS, BY_MIDI, FORGETS_A_HAND, GIVES_UP, HARDLY_HEARD, HESITATES, NONSENSE, PERFECT, SOMETIMES_UNHEARD, TOO_SLOW, WRONG_KEYS } from "./robots.ts";

const D = 14;
const SONG = await loadSong(4, 10);

/** Two staffs which are `gap` apart, and one staff. */
const both = (gap: number): LinePlace => ({ left: 20, right: 520, top: 100, bottom: 100 + (8 + gap) * D, clef: 80, second: 100 + (4 + gap) * D, end: 100 + (11 + gap) * D, lineDistance: D });
const one: LinePlace = { left: 20, right: 520, top: 100, bottom: 100 + 4 * D, clef: 80, end: 100 + (5.5 + ROOM) * D, lineDistance: D };
const LANES = [...[5, 6, 8.5, 11.5].map((gap) => lanesOf([both(gap)], 0, ROOM, true)[0]!), lanesOf([one], 0)[0]!] as readonly Lane[];
const placed = (...all: [x: number, start: number, ...hands: Note["hand"][]][]): Placed[] => all.map(([x, start, ...hands]) => ({ x, note: { start, notes: hands.map((hand): Note => ({ key: 60, hand, start: 0, length: 1, places: [] })) } }));
/** An upbeat, a half note, and four eighths. */
const NOTES = placed([120, 0, "right"], [180, 1, "right", "left"], [230, 2, "left"], [310, 3, "right", "left"], [350, 3.5, "right"], [390, 4, "right", "left"], [430, 4.5, "right"]);
const all = (lane: Lane) => Array.from({ length: lane.right - lane.left + 1 }, (_, i) => lane.left + i);

describe("the slope", () => {
  it("lets nobody touch the staff above, nor sink into the one below, with each gap, and also with a jump", () => {
    for (const lane of LANES) for (const bumps of [0.08, 0.26]) for (const hasBrook of [false, true]) {
      const { way, snow } = slopeOf(lane, NOTES, bumps, hasBrook);
      const tall = (lane.bottom - lane.top) / lane.unit;
      for (const x of all(lane)) {
        expect(snow(x)).toBeGreaterThanOrEqual(0);
        expect(way(x)).toBeGreaterThanOrEqual(snow(x) + SEAT - 1e-9);
        expect(STANDS + way(x) + MOTHER + RISES).toBeLessThanOrEqual(tall + 1e-9);
      }
    }
  });

  it("goes up to the first note, and down to the last one", () => {
    const [lane] = LANES;
    const { snow } = slopeOf(lane, NOTES, 0);
    expect(snow(lane.left)).toBeLessThan(0.2);
    expect(snow(120)).toBeCloseTo(roomOf(lane));
    expect(roomOf(lane)).toBeGreaterThan(0.7);
    expect(snow(430)).toBeCloseTo(0);
    for (let x = 121; x <= 430; x++) expect(snow(x)).toBeLessThanOrEqual(snow(x - 1) + 1e-9);
  });

  it("has its bumps between the beats, so that the sledge is down with each beat", () => {
    const [, lane] = LANES;
    const [flat, bumpy] = [0, 0.26].map((bumps) => slopeOf(lane, NOTES, bumps).snow);
    for (const { x, note } of NOTES) if (note.start % 1 === 0) expect(bumpy(x)).toBeCloseTo(flat(x));
    expect(bumpy(350)).toBeCloseTo(flat(350) + 0.26);
    // In a half note there are two beats, too.
    expect(bumpy(270)).toBeCloseTo(flat(270) + 0.26, 1);
  });

  it("has the brook at the widest gap, between the notes, and lands before the next one", () => {
    const [, lane] = LANES;
    const { brook, way, snow } = slopeOf(lane, NOTES, 0, true);
    expect(brook!.from).toBeGreaterThan(230);
    expect(brook!.to).toBeLessThan(310);
    expect(way(270)).toBeGreaterThan(snow(270) + SEAT + 0.2);
    for (const { x } of NOTES) expect(way(x)).toBeCloseTo(snow(x) + SEAT);
    expect(slopeOf(lane, NOTES.slice(3), 0, true).brook).toBeUndefined();
    expect(slopeOf(lane, [], 0, true).brook).toBeUndefined();
  });
});

describe("the riders", () => {
  it("rise each with its own hand: the mother with the left one, the mouse with the right one", () => {
    const notes = NOTES.map(({ note }) => note);
    expect(startsOf(notes, "left")).toEqual([1, 2, 3, 4]);
    expect(startsOf(notes, "right")).toEqual([0, 1, 3, 3.5, 4, 4.5]);
    const right = startsOf(notes, "right");
    expect(riseAt(right, -1)).toBe(0);
    expect(riseAt(right, 0.2)).toBeGreaterThan(0.9);
    expect(riseAt(right, 2.2)).toBe(0);
    for (const at of right) expect(riseAt(right, at)).toBeCloseTo(0);
    expect(riseAt([], 1)).toBe(0);
  });
});

describe("in the levels", () => {
  it("takes the place of the concert in level 4-10, and only there", async () => {
    expect(gamesIn("concert", SONG, "piano")).toEqual(["sledge"]);
    expect(gamesIn("concert", SONG, "claps")).toEqual([]);
    expect(gamesIn("concert", await loadSong(4, 9), "piano")).not.toContain("sledge");
    expect(offerOf("sledge").make(SONG).rules).toMatchObject({ kind: "concert", encore: true });
    expect(sledgeIn(SONG)).toMatchObject({ rules: "concert", room: theRun.room });
  });
});

/** In milliseconds. */
const LIMIT = 240_000;
describe("the robot", () => {
  const WON = ["listen", "ear", "eye", "beat", "phrases"] as const;

  it.each([PERFECT, BY_KEYS, BY_MIDI, WRONG_KEYS, HESITATES, TOO_SLOW, SOMETIMES_UNHEARD, HARDLY_HEARD, FORGETS_A_HAND, GIVES_UP].map((robot) => [robot.name, robot] as const))("as a child which %s: it comes to the barn, and no promise is broken", (_, robot) => {
    const report = playLevel(robot, 1, { song: SONG, won: WON, games: { concert: "sledge" }, minutes: 600, days: 400, sitsAtMost: 400 });
    expect(report.problems).toEqual([]);
    expect(report.done).toContain("concert");
    if (robot === BY_KEYS) expect(report.stars.beat).toBeUndefined();
    else expect(report.stars.beat).toBeDefined();
    if (robot === PERFECT) expect(report.sittings[0]).toMatchObject({ isDone: true, mistakes: 0, offers: 0, most: 1 });
  }, LIMIT);

  // Not offered there, but nothing in it may need just this song: upbeats, 3/4, 6/8, one staff, and many phrases.
  it.each([[1, 10], [2, 10], [3, 6], [4, 8], [5, 1], [5, 9]])("with the song of level %i-%i", async (world, level) => {
    const song = await loadSong(world, level);
    for (const robot of [PERFECT, WRONG_KEYS]) {
      const report = playLevel(robot, 1, { song, only: "concert", games: { concert: "sledge" }, won: WON, minutes: 600 });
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
