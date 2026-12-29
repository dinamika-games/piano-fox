// The sprites of the fox, without a browser: which frame when, and whether the files fit together.

import { existsSync, readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { COATS, dye, furIn } from "../src/game/coat.ts";
import { frameAt, heldAt, jumpAt, PAWS, placeFrame, readSprite, secondsOf, secondsUntil, shapeOf, sheetFor, type Shape, type Sprite } from "../src/game/sprite.ts";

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

describe("a jump", () => {
  const frames = [1, 1, 2, 2, 1, 1].map((duration) => ({ duration, paws: {} }));
  const sheet = { image: "jump-400.webp", height: 400, size: [20, 20] as const, frames: frames.map(() => cell) };
  const sprite = made({ name: "jump", loop: false, beats: 1, still: 3, moments: { takeOff: 2, landing: 4 }, frames, sheets: [sheet] });

  it.each([[0.5, 0.25], [0.75, 0.4], [1.2, 0.5], [0.75, 1.1], [60 / 77, 1 / 3]])("lands exactly in time, with a beat of %f s and a flight of %f s", (secondsPerBeat, flight) => {
    const landing = 7.1;
    const at = (seconds: number) => jumpAt(sprite, seconds, { secondsPerBeat, takeOff: landing - flight, landing }).frame;
    expect(at(landing - 1e-6)).toBe(3);
    expect(at(landing)).toBe(4);
    expect(at(landing - flight - 1e-6)).toBe(1);
    expect(at(landing - flight)).toBe(2);
    expect(at(landing - 10)).toBe(0);
    expect(at(landing + 10)).toBe(5);
    // It crouches for a quarter of the beat.
    expect(secondsUntil(sprite, "takeOff", secondsPerBeat)).toBeCloseTo(secondsPerBeat / 4);
    expect([-0.24, -0.13, -0.12].map((beats) => at(landing - flight + beats * secondsPerBeat))).toEqual([0, 0, 1]);
  });

  it("is higher if it is long, but not on the ground", () => {
    const lift = (seconds: number) => jumpAt(sprite, seconds, { secondsPerBeat: 1, takeOff: 1, landing: 2, higher: 0.4 }).lift;
    expect([0.9, 1, 1.25, 1.5, 2, 2.1].map(lift)).toEqual([0, 0, expect.closeTo(0.3), expect.closeTo(0.4), 0, 0]);
  });

  it("shows only two pictures to people who asked for less motion", () => {
    const at = (seconds: number) => jumpAt(sprite, seconds, { secondsPerBeat: 1, takeOff: 1, landing: 2, higher: 0.4, still: true });
    expect([0.9, 1.1, 1.9, 2].map(at)).toEqual([{ frame: 5, lift: 0 }, { frame: 3, lift: 0 }, { frame: 3, lift: 0 }, { frame: 5, lift: 0 }]);
  });

  it("refuses what is no jump", () => {
    expect(() => jumpAt(made(), 0, { secondsPerBeat: 1, takeOff: 0, landing: 1 })).toThrow("takeOff");
    expect(() => jumpAt(sprite, 0, { secondsPerBeat: 1, takeOff: 1, landing: 1 })).toThrow(RangeError);
    expect(() => made({ moments: { landing: 9 } })).toThrow("moments");
    expect(() => made({ travel: 0 })).toThrow("travel");
  });
});

describe("a pose which is held", () => {
  const frames = [1, 1, 1, 1, 1].map((duration) => ({ duration, paws: {} }));
  const sheet = { image: "listen-400.webp", height: 400, size: [20, 20] as const, frames: frames.map(() => cell) };
  const pose = made({ name: "listen", loop: false, beats: 5, still: 2, moments: { held: 1, leaves: 4 }, frames, sheets: [sheet] });
  const at = (seconds: number, released?: number) => heldAt(pose, seconds, { secondsPerBeat: 1 }, released);

  it("goes on until it is released, and then gets up", () => {
    expect([0, 1, 2, 3, 4, 5, 6, 7, 100].map((seconds) => at(seconds))).toEqual([0, 1, 2, 3, 1, 2, 3, 1, 1]);
    expect([6.9, 7, 7.9, 8].map((seconds) => at(seconds, 7))).toEqual([3, 4, 4, undefined]);
  });

  it("shows only the pose to people who asked for less motion", () => {
    expect([0, 3, 50].map((seconds) => heldAt(pose, seconds, { secondsPerBeat: 1, still: true }))).toEqual([2, 2, 2]);
  });
});

describe("the shape of a pose", () => {
  const shaped = (shape: Shape) => made({ frames: [1, 1, 1].map((duration) => ({ duration, paws: {}, shape })) });
  const where = (shape: Shape, [x, y]: readonly [number, number]) => {
    const [a, b, c, d, e, f] = shapeOf(shaped(shape), 0, [100, 300], 80)!;
    return [a * x + c * y + e, b * x + d * y + f].map((value) => Math.round(value * 1000) / 1000);
  };

  it("is held at the feet", () => {
    expect(shapeOf(made(), 0, [100, 300], 80)).toBeUndefined();
    expect(where([0.8, 0, 7], [100, 300])).toEqual([100, 300]);
    expect(where([1, 0.25, 0], [100, 300])).toEqual([100, 280]);
  });

  it("gets lower and wider, and leans to the right", () => {
    expect(where([0.8, 0, 0], [110, 200])).toEqual([111, 220]);
    expect(where([1, 0, 90], [100, 200])).toEqual([200, 300]);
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
    ["a shape which is none", { frames: [1, 1, 1].map((duration) => ({ duration, paws: {}, shape: [0, 0, 0] as const })) }],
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

describe("the movements", () => {
  const read = (name: string) => readSprite(JSON.parse(readFileSync(fileURLToPath(new URL(`../public/fox/${name}.json`, import.meta.url)), "utf8")));

  it.each(["jump", "stumble", "wobble", "dig", "cheer", "yawn", "listen", "detective"])("%s begins and ends standing", (name) => {
    const sprite = read(name);
    const [{ paws }] = read("stand").frames;
    expect(sprite.loop).toBe(false);
    expect(sprite.frames[0].paws).toEqual(paws);
    for (const frame of [sprite.frames[0], sprite.frames.at(-1)]) expect(frame?.shape).toBeUndefined();
    expect(sprite.frames[sprite.frames.length - 1].paws).toEqual(paws);
  });

  it("run gallops as dogs do: hind paws, then forepaws, then in the air, twice for each beat", () => {
    const { frames, loop, beats, travel } = read("run");
    expect([loop, beats]).toEqual([true, 1]);
    const stride = frames.length / 2;
    const lands = (paw: (typeof PAWS)[number]) => frames.findIndex((frame, i) => paw in frame.paws && !(paw in frames[(i + frames.length - 1) % frames.length].paws)) % stride;
    expect(lands("front-far")).toBe(0);
    const order = [...PAWS].sort((a, b) => lands(a) - lands(b));
    expect(order).toEqual(["front-far", "front-near", "hind-near", "hind-far"]);
    expect(frames.slice(lands("front-near"), lands("hind-near")).some((frame) => Object.keys(frame.paws).length === 0)).toBe(true);
    // A paw on the ground goes back just as fast as the ground.
    for (const [i, frame] of frames.entries())
      for (const paw of PAWS) {
        const [here, there] = [frame.paws[paw], frames[(i + 1) % frames.length].paws[paw]];
        if (here && there) expect(Math.abs(there[0] - here[0] + travel! / frames.length)).toBeLessThan(0.03);
      }
  });

  it("jump leaves the ground at the take-off, and touches it again at the landing", () => {
    const { frames, moments } = read("jump");
    const { takeOff, landing } = moments!;
    expect(Object.keys(frames[takeOff].paws).sort()).toEqual(["hind-far", "hind-near"]);
    for (const frame of frames.slice(takeOff + 1, landing)) expect(frame.paws).toEqual({});
    expect(Object.keys(frames[landing].paws).sort()).toEqual(["front-far", "front-near"]);
  });

  it("keep to the budget of docs/FOX.md", () => {
    const directory = fileURLToPath(new URL("../public/fox/", import.meta.url));
    for (const [height, most] of [["412", 3.5e6], ["206", 1.5e6]] as const) {
      const files = readdirSync(directory).filter((file) => file.endsWith(`-${height}.webp`));
      expect(files.reduce((sum, file) => sum + readFileSync(directory + file).length, 0)).toBeLessThan(most);
    }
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
