// Where the burrows, the keys and the fox of "Hide and seek" are. Each burrow stands over its key, and the higher its tone, the
// further right and the further up the slope. So one sees which key it belongs to, and which one is higher. Knows no browser.

import { isBlack } from "../game/pianokeys.ts";

/** All in CSS pixels, from the upper left corner of the room for the game. */
export interface BurrowPlan {
  /** The strip with the keys, near the bottom. */
  keys: { left: number; top: number; width: number; height: number };
  /** The whole piano, small, below them: it tells where on a real piano these keys are. */
  piano: { x: number; y: number; width: number; height: number };
  /** For each tone, the threshold of its burrow. */
  burrows: ReadonlyMap<number, { x: number; y: number }>;
  /** The measure of the things in the burrows, as `foxHeight` of `createThing`: so high a burrow is. */
  size: number;
  fox: number;
  /** Where the fox waits, and where the button is with which one hears the call again. */
  rest: { x: number; y: number };
  button: { x: number; y: number; size: number };
  /** The row with the animals found. */
  row: { top: number; height: number };
}

/** The bar with the pause, and below it the row with the animals. */
const BAR = 50;
const ROW = { least: 18, share: 0.05, largest: 40 };
/** Of the height of the screen, and in pixels. */
const KEYS = { share: 0.24, least: 64, largest: 128 };
/** The whole piano: of the height of the screen, and in pixels; its largest width; and the way from it to the keys. */
const PIANO = { share: 0.035, least: 16, largest: 30, widest: 900, gap: 8 };
/** No white key is wider than this. */
const WIDEST = 300;
/** A burrow is so much wider than high, as in `things.json`. */
const BROAD = 1.874;
/** In heights of the fox: how wide it is, with some air around it. */
const FOX_WIDTH = 1.25;
const FOX = { share: 0.24, largest: 190, least: 44 };
/** A burrow is at least so high beside the fox, or the fox would dig in a molehill; and at most so high. */
const BURROW = { least: 0.8, largest: 1.15 };
/** How wide a burrow may be, in distances between two of them. The more they overlap, the steeper the slope. */
const OVERLAPS = [1, 1.15, 1.3, 1.5, 1.7, 2.2, 2.8];
/** So steep, the hole of the next one is free in any case. */
const STEEPEST = 0.8;
/** How much higher the next burrow stands, in heights of a burrow, where there is room. */
const GENTLE = 0.18;
const GAP = 8;

/** `all`: the tones which have a burrow in the end, from low to high. The burrows never move when others come. */
export function planBurrows({ width, height }: { width: number; height: number }, all: readonly number[]): BurrowPlan {
  const [low, high] = [all[0], all[all.length - 1]];
  const range = Array.from({ length: high - low + 1 }, (_, i) => low + i);
  const whites = range.filter((key) => !isBlack(key)).length || 1;
  // In widths of a white key, from the left end of the strip: a black key lies on the border of two.
  const middleOf = (key: number) => range.filter((one) => one < key && !isBlack(one)).length + (isBlack(key) ? 0 : 0.5);
  const middles = all.map(middleOf);
  const nearest = Math.min(...middles.slice(1).map((one, i) => one - middles[i]), all.length > 1 ? Infinity : 1);

  const row = { top: BAR, height: Math.min(ROW.largest, Math.max(ROW.least, ROW.share * height)) };
  const keysHeight = Math.min(KEYS.largest, Math.max(KEYS.least, KEYS.share * height));
  const pianoHeight = Math.min(PIANO.largest, Math.max(PIANO.least, PIANO.share * height));
  const keysTop = height - keysHeight - PIANO.gap - pianoHeight - 1;
  const pianoWidth = Math.min(PIANO.widest, width);
  const piano = { x: (width - pianoWidth) / 2, y: height - pianoHeight - 1, width: pianoWidth, height: pianoHeight };
  const ground = keysTop - GAP;
  const room = ground - row.top - row.height - GAP;

  let best: BurrowPlan | undefined;
  // Beside the burrows the fox takes from their width, in front of them from their height.
  for (const isBeside of [true, false]) {
    for (const overlap of OVERLAPS) {
      for (let fox = Math.min(FOX.largest, FOX.share * height); fox >= FOX.least; fox -= 2) {
        const side = isBeside ? FOX_WIDTH * fox : 0;
        const front = isBeside ? 0 : fox + GAP;
        // The outer burrows may reach beyond the ends of the strip.
        const beyond = Math.max(0, overlap * nearest - 1);
        const white = Math.min(WIDEST, (width - 2 * side) / (whites + beyond));
        const size = Math.min(BURROW.largest * fox, (overlap * nearest * white) / BROAD);
        const steep = Math.min(overlap - 1, STEEPEST);
        const used = size * (1 + steep * (all.length - 1)) + front;
        if (size < BURROW.least * fox || used > room) continue;
        if (best !== undefined && size <= best.size * 1.05) break;
        const rise = Math.max(steep, Math.min(GENTLE, (room - front - size) / size / Math.max(1, all.length - 1)));
        const strip = white * whites;
        const left = (width - strip) / 2;
        const edge = left - (beyond * white) / 2;
        // In front, in the first and in the last gap, so that they do not hide the trails.
        const gap = (i: number) => left + (all.length > 1 ? (middles[i] + middles[i + 1]) / 2 : 0.5) * white;
        best = {
          keys: { left, top: keysTop, width: strip, height: keysHeight },
          piano,
          burrows: new Map(all.map((key, i) => [key, { x: left + middles[i] * white, y: ground - front - i * rise * size }])),
          size, fox, row,
          rest: { x: isBeside ? Math.max(0.6 * fox, edge / 2) : Math.max(0.6 * fox, gap(0)), y: ground },
          button: { x: isBeside ? width - Math.max(0.6 * fox, edge / 2) : Math.min(width - 32, gap(Math.max(0, all.length - 2))), y: ground - 0.5 * fox, size: Math.max(56, Math.min(96, 0.62 * fox)) },
        };
        break;
      }
    }
  }
  if (best !== undefined) return best;
  // A window much too small for a game: at least nothing breaks.
  const white = width / whites;
  const size = Math.max(10, Math.min((nearest * white) / BROAD, room));
  return {
    keys: { left: 0, top: keysTop, width, height: keysHeight },
    piano,
    burrows: new Map(all.map((key, i) => [key, { x: middles[i] * white, y: ground }])),
    size, fox: Math.max(20, size), row, rest: { x: size, y: ground }, button: { x: width - 32, y: ground - 32, size: 56 },
  };
}
