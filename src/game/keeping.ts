// What is to be kept of a game after each change, and when it is won. The page does it in `gamepage.ts`, and the robot of the tests in
// the same way, so that neither can lose what was reached without the other. Knows no browser.

import type { Timekeeper, TimekeeperState } from "../judge/timekeeper.ts";
import { type AnyChange, progressOf, type Rules } from "./rules.ts";
import type { SongShelf } from "../progress/ownsongs.ts";

/** Plain data, to be kept with the session of the child. */
export interface KeptGame {
  rules?: unknown;
  time?: Partial<TimekeeperState>;
  /** Only to look at: how many phrases are won, and of how many. */
  progress?: { won: number; of: number };
}

export interface Keeping {
  /** After each change, so that the child goes on at the same place whenever the page is closed. */
  keep?(state: KeptGame): void;
  /** All is won, or heard. In the concert it comes before the band plays, so whoever leaves then, or closes the page, has reached it. */
  onReached?(): void;
  /** What the child has made in "The fox's own song". */
  songs?: SongShelf;
}

/** Tells `keeping` at each change of the rules. `phrases`: of the song, if there is one; `progress`: from an earlier `keep`. */
export function keeperOf({ rules, time, phrases, progress }: { rules: Rules; time: Timekeeper; phrases?: number; progress?: KeptGame["progress"] }, { keep, onReached }: Keeping): (change: AnyChange) => void {
  let last = progress;
  return (change) => {
    last = progressOf(rules, phrases) ?? last;
    keep?.({ rules: rules.state, time: time.state, progress: last });
    if (change === "all won") onReached?.();
  };
}
