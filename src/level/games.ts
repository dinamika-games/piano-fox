// Which games a child can choose from in a sublevel, and each with its rules, made from the song of the level. What is written of the games: `offers/`;
// which one comes when: `../progress/plan.ts`.

import type { GameKind } from "../game/game.ts";
import { hasClaps, type Song } from "../music/song.ts";
import type { RulesChoice } from "../game/rules.ts";
import type { Way } from "../hello/flow.ts";
import { type GameName, gamesFor, PLAN, type StopName, worksWith } from "../progress/plan.ts";
import { nameOfLevel } from "../progress/store.ts";
import { isWritten, offerOf } from "./offers.ts";

export const gameOf = (name: GameName, song: Song): { game: GameKind; rules: RulesChoice } => offerOf(name).make(song);

/** The song in which its phrases are really played, in time and phrase by phrase, so that it can be kept how well each went; `undefined`: another kind of game. */
export const songPlayedIn = (rules: RulesChoice): Song | undefined =>
  (rules.kind === "song" || rules.kind === "concert") && !hasClaps(rules.song) ? rules.song : undefined;

/** One, or two to choose from; none only for "extra", or if it cannot be played now. */
export function gamesIn(stop: StopName, song: Song, way: Way): GameName[] {
  const { world, level } = song.written;
  return gamesFor(stop, nameOfLevel(world, level), (name) => isWritten(name) && worksWith(PLAN[name].with, way) && offerOf(name).fits?.(song) !== false);
}
