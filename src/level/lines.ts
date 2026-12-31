// What the fox says on the screen of the level. What to tap, it shows by standing on it. Knows no browser.

import type { Way } from "../hello/flow.ts";
import { nextOf, type Reached, type StopName } from "../progress/sublevels.ts";
import { LEVEL_TEXTS } from "../texts.ts";

const { says } = LEVEL_TEXTS;

/** From which game the child comes back. */
export interface Return {
  from: StopName;
  isDone: boolean;
}

export function lineOf(reached: Reached, way: Way, back?: Return): string {
  // The whole song was played.
  if (back?.isDone === true && (back.from === "concert" || back.from === "phrases")) return says.done;
  return nextOf(reached, way) !== undefined ? says.go : says.done;
}
