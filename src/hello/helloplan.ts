// Where the picture of the keys, the hand, and the signs of these screens stand. Knows no browser.

import { groupsAround, HIGHEST_KEY, layKeys, LOWEST_KEY } from "../game/pianokeys.ts";
import { ASKED_KEYS } from "../hearing/tuning.ts";
import type { Box } from "../music/staff.ts";

export interface PianoPlan {
  piano: Box;
  keys: Box;
  /** The right hand, if there is room for it. */
  hand?: Box;
}

/** The part of the piano which is shown large. */
export const KEYS_SHOWN = groupsAround(ASKED_KEYS);

/** Of the hand: its width by its height. */
const HAND = 100 / 126;
const GAP = 12;
/** A white key may be so wide and so high, in CSS pixels, or it looks no longer like a key. */
const WIDEST_KEY = 58;
const HIGHEST = 230;
const SMALLEST_HAND = 90;

/** All in this room, from its left upper corner. The hand stands beside the keys, or below them if the room is high. */
export function planPiano(width: number, height: number): PianoPlan {
  const { whites } = layKeys(KEYS_SHOWN.from, KEYS_SHOWN.to);
  const beside = Math.min(height, 190);
  const hasSide = beside >= SMALLEST_HAND && width - HAND * beside - 2 * GAP >= whites * 26;
  const left = hasSide ? width - HAND * beside - 2 * GAP : width;
  const across = Math.min(left, whites * WIDEST_KEY);
  const small = Math.min(44, Math.max(18, across / 14, 0.16 * height));
  const belowRoom = hasSide ? 0 : Math.min(170, height - small - 2.2 * GAP - 4.2 * (across / whites));
  const hasBelow = belowRoom - GAP >= SMALLEST_HAND;
  const high = Math.max(24, Math.min(HIGHEST, 5 * (across / whites), height - small - 1.5 * GAP - (hasBelow ? belowRoom : 0)));
  const used = small + 1.5 * GAP + high + (hasBelow ? belowRoom : 0);
  const top = Math.max(0, (height - used) / 2);
  const total = across + (hasSide ? HAND * beside + 2 * GAP : 0);
  const x = (width - total) / 2;
  const plan: PianoPlan = {
    piano: { x, y: top, width: across, height: small },
    keys: { x, y: top + small + 1.5 * GAP, width: across, height: high },
  };
  if (hasSide) plan.hand = { x: x + across + 2 * GAP, y: (height - beside) / 2, width: HAND * beside, height: beside };
  else if (hasBelow) {
    const tall = belowRoom - GAP;
    // Below the keys which it plays.
    const middle = middleOf(ASKED_KEYS[2], plan.keys);
    plan.hand = { x: middle - (HAND * tall) / 2, y: top + small + 1.5 * GAP + high + GAP, width: HAND * tall, height: tall };
  }
  return plan;
}

/** The middle of this key on the large picture; the end of the picture if the key lies beyond it. */
export function middleOf(key: number, { x, width }: Box): number {
  const { keys, whites } = layKeys(KEYS_SHOWN.from, KEYS_SHOWN.to);
  const one = keys.find((each) => each.key === key);
  if (one === undefined) return key < KEYS_SHOWN.from ? x : x + width;
  return x + ((one.left + one.width / 2) * width) / whites;
}

/** The way from the key which was heard to the one we want, as an SVG path over the keys. */
export function arrowFrom(heard: number, wanted: number, keys: Box): string {
  const known = Math.min(HIGHEST_KEY, Math.max(LOWEST_KEY, heard));
  const [from, to] = [middleOf(known, keys), middleOf(wanted, keys)];
  const y = keys.y + 0.42 * keys.height;
  const side = to < from ? 1 : -1;
  const high = Math.min(0.36 * keys.height, 10 + 0.3 * Math.abs(to - from));
  const size = 9;
  return `M${from.toFixed(1)} ${y.toFixed(1)}Q${((from + to) / 2).toFixed(1)} ${(y - 2 * high).toFixed(1)} ${to.toFixed(1)} ${y.toFixed(1)}M${(to + side * size * 1.3).toFixed(1)} ${(y - size * 0.9).toFixed(1)}L${to.toFixed(1)} ${y.toFixed(1)}L${(to - side * size * 0.1).toFixed(1)} ${(y - size * 1.6).toFixed(1)}`;
}
