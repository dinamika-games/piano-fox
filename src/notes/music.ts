// What the pages for developers can show and play: the real songs, then the made-up music.

import { readSong, type Song } from "../music/song.ts";
import { LEVELS, loadSong } from "../music/songs.ts";
import { EXAMPLES } from "./examples.ts";

export const MUSIC: readonly string[] = [...LEVELS.map(({ file }) => file), ...Object.keys(EXAMPLES)];

/** `name` is one of `MUSIC`. */
export async function openMusic(name: string): Promise<Song> {
  const level = LEVELS.find(({ file }) => file === name);
  return level === undefined ? readSong(name, EXAMPLES[name]) : loadSong(level.world, level.level);
}
