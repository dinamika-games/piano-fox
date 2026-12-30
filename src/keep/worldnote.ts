// When a world was won, an adult is reminded of the backup (DESIGN.md, section 11): once for each world of each child. Knows no browser.

import type { DeviceStorage } from "../hearing/pianostore.ts";
import { isWorldWon, worldOf } from "../progress/levels.ts";
import type { Session } from "../progress/store.ts";

/** How many worlds the children of this device had won when an adult last backed up, or put the note away. */
export const WORLDS_STORAGE_KEY = "piano-fox-worlds-kept";

function wonBy(children: readonly Session[], all: readonly string[]): number {
  const worlds = [...new Set(all.map(worldOf))];
  return children.reduce((sum, child) => sum + worlds.filter((world) => isWorldWon(child, world, "piano", all)).length, 0);
}

export const needsWorldNote = (storage: DeviceStorage, children: readonly Session[], all: readonly string[]): boolean =>
  wonBy(children, all) > Number(storage.getItem(WORLDS_STORAGE_KEY) ?? 0);

/** After a backup, or a tap on the cross. NOTE: If a child was deleted since then, as many worlds pass without a note. */
export const putWorldNoteAway = (storage: DeviceStorage, children: readonly Session[], all: readonly string[]): void =>
  storage.setItem(WORLDS_STORAGE_KEY, String(wonBy(children, all)));
