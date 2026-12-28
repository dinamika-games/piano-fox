// The sprites of the fox, without a browser: which frame when, and whether the files fit together.

import { existsSync, readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { COATS, dye, furIn } from "../src/game/coat.ts";
import { frameAt, placeFrame, readSprite, secondsOf, sheetFor, type Sprite } from "../src/game/sprite.ts";

const cell = [0, 0, 10, 10, 5, 9] as const;
function made(changes: Partial<Sprite> = {}): Sprite {
  const frames = [1, 1, 2].map((duration) => ({ duration, paws: {} }));
  const sheet = (height: number) => ({ image: `run-${height}.webp`, height, size: [20, 20] as const, frames: [cell, cell, cell] });
  return readSprite({ name: "run", loop: true, beats: 2, still: 1, frames, sheets: [sheet(400), sheet(200)], ...changes });
}

describe("which frame to show", () => {
  it("follows the beat, whatever the tempo", () => {
    for (const secondsPerBeat of [0.5, 0.6, 60 / 77, 1.5]) {
      const at = (beats: number) => frameAt(made(), beats * secondsPerBeat, { secondsPerBeat });
      expect(secondsOf(made(), secondsPerBeat)).toBeCloseTo(2 * secondsPerBeat);
      expect([0, 0.49, 0.5, 0.99, 1, 1.99].map(at)).toEqual([0, 0, 1, 1, 2, 2]);
      // The tenth thousand of rounds begins as exactly as the first one.
      expect([20000, 20000.5, 20001].map(at)).toEqual([0, 1, 2]);
    }
  });

  it("goes round, also before the beginning", () => {
    expect([-0.1, -1.5, -2].map((seconds) => frameAt(made(), seconds, { secondsPerBeat: 1 }))).toEqual([2, 1, 0]);
  });

  it("stays at the ends if it does not go round", () => {
    expect([-5, 0, 1.9, 2, 100].map((seconds) => frameAt(made({ loop: false }), seconds, { secondsPerBeat: 1 }))).toEqual([0, 0, 2, 2, 2]);
  });

  it("does not move for people who asked for less motion", () => {
    for (const seconds of [0, 0.6, 1.3, 7]) expect(frameAt(made(), seconds, { secondsPerBeat: 1, still: true })).toBe(1);
  });

  it("refuses a beat which is no time", () => {
    for (const secondsPerBeat of [0, -1, Number.NaN]) expect(() => frameAt(made(), 0, { secondsPerBeat })).toThrow(RangeError);
  });
});

describe("the picture", () => {
  it("is the smallest one which is sharp enough", () => {
    expect([60, 229, 231, 400, 2000].map((pixels) => sheetFor(made(), pixels).height)).toEqual([200, 200, 400, 400, 400]);
  });

  it("puts the feet where the fox stands, at any size", () => {
    const { from, to } = placeFrame(made().sheets[0], 0, [100, 300], 800);
    expect(from).toEqual({ x: 0, y: 0, width: 10, height: 10 });
    expect(to).toEqual({ x: 90, y: 282, width: 20, height: 20 });
  });
});

describe("a sprite with a mistake", () => {
  it.each([
    ["no frames", { frames: [] }],
    ["a duration of nothing", { frames: [{ duration: 0, paws: {} }] }],
    ["a still frame which does not exist", { still: 3 }],
    ["a picture from elsewhere", { sheets: [{ ...made().sheets[0], image: "https://example.org/a.webp" }] }],
    ["a frame outside of the picture", { sheets: [{ ...made().sheets[0], size: [9, 9] as const }] }],
    ["too few frames in the picture", { sheets: [{ ...made().sheets[0], frames: [cell] }] }],
  ])("is refused: %s", (_, changes) => {
    expect(() => made(changes)).toThrow(/run/);
  });
});

/** Of a WebP file with transparency, or undefined for a pointer of Git LFS. */
function sizeOf(file: string): [number, number] | undefined {
  const bytes = readFileSync(file);
  if (bytes.toString("latin1", 0, 7) === "version") return undefined;
  expect(bytes.toString("latin1", 8, 16)).toBe("WEBPVP8X");
  // The flag for transparency.
  expect(bytes[20] & 0x10).toBe(0x10);
  return [bytes.readUIntLE(24, 3) + 1, bytes.readUIntLE(27, 3) + 1];
}

describe("the sprites of the game", () => {
  const directory = fileURLToPath(new URL("../public/fox/", import.meta.url));
  const files = readdirSync(directory);
  const names = files.filter((file) => file.endsWith(".json")).map((file) => file.slice(0, -5));

  it("have the standing fox, and no pictures which nobody uses", () => {
    expect(names).toContain("stand");
    const used = names.flatMap((name) => readSprite(JSON.parse(readFileSync(`${directory}${name}.json`, "utf8"))).sheets.map((sheet) => sheet.image));
    expect(files.filter((file) => file.endsWith(".webp")).sort()).toEqual(used.sort());
  });

  it.each(names)("%s fits its pictures, and phones can show them", (name) => {
    const sprite = readSprite(JSON.parse(readFileSync(`${directory}${name}.json`, "utf8")));
    expect(sprite.name).toBe(name);
    for (const { image, size, height } of sprite.sheets) {
      expect([412, 206]).toContain(height);
      expect(Math.max(...size)).toBeLessThanOrEqual(4096);
      expect(existsSync(directory + image)).toBe(true);
      const found = sizeOf(directory + image);
      if (found !== undefined) expect(found).toEqual(size);
    }
  });

  it("stands on its paws", () => {
    const { frames } = readSprite(JSON.parse(readFileSync(`${directory}stand.json`, "utf8")));
    expect(Object.keys(frames[0].paws)).toHaveLength(4);
    for (const place of Object.values(frames[0].paws)) expect(Math.abs(place[1])).toBeLessThan(0.02);
  });
});

describe("the colour of the fur", () => {
  // As in the painting.
  const FUR = [250, 110, 36] as const;
  const OTHERS = { ink: [92, 48, 25], cream: [252, 219, 178], paw: [115, 70, 55], blue: [12, 78, 176], white: [240, 236, 230], eye: [60, 32, 22] } as const;

  it("is told from all others", () => {
    expect(furIn(...FUR)).toBeGreaterThan(0.95);
    for (const [name, colour] of Object.entries(OTHERS)) expect(furIn(colour[0], colour[1], colour[2]), name).toBeLessThan(0.05);
  });

  it("changes alone", () => {
    for (const coat of Object.values(COATS)) {
      const pixels = new Uint8ClampedArray([...FUR, 255, ...Object.values(OTHERS).flatMap((colour) => [...colour, 255])]);
      dye(pixels, coat);
      expect([...pixels.slice(0, 3)]).not.toEqual([...FUR]);
      for (const [i, colour] of Object.values(OTHERS).entries())
        for (const [j, value] of colour.entries()) expect(Math.abs(pixels[4 * (i + 1) + j] - value)).toBeLessThan(6);
    }
  });

  it("stays the same with the hue, strength and light of the painting", () => {
    const pixels = new Uint8ClampedArray([...FUR, 200]);
    dye(pixels, { hue: 20, saturation: 1, light: 1 });
    for (const [i, value] of [...FUR, 200].entries()) expect(Math.abs(pixels[i] - value)).toBeLessThan(2);
  });
});
