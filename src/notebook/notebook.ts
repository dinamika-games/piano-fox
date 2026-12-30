// What is in the notebook of the detective: which clues were found, and which songs were won. Nothing of it is stored: it follows from what was won, so whoever
// was here before the notebook has all at once. Knows no browser. See docs/NOTEBOOK.md.

import { type Child, isPassed, levelIn, worldOf } from "../progress/levels.ts";
import type { GameName } from "../progress/plan.ts";

export type ClueName = "feather" | "gone" | "footprint" | "asleep" | "strange tune" | "trail" | "in the snow" | "to the top" | "masks" | "found";

export interface Clue {
  readonly name: ClueName;
  /** By `nameOfLevel`: where it is found. */
  readonly level: string;
  /** The case or the big adventure which brings it: two for each world. */
  readonly game: GameName;
}

/** In the order of the story. NOTE: None may tell more than the games do up to its level: docs/NOTEBOOK.md has the table. */
export const CLUES: readonly Clue[] = [
  { name: "feather", level: "1-05", game: "falsetone" },
  { name: "gone", level: "1-10", game: "race" },
  { name: "footprint", level: "2-07", game: "missingtone" },
  { name: "asleep", level: "2-10", game: "maze" },
  { name: "strange tune", level: "3-09", game: "falserhythm" },
  { name: "trail", level: "3-10", game: "rapids" },
  { name: "in the snow", level: "4-06", game: "swappedbars" },
  { name: "to the top", level: "4-10", game: "sledge" },
  { name: "masks", level: "5-03", game: "unknownsong" },
  { name: "found", level: "5-10", game: "northernlights" },
];

/** However it was passed, also by clapping, which asks for least: so no song goes away when the child plays in another way. */
export const isSongWon = (child: Child, level: string): boolean => isPassed(levelIn(child, level), "claps");

/**
 * That of an adventure comes only at its end, where the game tells the same; who has only passed the level has not seen it yet. That of a case comes with any
 * game for the ear in its level, or with the song: who only claps cannot play most of the cases.
 */
export function isFound(child: Child, { level }: Clue): boolean {
  const { done } = levelIn(child, level);
  return level.endsWith("-10") ? done.concert !== undefined : done.ear !== undefined || isSongWon(child, level);
}

export const cluesIn = (world: number): readonly Clue[] => CLUES.filter(({ level }) => worldOf(level) === world);

/** So many things are in it: for telling whether something new has come. `all`: the levels which have a song. */
export const countIn = (child: Child, all: readonly string[]): number => all.filter((level) => isSongWon(child, level)).length + CLUES.filter((clue) => isFound(child, clue)).length;
