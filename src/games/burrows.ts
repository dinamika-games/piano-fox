// Where the burrows, the keys and the fox of "Hide and seek" are: eight burrows in a row, each over its key. In front of them is a lane
// for the fox, and at the bottom are the keys. Knows no browser.

import { isBlack } from "../game/pianokeys.ts";
import { OCTAVE } from "../judge/drawncalls.ts";

/** All in CSS pixels, from the upper left corner of the room for the game. */
export interface BurrowPlan {
  keys: { left: number; top: number; width: number; height: number };
  /** The measure of the burrows, as `foxHeight` of `createThing`: so high one is. All have the same `ground`. */
  size: number;
  ground: number;
  /** From one burrow to the next. */
  step: number;
  fox: number;
  /** Where the fox goes along, and where it waits, from where one cannot take it for sitting at a burrow. */
  lane: number;
  rest: { x: number; y: number };
  /** Above the first and the last burrow. All are middles. */
  arrow: { size: number; y: number; left: number; right: number };
  button: { x: number; y: number; size: number };
}

/** The bar with the pause. */
const BAR = 50;
const GAP = 8;
const KEYS = { share: 0.24, least: 64, largest: 180 };
const WIDEST_KEY = 170;
/** A burrow is so much wider than high, as in `things.json`; and it may reach so far over the next ones, in distances between two. Its hole stays free. */
const BROAD = 1.874;
const OVERLAP = 1.4;
const FOX = { share: 0.24, largest: 180, least: 40 };
/** At most so much higher than a burrow. */
const FOX_OVER_BURROW = 1.6;
/** In heights of the fox: how wide it is, with some air around it; and so far its ears may reach over the foot of a burrow. */
const FOX_WIDTH = 1.35;
const EARS = 0.15;
/** Below this width, there is no room beside the burrows, and the fox waits below them. */
const NARROW = 600;
const BUTTON = { share: 0.16, least: 60, largest: 96 };

export function planBurrows({ width, height }: { width: number; height: number }): BurrowPlan {
  const count = OCTAVE.length;
  const isNarrow = width < NARROW;
  const wanted = Math.min(FOX.largest, FOX.share * height);
  const side = isNarrow ? 0 : FOX_WIDTH * wanted;
  const step = Math.min(WIDEST_KEY, (width - side) / count);
  const keysHeight = Math.min(KEYS.largest, Math.max(KEYS.least, KEYS.share * height));
  const top = height - keysHeight - 1;
  // Below the bar: a burrow, the fox in front of it, and on a narrow screen the waiting fox below that.
  const rows = 1 + (isNarrow ? 2 : 1) * FOX_OVER_BURROW * (1 - EARS);
  const size = Math.max(10, Math.min((OVERLAP * step) / BROAD, (top - BAR - 2 * GAP) / rows));
  const fox = Math.max(FOX.least, Math.min(wanted, FOX_OVER_BURROW * size));
  const way = fox * (1 - EARS);
  const left = side + (width - side - step * count) / 2;
  const below = top - GAP;
  const lane = isNarrow ? below - way : below;
  const ground = lane - way;
  const free = ground - size - BAR;
  const arrow = Math.min(120, Math.max(44, 0.8 * free));
  const button = Math.min(BUTTON.largest, Math.max(BUTTON.least, BUTTON.share * Math.min(width, height)));
  const arrowY = Math.max(BAR + arrow / 2, ground - size - GAP - arrow / 2);
  const isBesideButton = arrowY - arrow / 2 < button + GAP;
  return {
    keys: { left, top, width: step * count, height: keysHeight },
    size, ground, step, fox, lane,
    rest: { x: isNarrow ? width / 2 : left / 2, y: below },
    arrow: { size: arrow, y: arrowY, left: left + arrow / 2, right: Math.min(left + step * count, isBesideButton ? width - button - GAP : width) - arrow / 2 },
    button: { x: width - button / 2 - 4, y: button / 2 + 4, size: button },
  };
}

/** The middle of the burrow of this key. A black one of the octave has none, and lies between two. `undefined`: it is not within the octave. */
export function placeOf({ keys, step }: BurrowPlan, key: number, octave: readonly number[] = OCTAVE): number | undefined {
  if (key < octave[0] || key > octave[octave.length - 1]) return undefined;
  const below = octave.filter((one) => one < key).length;
  return keys.left + (below + (isBlack(key) ? 0 : 0.5)) * step;
}
