// The songs as the page gets them.

import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { readSong } from "../src/music/song.ts";
import { LEVELS, levelOf, loadSong } from "../src/music/songs.ts";
import { namesIn, SONGS } from "../tools/songs/folder.ts";

describe("the songs for the page", () => {
  it("are all files in songs/, in the order of the game", () => {
    const names = namesIn(SONGS).filter((name) => name.endsWith(".abc"));
    // The names begin with the world and the level in two digits, so they sort like the game.
    expect(LEVELS.map(({ file }) => file)).toEqual(names.sort().map((name) => `songs/${name}`));
  });

  it("can each be loaded and read", async () => {
    for (const { world, level, file } of LEVELS) {
      const song = await loadSong(world, level);
      expect(song.file).toBe(file);
      expect([song.written.world, song.written.level]).toEqual([world, level]);
      expect(song).toEqual(readSong(file, readFileSync(join(SONGS, "..", file), "utf8")));
    }
  });

  it("tell when there is none", async () => {
    await expect(loadSong(6, 1)).rejects.toThrow("no song for world 6, level 1");
    expect(levelOf("songs/2-10-the-surprise-symphony.abc")).toMatchObject({ world: 2, level: 10 });
    expect(() => levelOf("songs/README.md")).toThrow("Not the name of a song");
  });
});

describe("Hot Cross Buns", () => {
  it("has the tones of the editions of 1922 and 1928, and their rhythm twice as long", async () => {
    const { phrases } = await loadSong(1, 1);
    const notes = phrases.flatMap(({ start, notes }) => notes.map((note) => ({ ...note, start: start + note.start })));
    // As printed there: the numbers of the major scale, and when each tone begins, in quarters.
    const printed = "321 321 11112222 321".replaceAll(" ", "");
    const starts = [0, 1, 2, 4, 5, 6, 8, 8.5, 9, 9.5, 10, 10.5, 11, 11.5, 12, 13, 14];
    expect(notes.map(({ key }) => ({ 60: "1", 62: "2", 64: "3" })[key]).join("")).toBe(printed);
    expect(notes.map(({ start }) => start)).toEqual(starts.map((start) => 2 * start));
  });
});
