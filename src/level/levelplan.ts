// Where the stops of a level stand on the screen: in a row along a hilly path, or, on a screen held upright, to and fro from the top
// to the bottom; if they would get too small so, in two rows of three. The next one is larger, and there is room above each for the fox. Knows no browser.

export interface Stop {
  readonly x: number;
  readonly y: number;
  readonly radius: number;
}

export interface LevelPlan {
  readonly stops: readonly Stop[];
  /** How high the standing fox is. */
  readonly fox: number;
  /** The way from the first to the last, for an SVG. */
  readonly path: string;
}

/** For the name below a picture, in CSS pixels. */
export const LABEL = 24;
/** So much larger the next one is. */
export const LARGER = 1.22;
/** In radii of the others: the fox, the hills of the path, and the largest radius, in pixels. */
const FOX = 1.55;
const HILLS = 1.1;
const LARGEST = 88;
/** Of the slot of each stop: how wide its picture is. */
const WIDE = 0.9;
/** How far up each stands on the hills, from 0 to 1. */
const UPS = [0.15, 0.75, 0.3, 0.95, 0.4, 0.85] as const;
/** Upright: in which parts of the width they stand. */
const SIDES = [0.29, 0.71] as const;
/** In pixels: smaller ones a small finger would miss, and nobody could make out the pictures. */
const SMALLEST = 42;
const COLUMNS = 3;

/** `width` and `height`: the room between the title and the words. `next`: which one is large. */
export function planLevel(width: number, height: number, count: number, next: number | undefined): LevelPlan {
  if (width >= height) return inARow(width, height, count, next);
  const plan = toAndFro(width, height, count, next);
  return plan.fox / FOX >= SMALLEST ? plan : inRows(width, height, count, next);
}

const sizeOf = (i: number, next: number | undefined, radius: number) => (i === next ? LARGER * radius : radius);

function inARow(width: number, height: number, count: number, next: number | undefined): LevelPlan {
  // The fox and the largest picture need this much of the height, in radii.
  const high = FOX + 2 * LARGER;
  const slot = width / count;
  const radius = Math.max(0, Math.min(LARGEST, (WIDE * slot) / (2 * LARGER), (height - LABEL) / (high + 0.25)));
  const spare = height - LABEL - high * radius;
  const hills = Math.min(spare, HILLS * radius);
  // What is left is shared out above and below, so all stands in the middle.
  const low = height - LABEL - LARGER * radius - (spare - hills) / 2;
  const stops = Array.from({ length: count }, (_, i) => ({ x: (i + 0.5) * slot, y: low - UPS[i % UPS.length] * hills, radius: sizeOf(i, next, radius) }));
  return { stops, fox: FOX * radius, path: pathOf(stops) };
}

function toAndFro(width: number, height: number, count: number, next: number | undefined): LevelPlan {
  // The one two before stands above, and between them there have to be its name and the fox: so two steps are as high as one stop with all of that.
  const high = FOX + 2 * LARGER;
  const steps = (count - 1) / 2;
  const radius = Math.max(0, Math.min(LARGEST, (WIDE * width) / (4 * LARGER), (height / (steps + 1) - LABEL) / high));
  const one = high * radius + LABEL;
  const step = Math.min((height - one) / Math.max(1, count - 1), 0.75 * one);
  const top = (height - one - step * (count - 1)) / 2 + (FOX + LARGER) * radius;
  const stops = Array.from({ length: count }, (_, i) => ({ x: SIDES[i % 2] * width, y: top + i * step, radius: sizeOf(i, next, radius) }));
  return { stops, fox: FOX * radius, path: pathOf(stops) };
}

/** The second row goes back, so the path never crosses anything. */
function inRows(width: number, height: number, count: number, next: number | undefined): LevelPlan {
  const high = FOX + 2 * LARGER;
  const rows = Math.ceil(count / COLUMNS);
  const slot = width / COLUMNS;
  const radius = Math.max(0, Math.min(LARGEST, (WIDE * slot) / (2 * LARGER), (height / rows - LABEL) / high));
  const row = Math.min(height / rows, 1.3 * (high * radius + LABEL));
  const top = (height - rows * row) / 2;
  const stops = Array.from({ length: count }, (_, i) => {
    const [at, along] = [Math.floor(i / COLUMNS), i % COLUMNS];
    const x = ((at % 2 === 0 ? along : COLUMNS - 1 - along) + 0.5) * slot;
    return { x, y: top + (at + 1) * row - LABEL - LARGER * radius, radius: sizeOf(i, next, radius) };
  });
  return { stops, fox: FOX * radius, path: pathOf(stops) };
}

/** Bends softly from one to the next. */
export function pathOf(stops: readonly Stop[]): string {
  return stops
    .map(({ x, y }, i) => {
      if (i === 0) return `M${x.toFixed(1)} ${y.toFixed(1)}`;
      const before = stops[i - 1];
      const isWide = Math.abs(x - before.x) >= Math.abs(y - before.y);
      const [a, b] = isWide ? [`${((x + before.x) / 2).toFixed(1)} ${before.y.toFixed(1)}`, `${((x + before.x) / 2).toFixed(1)} ${y.toFixed(1)}`] : [`${before.x.toFixed(1)} ${((y + before.y) / 2).toFixed(1)}`, `${x.toFixed(1)} ${((y + before.y) / 2).toFixed(1)}`];
      return `C${a} ${b} ${x.toFixed(1)} ${y.toFixed(1)}`;
    })
    .join("");
}
