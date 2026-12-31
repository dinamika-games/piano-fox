// Which of the 50 levels are open, and which one comes next: on the map (docs/WORLDS.md). Within a level: `sublevels.ts`. `all` are the levels which have a
// song, by `nameOfLevel` and in their order: one which is missing is simply not there, and holds nobody up. Knows no browser.

import type { Day } from "../game/stars.ts";
import type { Way } from "../hello/flow.ts";
import type { LevelProgress, Session } from "./store.ts";
import { canPlay, nextOf, type Reached, SUBLEVELS } from "./sublevels.ts";

export type Child = Pick<Session, "levels" | "opened">;

const EMPTY: LevelProgress = { stars: {}, done: {}, begun: {} };
const CONCERT = SUBLEVELS.at(-1)!;
export const levelIn = ({ levels }: Child, name: string): LevelProgress => levels[name] ?? EMPTY;
export const worldOf = (name: string): number => Number(name.split("-")[0]);

/**
 * It opens the next level: with ★; and since only a piano brings stars, also when all before the concert was won which can be played now. So on the keys of the
 * screen it is the run, for which one gets ★ at the piano; and for who only claps, the clapping game.
 */
export function isPassed({ stars, done }: Reached, way: Way): boolean {
  const last = SUBLEVELS.filter((one) => one !== CONCERT && canPlay(one, way)).at(-1)!;
  return stars.notes !== undefined || done.phrases !== undefined || done[last.name] !== undefined;
}

export const isTouched = ({ stars, done, begun }: LevelProgress): boolean => [stars, done, begun].some((one) => Object.keys(one).length > 0);

/** Whatever was begun once stays open for ever, however the child plays now. An adult can open more: `Session.opened`. */
export function isLevelOpen(child: Child, name: string, way: Way, all: readonly string[]): boolean {
  const at = all.indexOf(name);
  if (at < 0) return false;
  if (at === 0 || isTouched(levelIn(child, name)) || (child.opened !== undefined && name <= child.opened)) return true;
  return isPassed(levelIn(child, all[at - 1]), way);
}

export const isWorldOpen = (child: Child, world: number, way: Way, all: readonly string[]): boolean => all.some((name) => worldOf(name) === world && isLevelOpen(child, name, way, all));
/** A world is won with its last level. */
export const isWorldWon = (child: Child, world: number, way: Way, all: readonly string[]): boolean => {
  const last = all.filter((name) => worldOf(name) === world).at(-1);
  return last !== undefined && isPassed(levelIn(child, last), way);
};

/** The child has to do something here before it goes on. It should try the concert once, but nobody has to win it. */
function holds({ stars, done, begun }: LevelProgress, way: Way): boolean {
  return !isPassed({ stars, done }, way) || (canPlay(CONCERT, way) && done.concert === undefined && begun.concert === undefined);
}

/**
 * The one clear next level: the first one which is not passed yet, beginning where an adult has put the child. If all are passed, the first which brings a star
 * today; otherwise `undefined`, and the child plays whatever it likes.
 */
export function nextLevel(child: Child, way: Way, today: Day, all: readonly string[]): string | undefined {
  const { opened } = child;
  const open = all.filter((name) => isLevelOpen(child, name, way, all));
  const ahead = open.filter((name) => opened === undefined || name >= opened);
  return [...ahead, ...open].find((name) => holds(levelIn(child, name), way))
    ?? open.find((name) => way === "piano" && nextOf(levelIn(child, name), way, today) !== undefined);
}
