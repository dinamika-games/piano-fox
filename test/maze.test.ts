// "The badger's maze", without a browser: the paths, the forks, the loud stroke, the levels, and the robot. What all adventures share: `race.test.ts`.

import { describe, expect, it } from "vitest";
import { STANDS } from "../src/games/adventure.ts";
import { BADGER, MAZE_ROOM, mazeIn, SHUFFLE } from "../src/games/maze.ts";
import { floorsIn, floorsOf, FLOORS, forksOf, highAt, strokeIn, wayOf } from "../src/games/sett.ts";
import { lanesOf } from "../src/games/stretches.ts";
import { gamesIn } from "../src/level/games.ts";
import { offerOf } from "../src/level/offers.ts";
import { loadSong } from "../src/music/songs.ts";
import { playLevel } from "./robot.ts";
import { BY_KEYS, BY_MIDI, FORGETS_A_HAND, GIVES_UP, HARDLY_HEARD, HESITATES, NONSENSE, PERFECT, SOMETIMES_UNHEARD, TOO_SLOW, WRONG_KEYS } from "./robots.ts";

const SONG = await loadSong(2, 10);
const ENDS_OF_WORLDS = [[1, 10], [2, 10], [3, 10], [4, 10], [5, 10]] as const;

describe("the paths", () => {
  it("go up with the tune and down with it, and stay for the same tone", () => {
    expect(floorsOf([48, 48, 52, 55, 52])).toEqual([0, 0, 1, 2, 1]);
    expect(floorsOf([60, 60, 60])).toEqual([1, 1, 1]);
    expect(floorsOf([60])).toHaveLength(1);
  });

  it.each(ENDS_OF_WORLDS)("never lead the other way than the tune in the song of level %i-%i, and seldom stay level", async (world, level) => {
    const song = await loadSong(world, level);
    const floors = floorsIn(song);
    let [moves, levels] = [0, 0];
    for (const { notes } of song.phrases) {
      const tune = [...new Set(notes.map(({ start }) => start))].map((at) => notes.filter(({ start }) => start === at).reduce((one, other) => (other.key > one.key ? other : one)));
      tune.slice(1).forEach((note, i) => {
        const [tone, floor] = [Math.sign(note.key - tune[i].key), Math.sign(floors.get(note)! - floors.get(tune[i])!)];
        if (tone === 0) expect(floor).toBe(0);
        else expect([0, tone]).toContain(floor);
        if (tone !== 0) moves += 1;
        if (tone !== 0 && floor === 0) levels += 1;
      });
    }
    expect(levels / moves).toBeLessThan(0.5);
  });

  it("have a dead end at each fork with room, which is another way than the right one", () => {
    const notes = [{ x: 100 }, { x: 170 }, { x: 240 }, { x: 260 }];
    const forks = forksOf(notes, [0, 1, 1, 0], 400, 14);
    forks.forEach(({ x, on, astray }, i) => {
      expect(on[0]).toEqual({ x, high: FLOORS[[0, 1, 1, 0][i]] });
      expect(on.at(-1)!.x).toBe(notes[i + 1]?.x ?? 400);
      if (i === 2) return expect(astray).toBeUndefined();
      const end = astray!.at(-1)!;
      expect(end.x).toBeLessThan(notes[i + 1]?.x ?? 400);
      expect(Math.abs(highAt(on, end.x) - end.high)).toBeGreaterThan(0.5);
    });
    const way = wayOf(forks);
    for (const [i, { x }] of notes.entries()) expect(highAt(way, x)).toBe(FLOORS[[0, 1, 1, 0][i]]);
    expect(highAt(way, 0)).toBe(FLOORS[0]);
    expect(highAt(way, 999)).toBe(FLOORS[0]);
  });

  it("leave the badger below the notes, also on the highest one", () => {
    expect(STANDS + Math.max(...FLOORS) + BADGER * (1 + SHUFFLE)).toBeLessThanOrEqual(MAZE_ROOM);
    expect(mazeIn(SONG).room).toEqual({ above: 0, below: MAZE_ROOM });
    const D = 12;
    const [lane] = lanesOf([{ left: 20, right: 800, top: 100, bottom: 148, clef: 80, end: 100 + (5.5 + MAZE_ROOM) * D, lineDistance: D }], 0, MAZE_ROOM);
    expect(lane!.top).toBeCloseTo(100 + 5.5 * D);
    expect(lane!.unit).toBeCloseTo(D);
  });
});

describe("the surprise", () => {
  it("is the loud chord at the end of the fourth phrase, the lowest tone, so that there is room to jump", () => {
    const { note, phrase } = strokeIn(SONG);
    expect(phrase).toBe(3);
    expect(note).toBe(SONG.phrases[3].notes.at(-1));
    expect(note.key).toBe(43);
    expect(floorsIn(SONG).get(note)).toBe(0);
  });

  it("comes with the last phrase if a song has none", async () => {
    const song = await loadSong(1, 10);
    expect(strokeIn(song)).toEqual({ note: song.phrases.at(-1)!.notes[0], phrase: song.phrases.length - 1 });
  });
});

describe("in the levels", () => {
  it("takes the place of the concert in level 2-10, and only there", async () => {
    expect(gamesIn("concert", SONG, "piano")).toEqual(["maze"]);
    expect(gamesIn("concert", SONG, "claps")).toEqual([]);
    expect(gamesIn("concert", await loadSong(2, 9), "piano")).not.toContain("maze");
    expect(offerOf("maze").make(SONG).rules).toMatchObject({ kind: "concert", encore: true });
    expect(mazeIn(SONG).rules).toBe("concert");
  });
});

/** In milliseconds. */
const LIMIT = 120_000;
describe("the robot", () => {
  const WON = ["listen", "ear", "eye", "beat", "phrases"] as const;

  it.each([PERFECT, BY_KEYS, BY_MIDI, WRONG_KEYS, HESITATES, TOO_SLOW, SOMETIMES_UNHEARD, HARDLY_HEARD, GIVES_UP].map((robot) => [robot.name, robot] as const))("as a child which %s: it comes out of the maze, and no promise is broken", (_, robot) => {
    for (const seed of [1, 2]) {
      const report = playLevel(robot, seed, { song: SONG, won: WON, games: { concert: "maze" }, minutes: 600, days: 400, sitsAtMost: 400 });
      expect(report.problems).toEqual([]);
      expect(report.done).toContain("concert");
      if (robot === BY_KEYS) expect(report.stars.beat).toBeUndefined();
      else expect(report.stars.beat).toBeDefined();
      if (robot === PERFECT) expect(report.sittings[0]).toMatchObject({ isDone: true, mistakes: 0, offers: 0, most: 1 });
    }
  }, LIMIT);

  // Not offered there, but nothing in it may need just this song.
  it.each(ENDS_OF_WORLDS)("with the song of level %i-%i", async (world, level) => {
    const song = await loadSong(world, level);
    for (const robot of [PERFECT, WRONG_KEYS, FORGETS_A_HAND]) {
      const report = playLevel(robot, 1, { song, only: "concert", games: { concert: "maze" }, won: WON, minutes: 600 });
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
