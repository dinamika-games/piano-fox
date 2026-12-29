// The picture of the keys: which ones to press, and where they are on a real piano. Above is the whole piano with its 88 keys, small,
// and below it the part which matters, large. Without a microphone, the keys to be tapped are that part, see `screenkeys.ts`.
//
// NOTE: The keys themselves never tell anything. Only the signs do which are laid on them, and they are always the same ones: a dark
// disc with the finger on the key to be played, a ring on all others of the phrase. So the shape tells it, too, not only the colour.

import { shape } from "./shape.ts";
import type { Box } from "../music/staff.ts";
import { HIGHEST_KEY, isBlack, layKeys, LOWEST_KEY } from "./pianokeys.ts";
import "./pianopicture.css";

export interface PianoPlace {
  /** All in the same pixels. */
  piano?: Box;
  keys?: Box;
  /** The first and the last of the large keys, both white. */
  from: number;
  to: number;
  /** The large keys are there already, to be tapped: only the signs are drawn. */
  tapped: boolean;
}

export interface Signs {
  /** To be played now, each perhaps with a finger. */
  now: readonly { key: number; finger?: number }[];
  /** Also needed in this phrase. */
  others: readonly number[];
}

/** Of the height of a white key: how far a black one reaches down, as in `screenkeys.css`. */
const BLACK_HEIGHT = 0.52;
/** Of the whole piano: its wood above the keys. */
const WOOD = 0.3;

export class PianoPicture {
  readonly element = shape("svg", { class: "piano", "aria-hidden": "true" });
  private readonly signs = shape("g", { class: "piano-signs" });
  private readonly small = new Map<number, SVGElement>();
  private readonly large = new Map<number, SVGElement>();
  private place: PianoPlace | undefined;

  /** Draws all anew. The signs have to be set again. */
  draw(place: PianoPlace): void {
    this.place = place;
    const { piano, keys, from, to, tapped } = place;
    this.small.clear();
    this.large.clear();
    this.element.replaceChildren();
    if (piano !== undefined) {
      const { keys: all, whites } = layKeys(LOWEST_KEY, HIGHEST_KEY);
      const { x, y, width, height } = piano;
      const isLow = height < 20;
      const top = y + (isLow ? 3 : WOOD * height);
      const edge = isLow ? 2 : 4;
      const one = (width - 2 * edge) / whites;
      this.element.append(shape("rect", { class: "piano-wood", x: x + 1, y: y + 1, width: width - 2, height: height - 1, rx: 3 }));
      this.addKeys(this.small, all, { x: x + edge, y: top, width: width - 2 * edge, height: y + height - 2 - top }, one, "piano-small");
      const [first, last] = [all.find(({ key }) => key === from), all.find(({ key }) => key === to)];
      if (first !== undefined && last !== undefined) {
        const [left, right] = [x + edge + first.left * one, x + edge + (last.left + 1) * one];
        const bottom = y + height;
        // From the ends of this part to the same ones below, or above.
        if (keys !== undefined) {
          const isBelow = keys.y > y;
          const [near, far] = isBelow ? [bottom, keys.y] : [y, keys.y + keys.height];
          this.element.append(shape("path", { class: "piano-beam", d: `M${left} ${near}L${keys.x} ${far}H${keys.x + keys.width}L${right} ${near}Z` }));
        }
        this.element.append(shape("rect", { class: "piano-part", x: left - 1, y: y + 1, width: right - left + 2, height: height - 1, rx: 2 }));
      }
    }
    if (keys !== undefined && !tapped) {
      const { keys: all, whites } = layKeys(from, to);
      this.addKeys(this.large, all, keys, keys.width / whites, "piano-large");
    }
    this.element.append(this.signs);
    this.signs.replaceChildren();
  }

  show({ now, others }: Signs): void {
    const { place } = this;
    const isNow = (key: number) => now.some((one) => one.key === key);
    for (const map of [this.small, this.large]) {
      for (const [key, element] of map) {
        element.classList.toggle("piano-now", isNow(key));
        element.classList.toggle("piano-other", !isNow(key) && others.includes(key));
      }
    }
    if (place === undefined) return;
    this.signs.replaceChildren();
    this.pointOnSmall(now.map(({ key }) => key));
    const { keys, from, to } = place;
    if (keys === undefined) return;
    const { keys: all, whites } = layKeys(from, to);
    const one = keys.width / whites;
    const white = Math.min(0.4 * one, 0.215 * keys.height, 20);
    for (const { key, black, left, width } of all) {
      const sign = now.find((each) => each.key === key);
      if (sign === undefined && !others.includes(key)) continue;
      const radius = black ? Math.min(white, 0.46 * width * one) : white;
      const [x, y] = [keys.x + (left + width / 2) * one, keys.y + (black ? 0.33 : (1 + BLACK_HEIGHT) / 2) * keys.height];
      if (sign === undefined) {
        this.signs.append(shape("circle", { class: black ? "piano-ring piano-on-black" : "piano-ring", cx: x, cy: y, r: 0.55 * radius }));
        continue;
      }
      const { finger } = sign;
      const disc = shape("g", { class: black ? "piano-disc piano-on-black" : "piano-disc", transform: `translate(${x} ${y})` });
      disc.append(shape("circle", { r: radius }));
      if (finger === undefined) disc.append(shape("circle", { class: "piano-dot", r: 0.34 * radius }));
      else {
        const number = shape("text", { y: 0.52 * radius, "font-size": 1.45 * radius });
        number.textContent = String(finger);
        disc.append(number);
      }
      this.signs.append(disc);
    }
  }

  /** On the small piano, a key is narrow, so a little arrow shows it from above. */
  private pointOnSmall(now: readonly number[]): void {
    const piano = this.place?.piano;
    if (piano === undefined) return;
    const { keys, whites } = layKeys(LOWEST_KEY, HIGHEST_KEY);
    const edge = piano.height < 20 ? 2 : 4;
    const one = (piano.width - 2 * edge) / whites;
    const size = Math.max(4, 0.24 * piano.height);
    for (const { key, left, width } of keys) {
      if (!now.includes(key)) continue;
      const x = piano.x + edge + (left + width / 2) * one;
      const tip = piano.y + (piano.height < 20 ? 0.45 : WOOD + 0.12) * piano.height;
      this.signs.append(shape("path", { class: "piano-arrow", d: `M${x} ${tip}l${-0.8 * size} ${-1.5 * size}h${1.6 * size}Z` }));
    }
  }

  private addKeys(map: Map<number, SVGElement>, keys: ReturnType<typeof layKeys>["keys"], { x, y, height }: Box, one: number, name: string): void {
    const round = name === "piano-large" ? Math.min(6, 0.14 * one) : 0;
    // The black ones lie over the white ones.
    for (const { key, left, width } of [...keys].sort((a, b) => Number(a.black) - Number(b.black))) {
      const black = isBlack(key);
      const element = shape("rect", { class: `${name} ${black ? "piano-black" : "piano-white"}`, x: x + left * one, y, width: width * one, height: (black ? (name === "piano-large" ? BLACK_HEIGHT : 0.6) : 1) * height, rx: round });
      map.set(key, element);
      this.element.append(element);
    }
  }
}
