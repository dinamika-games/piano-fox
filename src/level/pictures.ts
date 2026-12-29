// The round pictures of the six sublevels, put together from the painted things and a few notes: each shows what comes in its game, so
// that who cannot read finds it. All measures are parts of the width of the picture.

import { drawFox, type FoxPictures } from "../game/foxpictures.ts";
import { ICONS } from "../game/icons.ts";
import { createThing, type ThingName } from "../game/things.ts";
import type { SublevelName } from "../progress/sublevels.ts";

/** Where it stands, and how high the fox beside it would be. */
type Placed = readonly [name: ThingName, x: number, y: number, fox: number];

const NOTE_WIDTH = 5.2;
const head = (x: number, y: number) => `<ellipse cx="${x}" cy="${y}" rx="${NOTE_WIDTH}" ry="3.900" transform="rotate(-20 ${x} ${y})"/>`;
const quarter = (x: number, y: number, up = 24) => `${head(x, y)}<path d="M${x + 4.5} ${y - 1}V${y - up}"/>`;
/** Two eighths. */
const pair = (x: number, y: number) => `${head(x, y)}${head(x + 17, y - 3)}<path d="M${x + 4.5} ${y - 1}V${y - 22}M${x + 21.500} ${y - 4}V${y - 25}"/><path stroke-width="4.500" d="M${x + 4.5} ${y - 21}L${x + 21.500} ${y - 24}"/>`;
const staff = (top: number, gap: number) => `<path class="level-lines" d="${[0, 1, 2, 3, 4].map((i) => `M0 ${top + i * gap}H100`).join("")}"/>`;

/** It lies behind the stones. */
const RIVER = '<svg class="level-notes" viewBox="0 0 100 100"><path class="level-river" d="M0 66C25 60 60 38 100 28V66C70 72 40 88 0 98Z"/></svg>';

const PICTURES: Readonly<Record<SublevelName, { things: readonly Placed[]; notes: string }>> = {
  listen: { things: [["rabbit", 0.36, 0.9, 1]], notes: pair(60, 42) },
  ear: { things: [["burrow", 0.5, 0.93, 0.68], ["mouse", 0.5, 0.925, 0.7]], notes: quarter(44, 27, 20) },
  eye: { things: [["stone-pale", 0.24, 0.74, 0.27], ["stone-pale", 0.51, 0.61, 0.27], ["stone-pale", 0.78, 0.48, 0.27]], notes: `${staff(34, 11)}${quarter(23, 67)}${quarter(50, 56)}${quarter(77, 45)}` },
  beat: { things: [["hurdle", 0.5, 0.9, 0.78]], notes: "" },
  phrases: { things: [], notes: `${staff(52, 8.500)}${quarter(26, 82, 19)}${quarter(50, 78, 19)}${quarter(74, 73.500, 19)}` },
  concert: { things: [["hare", 0.66, 0.84, 0.5], ["hedgehog", 0.31, 0.88, 0.62], ["mouse", 0.53, 0.94, 0.62]], notes: `${pair(20, 38)}${quarter(60, 30, 20)}` },
};

/** `size` in CSS pixels. `runs`: the running fox, if it is loaded. */
export function createPicture(name: SublevelName, size: number, runs?: FoxPictures): HTMLElement {
  const element = document.createElement("span");
  element.className = "level-picture";
  element.setAttribute("aria-hidden", "true");
  const { things, notes } = PICTURES[name];
  const isBehind = name === "eye";
  const under = isBehind ? things.map((one) => thing(one, size)) : [];
  const over = isBehind ? [] : things.map((one) => thing(one, size));
  const drawn = document.createElement("span");
  drawn.innerHTML = `<svg class="level-notes" viewBox="0 0 100 100">${notes}</svg>${name === "beat" ? ICONS.clap : ""}`;
  if (isBehind) element.insertAdjacentHTML("beforeend", RIVER);
  element.append(...under, ...drawn.children, ...over);
  if (name === "phrases" && runs !== undefined) element.append(running(runs, size));
  return element;
}

const thing = ([name, x, y, fox]: Placed, size: number) => createThing(name, { x: x * size, y: y * size }, fox * size);

function running(fox: FoxPictures, size: number): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = Math.ceil(size * devicePixelRatio);
  const context = canvas.getContext("2d")!;
  context.scale(devicePixelRatio, devicePixelRatio);
  drawFox(context, fox, fox.sprite.still, [0.5 * size, 0.53 * size], 0.5 * size);
  return canvas;
}
