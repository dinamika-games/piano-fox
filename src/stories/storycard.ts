// The card with a story: the picture, which is one large button, and the sentence of the fox above it. A tap goes on. See docs/STORIES.md.

import { type Coat, PAINTED } from "../game/coat.ts";
import { drawFox, loadFox } from "../game/foxpictures.ts";
import { ICONS } from "../game/icons.ts";
import { fileOf, type ThingName, THINGS } from "../game/things.ts";
import type { MainScreen } from "../map/mainscreen.ts";
import { GAME_TEXTS, STORIES } from "../texts.ts";
import type { Moment } from "./names.ts";
import { type Figure, type Scene, SCENES } from "./scenes.ts";
import "./stories.css";

/** The units of a scene. */
const [WIDE, HIGH] = [160, 100];
/** In CSS pixels: the widest picture, see stories.css. The files are taken for this one. */
const WIDEST = 640;

/** Whether there was one to tell. */
export function tellStory(screen: MainScreen, level: string, moment: Moment): boolean {
  const text = STORIES[level]?.[moment];
  const scene = SCENES[level]?.[moment];
  if (text === undefined || scene === undefined) return false;
  const button = document.createElement("button");
  button.className = "story";
  button.setAttribute("aria-label", GAME_TEXTS.pauses.goOn);
  button.append(createScene(scene, screen.store.session.coat));
  button.insertAdjacentHTML("beforeend", `<span class="story-on">${ICONS.goOn}</span>`);
  button.addEventListener("click", () => screen.hideCard());
  screen.ask(text, [button], () => {});
  button.focus({ preventScroll: true });
  return true;
}

/** All in parts of its width and height, so it fits when the screen turns. */
export function createScene({ back, figures, front }: Scene, coat: Coat = PAINTED): HTMLElement {
  const element = document.createElement("span");
  element.className = "story-scene";
  element.setAttribute("aria-hidden", "true");
  const drawing = (inner: string) => `<svg viewBox="0 0 ${WIDE} ${HIGH}">${inner}</svg>`;
  element.insertAdjacentHTML("beforeend", drawing(back));
  element.append(...figures.map((figure) => dressed(figure.what.startsWith("fox ") ? createFox(figure, coat) : createAnimal(figure), figure)));
  if (front !== undefined) element.insertAdjacentHTML("beforeend", drawing(front));
  return element;
}

function dressed(element: HTMLElement, { x, turned, shadow }: Figure): HTMLElement {
  if (turned) element.style.transform = "scaleX(-1)";
  if (element instanceof HTMLCanvasElement) element.style.transformOrigin = `${(100 * x) / WIDE}% 50%`;
  if (shadow) element.classList.add("story-shadow");
  return element;
}

function createAnimal({ what, x, y, fox }: Figure): HTMLElement {
  const name = what as ThingName;
  const { size: [width, height], anchor: [left, top] } = THINGS[name];
  const image = document.createElement("img");
  image.alt = "";
  image.src = new URL(fileOf(name, (fox * WIDEST * devicePixelRatio) / WIDE), document.baseURI).href;
  Object.assign(image.style, {
    left: `${(100 * (x - left * fox)) / WIDE}%`, top: `${(100 * (y - top * fox)) / HIGH}%`, width: `${(100 * width * fox) / WIDE}%`, height: `${(100 * height * fox) / HIGH}%`,
    transformOrigin: `${(100 * left) / width}% 100%`,
  });
  return image;
}

/** On a canvas as large as the scene. Until it is loaded, and if it cannot be had, the rest is there. */
function createFox({ what, x, y, fox }: Figure, coat: Coat): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  const scale = (WIDEST * devicePixelRatio) / WIDE;
  canvas.width = Math.ceil(WIDE * scale);
  canvas.height = Math.ceil(HIGH * scale);
  loadFox(what.slice("fox ".length), fox * scale, coat).then(
    (pictures) => {
      const context = canvas.getContext("2d")!;
      context.scale(scale, scale);
      drawFox(context, pictures, pictures.sprite.still, [x, y], fox);
    },
    (error: unknown) => console.error(error),
  );
  return canvas;
}
