// The six sublevels of a level (DESIGN.md, section 3): what each is played with, which ones are open, and which one comes next.
// How we read the rules, where they leave something open: docs/LEVEL.md. Which level is open: `levels.ts`. Knows no browser.

import type { Day, Stars } from "../game/stars.ts";
import type { Way } from "../hello/flow.ts";
import { GAME_NAMES, type GameName, PLAN, type StopName, type SublevelName, type With, worksWith } from "./plan.ts";

export type { GameName, StopName, SublevelName } from "./plan.ts";

export interface Sublevel<Name extends StopName = SublevelName> {
  readonly name: Name;
  /** That of its first game. */
  readonly with: With;
  /** All which are planned. The first one is there in each level; which others a child can choose tells `gamesFor`. */
  readonly games: readonly [GameName, ...GameName[]];
}

function sublevel<Name extends StopName>(name: Name): Sublevel<Name> {
  const games = GAME_NAMES.filter((game) => PLAN[game].in === name) as [GameName, ...GameName[]];
  return { name, with: PLAN[games[0]].with, games };
}

/** In their order. */
export const SUBLEVELS: readonly Sublevel[] = (["listen", "ear", "eye", "beat", "phrases", "concert"] as const).map((name) => sublevel(name));
/** Beside the way: nothing waits for it. */
export const EXTRA: Sublevel<"extra"> = sublevel("extra");
export const STOPS: readonly Sublevel<StopName>[] = [...SUBLEVELS, EXTRA];

/** What has to be known of a level to tell what is open. */
export interface Reached {
  readonly stars: Stars;
  /** When each sublevel was won first. */
  readonly done: Partial<Record<StopName, Day>>;
}

/** Whether it works as the child plays now. */
export const canPlay = (sublevel: Sublevel<StopName>, way: Way): boolean => worksWith(sublevel.with, way);

/**
 * Whatever was won once can be repeated at any time. The others open one after the other; those which cannot be played now
 * are stepped over, so that nobody without a piano is stuck.
 */
export function isOpen({ stars, done }: Reached, name: StopName, way: Way): boolean {
  if (name === "extra") return canPlay(EXTRA, way) && (done.extra !== undefined || done.phrases !== undefined || stars.notes !== undefined);
  const at = SUBLEVELS.findIndex((one) => one.name === name);
  if (!canPlay(SUBLEVELS[at], way)) return false;
  return done[name] !== undefined || SUBLEVELS.slice(0, at).every((one) => done[one.name] !== undefined || !canPlay(one, way));
}

/**
 * The one clear next step. When all is won, that is the concert as long as it brings a star today; otherwise `undefined`, and the
 * child goes on to another level, or plays whatever it likes.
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
