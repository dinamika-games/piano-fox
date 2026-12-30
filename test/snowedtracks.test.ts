// "Snowed tracks": which pieces of a song come, what lies under the snow and when it melts, and that whoever plays comes to the end.
// The robot plays all songs with ROBOT_ALL=1, as in `robotsongs.test.ts`.

import { describe, expect, it } from "vitest";
import { LEAST_TAPPED } from "../src/game/helpplan.ts";
import { rulesOf } from "../src/game/rules.ts";
import { planStage } from "../src/game/stageplan.ts";
import { driftOver } from "../src/games/drifts.ts";
import { randomNumbers } from "../src/games/seed.ts";
import { SNOW_SAYS } from "../src/games/snowedtracks.ts";
import { hasTracks, piecesOf, tracksOf } from "../src/games/tracks.ts";
import { isUnder, MELTS_AFTER, SnowedPieces } from "../src/judge/snow.ts";
import type { NoteVerdict } from "../src/judge/try.ts";
import { gamesIn } from "../src/level/games.ts";
import { LEVELS, loadSong } from "../src/music/songs.ts";
import { playLevel, type Robot } from "./robot.ts";
import { BY_KEYS, BY_MIDI, ERRS_BY_MIDI, FORGETS_A_HAND, GIVES_UP, HARDLY_HEARD, HESITATES, NONSENSE, PERFECT, WRONG_KEYS } from "./robots.ts";

const all = await Promise.all(LEVELS.map(({ world, level }) => loadSong(world, level)));
const songs = all.filter(({ written: { world, level } }) => 10 * world + level >= 42);
const WENCESLAS = songs[0];
const SPRING = songs.find(({ written: { world } }) => world === 5)!;
const each = songs.map((song) => [song.file, song] as const);

/** Plays the present piece. `takes`: seconds before a note; `result`: what comes before the right key. */
function play(pieces: SnowedPieces, takes: (index: number) => number = () => 1, first: (index: number) => NoteVerdict["result"] | undefined = () => undefined) {
  const { step } = pieces;
  if (step.do !== "ask") throw new Error(step.do);
  let seconds = 100;
  let isClean = true;
  for (const note of step.passage.notes) {
    seconds += takes(note.index);
    const result = first(note.index);
    if (result !== undefined) pieces.hear({ what: "verdict", verdict: { result, note, played: [], seconds: seconds - 0.1 } });
    if (result === "wrong") isClean = false;
    pieces.hear({ what: "verdict", verdict: { result: "right", note, played: [], seconds } });
  }
  return pieces.hear({ what: "end", ending: { open: [], won: isClean } as never });
}
const piecesFor = (song: (typeof songs)[number], state?: unknown) => new SnowedPieces({ ...tracksOf(song), random: randomNumbers(4) }, state);
/** So long the snow does not wait. */
const SLOW = MELTS_AFTER + 3;

describe("the pieces", () => {
  it.each(each)("%s: whole bars as they are in the song, short enough, and worth looking ahead", (_, song) => {
    const inSong = (hands: string) =>
      song.phrases.map(({ notes }) => {
        const own = notes.filter(({ hand }) => hands === "both" || hand === hands);
        const starts = [...new Set(own.map(({ start }) => start))].sort((a, b) => a - b);
        return starts.map((start) => own.filter((note) => note.start === start).map(({ key }) => key).sort((a, b) => a - b).join("+")).join(" ");
      });
    for (const { hands, song: piece, passage } of piecesOf(song)) {
      expect(piece.phrases).toHaveLength(1);
      expect(passage.notes.length).toBeGreaterThanOrEqual(5);
      expect(passage.notes.length).toBeLessThanOrEqual(10);
      const keys = passage.notes.map((note) => [...(note.keys as readonly number[])].sort((a, b) => a - b).join("+"));
      expect(new Set(keys).size).toBeGreaterThanOrEqual(3);
      expect(inSong(hands).some((one) => ` ${one} `.includes(` ${keys.join(" ")} `)), `${hands}: ${keys.join(" ")}`).toBe(true);
      expect(piece.written.hands).toHaveLength(hands === "both" ? 2 : 1);
      expect(piece.phrases[0].notes.every(({ finger, start }) => finger === undefined && start >= 0)).toBe(true);
      // The smallest phone, below the bars of the browser: nothing lies behind the keys to tap.
      expect(planStage(810, 330, { song: piece, phrases: [0], phrase: 0, whole: false, fingers: false, least: LEAST_TAPPED }).music.height).toBeLessThanOrEqual(330 - 48 - LEAST_TAPPED);
    }
  });

  it.each(each)("%s: each game has others, and none twice", (_, song) => {
    const options = tracksOf(song);
    const drawn = Array.from({ length: 20 }, (_, seed) => options.draw(randomNumbers(seed)));
    for (const names of drawn) {
      expect(names).toHaveLength(options.snow.length);
      expect(new Set(names).size).toBe(Math.min(names.length, piecesOf(song).length));
      expect(names.every((name) => options.pieceOf(name) !== undefined)).toBe(true);
    }
    expect(new Set(drawn.map(String)).size).toBeGreaterThan(5);
  });
});

describe("the snow", () => {
  const under = (snow: 0 | 1 | 2 | 3, asked: number) => Array.from({ length: 6 }, (_, i) => i).filter((i) => isUnder(i, asked, snow));

  it("never lies on the first note, and at most on two", () => {
    for (const snow of [0, 1, 2, 3] as const) expect(under(snow, 0)).toEqual([]);
    expect([1, 2, 3].map((asked) => under(0, asked))).toEqual([[], [], []]);
    expect([1, 2, 3].map((asked) => under(1, asked))).toEqual([[1], [], [3]]);
    expect([1, 2, 3].map((asked) => under(2, asked))).toEqual([[1], [2], [3]]);
    expect([1, 2, 3].map((asked) => under(3, asked))).toEqual([[1, 2], [2, 3], [3, 4]]);
  });

  it("grows within the game, and from world 4 to world 5", () => {
    const [four, five] = [WENCESLAS, SPRING].map((song) => tracksOf(song).snow);
    expect(four[0]).toBe(0);
    expect(four.slice(1).every((snow, i) => snow >= four[i])).toBe(true);
    five.forEach((snow, i) => expect(snow).toBeGreaterThanOrEqual(four[i]));
    expect(Math.max(...five)).toBeGreaterThan(Math.max(...four));
  });

  it("is won by whoever plays all", () => {
    const pieces = piecesFor(SPRING);
    for (let i = 0; i < 4; i++) expect(play(pieces)).toBe("won");
    expect(play(pieces)).toBe("all won");
    expect(pieces.step.do).toBe("done");
  });

  it("may melt once in a piece, but whoever waits for it each time gets it again with less snow", () => {
    const pieces = piecesFor(SPRING);
    play(pieces);
    // The second piece has snow on each note.
    expect(pieces.snow).toBe(2);
    expect(play(pieces, (index) => (index === 2 ? SLOW : 1))).toBe("won");
    expect(pieces.progress.won).toBe(2);
    expect(play(pieces, () => SLOW)).toBe("helped");
    expect(pieces.progress.won).toBe(2);
  });

  it("does not hurry anybody where nothing lies under it, or where we did not hear well", () => {
    const four = piecesFor(WENCESLAS);
    expect(play(four, () => 60)).toBe("won");
    const five = piecesFor(SPRING);
    play(five);
    expect(play(five, () => SLOW, () => "not sure")).toBe("won");
  });

  it("falls less after each mistake, so whoever never looks ahead comes to the end, too", () => {
    const pieces = piecesFor(SPRING);
    let tries = 0;
    while (pieces.step.do !== "done") {
      if (pieces.step.do === "offer") pieces.goOn();
      else play(pieces, () => SLOW);
      expect(++tries).toBeLessThan(25);
    }
    expect(tries).toBeGreaterThan(8);
  });

  it("forgets nothing on the way, and begins anew if what was kept is damaged", () => {
    const pieces = piecesFor(SPRING);
    play(pieces);
    play(pieces, () => 1, (index) => (index === 1 ? "wrong" : undefined));
    const kept = JSON.parse(JSON.stringify(pieces.state));
    const again = piecesFor(SPRING, kept);
    expect(again.state).toEqual(pieces.state);
    expect([again.snow, again.progress, again.song]).toEqual([pieces.snow, pieces.progress, pieces.song]);
    for (const state of [5, null, { ...kept, pieces: ["right 90 0 1"] }, { ...kept, pieces: 3 }, { ...kept, rounds: "x" }, { rounds: kept.rounds }]) {
      const { next } = rulesOf({ kind: "reading", snowed: tracksOf(SPRING) }, state);
      expect(next.do).toBe("find");
      expect(next.do === "find" && next.progress).toEqual({ won: 0, of: 5 });
    }
  });

  it("covers its note, and none which is still to be read", () => {
    const d = 10;
    for (const apart of [15, 20, 30, 60]) {
      const { left, right } = driftOver(100, d, { x: 100 - apart, isUnder: false }, { x: 100 + apart, isUnder: false });
      expect(left).toBeLessThanOrEqual(100 - 0.7 * d);
      expect(right).toBeGreaterThanOrEqual(100 + 0.8 * d);
      if (apart > 15) expect(right).toBeLessThan(100 + apart - 0.7 * d);
    }
    // Side by side, no gap is left.
    expect(driftOver(100, d, undefined, { x: 130, isUnder: true }).right).toBe(driftOver(130, d, { x: 100, isUnder: true }).left);
  });
});

describe("the robot in the snow", () => {
  const isAll = process.env.ROBOT_ALL !== undefined;
  const SOME = ["4-02", "4-05", "4-08", "5-02", "5-05", "5-10"];
  const played = each.filter(([file]) => isAll || SOME.some((name) => file.includes(`/${name}`)));
  const play = (robot: Robot, song: (typeof songs)[number], minutes = 60) => playLevel(robot, 1, { song, only: "eye", won: ["listen", "ear"], games: { eye: "snowedtracks" }, minutes });

  it("is there from its first level on, and says at most four things", () => {
    expect(gamesIn("eye", WENCESLAS, "piano")[0]).toBe("snowedtracks");
    for (const song of all.filter((one) => !songs.includes(one))) expect(gamesIn("eye", song, "piano"), song.file).not.toContain("snowedtracks");
    // Any song from there on can serve.
    for (const song of songs) expect(hasTracks(song), song.file).toBe(true);
    expect(Object.keys(SNOW_SAYS).length).toBeLessThanOrEqual(4);
  });

  it.each(played)("%s: comes to the end without a mistake, on each kind of keys", (_, song) => {
    for (const robot of [PERFECT, BY_KEYS, BY_MIDI]) {
      const { problems, done, sittings, help } = play(robot, song);
      expect(problems, robot.name).toEqual([]);
      expect(done, robot.name).toContain("eye");
      expect(sittings.reduce((sum, { mistakes }) => sum + mistakes, 0), robot.name).toBe(0);
      expect(help.keys, robot.name).toBe(0);
    }
  });

  it.each(played)("%s: comes to the end with mistakes, slowly, with a hand forgotten, and with unheard tones", (_, song) => {
    for (const robot of [HESITATES, WRONG_KEYS, ERRS_BY_MIDI, FORGETS_A_HAND, HARDLY_HEARD]) {
      const { problems, done } = play(robot, song, 180);
      expect(problems, robot.name).toEqual([]);
      expect(done, robot.name).toContain("eye");
    }
  });

  it("gives up and comes back at the same place", () => {
    const { problems, done } = playLevel(GIVES_UP, 1, { song: SPRING, won: ["listen", "ear"], games: { eye: "snowedtracks" }, minutes: 600 });
    expect(problems).toEqual([]);
    expect(done).toContain("eye");
  }, 300_000);

  it("is not won by nonsense", () => {
    for (const robot of NONSENSE) expect(play(robot, SPRING, 10).done, robot.name).not.toContain("eye");
  });
});
