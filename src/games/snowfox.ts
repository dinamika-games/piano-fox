// "Snowed tracks": the snowballs which are won, and the fox of snow which they become at the end. All is drawn in code.

import { shape } from "../game/shape.ts";

/** 20 wide and high, around its middle: a snowball, or only the place for one. The shape differs, and not only the colour. */
const BALL = '<circle class="snowed-ball" r="8.500"/><path class="snowed-shade" d="M-5 4.500Q0 8 5.500 3.500"/><path class="snowed-shade" d="M-3.500 -4.500Q-1 -6 1.500 -5"/>';
const PLACE = '<circle class="snowed-place" r="7.500"/>';

export function ballPicture(isWon: boolean, { x, y }: { x: number; y: number }, size: number): SVGSVGElement {
  const svg = shape("svg", { class: "snowed-ball-picture", viewBox: "-10 -10 20 20", width: size, height: size, "aria-hidden": "true" });
  svg.innerHTML = isWon ? BALL : PLACE;
  Object.assign(svg.style, { left: `${x - size / 2}px`, top: `${y - size / 2}px` });
  return svg;
}

/** Where each ball lies in the fox of snow, from its foot in the middle, and how wide it is; all in its own height. In this order they roll there. */
export const BALLS: readonly { x: number; y: number; size: number }[] = [
  { x: 0, y: -0.24, size: 0.56 },
  { x: 0.05, y: -0.56, size: 0.44 },
  { x: 0.09, y: -0.82, size: 0.36 },
  { x: -0.02, y: -0.97, size: 0.13 },
  { x: 0.2, y: -0.97, size: 0.13 },
];

/** What makes a fox of the balls: ears, a snout, eyes, a tail and a scarf. In a square of 100, with the foot at 50, 100. */
const DRESS =
  '<path class="snowed-fur" d="M24 92Q-2 88 3 60Q8 48 13 54Q10 72 30 74Z"/><path class="snowed-shade" d="M4 62Q9 60 13 63"/>' +
  '<path class="snowed-fur" d="M42 7L46 -13L58 1ZM62 1L75 -13L77 7Z"/><path class="snowed-inside" d="M46.500 2L48 -6L53 0ZM67 0L73 -6L73.500 3Z"/>' +
  '<path class="snowed-fur" d="M62 20Q74 15 86 23Q76 31 62 29Z"/><circle class="snowed-coal" cx="85.500" cy="22.500" r="2.600"/>' +
  '<circle class="snowed-coal" cx="55" cy="14" r="2.200"/><circle class="snowed-coal" cx="67" cy="13.500" r="2.200"/>' +
  '<path class="snowed-scarf" d="M38 33Q56 43 74 32L75 39Q56 50 37 40Z"/><path class="snowed-scarf" d="M42 42L52 44L49 62L39 60Z"/><path class="snowed-stripe" d="M41 53L50 55M52 39L51 46M64 38L65 45"/>';

export function dressPicture({ x, y }: { x: number; y: number }, tall: number): SVGSVGElement {
  const svg = shape("svg", { class: "snowed-dress", viewBox: "0 0 100 100", width: tall, height: tall, "aria-hidden": "true" });
  svg.innerHTML = DRESS;
  Object.assign(svg.style, { left: `${x - tall / 2}px`, top: `${y - tall}px` });
  return svg;
}
