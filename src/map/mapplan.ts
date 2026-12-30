// Where the ten levels of a world stand on the map: along a hilly path from the left to the right, in one row, or in several which go to and fro. Knows no browser.

import { LARGER, pathOf, type Stop } from "../level/levelplan.ts";

export interface MapPlan {
  readonly stops: readonly Stop[];
  /** How high the standing fox is. */
  readonly fox: number;
  /** The way from the first to the last, for an SVG. */
  readonly path: string;
}

/** In radii: the fox, and how far the stars reach below the picture. */
const FOX = 1.55;
export const STARS = 0.42;
/** In CSS pixels. */
const LARGEST = 66;
const GAP = 7;
/** Another row has to make them clearly larger, as the way is easier to follow in one. */
const CLEARLY = 1.12;
/** In radii: more would only be a jagged path. */
const HILLS = 1.5;

/** `next`: which one is larger, with the fox on it. */
export function planMap(width: number, height: number, count: number, next: number | undefined): MapPlan {
  let best = { rows: 1, radius: 0 };
  for (let rows = 1; rows <= count; rows++) {
    const radius = largest(width, height / rows, Math.ceil(count / rows), count > Math.ceil(count / rows));
    if (radius > CLEARLY * best.radius) best = { rows, radius };
  }
  const { rows, radius } = best;
  const columns = Math.ceil(count / rows);
  const [edge, slot] = slotOf(width, columns, radius);
  const hills = hillsOf(height / rows, radius);
  // Not too far apart on a large screen.
  const row = Math.min(height / rows, 1.35 * (highOf(radius) + hills));
  const top = (height - rows * row) / 2;
  const stops = Array.from({ length: count }, (_, i): Stop => {
    const [at, along] = [Math.floor(i / columns), i % columns];
    const x = edge + slot * (at % 2 === 0 ? along : columns - 1 - along);
    const spare = row - highOf(radius) - hills;
    const y = top + (at + 1) * row - spare / 2 - (STARS + LARGER) * radius - (i % 2 === 0 ? 0 : hills);
    return { x, y, radius: i === next ? LARGER * radius : radius };
  });
  return { stops, fox: FOX * radius, path: pathOf(stops) };
}

/** The fox stands above each, and the stars are below. */
const highOf = (radius: number) => (FOX + 2 * LARGER + STARS) * radius;
const hillsOf = (row: number, radius: number) => Math.max(0, Math.min(HILLS * radius, row - highOf(radius)));

/** The first and the last one just fit; `[from the edge, between two]`. */
function slotOf(width: number, columns: number, radius: number): [edge: number, slot: number] {
  const slot = Math.min((width - 2 * LARGER * radius) / Math.max(1, columns - 1), 4.2 * radius);
  return [(width - slot * (columns - 1)) / 2, slot];
}

function largest(width: number, row: number, columns: number, hasMoreRows: boolean): number {
  for (let radius = LARGEST; radius > 0; radius--) {
    if (highOf(radius) > row || 2 * LARGER * radius > width) continue;
    const [, slot] = slotOf(width, columns, radius);
    const near = (LARGER + 1) * radius + GAP;
    // Beside each other they stand on hills of different height; the one after the next one is as high again.
    if (columns > 1 && Math.hypot(slot, hillsOf(row, radius)) < near) continue;
    if (columns > 2 && 2 * slot < near) continue;
    // The fox does not cover its neighbours.
    if (!hasMoreRows && columns > 1 && slot < 1.5 * radius) continue;
    return radius;
  }
  return 0;
}
