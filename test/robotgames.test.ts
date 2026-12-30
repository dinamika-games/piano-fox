// The robot of `robot.ts` plays each game in each level which offers it, and goes the whole way from the first level to the last: docs/LEVEL.md, "The robot".
// Which games these are comes from the plan and the offers, so a new game is played without a change here.
//
// Usually it plays each game once or twice, and goes only through the levels which bring a new game. Everything, as all these children, world by world, at most three at once:
//
//     ROBOT_ALL=1 npx vitest run test/robotgames.test.ts -t "world 4"
//     ROBOT_ALL=1 npx vitest run test/robotgames.test.ts -t "whole way"
//
// With ROBOT_TIMES=FILE, it writes how long each one played, a line for each.

import { appendFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { gamesIn } from "../src/level/games.ts";
import { WRITTEN } from "../src/level/offers.ts";
import type { Song } from "../src/music/song.ts";
import { LEVELS, loadSong } from "../src/music/songs.ts";
import { isPassed, nextLevel } from "../src/progress/levels.ts";
import { type GameName, PLAN, type StopName } from "../src/progress/plan.ts";
import { nameOfLevel, ProgressStore } from "../src/progress/store.ts";
import { STOPS, SUBLEVELS } from "../src/progress/sublevels.ts";
import { newDevice, playLevel, type Report, type Robot } from "./robot.ts";
import { BY_KEYS, BY_MIDI, FORGETS_A_HAND, GIVES_UP, LEAVES_OUT, PERFECT, SLIPS, SOMETIMES_UNHEARD, WRONG_KEYS } from "./robots.ts";

const isAll = process.env.ROBOT_ALL !== undefined;
/** In milliseconds: the computer may be busy. */
const LIMIT = 1_200_000;

const songs = new Map<string, Song>(await Promise.all(LEVELS.map(async ({ world, level }) => [nameOfLevel(world, level), await loadSong(world, level)] as const)));
/** Which have a song. */
const LEVEL_NAMES = [...songs.keys()];

/** Each game in each level which offers it. */
const OFFERED = [...songs].flatMap(([level, song]) => STOPS.flatMap(({ name: stop }) => gamesIn(stop, song, "piano").map((game) => ({ level, song, stop, game }))));

/** They make no mistake, so nothing may come twice. */
const FLAWLESS: readonly Robot[] = [PERFECT, BY_KEYS, BY_MIDI];
const ERRING: readonly Robot[] = [WRONG_KEYS, SLIPS, FORGETS_A_HAND, LEAVES_OUT, GIVES_UP, SOMETIMES_UNHEARD];
/** Nothing is judged in these. */
const isJudged = (game: GameName) => PLAN[game].in !== "listen" && PLAN[game].in !== "extra";

const sum = ({ sittings }: Report, what: "mistakes" | "offers" | "unsure" | "seconds" | "tries") => sittings.reduce((all, one) => all + one[what], 0);

function note(robot: Robot, game: GameName, level: string, report: Report): void {
  if (process.env.ROBOT_TIMES === undefined) return;
  const most = Math.max(...report.sittings.map((one) => one.most));
  appendFileSync(process.env.ROBOT_TIMES, `${[level, PLAN[game].in, game, robot.name, report.minutes.toFixed(2), sum(report, "tries"), most, sum(report, "mistakes"), sum(report, "offers"), report.problems.length].join("\t")}\n`);
}

/** All before it is won. It comes back until this one is won, too. */
function play(robot: Robot, { level, song, stop, game }: (typeof OFFERED)[number]): Report {
  const at = SUBLEVELS.findIndex(({ name }) => name === stop);
  const won = (at < 0 ? SUBLEVELS : SUBLEVELS.slice(0, at)).map(({ name }) => name);
  const isWon = (store: ProgressStore) => store.level(level).done[stop] !== undefined;
  const report = playLevel(robot, 1, { song, won, games: { [stop]: game }, until: isWon, minutes: 600, days: 1000, sitsAtMost: 1000, ...(stop === "extra" ? { only: stop } : {}) });
  note(robot, game, level, report);
  return report;
}

/**
 * Usually: each game in its first level without mistakes, and in its last with some, in turn by the kinds of children. Where whole phrases are played in time,
 * who errs much needs an hour or more, so there it only slips; and "The run" and "Mother and cub" are taken in their first level. With ROBOT_ALL: all.
 */
const chosen = OFFERED.flatMap((one) => {
  const { game, level } = one;
  const own = OFFERED.filter((other) => other.game === game);
  const number = WRITTEN.indexOf(game);
  const later = PLAN[game].in === "phrases" ? own[0] : own.at(-1);
  const erring = ["phrases", "concert"].includes(PLAN[game].in) || game === "mill" ? SLIPS : ERRING[number % ERRING.length];
  const robots = isAll
    ? [...FLAWLESS, ...(isJudged(game) ? ERRING : [])]
    : [...(one === own[0] ? [FLAWLESS[number % FLAWLESS.length]] : []), ...(one === later && isJudged(game) ? [erring] : [])];
  return robots.map((robot) => ({ ...one, robot, name: `${level} ${game}, as a child: ${robot.name}` }));
});

describe.each([1, 2, 3, 4, 5])("each game of world %i", (world) => {
  const own = chosen.filter(({ level }) => level.startsWith(`${world}-`));
  it.each(own.map((one) => [one.name, one] as const))("%s", (_, { robot, ...one }) => {
    const report = play(robot, one);
    const last = report.sittings.at(-1)!;
    expect(report.problems).toEqual([]);
    expect(last).toMatchObject({ sublevel: one.stop, game: one.game });
    // Whoever left while the fox still cheered has won it all the same.
    expect(last.isDone || report.done.some((name) => name === one.stop)).toBe(true);
    if (FLAWLESS.includes(robot)) {
      expect([sum(report, "mistakes"), sum(report, "offers"), sum(report, "unsure")]).toEqual([0, 0, 0]);
      expect(report.help).toEqual({ slower: 0, halves: 0, keys: 0, foxFirst: 0 });
      if (one.stop === "phrases") expect(report.stars.notes !== undefined).toBe(robot.way !== "keys");
    }
    if (one.stop === "concert") expect(report.stars.beat !== undefined).toBe(robot.way !== "keys");
  }, LIMIT);
});

describe("the whole way", () => {
  it("has something to play in each level, by whatever way, but where a piano is needed", () => {
    for (const [level, song] of songs) {
      for (const { name, games } of SUBLEVELS) {
        for (const way of ["piano", "keys"] as const) expect(gamesIn(name, song, way).length, `${level} ${name} ${way}`).toBeGreaterThan(0);
        if (games.some((game) => PLAN[game].with !== "piano" && PLAN[game].from === "1-01")) expect(gamesIn(name, song, "claps").length, `${level} ${name} claps`).toBeGreaterThan(0);
      }
    }
  });

  it("offers each game which is written at least once", () => {
    for (const game of WRITTEN) expect(OFFERED.some((one) => one.game === game), game).toBe(true);
  });

  /** Usually only the levels which bring a new game, as if the others had no song; with ROBOT_ALL, all. */
  const WAY = LEVEL_NAMES.filter((level) => isAll || WRITTEN.some((game) => PLAN[game].from === level));

  /** As a child goes: always to the one clear next level. `takes`: which of two games. */
  function walk(robot: Robot, takes: (level: number) => number) {
    const device = newDevice();
    const played = new Map<GameName, number>();
    const problems: string[] = [];
    const levels: string[] = [];
    let minutes = 0;
    const way = robot.way ?? "piano";
    const store = () => new ProgressStore(device.storage, () => device.date);
    const today = () => new Date(device.date).toLocaleDateString("sv");
    const next = () => nextLevel(store().session, way, today(), WAY);
    for (let i = 0; i < 1000; i++) {
      const level = next();
      if (level === undefined) {
        // Some third star may wait for tomorrow.
        if (way !== "piano" || WAY.every((name) => store().level(name).stars.heart !== undefined)) break;
        device.date += 24 * 3600 * 1000;
        continue;
      }
      levels.push(level);
      const song = songs.get(level)!;
      const isFirst = store().level(level).done.listen === undefined;
      const games = Object.fromEntries(STOPS.flatMap(({ name }) => {
        const all = gamesIn(name, song, way);
        return all.length === 0 ? [] : [[name, all[takes(WAY.indexOf(level)) % all.length]]];
      })) as Partial<Record<StopName, GameName>>;
      const report = playLevel(robot, 1 + i, { song, device, games, until: () => next() !== level, minutes: 1200, days: 1000, sitsAtMost: 1000 });
      if (isFirst && games.extra !== undefined) {
        const extra = playLevel(robot, 1 + i, { song, device, games, only: "extra" });
        report.sittings.push(...extra.sittings);
        problems.push(...extra.problems);
      }
      problems.push(...report.problems);
      minutes += report.minutes;
      for (const { game } of report.sittings) played.set(game, (played.get(game) ?? 0) + 1);
      if (problems.length > 0) break;
    }
    return { problems, played, levels, minutes, store: store(), device };
  }

  const WALKERS: readonly (readonly [string, Robot, (level: number) => number])[] = [
    ["without mistakes, always the first game", PERFECT, () => 0],
    ...(isAll
      ? ([
          ["without mistakes, on the keys of the screen, always the second game", BY_KEYS, () => 1],
          // Whoever errs more needs hundreds of hours for all of it; game by game, they are above.
          ["slips now and then, in turn", SLIPS, (level: number) => level],
          ["gives up and comes back, in turn", { ...GIVES_UP, strikes: SLIPS.strikes }, (level: number) => level + 1],
        ] as const)
      : []),
  ];
  it.each(WALKERS)("%s: from the first level to the last, and to all stars", (_, robot, takes) => {
    const { problems, played, levels, store, minutes } = walk(robot, takes);
    expect(problems).toEqual([]);
    // One after the other: a level comes again only for a star.
    expect([...new Set(levels)]).toEqual(WAY);
    for (const level of WAY) {
      const { stars, done, begun } = store.level(level);
      expect(isPassed({ stars, done }, robot.way ?? "piano"), level).toBe(true);
      expect(SUBLEVELS.filter(({ name }) => done[name] === undefined).map(({ name }) => name), level).toEqual([]);
      expect(Object.keys(stars).length, level).toBe(robot.way === "keys" ? 0 : 3);
      // Of a concert which was won, only the band may still wait: the child left while it played.
      expect(Object.values(begun).filter(({ game, isWon }) => PLAN[game].in !== "concert" || isWon !== true), level).toEqual([]);
    }
    // Whatever is new is the first one, so nobody who always takes it misses a game.
    if (robot === PERFECT) for (const game of WRITTEN) expect(played.get(game) ?? 0, game).toBeGreaterThan(0);
    if (process.env.ROBOT_TIMES !== undefined) appendFileSync(process.env.ROBOT_TIMES, `way\t${robot.name}\t${minutes.toFixed(0)}\t${JSON.stringify([...played])}\n`);
  }, LIMIT);
});
