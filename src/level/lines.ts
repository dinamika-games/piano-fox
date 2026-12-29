// What the fox says on the screen of the level. What to tap, it shows by standing on it. Knows no browser.

import { type Day, starCount, type Stars } from "../game/stars.ts";
import type { Way } from "../hello/flow.ts";
import { nextOf, type Reached, type SublevelName } from "../progress/sublevels.ts";
import { LEVEL_TEXTS } from "../texts.ts";

const { says } = LEVEL_TEXTS;

/** From which game the child comes back, and what it knew before. */
export interface Return {
  from: SublevelName;
  isDone: boolean;
  before: Stars;
}

export function lineOf(reached: Reached, way: Way, today: Day, back?: Return): string {
  const { stars } = reached;
  const count = starCount(stars);
  if (back?.isDone === true) {
    // The star is the news, and where to go the fox shows by jumping there.
    if (count > starCount(back.before)) return says.star;
    if (way === "keys" && (back.from === "concert" || back.from === "phrases") && stars.beat === undefined) return says.done;
  }
  if (nextOf(reached, way, today) !== undefined) return says.go;
  return way === "claps" ? LEVEL_TEXTS.needsPiano : says.done;
}
