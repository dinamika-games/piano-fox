// Where the help stands: the picture of the keys and the two hands, all of it on the ground, where no notes are. If there is not
// enough room, there is less help, and never less to read (DESIGN.md, section 7). Knows no browser. Why so: docs/GAMES.md, "The help".

import type { Box } from "../music/staff.ts";

export interface HelpPlan {
  /**
   * The large keys: a part of the piano. Without a microphone, these are the keys to be tapped, and they are always there.
   * `undefined`: there is no room for them.
   */
  keys?: Box;
  /** The whole piano, small, above them. It tells where they are. */
  piano?: Box;
  /** One on each side. `undefined`: they are behind a button. */
  hands?: { left: Box; right: Box };
  /** So high it is, from the bottom of the screen: here is no room for words. */
  height: number;
}

export interface HelpOptions {
  width: number;
  height: number;
  /** As `StagePlan.ground`. */
  ground: number;
  /** So many white keys are shown large, and whether a finger shall tap them; none: `undefined`. */
  keys?: { whites: number; tapped: boolean };
  /** The whole piano may be needed, too. */
  piano: boolean;
  hands: boolean;
}

/** In CSS pixels. A finger needs 44, and black keys take the upper half of the white ones. */
export const LEAST_TAPPED = 52;
/** Only where the notes of both hands would get very small otherwise: `stageplan.ts`. */
export const LOWEST_TAPPED = 44;
const LARGEST_KEYS = 128;
/** The keys to look at may be smaller, and then need less room. */
const LEAST_SHOWN = 34;
const WIDEST_KEY = 96;
const WIDEST_SHOWN = 46;
/** So wide a white key to be tapped shall be if there is room, as `button` in style.css. */
const FINGER = 44;
/** The keys stand in the middle, the rest is for the hands and the friends of the concert. */
const MIDDLE = 0.66;
/** How high the whole piano is, as a part of the help, and from it to the large keys. */
const PIANO = { share: 0.17, least: 15, largest: 30 } as const;
export const GAP = 8;
/** Of the ground: on a phone held upright, words stand above the help. */
const UPRIGHT = 0.6;
const USUAL = 0.94;
/** As the picture of a hand in `hands.ts`. */
const HAND = { width: 100, height: 126, least: 88, largest: 176 } as const;

/** So much ground the help would like to have on a phone, if this costs the notes nothing. From the most to the least. */
export const HELP_WISHES: readonly number[] = [96, 88, 80, 72];

export function planHelp({ width, height, ground, keys, piano, hands }: HelpOptions): HelpPlan {
  const isNarrow = width < height && width < 500;
  const room = Math.max(0, (isNarrow ? UPRIGHT : USUAL) * ground);
  const plan: HelpPlan = { height: 0 };

  /** The keys of both hands need the sides as well, and the hands go behind the button. */
  const isWide = keys?.tapped === true && keys.whites * FINGER > MIDDLE * width;
  const high = Math.min(PIANO.largest, Math.max(PIANO.least, Math.round(PIANO.share * room)));
  const least = keys?.tapped ? (ground >= LOWEST_TAPPED ? Math.min(LEAST_TAPPED, ground) : LEAST_TAPPED) : LEAST_SHOWN;
  const hasBoth = piano && keys !== undefined && room >= least + GAP + high;
  if (keys !== undefined && (keys.tapped || hasBoth || (!piano && room >= least))) {
    const tall = Math.min(LARGEST_KEYS, Math.max(least, room - (hasBoth ? high + GAP : 0)));
    const most = isWide ? Math.min(width, keys.whites * FINGER) : MIDDLE * width;
    const wide = Math.min(most, keys.whites * (keys.tapped ? WIDEST_KEY : Math.min(WIDEST_SHOWN, 0.62 * tall)));
    plan.keys = { x: (width - wide) / 2, y: height - tall, width: wide, height: tall };
    plan.height = tall;
  }
  if (hasBoth && plan.keys !== undefined) {
    const wide = MIDDLE * width;
    plan.piano = { x: (width - wide) / 2, y: plan.keys.y - GAP - high, width: wide, height: high };
    plan.height += GAP + high;
  } else if (piano && !keys?.tapped && room >= PIANO.least - 1) {
    // Alone, it takes all the width, so that each key can still be told from the next one.
    const tall = Math.min(PIANO.largest, room);
    plan.piano = { x: 0, y: height - tall - 1, width, height: tall };
    plan.height = tall + 1;
  }
  if (hands && !(isWide && plan.keys !== undefined && plan.keys.width > MIDDLE * width + 1)) {
    const side = ((1 - MIDDLE) / 2) * width - 12;
    const tall = Math.min(HAND.largest, room, (side / HAND.width) * HAND.height);
    if (tall >= HAND.least) {
      const wide = (tall * HAND.width) / HAND.height;
      const at = (middle: number): Box => ({ x: middle - wide / 2, y: height - tall, width: wide, height: tall });
      const middle = ((1 - MIDDLE) / 4) * width;
      plan.hands = { left: at(middle), right: at(width - middle) };
      plan.height = Math.max(plan.height, isNarrow ? tall : 0);
    }
  }
  return plan;
}
