// Opens the main screen with the map, and leads from there into a level or the notebook, and back.

import { createLevel } from "../level/levelpage.ts";
import { createNotebook } from "../notebook/notebookpage.ts";
import { levelIn } from "../progress/levels.ts";
import { ALL_LEVELS, createMainScreen, type MainScreenOptions } from "./mainscreen.ts";
import { createMap, type From } from "./mappage.ts";

/** `level`: opens this one at once, by `nameOfLevel`, whether it is open or not. For the tools. */
export function openMainScreen(parent: HTMLElement, { level, ...options }: Omit<MainScreenOptions, "openLevels"> & { level?: string }): void {
  const screen = createMainScreen(parent, { ...options, openLevels: () => toMap(undefined, true) });

  function toMap(from?: From, isOpening = false, world?: number): void {
    screen.show(createMap(screen, { from, isOpening, world, onLevel: toLevel, onNotebook: toNotebook }));
  }

  function toNotebook(world: number): void {
    const view = createNotebook(screen, { world, onLeave: (last) => toMap(undefined, false, last) });
    screen.show(view);
    view.next()?.focus({ preventScroll: true });
  }

  function toLevel(name: string): void {
    const before = levelIn(screen.store.session, name);
    const [world, number] = name.split("-").map(Number);
    screen.show(createLevel(screen, { world, level: number, onLeave: () => toMap({ name, before }) }));
  }

  if (level !== undefined && ALL_LEVELS.includes(level)) toLevel(level);
  else toMap();
  screen.begin();
}
