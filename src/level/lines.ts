// What the fox says on the screen of the level: always one of `LEVEL_TEXTS.says`, so that each can be spoken later (TODO.md, step 1).
// Knows no browser.

import { type Day, starCount, type Stars } from "../game/stars.ts";
import type { Way } from "../hello/flow.ts";
import { nextOf, type Reached, type SublevelName, waitsForAnotherDay } from "../progress/sublevels.ts";
import { LEVEL_TEXTS } from "../texts.ts";

const { says } = LEVEL_TEXTS;

/** From which game the child comes back, and what it knew before. */
export interface Return {
  from: SublevelName;
  isDone: boolean;
  before: Stars;
}

export function lineOf(reached: Reached, isBegun: (name: SublevelName) => boolean, way: Way, today: Day, back?: Return): string {
  const { stars, done } = reached;
  const count = starCount(stars);
  if (back?.isDone === true) {
    if (count > starCount(back.before)) {
      if (count === 3) return says.heart;
      // The star is the news, and where to go the fox shows by jumping there.
      return stars.beat === undefined ? says.notes : says.beat;
    }
    if (way === "keys" && (back.from === "concert" || back.from === "phrases") && stars.beat === undefined) return says.byFinger;
  }
  const next = nextOf(reached, way, today);
  if (next !== undefined) {
    if (done[next] !== undefined) return stars.beat === undefined ? says.forTheStar : says.anotherDay;
    if (isBegun(next)) return says.goOn;
    // The very first words.
    return says.next[next];
  }
  if (way === "claps") return says.needsPiano;
  return waitsForAnotherDay(stars, today) ? says.tomorrow : says.allDone;
}
