// Draws the visible beat: a ring with a place for each beat, a ball which hops from one to the
// next, and in the middle the number which one counts. Whoever uses it puts `element` where there
// is room, and gives it a width; nothing here knows the place.
//
// It does without colour: the place, the number and the size of the ball tell all. Nothing flashes: the
// surface never changes its brightness, and what changes is far smaller than what WCAG 2.2, criterion 2.3.1, allows.

import { BEAT_TEXTS } from "../texts.ts";
import { type BeatPicture, hopAt } from "./beatpicture.ts";
import { wantsLessMotion } from "./foxpictures.ts";

export interface BeatView {
  /** An SVG with a square view box; its size is that which the page gives it. */
  element: SVGSVGElement;
  /** With each picture of the screen; without a beat, only the ring is there. */
  show(picture: BeatPicture | undefined): void;
}

// All in units of the view box.
const SIZE = 100;
const RING = 34;
const BEAT = 7;
const BETWEEN = 3;
const BALL = 9;
/** So far out of the ring the ball hops. */
const HOP = 6;
const INK = "#4a3222";
const PAPER = "#fffdf6";

export function createBeatView({ still = wantsLessMotion() }: { still?: boolean } = {}): BeatView {
  const element = add(undefined, "svg", { viewBox: `0 0 ${SIZE} ${SIZE}`, role: "img", "aria-label": BEAT_TEXTS.label });
  // So that it can be read on any landscape.
  add(element, "circle", { cx: 50, cy: 50, r: 49.5, fill: PAPER, "fill-opacity": 0.9 });
  const places = add(element, "g", { fill: PAPER, stroke: INK, "stroke-width": 1.5 });
  const number = add(element, "text", { x: 50, y: 51, fill: INK, "text-anchor": "middle", "dominant-baseline": "central", "font-weight": 700, "font-family": "system-ui, sans-serif" });
  const ball = add(element, "circle", { r: BALL, fill: INK, stroke: INK, "stroke-width": 2.5 });
  let drawn = "";

  function drawPlaces({ places: many, parts }: Pick<BeatPicture, "places" | "parts">): void {
    if (drawn === `${many} ${parts}`) return;
    drawn = `${many} ${parts}`;
    places.replaceChildren();
    for (let i = 0; i < many; i++) {
      const { x, y } = placeAt(i / many, RING);
      add(places, "circle", { cx: x, cy: y, r: i % parts === 0 ? BEAT : BETWEEN });
    }
  }

  function show(picture: BeatPicture | undefined): void {
    set(ball, { visibility: picture === undefined ? "hidden" : "visible" });
    if (picture === undefined) {
      setNumber("");
      return;
    }
    const { places: many, place, part, says, isWaiting } = picture;
    drawPlaces(picture);
    const { gone, height } = hopAt(isWaiting ? 0 : part, still);
    const { x, y } = placeAt((place + gone) / many, RING + HOP * height);
    // While it waits, the ball is hollow.
    set(ball, { cx: x.toFixed(2), cy: y.toFixed(2), fill: isWaiting ? PAPER : INK });
    setNumber(says === "and" ? BEAT_TEXTS.and : String(says));
  }

  function setNumber(text: string): void {
    if (number.textContent === text) return;
    number.textContent = text;
    set(number, { "font-size": text.length > 1 ? 20 : 38 });
  }

  drawPlaces({ places: 4, parts: 1 });
  show(undefined);
  return { element, show };
}

/** `turn`: 0 is at the top, and 1 there again, clockwise. */
function placeAt(turn: number, radius: number): { x: number; y: number } {
  const angle = 2 * Math.PI * turn;
  return { x: SIZE / 2 + radius * Math.sin(angle), y: SIZE / 2 - radius * Math.cos(angle) };
}

type Attributes = Readonly<Record<string, string | number>>;

/** NOTE: Only what changes, so that the browser does not draw the same again. */
function set(element: SVGElement, attributes: Attributes): void {
  for (const [name, value] of Object.entries(attributes)) if (element.getAttribute(name) !== String(value)) element.setAttribute(name, String(value));
}

function add<Tag extends keyof SVGElementTagNameMap>(parent: Element | undefined, tag: Tag, attributes: Attributes): SVGElementTagNameMap[Tag] {
  const element = document.createElementNS("http://www.w3.org/2000/svg", tag);
  set(element, attributes);
  parent?.append(element);
  return element;
}
