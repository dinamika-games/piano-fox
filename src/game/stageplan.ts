// Shares out the screen for a game: where the music is, how high the meadow, how large the fox and the beat.
// Legibility goes first (DESIGN.md, section 7): the landscape gets only what the notes do not need, and the fox
// covers neither the next note nor a finger. Knows no browser.

import { LOWEST_TAPPED } from "./helpplan.ts";
import { COMFORTABLE, type Device, type Layout, planLayout, planScreen, type Room, SMALLEST } from "../music/layout.ts";
import type { SeenNote } from "../music/sheet.ts";
import type { Box } from "../music/staff.ts";
import type { Song } from "../music/song.ts";
import type { Hand } from "../music/abc.ts";

export interface StageOptions {
  /** Without a song, as in *Hide and seek*, the landscape gets all. */
  song?: Song;
  /** What may be played without a stop, as indices of `song.phrases`; and the one which is played now. */
  phrases: readonly number[];
  phrase: number;
  /** All of them are played without a stop, as in the concert: also a phone then shows what comes. */
  whole: boolean;
  fingers: boolean;
  rhythm?: Hand;
  /** As in `LayoutOptions`. */
  room?: Room;
  /** As in `GameKind`. */
  upright?: boolean;
  /** In CSS pixels: the notes leave so much free at the bottom, for keys on the screen. */
  least?: number;
  /** In CSS pixels, from the most to the least: so much ground the help would like. It gets it only if this changes nothing for the notes. */
  wishes?: readonly number[];
}

export interface StagePlan {
  device: Device;
  /** Please turn the phone. Nothing else counts then. */
  turn: boolean;
  /** At the top, for the buttons and the note heard last. */
  bar: number;
  /** Below the bar. Empty without a song. */
  music: { width: number; height: number };
  /** For the sheet, as in `LayoutOptions`. */
  tight: boolean;
  /** Which phrases are on the sheet: on a phone, only the present one, unless they are played without a stop. */
  shown: readonly number[];
  /** From the bottom of the screen up to the highest tree: here are no notes. */
  ground: number;
  /** So much of the ground is meant for the keyboard and the hands; 0 on a phone. What fits there: `helpplan.ts`. */
  help: number;
  /** The width of the visible beat, which hangs down from the top as far as nothing is there. */
  beat: number;
}

/** Of the height of the screen: so much meadow we would like, and then less and less. */
const GROUNDS = [0.2, 0.17, 0.14, 0.11, 0.08, 0.05];
/** Without music. */
const ONLY_GROUND = 0.5;
/** The notes may get so much smaller for the meadow, as long as they are comfortable. */
const SMALLER = 0.85;
const LARGEST_BEAT = 132;
/** A screen held upright which is less wide than this is a phone, as in `planScreen`. */
const NARROW = 500;

/** `width` and `height` are without what the notch covers. */
export function planStage(width: number, height: number, { song, phrases, phrase, whole, fingers, rhythm, room, upright = false, least: lowest = 0, wishes = [] }: StageOptions): StagePlan {
  const { device, turn, bar, music, hands } = planScreen(width, height, rhythm !== undefined || song === undefined, upright || rhythm !== undefined || song === undefined);
  /** On a phone held upright, a staff needs all the width it can get. */
  const isNarrow = upright && rhythm === undefined && width < NARROW && width < height;
  // NOTE: On larger screens the whole song stays there, so that no line changes its place when a phrase is won.
  const shown = (device === "phone" || isNarrow) && !whole ? [phrase] : phrases;
  if (song === undefined) {
    return { device, turn: false, bar, music: { width, height: 0 }, tight: false, shown: [], ground: Math.round(ONLY_GROUND * height), help: hands, beat: LARGEST_BEAT };
  }
  const layoutWith = (ground: number, tight = false) => planLayout(song, { phrases: shown, fingers, rhythm, room, device, width: music.width, height: height - bar - ground, tight });
  const grounds = GROUNDS.map((share) => Math.round(Math.max(share * height, hands, lowest)));
  // On a phone, the notes of world 5 may need all there is.
  const isTight = device === "phone" && lowest < grounds[grounds.length - 1] && layoutWith(grounds[grounds.length - 1]).tooLarge;
  if (isTight) grounds.push(lowest);
  const least = layoutWith(grounds[grounds.length - 1]);
  const isGood = (layout: Layout) =>
    layout.ahead === least.ahead &&
    layout.fingers === least.fingers &&
    layout.tooLarge === least.tooLarge &&
    layout.lines.length <= least.lines.length &&
    layout.lineDistance >= Math.min(least.lineDistance, Math.max(COMFORTABLE, SMALLER * least.lineDistance));
  const usual = grounds.find((ground) => isGood(layoutWith(ground))) ?? grounds[grounds.length - 1];
  const wanted = layoutWith(usual);
  const isSame = ({ lineDistance, lines, slots, ahead, fingers, tooLarge }: Layout) =>
    lineDistance === wanted.lineDistance && lines.length === wanted.lines.length && slots.length === wanted.slots.length && ahead === wanted.ahead && fingers === wanted.fingers && tooLarge === wanted.tooLarge;
  // With two staffs, the keys to be tapped leave too little: then the fox stands lower, before the notes get small or the fingers go.
  const isBoth = rhythm === undefined && song.written.hands.length > 1;
  const isShort = device === "phone" && lowest > 0 && !whole && isBoth;
  let close = isShort ? { ground: lowest, layout: layoutWith(lowest, true) } : undefined;
  // Some bars of world 5: a little lower keys, before the notes get very small.
  const lower = Math.min(lowest, LOWEST_TAPPED);
  if (close !== undefined && (close.layout.tooLarge || close.layout.lineDistance < SMALLEST)) close = { ground: lower, layout: layoutWith(lower, true) };
  const tight = close !== undefined && isEasier(close.layout, wanted);
  const found = tight ? close!.ground : wishes.find((wish) => wish > usual && !wanted.tooLarge && isSame(layoutWith(wish))) ?? usual;
  const layout = layoutWith(found, tight);
  const free = Math.max(0, layout.slots[0].y);
  return {
    device, bar, shown,
    // Many short notes do not fit upright.
    turn: turn || (layout.tooLarge && width < height) || (isNarrow && !layout.ahead),
    music: { width: music.width, height: height - bar - found },
    tight,
    ground: found,
    help: hands,
    beat: Math.round(Math.min(LARGEST_BEAT, bar + free)),
  };
}

/** What counts most comes first, as in `planLayout`. */
function isEasier(one: Layout, other: Layout): boolean {
  const worth = ({ ahead, tooLarge, fingers, lineDistance }: Layout) => [Number(ahead), Number(!tooLarge), Number(fingers), lineDistance];
  const [here, there] = [worth(one), worth(other)];
  const i = here.findIndex((value, n) => value !== there[n]);
  return i >= 0 && here[i] > there[i];
}

/** How high the fox stands, in distances of the lines: as we like it, and the least which one can still make out. */
const FOX_HEIGHT = 3.2;
const LEAST_FOX = 2.2;
/**
 * So far right of the middle of the note head the fox stands, in distances of the lines: then the stem comes out
 * behind its neck, where the fox is low, and one sees how long the note is.
 */
export const FOX_BESIDE = 0.35;
/** What the standing fox covers, seen from its anchor and in its heights; measured on `public/fox/stand`. */
const SHAPE: readonly Box[] = [
  { x: -0.55, y: -0.73, width: 0.42, height: 0.73 },
  { x: -0.13, y: -0.45, width: 0.2, height: 0.45 },
  { x: 0.07, y: -1, width: 0.53, height: 0.56 },
  { x: 0.07, y: -0.45, width: 0.25, height: 0.45 },
];

/** Where the fox puts its paws on a note head. */
export function onHead({ x, y, height, lineDistance }: Pick<SeenNote, "x" | "y" | "height" | "lineDistance">): { x: number; y: number } {
  return { x: x + FOX_BESIDE * lineDistance, y: y - 0.42 * height };
}

/** In pixels: one height for all notes, so that it does not grow and shrink on its way. */
export function foxHeightFor(seen: readonly SeenNote[]): number {
  const [first] = seen;
  if (first === undefined) return 0;
  const { lineDistance } = first;
  const fits = (height: number) =>
    seen.every((note) => {
      const at = onHead(note);
      const shape = SHAPE.map((box) => ({ x: at.x + box.x * height, y: at.y + box.y * height, width: box.width * height, height: box.height * height }));
      // What was played already may be covered, and what is struck together lies below the fox.
      const heads = seen.filter(({ x, hand }) => hand === note.hand && x > note.x + note.width).map(({ x, y, width, height: tall }) => ({ x: x - width / 2, y: y - tall / 2, width, height: tall }));
      const obstacles = [...heads, ...seen.flatMap(({ fingers }) => fingers)];
      return !shape.some((part) => obstacles.some((box) => isOver(part, box)));
    });
  let height = FOX_HEIGHT;
  while (height > LEAST_FOX && !fits(height * lineDistance)) height -= 0.1;
  return Math.max(LEAST_FOX, height) * lineDistance;
}

const isOver = (a: Box, b: Box) => a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;

/** The painted landscape is so high, in its own pixels: from its lower edge to the top of the hills. */
export const PAINTED = 190;
/** So far, in shares of its height, each layer goes by for each beat of the music, the farthest first. */
export const DRIFTS = { far: 0.012, middle: 0.03, front: 0.07 } as const;

/** Along a rhythm, where the fox runs above the notes; all in distances of the lines. */
export interface Track extends Room {
  /** How high the fox is. */
  fox: number;
}
