// The painted things and animals of the user, made ready by tools/things/make.py: how large each is beside the fox,
// and where it stands. The pictures lie in `public/things/`, and a game loads only those which it shows. See docs/PICTURES.md.

import type { Point } from "./foxactor.ts";
import things from "./things.json";

export type ThingName = keyof typeof things;

/** All in heights of the standing fox. */
export interface Thing {
  readonly size: readonly [width: number, height: number];
  /** Where it stands on the ground, from its left upper corner; for a sign, its middle. */
  readonly anchor: readonly [x: number, y: number];
  /** Only of the burrow: left, top, right and bottom of its hole, from the anchor. */
  readonly opening?: readonly [left: number, top: number, right: number, bottom: number];
}

export const THINGS = things as unknown as Readonly<Record<ThingName, Thing>>;

/** The pictures are made for a fox so many pixels high. */
export const THING_SIZES = [206, 412] as const;
/** Up to so much, a picture may be enlarged before we load the larger one, as for the fox. */
const ENLARGED = 1.15;

/** The file which is sharp enough beside a fox so many pixels of the screen high (not CSS pixels). */
export function fileOf(name: ThingName, foxPixels: number): string {
  const size = THING_SIZES.find((one) => one * ENLARGED >= foxPixels) ?? THING_SIZES.at(-1);
  return `things/${name}-${size}.webp`;
}

/** Left, top, width and height of the picture, if the thing stands at this point beside a fox so high. */
export function boxOf(name: ThingName, { x, y }: Point, foxHeight: number): { left: number; top: number; width: number; height: number } {
  const { size, anchor } = THINGS[name];
  return { left: x - anchor[0] * foxHeight, top: y - anchor[1] * foxHeight, width: size[0] * foxHeight, height: size[1] * foxHeight };
}

const addressOf = (name: ThingName, foxHeight: number) => new URL(fileOf(name, foxHeight * devicePixelRatio), document.baseURI).href;

/**
 * A picture for `Stage.behind`, `before` or `backdrop`. `foxHeight` is `Stage.foxSize`, or larger or smaller to change the thing.
 * It is held at its anchor: `transform` turns and stretches it from there.
 * `loadedFor`: if it is smaller or larger than the fox, still take the file which was loaded before the game, for this height.
 */
export function createThing(name: ThingName, at: Point, foxHeight: number, className = "", loadedFor = foxHeight): HTMLImageElement {
  const element = document.createElement("img");
  element.className = className;
  element.alt = "";
  element.src = addressOf(name, loadedFor);
  placeThing(element, name, at, foxHeight);
  return element;
}

export function placeThing(element: HTMLElement, name: ThingName, at: Point, foxHeight: number): void {
  const box = boxOf(name, at, foxHeight);
  const { size, anchor } = THINGS[name];
  Object.assign(element.style, {
    position: "absolute",
    ...Object.fromEntries(Object.entries(box).map(([side, value]) => [side, `${value}px`])),
    transformOrigin: `${(100 * anchor[0]) / size[0]}% ${(100 * anchor[1]) / size[1]}%`,
  });
}

/** As long as they are here, the browser keeps them ready. */
const loaded = new Map<string, HTMLImageElement>();

/** Loads them beforehand, so that none comes late. Fails if one cannot be had. */
export async function loadThings(names: readonly ThingName[], foxHeight: number): Promise<void> {
  await Promise.all(
    names.map(async (name) => {
      const address = addressOf(name, foxHeight);
      if (loaded.has(address)) return;
      const image = new Image();
      image.src = address;
      try {
        await image.decode();
      } catch {
        // NOTE: Without Git LFS, there is only its pointer. Then this fails, too.
        throw new Error(`${address} is missing or no picture`);
      }
      loaded.set(address, image);
    }),
  );
}
