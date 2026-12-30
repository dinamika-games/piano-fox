// "Snowed tracks": where the snow lies on the staff, and what it looks like. As it hides a note, it is always as high as the staff, wherever the
// note was: so it does not tell what is below it. All measures are in distances of the lines. Knows no browser. Why so: docs/GAMES.md.

/** So far above and below its staff the snow goes: over ties, too, and less than half of what is between two staffs. */
export const BEYOND = 1.7;
export const STAFF = 4;
/** So far it reaches to the left and the right of a head, if there is room; and so near to it at least, or the head would look out. */
const REACHES = { left: 1.5, right: 1.5, least: 0.85 } as const;
/** So far before the next head it ends, as an accidental may stand there. */
const FREE = 2.1;

export interface Drift {
  readonly left: number;
  readonly right: number;
}

/**
 * How far the snow over the head at `x` goes, in pixels. `d`: from one line to the next. `before` and `after`: the heads next to it on the same line
 * of music, and whether they lie under the snow as well: then the two touch. `last`: the last head to which this one is tied.
 */
export function driftOver(x: number, d: number, before?: { x: number; isUnder: boolean }, after?: { x: number; isUnder: boolean }, last = x): Drift {
  const left = before === undefined ? x - REACHES.left * d : before.isUnder ? (before.x + x) / 2 : Math.max((before.x + x) / 2, x - REACHES.left * d);
  if (after === undefined) return { left, right: last + REACHES.right * d };
  if (after.isUnder) return { left, right: (last + after.x) / 2 };
  return { left, right: Math.max(last + REACHES.least * d, Math.min(last + REACHES.right * d, after.x - FREE * d)) };
}

/** In distances of the lines: one bump of the snow. */
const BUMP = { wide: 1.1, high: 0.42 } as const;

/** The outline of it as a path of SVG: soft bumps above, and nearly flat below. */
export function outlineOf({ left, right }: Drift, top: number, bottom: number, d: number): string {
  const count = Math.max(1, Math.round((right - left) / (BUMP.wide * d)));
  const wide = (right - left) / count;
  const one = (value: number) => value.toFixed(1);
  const bumps = Array.from({ length: count }, (_, i) => {
    // Not all are equally high, or it would look stamped.
    const high = BUMP.high * d * (1 + 0.5 * ((i * 7) % 3) / 2);
    return `q${one(wide / 2)} ${one(-2 * high)} ${one(wide)} 0`;
  });
  return `M${one(left)} ${one(top)}${bumps.join("")}V${one(bottom)}q${one(-(right - left) / 2)} ${one(0.3 * d)} ${one(left - right)} 0Z`;
}
