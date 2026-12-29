// The robot of `robot.ts` plays the whole level as several children, and nothing which it promises to a child may break on the way:
// docs/LEVEL.md, "The robot". It looks for promises and not for exact ways, so other games or numbers need no other test.
//
// All chance has fixed seeds. For more of them, as after a change of the rules: ROBOT_SEEDS=100 npx vitest run test/robot.test.ts

import { describe, expect, it } from "vitest";
import { SUBLEVELS } from "../src/progress/sublevels.ts";
import { playLevel, type Report, type Robot } from "./robot.ts";
import { AT_THE_PIANO, BY_KEYS, BY_MIDI, GIVES_UP, HARDLY_HEARD, LEAVES_OUT, NONSENSE, ONLY_CLAPS, PERFECT, WRONG_KEYS } from "./robots.ts";

const COUNT = Number(process.env.ROBOT_SEEDS ?? 2);
const SEEDS = Array.from({ length: COUNT }, (_, i) => i + 1);
/** In milliseconds: more seeds need longer than the general limit in `vite.config.ts`. */
const LIMIT = 60_000 + 5000 * COUNT;
const ALL = SUBLEVELS.map(({ name }) => name);
/** Until the concert is won: whoever needs much longer has got lost in the help. The children here err often, see `robots.ts`. */
const MOST_MINUTES = 50;
const MOST_TRIES = 70;

/** The same children are looked at more than once. */
const played = new Map<string, Report>();
function levelOf(robot: Robot, seed: number): Report {
  const name = by(robot.name, seed);
  const report = played.get(name) ?? playLevel(robot, seed);
  played.set(name, report);
  return report;
}
/** Who played, for the message. */
const by = (name: string, seed: number) => `${name}, seed ${seed}`;
function minutesToConcert({ sittings }: Report): number {
  const last = sittings.findIndex(({ sublevel, isDone }) => sublevel === "concert" && isDone);
  return sittings.slice(0, last + 1).reduce((sum, { seconds }) => sum + seconds, 0) / 60;
}
const most = ({ sittings }: Report) => Math.max(...sittings.map(({ most: tries }) => tries));
const sum = ({ sittings }: Report, what: "mistakes" | "offers" | "unsure") => sittings.reduce((all, one) => all + one[what], 0);

describe("the robot plays the whole level", () => {
  it.each(AT_THE_PIANO.map((robot) => [robot.name, robot] as const))("as a child which %s: it reaches the end and all three stars, and no promise is broken", (name, robot) => {
    for (const seed of SEEDS) {
      const report = levelOf(robot, seed);
      expect(report.problems, by(name, seed)).toEqual([]);
      expect(report.done, by(name, seed)).toEqual(ALL);
      const { notes, beat, heart } = report.stars;
      expect(notes !== undefined && beat !== undefined && heart !== undefined, `${by(name, seed)}: ${JSON.stringify(report.stars)}`).toBe(true);
      expect(heart! > beat!, by(name, seed)).toBe(true);
      expect(report.next, by(name, seed)).toBeUndefined();
      expect(minutesToConcert(report), by(name, seed)).toBeLessThan(MOST_MINUTES);
      expect(most(report), by(name, seed)).toBeLessThan(MOST_TRIES);
    }
  }, LIMIT);

  it("without mistakes: nothing comes twice, and no help is seen", () => {
    for (const seed of SEEDS) {
      const report = levelOf(PERFECT, seed);
      expect([sum(report, "mistakes"), sum(report, "offers"), sum(report, "unsure"), most(report)], by(PERFECT.name, seed)).toEqual([0, 0, 0, 1]);
      expect(report.help, by(PERFECT.name, seed)).toEqual({ slower: 0, halves: 0, keys: 0, foxFirst: 0 });
      expect(report.sittings.map(({ sublevel }) => sublevel)).toEqual([...ALL, "concert"]);
      expect(minutesToConcert(report)).toBeLessThan(8);
    }
  }, LIMIT);

  it("without mistakes, but it cannot wait: the third star comes only on another day", () => {
    const { problems, stars, sittings } = playLevel(PERFECT, 1, { repeats: true });
    expect(problems).toEqual([]);
    expect(sittings.filter(({ sublevel }) => sublevel === "concert").map(({ day }) => day)).toEqual([stars.beat, stars.beat, stars.heart]);
    expect(stars.heart).not.toBe(stars.beat);
  }, LIMIT);

  it("taking turns with another child: each keeps its own", () => {
    for (const robot of [PERFECT, GIVES_UP]) {
      const [alone, together] = [levelOf(robot, 1), playLevel(robot, 1, { sibling: true })];
      expect(together.problems).toEqual([]);
      expect(together).toEqual(alone);
    }
  }, LIMIT);

  it.each([PERFECT, BY_KEYS, WRONG_KEYS, HARDLY_HEARD, BY_MIDI, GIVES_UP].map((robot) => [robot.name, robot] as const))("while the fox speaks all the time, as a child which %s: each phrase is said to its end, and all waits for it", (name, robot) => {
    for (const seed of SEEDS) {
      const report = playLevel(robot, seed, { talks: true });
      expect(report.problems, by(name, seed)).toEqual([]);
      expect(report.done, by(name, seed)).toEqual(ALL);
      expect(report.said, by(name, seed)).toBeGreaterThan(50);
      if (robot.leaves === undefined && robot.unplugged === undefined && sum(report, "offers") === 0) expect(report.hushed, by(name, seed)).toBe(0);
    }
  }, LIMIT);

  it("while the fox speaks all the time: also a question of the game waits for it", () => {
    const report = playLevel(WRONG_KEYS, 1, { talks: true });
    expect(report.problems).toEqual([]);
    expect(SEEDS.reduce((all, seed) => all + sum(playLevel(LEAVES_OUT, seed, { talks: true }), "offers"), sum(report, "offers"))).toBeGreaterThan(0);
  }, LIMIT);

  it("with wrong keys: all the help is seen on the way", () => {
    const seen = SEEDS.map((seed) => levelOf(WRONG_KEYS, seed).help);
    for (const what of ["slower", "halves", "keys", "foxFirst"] as const) expect(seen.reduce((all, one) => all + one[what], 0), what).toBeGreaterThan(0);
  }, LIMIT);

  it("on a digital piano whose cable is loose: nothing is called a mistake, and no help is seen", () => {
    for (const seed of SEEDS) {
      const report = levelOf(BY_MIDI, seed);
      // By chance, so only: it was tried at all.
      expect(report.unplugged, by(BY_MIDI.name, seed)).toBeGreaterThan(0);
      expect([sum(report, "mistakes"), sum(report, "offers"), sum(report, "unsure")], by(BY_MIDI.name, seed)).toEqual([0, 0, 0]);
      expect(report.help, by(BY_MIDI.name, seed)).toEqual({ slower: 0, halves: 0, keys: 0, foxFirst: 0 });
    }
  }, LIMIT);

  it("hardly heard: some of it was really not heard, so it was tried at all", () => {
    expect(SEEDS.reduce((all, seed) => all + sum(levelOf(HARDLY_HEARD, seed), "unsure"), 0)).toBeGreaterThan(0);
  }, LIMIT);

  it("giving up: it really left in the midst, and came back on another day", () => {
    const { sittings } = levelOf(GIVES_UP, 1);
    expect(sittings.filter(({ isDone }) => !isDone).length).toBeGreaterThan(3);
    expect(new Set(sittings.map(({ day }) => day)).size).toBeGreaterThan(2);
  }, LIMIT);

  it("on the keys of the computer: to the end, but without a star", () => {
    for (const seed of SEEDS) {
      const report = levelOf(BY_KEYS, seed);
      expect(report, by(BY_KEYS.name, seed)).toMatchObject({ problems: [], done: ALL, stars: {}, next: undefined });
    }
  }, LIMIT);

  it("only by clapping: to where a piano is needed, and no further", () => {
    for (const seed of SEEDS) {
      const report = levelOf(ONLY_CLAPS, seed);
      expect(report, by(ONLY_CLAPS.name, seed)).toMatchObject({ problems: [], done: ["listen", "beat"], stars: {}, next: undefined });
    }
  }, LIMIT);
});

/** In *Hide and seek*, the child may guess, so also whoever strikes any keys gets to its end. It brings no star. */
const STRIKES_KEYS = NONSENSE.filter(({ name }) => !/silent|claps/.test(name));

describe("nobody wins by nonsense", () => {
  it.each(NONSENSE.map((robot) => [robot.name, robot] as const))("whoever %s gets no further than to guess, and wins nothing in the later games either", (name, robot) => {
    for (const seed of SEEDS) {
      const report = playLevel(robot, seed, { minutes: 5 });
      const guesses = STRIKES_KEYS.includes(robot);
      expect(report, by(name, seed)).toMatchObject({ problems: [], done: guesses ? ["listen", "ear"] : ["listen"], stars: {}, next: guesses ? "eye" : "ear" });
      for (const [i, only] of ALL.entries()) {
        if (only === "listen" || (guesses && only === "ear")) continue;
        const won = ALL.slice(0, i);
        const later = playLevel(robot, seed, { won, only, minutes: 4 });
        expect(later, `${by(name, seed)}, ${only}`).toMatchObject({ problems: [], done: won, stars: {} });
        // Who is not there makes no mistake: at most once, as we hear claps well.
        if (robot === NONSENSE[0]) expect(sum(later, "mistakes"), `${by(name, seed)}, ${only}`).toBeLessThanOrEqual(2);
      }
    }
  }, LIMIT);
});
