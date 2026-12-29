// The six sublevels of a level (DESIGN.md, section 3): what each is played with, which ones are open, and which one comes next.
// How we read the rules, where they leave something open: docs/LEVEL.md. Knows no browser.

import type { Day, Stars } from "../game/stars.ts";
import type { Way } from "../hello/flow.ts";

export type SublevelName = "listen" | "ear" | "eye" | "beat" | "phrases" | "concert";
/** As in `gamesOf` (`src/level/games.ts`). */
export type GameName = "listen" | "burrows" | "stones" | "hurdles" | "run" | "concert";

export interface Sublevel {
  readonly name: SublevelName;
  /** What the child plays with. For "nothing", it only listens. */
  readonly with: "nothing" | "piano" | "hands";
  /** NOTE: As soon as a child knows two, it chooses (TODO.md, step 2). Until then, the first one is taken. */
  readonly games: readonly [GameName, ...GameName[]];
}

/** In their order. */
export const SUBLEVELS: readonly Sublevel[] = [
  { name: "listen", with: "nothing", games: ["listen"] },
  { name: "ear", with: "piano", games: ["burrows"] },
  { name: "eye", with: "piano", games: ["stones"] },
  { name: "beat", with: "hands", games: ["hurdles"] },
  { name: "phrases", with: "piano", games: ["run"] },
  { name: "concert", with: "piano", games: ["concert"] },
];

/** What has to be known of a level to tell what is open. */
export interface Reached {
  readonly stars: Stars;
  /** When each sublevel was won first. */
  readonly done: Partial<Record<SublevelName, Day>>;
}

/** Whether it works as the child plays now: who only claps has no keys; with those of the screen, all of it works. */
export const canPlay = (sublevel: Sublevel, way: Way): boolean => sublevel.with !== "piano" || way !== "claps";

/**
 * Whatever was won once can be repeated at any time. The others open one after the other; those which cannot be played now
 * are stepped over, so that nobody without a piano is stuck.
 */
export function isOpen({ done }: Reached, name: SublevelName, way: Way): boolean {
  const at = SUBLEVELS.findIndex((one) => one.name === name);
  if (!canPlay(SUBLEVELS[at], way)) return false;
  return done[name] !== undefined || SUBLEVELS.slice(0, at).every((one) => done[one.name] !== undefined || !canPlay(one, way));
}

/**
 * The one clear next step. When all is won, that is the concert as long as it brings a star today; otherwise `undefined`, and the
 * child plays whatever it likes.
 */
export function nextOf({ stars, done }: Reached, way: Way, today: Day): SublevelName | undefined {
  const next = SUBLEVELS.find((one) => done[one.name] === undefined && canPlay(one, way));
  if (next !== undefined) return next.name;
  // Neither a finger on the screen nor clapping earns a star.
  if (way !== "piano") return undefined;
  return stars.beat === undefined || (stars.heart === undefined && stars.beat !== today) ? "concert" : undefined;
}

/** The third star waits for another day. */
export const waitsForAnotherDay = ({ beat, heart }: Stars, today: Day): boolean => beat === today && heart === undefined;
