// The landscapes of the five worlds, without a browser: whether what the page knows of the pictures is true, and what of them is seen.

import { readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { highestOf, LANDSCAPE_NAMES, LANDSCAPES, TILE } from "../src/game/landscapes.ts";
import { WORLDS } from "../src/map/worlds.ts";

const publicDirectory = fileURLToPath(new URL("../public/", import.meta.url));
const attributes = readFileSync(new URL("../.gitattributes", import.meta.url), "utf8");

describe("the landscapes", () => {
  it("are one for each world", () => {
    expect(WORLDS.map(({ landscape }) => landscape)).toEqual([...LANDSCAPE_NAMES]);
  });

  it.each(LANDSCAPE_NAMES)("%s has its five pictures and a notice, and they are kept in Git LFS", (name) => {
    expect(readdirSync(publicDirectory + name).sort()).toEqual(["NOTICE.md", "far.webp", "front.webp", "middle.webp", "paper.webp", "sky.webp"]);
    expect(attributes).toContain(`/public/${name}/*.webp filter=lfs`);
  });

  it.each(LANDSCAPE_NAMES)("%s: the layers are as large as the page takes them to be", (name) => {
    for (const layer of ["far", "middle", "front"] as const) {
      const bytes = readFileSync(`${publicDirectory}${name}/${layer}.webp`);
      // Without Git LFS, there is only a pointer.
      if (bytes.toString("latin1", 0, 7) === "version") continue;
      expect(bytes.toString("latin1", 8, 16)).toBe("WEBPVP8X");
      expect([layer, bytes.readUIntLE(24, 3) + 1, bytes.readUIntLE(27, 3) + 1]).toEqual([layer, TILE, LANDSCAPES[name][layer].height]);
    }
  });

  it.each(LANDSCAPE_NAMES)("%s: the far layer looks out over the middle, and no gap is below it", (name) => {
    const { far, middle, front } = LANDSCAPES[name];
    expect(far.up).toBeLessThan(middle.height);
    expect(far.up + far.height).toBeGreaterThan(front.height);
    expect([middle.up, front.up]).toEqual([0, 0]);
    // The notes begin right above it, and it must not be tiny.
    expect(highestOf(LANDSCAPES[name])).toBeGreaterThan(180);
    expect(highestOf(LANDSCAPES[name])).toBeLessThan(215);
  });
});
