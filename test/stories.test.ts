// The stories of the levels (docs/STORIES.md): which there are, and when each is told.

import { describe, expect, it } from "vitest";
import type { LevelProgress } from "../src/progress/store.ts";
import { SCENES } from "../src/stories/scenes.ts";
import { isAfterDue, isBeforeDue } from "../src/stories/stories.ts";
import { STORIES } from "../src/texts.ts";
import { LEVELS } from "../src/music/songs.ts";
import { nameOfLevel } from "../src/progress/store.ts";

const DAY = "2026-12-31" as const;
const level = (...done: (keyof LevelProgress["done"])[]): LevelProgress => ({ stars: {}, done: Object.fromEntries(done.map((name) => [name, DAY])), begun: {} });

describe("the stories", () => {
  it("have a sentence and a picture each, and belong to a level", () => {
    expect(Object.keys(SCENES)).toEqual(Object.keys(STORIES));
    const names = LEVELS.map(({ world, level: number }) => nameOfLevel(world, number));
    for (const name of Object.keys(STORIES)) expect(names).toContain(name);
  });

  it("have each another sentence, as the voice finds its file by it", () => {
    const all = Object.values(STORIES).flatMap(({ before, after }) => [before, after]);
    expect(new Set(all).size).toBe(all.length);
  });

  it("come before a level only as long as nothing was begun in it", () => {
    expect(isBeforeDue(level())).toBe(true);
    expect(isBeforeDue(level("listen"))).toBe(false);
  });

  it("come after a level when it is passed, and not again", () => {
    expect(isAfterDue("2-03", level("listen"), level("listen", "ear"), "piano")).toBe(false);
    expect(isAfterDue("2-03", level("listen"), level("listen", "phrases"), "piano")).toBe(true);
    expect(isAfterDue("2-03", level("phrases"), level("phrases", "concert"), "piano")).toBe(false);
    // Who only claps passes it with the game for the beat.
    expect(isAfterDue("2-03", level("listen"), level("listen", "beat"), "claps")).toBe(true);
  });

  it("wait in the last level of a world for the end of the adventure", () => {
    expect(isAfterDue("2-10", level("listen"), level("listen", "phrases"), "piano")).toBe(false);
    expect(isAfterDue("2-10", level("phrases"), level("phrases", "concert"), "piano")).toBe(true);
  });
});
