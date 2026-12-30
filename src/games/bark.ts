// Where all stands in "Woodpecker": three boards, one below the other, the tree with the bird, and the fox. Knows no browser.
// The notes come first: they are as large as three of them fit, and the tree gets what is left.

import type { Point } from "../game/foxactor.ts";

/** All in distances of the lines. A board: from its upper edge to the line of the rhythm, and from there to its lower edge, with the answers to the claps. */
const ABOVE = 5.2;
const BELOW = 3.8;
export const BOARD = ABOVE + BELOW;
/** Between two boards, for the cords. */
const GAP = 0.7;
/** The distance of the lines, in CSS pixels: larger ones only take the place of the tree; smaller ones, nobody can read. */
const LARGEST = 20;
const SMALLEST = 9;
/** For the buttons and the words. */
const BAR = 50;
const WORDS_BELOW = 500;
const WORDS = 54;
/** The visible beat: as a part of the shorter side, and at most, in CSS pixels. */
const BEAT = 0.25;
const LARGEST_BEAT = 132;
/** On a wide screen: so much of its width belongs to the tree. */
const TREE = 0.27;
/** `woodpecker` in things.json, in heights of the fox beside it. */
const BIRD = { width: 0.74, height: 0.95 } as const;
const LARGEST_FOX = 150;

export interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface Tree {
  lineDistance: number;
  /** How large the visible beat in the upper right corner is, so that it covers neither the bird nor a board. */
  beat: number;
  boards: readonly Box[];
  /** The height of the line of the rhythm in each. */
  lines: readonly number[];
  /** The middle of the foot of the picture with the bird, and the height of a fox beside which it has its size. */
  bird: Point & { fox: number };
  /** Down to here goes the trunk. */
  ground: number;
  fox: Point & { height: number };
}

/** `wide`: how wide the widest rhythm is, in distances of the lines. */
export function planTree({ width, height }: { width: number; height: number }, wide: number): Tree {
  const isUpright = height > width;
  const across = isUpright ? width : (1 - TREE) * width;
  const beat = Math.round(Math.min(LARGEST_BEAT, BEAT * Math.min(width, height)));
  // Upright, the boards are below the beat, and the tree stands below them.
  const above = isUpright ? Math.max(BAR, beat + 10) : BAR;
  const down = (isUpright ? 0.62 : 1) * height - above - 6;
  const lineDistance = Math.max(SMALLEST, Math.min(LARGEST, across / (wide + 1), down / (3 * BOARD + 2 * GAP)));
  const board = { width: Math.min(across, 1.25 * (wide + 1) * lineDistance), height: BOARD * lineDistance };
  const all = 3 * board.height + 2 * GAP * lineDistance;
  const top = above + (isUpright ? 0 : Math.max(0, (down - all) / 3));
  const boards = [0, 1, 2].map((i): Box => ({ ...board, x: (across - board.width) / 2, y: top + i * (board.height + GAP * lineDistance) }));
  const lines = boards.map(({ y }) => y + ABOVE * lineDistance);

  const free = isUpright ? { x: 0, y: top + all, width, height: height - top - all } : { x: across, y: beat + 6, width: width - across, height: height - beat - 6 };
  // On a phone held upright, the words stand at the bottom (stage.css).
  const ground = height - (isUpright && width <= WORDS_BELOW ? WORDS : Math.min(24, 0.05 * height));
  const fox = Math.min(LARGEST_FOX, isUpright ? 0.5 * free.height : 0.33 * free.height, free.width / (isUpright ? 3 : 2));
  const tall = isUpright ? 0.72 * (ground - free.y) : 0.58 * free.height;
  const bird = Math.min(tall / BIRD.height, ((isUpright ? 0.5 : 0.94) * free.width) / BIRD.width, 2 * fox);
  const right = free.x + free.width - (isUpright ? 0.08 * free.width : 0);
  return {
    lineDistance, beat, boards, lines,
    bird: { x: right - (BIRD.width / 2) * bird, y: isUpright ? ground - 0.1 * (ground - free.y) : free.y + 0.02 * free.height + BIRD.height * bird, fox: bird },
    ground,
    fox: { x: isUpright ? 0.3 * width : free.x + 0.58 * fox, y: ground, height: fox },
  };
}
