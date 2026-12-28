// The songs in the browser: every file in `songs/`, by merely being there. Each one is a small
// file of its own in the built page, loaded when somebody asks for it, so that fifty songs do
// not slow the start.

import { readSong, type Song } from "./song.ts";

/** Where a song stands, by the name of its file, e.g., `1-01-hot-cross-buns.abc`. */
export interface Level {
  world: number;
  level: number;
  /** As in the messages: `songs/1-01-hot-cross-buns.abc`. */
  file: string;
}

// NOTE: Vite replaces this by one import for each file, so the pattern must stay written here.
const texts = import.meta.glob<string>("../../songs/*.abc", { query: "?raw", import: "default" });
const loaders = new Map(Object.entries(texts).map(([path, load]) => [path.slice(path.indexOf("songs/")), load]));

/** All levels which have a song already, in the order of the game. Loads nothing. */
export const LEVELS: readonly Level[] = [...loaders.keys()].map(levelOf).sort((a, b) => a.world - b.world || a.level - b.level);

/** The tests in `tools/songs/` see to it that all names are like this. */
export function levelOf(file: string): Level {
  const match = /(\d)-(\d\d)-[^/]*\.abc$/.exec(file);
  if (match === null) throw new Error(`Not the name of a song: ${file}`);
  return { world: Number(match[1]), level: Number(match[2]), file };
}

/** Fails if there is no such song, or if it cannot be loaded, e.g., without a connection. */
export async function loadSong(world: number, level: number): Promise<Song> {
  const file = LEVELS.find((other) => other.world === world && other.level === level)?.file;
  const load = file === undefined ? undefined : loaders.get(file);
  if (file === undefined || load === undefined) throw new Error(`There is no song for world ${world}, level ${level} yet.`);
  return readSong(file, await load());
}
