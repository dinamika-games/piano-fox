// The things and animals of the games, without a browser: whether the list and the files fit together.

import { readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { boxOf, fileOf, THING_SIZES, THINGS, type ThingName } from "../src/game/things.ts";

const names = Object.keys(THINGS) as ThingName[];
const publicDirectory = fileURLToPath(new URL("../public/", import.meta.url));

describe("the things", () => {
  it("have both pictures each, and there are no others", () => {
    const files = readdirSync(`${publicDirectory}things`).filter((file) => file.endsWith(".webp"));
    expect(files.sort()).toEqual(names.flatMap((name) => THING_SIZES.map((size) => `${name}-${size}.webp`)).sort());
  });

  it.each(names)("%s stands within its picture, which has its shape", (name) => {
    const { size, anchor } = THINGS[name];
    for (const i of [0, 1]) {
      expect(anchor[i]).toBeGreaterThan(0);
      expect(anchor[i]).toBeLessThan(size[i]);
    }
    for (const file of THING_SIZES.map((one) => fileOf(name, one))) {
      const bytes = readFileSync(publicDirectory + file);
      // Without Git LFS, there is only a pointer.
      if (bytes.toString("latin1", 0, 7) === "version") continue;
      expect(bytes.toString("latin1", 8, 16)).toBe("WEBPVP8X");
      const [width, height] = [bytes.readUIntLE(24, 3) + 1, bytes.readUIntLE(27, 3) + 1];
      // To a pixel.
      expect(Math.abs(width - (height * size[0]) / size[1])).toBeLessThan(2);
    }
  });

  it("stand where they are put, at any size", () => {
    const { size, anchor } = THINGS.burrow;
    const box = boxOf("burrow", { x: 300, y: 200 }, 80);
    expect(box.left + anchor[0] * 80).toBeCloseTo(300);
    expect(box.top + anchor[1] * 80).toBeCloseTo(200);
    expect([box.width, box.height]).toEqual([size[0] * 80, size[1] * 80]);
  });

  it("come in the size which is sharp enough", () => {
    expect([60, 236, 238, 900].map((pixels) => fileOf("star", pixels))).toEqual(["things/star-206.webp", "things/star-206.webp", "things/star-412.webp", "things/star-412.webp"]);
  });

  it("the hole of the burrow lies within the hill", () => {
    const { opening, size, anchor } = THINGS.burrow;
    const [left, top, right, bottom] = opening!;
    expect(left).toBeGreaterThan(-anchor[0]);
    expect(top).toBeGreaterThan(-anchor[1]);
    expect(right).toBeLessThan(size[0] - anchor[0]);
    expect(bottom).toBeLessThanOrEqual(0);
  });
});
