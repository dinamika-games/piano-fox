// A sprite: the pictures of one movement of the fox, painted beforehand by tools/fox/make.py,
// and which of them to show when. No browser is needed here. The format is described in docs/FOX.md.

/** A place seen from the anchor, to the right and down. 1 is the height of the standing fox. */
export type Place = readonly [x: number, y: number];

export const PAWS = ["hind-near", "hind-far", "front-near", "front-far"] as const;
export type Paw = (typeof PAWS)[number];

export interface Frame {
  /** Its share of the time, compared with the other frames. */
  readonly duration: number;
  /** The paws on the ground, and where. None: the fox is in the air. */
  readonly paws: Partial<Readonly<Record<Paw, Place>>>;
}

/** Where a frame lies in the picture, in pixels, and its anchor, counted from the left upper corner of the frame. */
export type Cell = readonly [x: number, y: number, width: number, height: number, anchorX: number, anchorY: number];

/** All frames in one picture, at one size. */
export interface Sheet {
  readonly image: string;
  /** Of the standing fox, in pixels of this picture. All movements of one height fit together. */
  readonly height: number;
  readonly size: readonly [width: number, height: number];
  readonly frames: readonly Cell[];
}

export interface Sprite {
  readonly name: string;
  readonly loop: boolean;
  /** How many beats one round lasts. */
  readonly beats: number;
  /** The frame which tells the movement best if nothing may move. */
  readonly still: number;
  readonly frames: readonly Frame[];
  readonly sheets: readonly Sheet[];
}

/** Checks what was read, so that a mistake is found when loading, not in the middle of a game. */
export function readSprite(json: unknown): Sprite {
  const sprite = json as Sprite;
  const wrong = (what: string): never => {
    throw new Error(`The sprite ${JSON.stringify(sprite?.name)} is wrong: ${what}.`);
  };
  if (typeof sprite?.name !== "string") wrong("no name");
  if (typeof sprite.loop !== "boolean") wrong("no loop");
  if (!(sprite.beats > 0)) wrong("beats");
  if (!Array.isArray(sprite.frames) || sprite.frames.length === 0) wrong("no frames");
  if (!Number.isInteger(sprite.still) || !(sprite.still in sprite.frames)) wrong("still");
  for (const { duration, paws } of sprite.frames) {
    if (!(duration > 0)) wrong("duration");
    if (Object.keys(paws).some((paw) => !PAWS.includes(paw as Paw))) wrong("paws");
  }
  if (!Array.isArray(sprite.sheets) || sprite.sheets.length === 0) wrong("no pictures");
  for (const { image, height, size, frames } of sprite.sheets) {
    // NOTE: It lies beside the description, never anywhere else.
    if (!/^[\w-]+\.webp$/.test(image)) wrong("image");
    if (!(height > 0)) wrong("height");
    if (frames.length !== sprite.frames.length) wrong("another number of frames in the picture");
    if (frames.some(([x, y, width, height]) => x < 0 || y < 0 || !(width > 0) || !(height > 0) || x + width > size[0] || y + height > size[1]))
      wrong("a frame outside of the picture");
  }
  return sprite;
}

export interface Playing {
  /** How long one beat lasts, so that the paws keep to the music. */
  readonly secondsPerBeat: number;
  /** For people who asked for less motion (`prefers-reduced-motion`). */
  readonly still?: boolean;
}

/** How long one round lasts. */
export function secondsOf(sprite: Sprite, secondsPerBeat: number): number {
  return sprite.beats * secondsPerBeat;
}

/** Which frame to show so many seconds after the beginning. Before it the first, and after the end the last one, unless it goes round. */
export function frameAt(sprite: Sprite, seconds: number, { secondsPerBeat, still = false }: Playing): number {
  if (!(secondsPerBeat > 0)) throw new RangeError(`A beat cannot last ${secondsPerBeat} seconds.`);
  if (still) return sprite.still;
  const round = seconds / secondsOf(sprite, secondsPerBeat);
  if (!sprite.loop && round >= 1) return sprite.frames.length - 1;
  // NOTE: Also right before the beginning, as the game may count in: a loop then simply goes on backwards.
  const share = sprite.loop ? round - Math.floor(round) : Math.max(round, 0);
  let left = share * sprite.frames.reduce((sum, frame) => sum + frame.duration, 0);
  // Sums of seconds are not exact: a frame begins on its beat, not just after.
  left += 1e-9;
  for (const [index, frame] of sprite.frames.entries()) {
    if (left < frame.duration) return index;
    left -= frame.duration;
  }
  // Only by rounding: the very end of a round.
  return sprite.loop ? 0 : sprite.frames.length - 1;
}

/** Up to so much, a picture may be enlarged before we load a larger one. */
const ENLARGED = 1.15;

/** The smallest picture which is sharp enough, for a fox so many pixels of the screen high (not CSS pixels). */
export function sheetFor(sprite: Sprite, pixels: number): Sheet {
  const sheets = [...sprite.sheets].sort((a, b) => a.height - b.height);
  return sheets.find((sheet) => sheet.height * ENLARGED >= pixels) ?? sheets[sheets.length - 1];
}

export interface Rectangle {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

/** What to copy from the picture, and where to, for a fox so high who stands at this place of the ground. */
export function placeFrame(sheet: Sheet, frame: number, at: Place, height: number): { from: Rectangle; to: Rectangle } {
  const [x, y, width, tall, anchorX, anchorY] = sheet.frames[frame];
  const scale = height / sheet.height;
  return {
    from: { x, y, width, height: tall },
    to: { x: at[0] - anchorX * scale, y: at[1] - anchorY * scale, width: width * scale, height: tall * scale },
  };
}
