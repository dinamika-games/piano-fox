// How each world looks: the one place for its colours and pictures (docs/WORLDS.md). So far, all have the landscape of the meadow, only in other tints.
// Knows no browser.

import type { ThingName } from "../game/things.ts";

export type WorldName = "meadow" | "burrow" | "river" | "village" | "mountain";

export interface World {
  readonly number: number;
  /** Its name for whoever reads is in the texts, `map.worlds`. */
  readonly name: WorldName;
  /** The folder in `public/` with the layers of its landscape: `sky`, `paper`, `far`, `middle` and `front`, as in `public/meadow/`. */
  readonly landscape: string;
  /** Lies over the landscape, on the map and on the screen of its levels; a colour of CSS. */
  readonly tint: string;
  /** The dots of the way from level to level. */
  readonly path: string;
  /** Its picture among the five, as SVG in a square of 32, drawn as the signs of `../game/icons.ts`. */
  readonly sign: string;
  /** What waits in the last level, where the big adventure is. */
  readonly guest: ThingName;
}

export const WORLDS: readonly World[] = [
  {
    number: 1, name: "meadow", landscape: "meadow", tint: "transparent", path: "#8a6244", guest: "hare",
    sign: '<path d="M16 29V17M16 25Q10 25 8 20Q14 19 16 25"/><path d="M16 12.500Q11 14 9.500 9.500Q12 7 15 9Q13.500 4 16 3Q18.500 4 17 9Q20 7 22.500 9.500Q21 14 16 12.500ZM16 12.500V17"/>',
  },
  {
    number: 2, name: "burrow", landscape: "meadow", tint: "rgb(150 98 52 / 0.26)", path: "#7a4b28", guest: "badger",
    sign: '<path d="M3 27C5 13 10 7 16 7S27 13 29 27Z"/><path class="icon-full" d="M10.500 27C10.500 19 13 16.500 16 16.500S21.500 19 21.500 27Z"/>',
  },
  {
    number: 3, name: "river", landscape: "meadow", tint: "rgb(70 150 200 / 0.24)", path: "#2f6f96", guest: "hedgehog",
    sign: '<path d="M3 10Q6.500 5.500 10 10T17 10T24 10T29 9M3 17Q6.500 12.500 10 17T17 17T24 17T29 16M3 24Q6.500 19.500 10 24T17 24T24 24T29 23"/>',
  },
  {
    number: 4, name: "village", landscape: "meadow", tint: "rgb(226 238 250 / 0.6)", path: "#5b7796", guest: "fox-mother",
    sign: '<path d="M4 16L16 5L28 16M7 13.500V27H25V13.500M13.500 27V20H18.500V27"/>',
  },
  {
    number: 5, name: "mountain", landscape: "meadow", tint: "rgb(74 72 140 / 0.36)", path: "#3d3a78", guest: "bear-asleep",
    sign: '<path d="M2 27L12 10L18 20L21.500 15L30 27ZM8.800 15.500L12 18L15 15"/><path class="icon-full" d="M25 3.500A4.500 4.500 0 1 0 28.500 9A4 4 0 0 1 25 3.500Z"/>',
  },
];

export const worldBy = (number: number): World => WORLDS.find((one) => one.number === number) ?? WORLDS[0];
