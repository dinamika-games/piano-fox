// The robot of `robot.ts` plays the levels of all worlds, in all games which there are: docs/LEVEL.md, "The robot". What it looks for in
// the first level, `robot.test.ts` tells; here, the songs differ, and the children are few.
//
// Usually it plays some songs of each world. All of them, as all these children, take some minutes for each world:
//
//     ROBOT_ALL=1 npx vitest run test/robotsongs.test.ts -t "world 4"

import { describe, expect, it } from "vitest";
import { LEVELS, loadSong } from "../src/music/songs.ts";
import { SUBLEVELS } from "../src/progress/sublevels.ts";
import { playLevel, type Report, type Robot } from "./robot.ts";
import { BY_KEYS, BY_MIDI, ERRS_BY_MIDI, FORGETS_A_HAND, GIVES_UP, HESITATES, LEAVES_OUT, PERFECT, SOMETIMES_UNHEARD, TOO_SLOW, UNSTEADY, WRONG_KEYS } from "./robots.ts";

const isAll = process.env.ROBOT_ALL !== undefined;
const SEEDS = Array.from({ length: Number(process.env.ROBOT_SEEDS ?? 1) }, (_, i) => i + 1);
/** One with something new for the rules: a lone upbeat, hands in turn within a bar, chords in 6/8, sixteenths, four tempos. */
const SOME = ["2-06", "3-02", "3-09", "4-08", "5-06", "5-08"];
const ERRING: readonly Robot[] = isAll ? [HESITATES, WRONG_KEYS, FORGETS_A_HAND, LEAVES_OUT, UNSTEADY, TOO_SLOW, GIVES_UP, SOMETIMES_UNHEARD, BY_MIDI, ERRS_BY_MIDI] : [WRONG_KEYS, FORGETS_A_HAND];
const ALL = SUBLEVELS.map(({ name }) => name);
/**
 * Mended only in part, see docs/LEVEL.md, "What it found": in a quick song, the delay learnt from an unsteady child can be so wrong that some of its
 * strikes are called too late. So many we let pass, and only of this child.
 */
const TOO_LATE = 4;
const isDelay = (problem: string) => /but [\d,]+ was called too (late|early)/.test(problem);
/** In milliseconds. */
const LIMIT = 600_000;
const levels = LEVELS.filter(({ file }) => (isAll || SOME.some((name) => file.includes(`/${name}`))));

const sum = ({ sittings }: Report, what: "mistakes" | "offers" | "unsure") => sittings.reduce((all, one) => all + one[what], 0);

describe.each([1, 2, 3, 4, 5])("the songs of world %i", (world) => {
  const own = levels.filter((one) => one.world === world);
  if (own.length === 0) return it.skip("are played only with ROBOT_ALL", () => {});

  it.each(own.map((one) => [one.file, one] as const))("%s without mistakes: nothing comes twice, and no help is seen", async (_, one) => {
    const song = await loadSong(one.world, one.level);
    for (const robot of [PERFECT, BY_KEYS]) {
      const report = playLevel(robot, 1, { song });
      expect(report.problems).toEqual([]);
      expect(report.done).toEqual(ALL);
      expect([sum(report, "mistakes"), sum(report, "offers"), sum(report, "unsure")]).toEqual([0, 0, 0]);
      expect(report.help).toEqual({ slower: 0, halves: 0, keys: 0, foxFirst: 0 });
    }
  }, LIMIT);

  it.each(own.flatMap((one) => ERRING.map((robot) => [one.file, robot.name, one, robot] as const)))("%s as a child which %s: it reaches the end, and no promise is broken", async (_, __, one, robot) => {
    const song = await loadSong(one.world, one.level);
    for (const seed of SEEDS) {
      const report = playLevel(robot, seed, { song, minutes: 1200, days: 2000, sitsAtMost: 2000 });
      const known = robot === UNSTEADY ? report.problems.filter(isDelay) : [];
      expect(known.length).toBeLessThanOrEqual(TOO_LATE);
      expect(report.problems.filter((one) => !known.includes(one))).toEqual([]);
      expect(report.done).toEqual(ALL);
      expect(report.stars.heart).toBeDefined();
    }
  }, LIMIT);
});
