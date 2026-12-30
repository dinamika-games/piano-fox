// The landscapes of the five worlds, made by tools/meadow/make.py: what the browser has to know of the pictures in `public/meadow/`, `public/burrow/`
// and so on. In each folder are `sky`, `paper`, `far`, `middle` and `front`, as `.webp`. Knows no browser.

export const LANDSCAPE_NAMES = ["meadow", "burrow", "river", "village", "mountain"] as const;
export type LandscapeName = (typeof LANDSCAPE_NAMES)[number];

/** In the pixels of the pictures: how high it is, and how far its lower edge is above that of the landscape. */
export interface Layer {
  readonly height: number;
  readonly up: number;
}

export interface Landscape {
  readonly far: Layer;
  readonly middle: Layer;
  readonly front: Layer;
  /** The size of the sky, in CSS. That of the meadow is only a wash, and may be stretched; roots and stars may not. */
  readonly sky: string;
  /** Where a game draws the ground itself: its colour, on which a brown burrow and black notes are well seen. */
  readonly ground: string;
  /** All lies under snow, so what a game draws must not be green. */
  readonly isSnowy: boolean;
}

/** All layers are so wide. */
export const TILE = 2172;
/** Not higher, so that no root reaches down to the notes. */
const UNSTRETCHED = "auto min(22%, 184px)";

export const LANDSCAPES: Readonly<Record<LandscapeName, Landscape>> = {
  meadow: { far: { height: 150, up: 40 }, middle: { height: 170, up: 0 }, front: { height: 97, up: 0 }, sky: "100% 36%", ground: "#dbe3b2", isSnowy: false },
  burrow: { far: { height: 95, up: 108 }, middle: { height: 179, up: 0 }, front: { height: 82, up: 0 }, sky: UNSTRETCHED, ground: "#ecd6ac", isSnowy: false },
  river: { far: { height: 84, up: 90 }, middle: { height: 204, up: 0 }, front: { height: 114, up: 0 }, sky: UNSTRETCHED, ground: "#d3e5b0", isSnowy: false },
  village: { far: { height: 110, up: 60 }, middle: { height: 210, up: 0 }, front: { height: 90, up: 0 }, sky: UNSTRETCHED, ground: "#e6edf3", isSnowy: true },
  mountain: { far: { height: 140, up: 50 }, middle: { height: 182, up: 0 }, front: { height: 89, up: 0 }, sky: UNSTRETCHED, ground: "#e4dff0", isSnowy: true },
};

/** For *Stepping stones* and *The raft*: its far bank is of grass or of snow. In `public/stones/`. */
export const riverOf = (name: LandscapeName): string => (LANDSCAPES[name].isSnowy ? "river-snow" : "river");

/** From the lower edge up to the highest hill, tree or tower, in the pixels of the pictures. */
export const highestOf = ({ far, middle, front }: Landscape): number => Math.max(...[far, middle, front].map(({ height, up }) => height + up));
