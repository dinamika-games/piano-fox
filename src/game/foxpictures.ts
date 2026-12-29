// Loads the pictures of the fox, and draws them on a 2D canvas.

import { type Coat, dye, isSameCoat, PAINTED } from "./coat.ts";
import { type Place, placeFrame, readSprite, shapeOf, type Sheet, type Sprite, sheetFor } from "./sprite.ts";

// In `public/`, thus next to the page. The pictures are in Git LFS.
const DIRECTORY = "fox/";
const PATIENCE_MS = 15_000;

export interface FoxPictures {
  readonly sprite: Sprite;
  readonly sheet: Sheet;
  readonly picture: CanvasImageSource;
}

/**
 * One movement, for a fox so many pixels of the screen high: CSS pixels times `devicePixelRatio`.
 * Fails if it cannot be had; load what a game needs before it begins.
 */
export async function loadFox(name: string, pixels: number, coat?: Coat): Promise<FoxPictures> {
  const directory = new URL(DIRECTORY, document.baseURI);
  const answer = await fetch(new URL(`${name}.json`, directory), { signal: AbortSignal.timeout(PATIENCE_MS) });
  if (!answer.ok) throw new Error(`${name}.json: ${answer.status} ${answer.statusText}`);
  const sprite = readSprite(await answer.json());
  const sheet = sheetFor(sprite, pixels);
  const image = new Image();
  image.src = new URL(sheet.image, directory).href;
  try {
    await image.decode();
  } catch {
    // NOTE: Without Git LFS, there is only its pointer. Then this fails, too.
    throw new Error(`${sheet.image} is missing or no picture`);
  }
  return { sprite, sheet, picture: coat === undefined || isSameCoat(coat, PAINTED) ? image : await dyed(image, coat) };
}

function dyed(image: HTMLImageElement, coat: Coat): Promise<ImageBitmap> {
  const canvas = document.createElement("canvas");
  canvas.width = image.naturalWidth;
  canvas.height = image.naturalHeight;
  // NOTE: In the memory of the processor, as we read all of it once.
  const context = canvas.getContext("2d", { willReadFrequently: true })!;
  context.drawImage(image, 0, 0);
  const pixels = context.getImageData(0, 0, canvas.width, canvas.height);
  dye(pixels.data, coat);
  // It is drawn as fast as the picture itself.
  return createImageBitmap(pixels);
}

/** The fox stands with its feet at `at`, and would be `height` high when it stands, in the units of the canvas. */
export function drawFox(context: CanvasRenderingContext2D, fox: FoxPictures, frame: number, at: Place, height: number): void {
  const { from, to } = placeFrame(fox.sheet, frame, at, height);
  const shape = shapeOf(fox.sprite, frame, at, height);
  context.save();
  if (shape !== undefined) context.transform(...shape);
  context.imageSmoothingQuality = "high";
  context.drawImage(fox.picture, from.x, from.y, from.width, from.height, to.x, to.y, to.width, to.height);
  context.restore();
}

const lessMotion = globalThis.matchMedia?.("(prefers-reduced-motion: reduce)");

/** Whether the person asked the device for less motion. It may change at any time, so ask for each picture. */
export function wantsLessMotion(): boolean {
  return lessMotion?.matches ?? false;
}
