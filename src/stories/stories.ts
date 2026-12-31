// The small stories of the levels: which one is told when. Each has one sentence, in the texts of the language (`stories`), and one picture (`scenes.ts`). A
// language or a level without them simply tells none. Knows no browser. See docs/STORIES.md.

import type { Way } from "../hello/flow.ts";
import { isPassed, isTouched } from "../progress/levels.ts";
import type { LevelProgress } from "../progress/store.ts";

/** Nothing was begun here yet. So nothing has to be stored for it; whoever only looks into a level hears it once more another time. */
export const isBeforeDue = (level: LevelProgress): boolean => !isTouched(level);

/**
 * The level was just passed: `was` and `is` before and after a game. That of a big adventure waits for its end, as it tells what one sees there, like its
 * clue in the notebook.
 */
export function isAfterDue(name: string, was: LevelProgress, is: LevelProgress, way: Way): boolean {
  if (name.endsWith("-10")) return was.done.concert === undefined && is.done.concert !== undefined;
  return !isPassed(was, way) && isPassed(is, way);
}
