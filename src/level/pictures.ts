// Draws the round pictures of the games on the screen of the level, put together from the painted things and a few notes. What is in each stands
// with its game, in `offers/`.

import { drawFox, type FoxPictures } from "../game/foxpictures.ts";
import { ICONS } from "../game/icons.ts";
import { createThing } from "../game/things.ts";
import type { GameName } from "../progress/plan.ts";
import { offerOf, type Picture, type Placed } from "./offers.ts";

/** `size` in CSS pixels. `runs`: the running fox, if it is loaded. */
export function createPicture(name: GameName, size: number, runs?: FoxPictures): HTMLElement {
  return drawPicture(offerOf(name).picture, size, runs);
}

export function drawPicture(picture: Picture, size: number, runs?: FoxPictures): HTMLElement {
  const element = document.createElement("span");
  element.className = "level-picture";
  element.setAttribute("aria-hidden", "true");
  const things = picture.things.map((one) => thing(one, size));
  const drawing = (inner: string) => `<svg class="level-notes" viewBox="0 0 100 100">${inner}</svg>`;
  if (picture.ground !== undefined) element.insertAdjacentHTML("beforeend", drawing(picture.ground));
  if (picture.behind) element.append(...things);
  element.insertAdjacentHTML("beforeend", `${drawing(picture.notes)}${picture.claps ? ICONS.clap : ""}`);
  if (!picture.behind) element.append(...things);
  if (picture.runs && runs !== undefined) element.append(running(runs, size, picture.runs === true ? [0.5, 0.53, 0.5] : picture.runs));
  return element;
}

const thing = ([name, x, y, fox]: Placed, size: number) => createThing(name, { x: x * size, y: y * size }, fox * size);

function running(fox: FoxPictures, size: number, [x, y, tall]: readonly [number, number, number]): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = Math.ceil(size * devicePixelRatio);
  const context = canvas.getContext("2d")!;
  context.scale(devicePixelRatio, devicePixelRatio);
  drawFox(context, fox, fox.sprite.still, [x * size, y * size], tall * size);
  return canvas;
}
