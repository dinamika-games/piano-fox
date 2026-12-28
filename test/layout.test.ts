// How the notes fit on a screen, without drawing them.

import { describe, expect, it } from "vitest";
import { extentOf, type Layout, planLayout, planScreen, SMALLEST, stepAt, viewsOf } from "../src/music/layout.ts";
import { barsOf } from "../src/music/notation.ts";
import { readSong, type Song } from "../src/music/song.ts";
import { EXAMPLES } from "../src/notes/examples.ts";

const names = Object.keys(EXAMPLES);
const songs = names.map((name) => readSong(name, EXAMPLES[name]));
const [world1, world2, world3, world4, world5] = songs;
const all = (song: Song) => song.phrases.map((_, i) => i);

function plan(song: Song, [width, height]: readonly [number, number], phrases = all(song), rhythm?: "right" | "left"): Layout {
  const screen = planScreen(width, height, rhythm !== undefined);
  return planLayout(song, { phrases, fingers: true, rhythm, device: screen.device, ...screen.music });
}

const PHONE = [854, 385] as const;
const SCREENS = { phone: PHONE, "tablet, sideways": [1280, 800], "tablet, upright": [800, 1280], computer: [1920, 1080] } as const;

describe("the screen", () => {
  it("asks to turn a phone which is upright, but not a tablet", () => {
    expect(planScreen(385, 854)).toMatchObject({ device: "phone", turn: true });
    expect(planScreen(385, 854, true)).toMatchObject({ turn: false, hands: 0 });
    expect(planScreen(854, 385)).toMatchObject({ device: "phone", turn: false, hands: 0 });
    expect(planScreen(800, 1280)).toMatchObject({ device: "tall", turn: false });
    expect(planScreen(1280, 800)).toMatchObject({ device: "wide", turn: false });
  });

  it("is shared out completely", () => {
    for (const [width, height] of Object.values(SCREENS)) {
      const { bar, music, hands } = planScreen(width, height);
      expect(bar + music.height + hands).toBe(height);
    }
  });
});

describe.each(Object.entries(SCREENS))("the notes on the %s", (_, size) => {

  it.each(songs.map((song) => [song.file, song] as const))("fit, are never too small, and show each bar once: %s", (_, song) => {
    for (const phrases of [all(song), ...all(song).map((phrase) => [phrase])]) {
      for (const rhythm of [undefined, ...song.written.hands.map(({ hand }) => hand)]) {
        const space = planScreen(size[0], size[1], rhythm !== undefined).music;
        const layout = plan(song, size, phrases, rhythm);
        expect(layout.tooLarge).toBe(false);
        expect(layout.lineDistance).toBeGreaterThanOrEqual(SMALLEST);
        for (const { x, y } of layout.slots) {
          expect(y).toBeGreaterThanOrEqual(0);
          expect(x + layout.slotWidth).toBeLessThanOrEqual(space.width + 0.01);
          expect(y + layout.slotHeight).toBeLessThanOrEqual(space.height + 0.01);
        }
        const written = [...new Set(phrases.map((phrase) => song.phrases[phrase].written))];
        const bars = (phrase: number) => layout.lines.filter((line) => line.phrase === phrase).flatMap(({ from, to }) => Array.from({ length: to - from }, (_, i) => from + i));
        for (const phrase of written) expect(bars(phrase)).toEqual(barsOf(song.written, phrase).map((_, i) => i));
        layout.steps.forEach(({ line }, step) => expect(layout.views[step]).toContain(line));
      }
    }
  });

  it("show the next line in time, for one hand up to world 2", () => {
    for (const song of [world1, world2]) expect(plan(song, size).ahead).toBe(true);
  });
});

describe("the arrangement", () => {
  it("follows the design: two lines sideways, one grand staff, up to four lines upright", () => {
    expect(new Set(plan(world1, SCREENS.computer).slots.map(({ y }) => y)).size).toBe(2);
    expect(new Set(plan(world3, SCREENS.computer).slots.map(({ y }) => y)).size).toBe(1);
    expect(plan(world1, SCREENS["tablet, upright"]).slots).toHaveLength(4);
  });

  it("shows a simple phrase as a whole on the phone", () => {
    expect(plan(world1, PHONE, [0]).lines).toEqual([{ phrase: 0, from: 0, to: 4 }]);
  });

  it("shows a rhythm also on a phone held upright, unless short notes make its bars wide", () => {
    const upright = (song: Song) => plan(song, [385, 854], all(song), song.written.hands[0].hand);
    for (const song of [world1, world2, world3]) expect(upright(song)).toMatchObject({ tooLarge: false, ahead: true });
    for (const song of [world4, world5]) expect(upright(song).tooLarge).toBe(true);
  });

  it("takes fewer bars instead of smaller notes", () => {
    const layout = plan(world5, PHONE, [1]);
    expect(layout.lines.length).toBeGreaterThan(1);
    expect(layout.lineDistance).toBeGreaterThanOrEqual(SMALLEST);
  });

  it("leaves out the fingers, and then the room for the fox, rather than to become too small", () => {
    const low = (height: number) => planLayout(world3, { phrases: all(world3), fingers: true, device: "phone", width: 830, height });
    expect(low(300)).toMatchObject({ fingers: false, tooLarge: false });
    expect(low(300).above).toBe(4 * low(300).lineDistance);
    expect(low(255)).toMatchObject({ fingers: false, tooLarge: false, lineDistance: SMALLEST });
    expect(low(255).above).toBeLessThan(4 * SMALLEST);
  });

  it("says so when nothing helps", () => {
    expect(planLayout(world3, { phrases: [0], fingers: true, device: "phone", width: 200, height: 100 }).tooLarge).toBe(true);
  });
});

describe("turning over", () => {
  const steps = (...lines: number[]) => lines.map((line, i) => ({ phrase: 0, start: i, line }));

  it("exchanges only the line which was left, and shows the next one before it is needed", () => {
    const { views, ahead } = viewsOf(steps(0, 1, 2, 3, 4), 2);
    expect(views).toEqual([[0, 1], [2, 1], [2, 3], [4, 3], [4, 3]]);
    expect(ahead).toBe(true);
  });

  it("never moves a line which is still needed, whatever the order", () => {
    const orders = [[0, 1, 0, 1, 2, 3], [0, 1, 2, 0, 1, 3], [0, 0, 1, 2, 1, 4, 3, 5, 0]];
    for (const order of orders) {
      for (const slots of [1, 2, 3, 4]) {
        const { views } = viewsOf(steps(...order), slots);
        for (let i = 1; i < views.length; i++) {
          expect(views[i]).toContain(order[i]);
          expect(new Set(views[i]).size).toBe(slots);
          for (const line of [order[i], order[i - 1]]) {
            const [before, after] = [views[i - 1].indexOf(line), views[i].indexOf(line)];
            if (before >= 0 && after >= 0) expect(after).toBe(before);
          }
        }
      }
    }
  });

  it("does not turn when a line is repeated", () => {
    expect(viewsOf(steps(0, 1, 0, 1), 2).views).toEqual([[0, 1], [0, 1], [0, 1], [0, 1]]);
  });

  it("knows when the next line cannot be seen in time", () => {
    expect(viewsOf(steps(0, 1), 1).ahead).toBe(false);
    expect(viewsOf(steps(0), 1).ahead).toBe(true);
  });

  it("finds the line of each note, also in a repeat with two endings", () => {
    const layout = plan(world2, PHONE);
    all(world2).forEach((phrase) => {
      for (const note of world2.phrases[phrase].notes) {
        const { line } = layout.steps[stepAt(layout, phrase, note.start)];
        const bars = layout.lines[line];
        const items = barsOf(world2.written, bars.phrase).slice(bars.from, bars.to).flat();
        expect(items.some((item) => item.kind === "notes" && item.notes.some(({ place }) => place.from === note.places[0].from))).toBe(true);
      }
    });
  });
});

describe("the estimate of the space", () => {
  // Measured in Chrome 159, in distances of the lines: what abcjs needs at least.
  it.each([
    [0, 0, 0, 4, 31.9, 3.1, 1.5, 0],
    [1, 0, 0, 5, 48.4, 3, 7.5, 0],
    [1, 0, 4, 5, 20.6, 2.5, 2.5, 0],
    [2, 0, 0, 3, 39.2, 6.1, 5.6, 7],
    [2, 1, 0, 3, 47.4, 3.1, 4.5, 7],
    [3, 0, 0, 3, 57.6, 2, 3.5, 4.5],
    [4, 0, 0, 4, 76.1, 6.6, 4, 9],
    [4, 1, 0, 4, 95.5, 2.5, 3.5, 10],
    [5, 0, 0, 6, 51.9, 8.1, 2.5, 5],
  ])("is not too low: example %i, phrase %i, bars %i to %i", (example, phrase, from, to, width, above, below, gap) => {
    const extent = extentOf(songs[example].written, { phrase, from, to }, { fingers: true });
    expect(extent.width).toBeGreaterThanOrEqual(width);
    expect(extent.above).toBeGreaterThanOrEqual(above);
    expect(extent.below).toBeGreaterThanOrEqual(below);
    expect(extent.gap).toBeGreaterThanOrEqual(gap);
  });
});
