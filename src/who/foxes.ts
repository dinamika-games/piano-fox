// The standing fox in the colours of a child, as a whole or only its head with the scarf, on a small canvas of its own.

import { type Coat, PAINTED } from "../game/coat.ts";
import { drawFox, type FoxPictures, loadFox } from "../game/foxpictures.ts";

/** Which part of the fox is shown, in its heights, from the anchor between its paws: the left upper corner, the width and the height. */
const VIEWS = {
  whole: { left: -0.57, top: -1.03, width: 1.18, height: 1.07 },
  head: { left: -0.11, top: -1.03, width: 0.86, height: 0.86 },
} as const;
export type View = keyof typeof VIEWS;

/** A few of them are shown again and again while one chooses. */
const loaded = new Map<string, Promise<FoxPictures>>();
const MOST = 30;

function load(pixels: number, coat: Coat): Promise<FoxPictures> {
  // As there are two sizes of the files, this is all which matters.
  const key = `${coat.fur} ${coat.scarf} ${Math.ceil(pixels / 40)}`;
  let fox = loaded.get(key);
  if (fox === undefined) {
    if (loaded.size >= MOST) loaded.clear();
    fox = loadFox("stand", pixels, coat);
    fox.catch(() => loaded.delete(key));
    loaded.set(key, fox);
  }
  return fox;
}

/** `width` in CSS pixels. Until it is loaded, and if it cannot be had, the canvas is empty. */
export function createFox(view: View, width: number, coat: Coat = PAINTED): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.setAttribute("aria-hidden", "true");
  const shown = VIEWS[view];
  const high = width / shown.width;
  const ratio = devicePixelRatio;
  [canvas.width, canvas.height] = [Math.ceil(width * ratio), Math.ceil(shown.height * high * ratio)];
  [canvas.style.width, canvas.style.height] = [`${width}px`, `${shown.height * high}px`];
  load(high * ratio, coat).then(
    (fox) => {
      const context = canvas.getContext("2d")!;
      context.scale(ratio, ratio);
      drawFox(context, fox, fox.sprite.still, [-shown.left * high, -shown.top * high], high);
    },
    (error: unknown) => console.error(error),
  );
  return canvas;
}
