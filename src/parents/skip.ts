// What an adult lets a child leave out: a part of a game, or a level. Nothing of it counts as won, and there is no star for it. Knows no browser, so the tests
// do it as the page does.

import type { Day } from "../game/stars.ts";
import { progressOf, rulesOf } from "../game/rules.ts";
import type { Way } from "../hello/flow.ts";
import { forget, keepingOf } from "../level/keeping.ts";
import { gameOf, songPlayedIn } from "../level/games.ts";
import type { Song } from "../music/song.ts";
import { nextLevel } from "../progress/levels.ts";
import type { ProgressStore } from "../progress/store.ts";
import type { OpenGame } from "./overview.ts";

/** `store`: that of an adult, see its constructor. Returns whether it was the last part: then the game counts as played, and the next one is open. */
export function skipPart(store: ProgressStore, { level, stop, game }: Pick<OpenGame, "level" | "stop" | "game">, song: Song, today: () => Day): boolean {
  const { rules: choice } = gameOf(game, song);
  const { kept, keep, onReached } = keepingOf(store, level, stop, game, today, songPlayedIn(choice));
  const rules = rulesOf(choice, kept.rules);
  rules.skip();
  const { next } = rules;
  keep({ ...kept, rules: rules.state, progress: progressOf(rules, "song" in choice ? choice.song.phrases.length : undefined) ?? kept.progress });
  // After the last phrase of the concert, only its band is left.
  const isOver = next.do === "done" || (choice.kind === "concert" && next.do === "hear");
  if (!isOver) return false;
  onReached();
  forget(store, level, stop, game);
  return true;
}

/** Where the child goes on now, and where it would go on without that level; `after` is missing if nothing comes behind it. */
export function levelToSkip(store: ProgressStore, way: Way, today: Day, all: readonly string[]): { level: string; after?: string } | undefined {
  const { session } = store;
  const level = nextLevel(session, way, today, all);
  if (level === undefined) return undefined;
  const after = all.at(all.indexOf(level) + 1);
  // NOTE: Never back: what an adult has opened stays open.
  return after === undefined || after <= level || (session.opened !== undefined && after <= session.opened) ? { level } : { level, after };
}
