// The landscape of a world, as the meadow of world 1: a still sky on paper, and behind each other what is far away, the middle, and the
// strip in front. The pictures are made by tools/meadow/make.py. The browser moves the layers by itself (Web
// Animations, on the graphics processor), so nothing has to be painted again while the fox goes on.

import { highestOf, type LandscapeName, LANDSCAPES, TILE } from "./landscapes.ts";
import { DRIFTS } from "./stageplan.ts";
import "./meadow.css";

const LAYERS = ["far", "middle", "front"] as const;
const PICTURES = ["sky", "paper", ...LAYERS] as const;
/** In CSS pixels: a lower landscape would only be a tiny ornament. Then there are only the flowers in front, looking in from below. */
const LEAST = 72;

export interface Meadow {
  element: HTMLElement;
  /** The highest tree and hill are so many CSS pixels above the lower edge. */
  setHeight(ground: number): void;
  /** Goes slowly to where one is after so many beats of the song, within so many seconds. */
  goTo(beat: number, seconds: number): void;
  /** Another landscape. The one before stays until all of it is loaded, so that nothing flashes. Resolves when its pictures are there. */
  show(landscape: LandscapeName): Promise<void>;
}

const addressOf = (landscape: LandscapeName, picture: string) => new URL(`${landscape}/${picture}.webp`, document.baseURI).href;
const loaded = new Map<LandscapeName, Promise<unknown>>();

/** Fetches it, so that it is there when it is shown. What fails is no reason to show nothing: the browser tries it again then. */
export function loadLandscape(name: LandscapeName): Promise<unknown> {
  let loading = loaded.get(name);
  if (loading === undefined) {
    loading = Promise.allSettled(PICTURES.map((picture) => {
      const image = new Image();
      image.src = addressOf(name, picture);
      return image.decode();
    }));
    loaded.set(name, loading);
  }
  return loading;
}

/** `still`: for people who asked for less motion, nothing moves. Without `first`, there is only paper until `show`. */
export function createMeadow(still: () => boolean, first?: LandscapeName): Meadow {
  const element = document.createElement("div");
  element.className = "meadow";
  element.setAttribute("aria-hidden", "true");
  const layers = LAYERS.map((name) => {
    const picture = document.createElement("div");
    picture.className = `meadow-${name}`;
    element.append(picture);
    return { name, picture };
  });
  let shown: LandscapeName | undefined;
  let wanted: LandscapeName | undefined;
  /** As `setHeight` was told it; and at least `LEAST`. */
  let told = 0;
  let ground = 0;
  // It moves evenly from one beat of the song to another; both in beats, and the moments in milliseconds.
  let way = { from: 0, to: 0, start: 0, end: 0 };

  /** Of the pictures in CSS pixels. */
  const scaleOf = () => ground / highestOf(LANDSCAPES[shown ?? "meadow"]);
  const beatAt = (now: number) => (now >= way.end ? way.to : way.from + ((way.to - way.from) * (now - way.start)) / (way.end - way.start));

  function move(milliseconds: number): void {
    const tile = TILE * scaleOf();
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

  function place(): void {
    const isLow = told < LEAST;
    const scale = scaleOf();
    for (const { name, picture } of layers) {
      const { height, up } = LANDSCAPES[shown ?? "meadow"][name];
      picture.hidden = isLow && name !== "front";
      picture.style.height = `${height * scale}px`;
      picture.style.bottom = `${isLow ? Math.min(0, told - height * scale) : up * scale}px`;
      picture.style.width = `calc(100% + ${2 * TILE * scale}px)`;
      picture.style.backgroundSize = `${TILE * scale}px 100%`;
    }
  }

  function halt(): void {
    way = { from: way.to, to: way.to, start: 0, end: 0 };
    move(0);
  }

  function dress(name: LandscapeName): void {
    shown = name;
    for (const picture of PICTURES) element.style.setProperty(`--${picture}`, `url("${addressOf(name, picture)}")`);
    element.style.setProperty("--sky-size", LANDSCAPES[name].sky);
    element.style.setProperty("--ground", LANDSCAPES[name].ground);
    place();
    halt();
  }

  if (first !== undefined) dress(first);

  return {
    element,
    setHeight(pixels) {
      told = pixels;
      const before = ground;
      ground = Math.max(LEAST, pixels);
      place();
      if (before !== ground) halt();
    },
    goTo(beat, seconds) {
      if (still() || beat === way.to) return;
      const now = performance.now();
      const milliseconds = 1000 * seconds;
      way = { from: beatAt(now), to: beat, start: now, end: now + milliseconds };
      move(milliseconds);
    },
    async show(name) {
      wanted = name;
      // There is nothing yet which could stay.
      if (shown === undefined) dress(name);
      await loadLandscape(name);
      if (name === wanted && name !== shown) dress(name);
    },
  };
}
