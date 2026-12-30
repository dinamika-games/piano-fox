// Where all is in "Echo valley": the fox on its hill on the left, the hill of those who listen on the right, and between them, in the air, the
// tones, one bubble for each. Knows no browser.

interface Point {
  x: number;
  y: number;
}

/** All in CSS pixels, from the upper left corner of the room for the game. */
export interface ValleyPlan {
  /** How high the fox is, and where it stands. */
  fox: number;
  stands: Point;
  /** The ridge from the left to the right, also a little outside of the screen. */
  ridge: readonly Point[];
  /** Each listener has a seat; so wide is each. */
  seats: readonly Point[];
  seat: number;
  /** To hear it once more: its left upper corner. */
  button: Point & { size: number };
  /** Here are the bubbles. */
  air: { left: number; right: number; top: number; bottom: number };
}

/** The bar with the pause. Upright, the words stand below it. */
const BAR = 50;
const WORDS = 48;
const NARROW = 500;
const GAP = 10;
/** Of the room between the bar and the keys. */
const FOX = { share: 0.34, least: 52, largest: 200 } as const;
const BUTTON = { share: 0.16, least: 60, largest: 96 } as const;
const HILL = 0.16;
/** Of the width: the fox may not take more, and here are the two tops and the seats. */
const WIDEST_FOX = 0.24;
const TOPS = { left: 0.12, right: 0.8 } as const;
const SEATS = { from: 0.56, to: 0.99 } as const;
/** How high a listener may be, in heights of the fox. */
const LISTENER = 0.62;
/** Bubbles: the largest radius, and so far from one to the next at most, in radii. */
const BUBBLE = { largest: 42, least: 9, apart: 3.4, closest: 2.7 } as const;

/** `below`: so high are the keys at the bottom. */
export function planValley({ width, height }: { width: number; height: number }, below: number, listeners: number): ValleyPlan {
  const isUpright = width < NARROW && height > width;
  const top = BAR + (isUpright ? WORDS : 0);
  const ground = height - below;
  const room = Math.max(1, ground - top);
  const fox = Math.max(FOX.least, Math.min(FOX.largest, FOX.share * room, WIDEST_FOX * width));
  const high = HILL * room;
  const ridgeAt = (x: number) => ground - high * (0.55 + 0.45 * Math.cos((2 * Math.PI * (x / width - TOPS.left)) / (TOPS.right - TOPS.left)));
  const at = (x: number) => ({ x, y: ridgeAt(x) });
  const seat = ((SEATS.to - SEATS.from) * width) / listeners;
  const seats = Array.from({ length: listeners }, (_, i) => at(SEATS.from * width + (i + 0.5) * seat));
  const stands = at(Math.max(0.62 * fox, TOPS.left * width));
  const button = Math.min(BUTTON.largest, Math.max(BUTTON.least, BUTTON.share * Math.min(width, height)));
  return {
    fox, stands, seats, seat,
    button: { x: width - button - 4, y: 4, size: button },
    ridge: Array.from({ length: 29 }, (_, i) => at(((i - 2) / 24) * width)),
    // Upright, there is little room beside the fox, but much above it.
    air: {
      left: isUpright ? GAP : stands.x + 0.75 * fox, right: width - GAP, top: Math.max(top, button + 4) + GAP,
      bottom: Math.min(...seats.map(({ y }) => y)) - (isUpright ? 1 : LISTENER) * fox - GAP,
    },
  };
}

/** How high an animal is beside the fox, in heights of the fox, so that it fits on its seat. `size` as in `THINGS`. */
export const listenerSize = ({ fox, seat }: ValleyPlan, [wide, high]: readonly [number, number]): number => Math.min((LISTENER * fox) / high, seat / wide);

/** Where a key is from the left to the right, in white keys: a black one lies between two. So one can count off the height of a bubble on the keys. */
export function stepOf(key: number): number {
  const whites = [0, 0.5, 1, 1.5, 2, 3, 3.5, 4, 4.5, 5, 5.5, 6];
  return 7 * Math.floor(key / 12) + whites[key % 12];
}

/** `heights`: whether they tell how high the tones are; without it, all are in one row. */
export function bubblesFor({ air }: ValleyPlan, keys: readonly number[], heights: boolean): { radius: number; places: Point[] } {
  const steps = keys.map(stepOf);
  const [low, high] = [Math.min(...steps), Math.max(...steps)];
  const width = air.right - air.left;
  const tall = Math.max(1, air.bottom - air.top);
  const radius = Math.max(BUBBLE.least, Math.min(BUBBLE.largest, width / (keys.length * BUBBLE.closest), 0.2 * tall));
  const apart = Math.min(BUBBLE.apart * radius, (width - 2 * radius) / Math.max(1, keys.length - 1));
  const step = heights && high > low ? Math.min(radius, (tall - 2 * radius) / (high - low)) : 0;
  const middle = { x: (air.left + air.right) / 2, y: (air.top + air.bottom) / 2 };
  return { radius, places: steps.map((one, i) => ({ x: middle.x + (i - (keys.length - 1) / 2) * apart, y: middle.y - (one - (low + high) / 2) * step })) };
}
