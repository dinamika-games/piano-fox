// The landscape of world 1: a still sky on paper, and behind each other the hills, the meadow with the river, and the
// grass in front. The pictures are made by tools/meadow/make.py. The browser moves the layers by itself (Web
// Animations, on the graphics processor), so nothing has to be painted again while the fox goes on.

import { DRIFTS, PAINTED } from "./stageplan.ts";
import "./meadow.css";

/** In the pixels of the pictures: how large each is, and how far its lower edge is above that of the meadow. */
const LAYERS = [
  { name: "far", height: 150, up: 40 },
  { name: "middle", height: 170, up: 0 },
  { name: "front", height: 97, up: 0 },
] as const;
const TILE = 2172;
/** In CSS pixels: a lower landscape would only be a tiny ornament. Then there are only the flowers in front, looking in from below. */
const LEAST = 72;

export interface Meadow {
  element: HTMLElement;
  /** The highest tree and hill are so many CSS pixels above the lower edge. */
  setHeight(ground: number): void;
  /** Goes slowly to where one is after so many beats of the song, within so many seconds. */
  goTo(beat: number, seconds: number): void;
}

/** `still`: for people who asked for less motion, nothing moves. */
export function createMeadow(still: () => boolean): Meadow {
  const element = document.createElement("div");
  element.className = "meadow";
  element.setAttribute("aria-hidden", "true");
  for (const name of ["sky", "paper", "far", "middle", "front"]) {
    element.style.setProperty(`--${name}`, `url("${new URL(`meadow/${name}.webp`, document.baseURI).href}")`);
  }
  const layers = LAYERS.map((layer) => {
    const picture = document.createElement("div");
    picture.className = `meadow-${layer.name}`;
    element.append(picture);
    return { ...layer, picture };
  });
  let ground = 0;
  // It moves evenly from one beat of the song to another; both in beats, and the moments in milliseconds.
  let way = { from: 0, to: 0, start: 0, end: 0 };

  const beatAt = (now: number) => (now >= way.end ? way.to : way.from + ((way.to - way.from) * (now - way.start)) / (way.end - way.start));

  function move(milliseconds: number): void {
    const tile = (TILE * ground) / PAINTED;
    if (tile === 0) return;
    for (const { name, picture } of layers) {
      const [from, to] = [way.from, way.to].map((beat) => beat * DRIFTS[name] * ground);
      // The picture repeats, so any whole number of tiles may be left out. It is two tiles wider than the screen.
      const left = Math.floor(Math.min(from, to) / tile) * tile;
      const frames = [from, to].map((x) => ({ transform: `translateX(${(left - x).toFixed(2)}px)` }));
      for (const old of picture.getAnimations()) old.cancel();
      picture.style.transform = frames[1].transform;
      if (milliseconds > 0) picture.animate(frames, { duration: milliseconds });
    }
  }

  return {
    element,
    setHeight(pixels) {
      const isLow = pixels < LEAST;
      const wanted = Math.max(LEAST, pixels);
      const scale = wanted / PAINTED;
      for (const { name, picture, height, up } of layers) {
        picture.hidden = isLow && name !== "front";
        picture.style.height = `${height * scale}px`;
        picture.style.bottom = `${isLow ? Math.min(0, pixels - height * scale) : up * scale}px`;
        picture.style.width = `calc(100% + ${2 * TILE * scale}px)`;
        picture.style.backgroundSize = `${TILE * scale}px 100%`;
      }
      if (wanted === ground) return;
      ground = wanted;
      way = { from: way.to, to: way.to, start: 0, end: 0 };
      move(0);
    },
    goTo(beat, seconds) {
      if (still() || beat === way.to) return;
      const now = performance.now();
      const milliseconds = 1000 * seconds;
      way = { from: beatAt(now), to: beat, start: now, end: now + milliseconds };
      move(milliseconds);
    },
  };
}
