// Each scarf has a sign of its own, so that a fox is found also by whoever cannot tell its colours: a drop, a heart, a sun, a leaf, a flower.

import { type Scarf, SCARVES } from "../game/coat.ts";
import { WHO_TEXTS as TEXTS } from "../texts.ts";
import "../game/icons.css";

const petal = (turn: number) => `<ellipse cx="16" cy="8.500" rx="4.600" ry="5.500" transform="rotate(${turn} 16 16)"/>`;
const ray = (turn: number) => `<path d="M16 6V2.500" transform="rotate(${turn} 16 16)"/>`;

const DRAWN: Readonly<Record<Scarf, string>> = {
  blue: '<path d="M16 3C20 10 25 14.500 25 20A9 9 0 0 1 7 20C7 14.500 12 10 16 3Z"/>',
  red: '<path d="M16 28C8 21.500 3.500 17 3.500 11.500A6.500 6.500 0 0 1 16 8.500A6.500 6.500 0 0 1 28.500 11.500C28.500 17 24 21.500 16 28Z"/>',
  yellow: `<circle cx="16" cy="16" r="6.800"/>${[0, 45, 90, 135, 180, 225, 270, 315].map(ray).join("")}`,
  green: '<path d="M6 26C4 12 13 4 27.500 4.500C28.500 19 20 28 6 26Z"/><path fill="none" d="M4 28.500L19.500 12.500M11.500 20.500V14.500M11.500 20.500H18"/>',
  pink: `${[0, 72, 144, 216, 288].map(petal).join("")}<circle cx="16" cy="16" r="3.400" fill="#fffdf6"/>`,
};

export function createSign(scarf: Scarf): HTMLElement {
  const element = document.createElement("span");
  element.className = "who-sign";
  element.innerHTML = `<svg class="icon" viewBox="0 0 32 32" role="img" aria-label="${TEXTS.signs[scarf]}"><g fill="rgb(${SCARVES[scarf].join(" ")})">${DRAWN[scarf]}</g></svg>`;
  return element;
}
