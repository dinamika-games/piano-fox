// The games which are written, each by its file in `offers/`: by merely being there, it is offered from the level on which `PLAN` tells
// (`../progress/plan.ts`). So whoever writes a game changes no list which others change, too. How to: docs/GAMES.md, "Into the levels".

import type { GameKind } from "../game/game.ts";
import type { RulesChoice } from "../game/rules.ts";
import type { ThingName } from "../game/things.ts";
import type { Song } from "../music/song.ts";
import { GAME_NAMES, type GameName } from "../progress/plan.ts";

/** Which thing, where it stands, and how high the fox beside it would be. */
export type Placed = readonly [name: ThingName, x: number, y: number, fox: number];

/** A round picture which shows what comes in the game, so that who cannot read finds it. All measures are parts of its width. */
export interface Picture {
  things: readonly Placed[];
  /** SVG, 100 wide and high; see `../level/signs.ts`. */
  notes: string;
  /** SVG as well, behind the things. */
  ground?: string;
  /** The things stand behind the notes. */
  behind?: true;
  /** Two hands above it, as one claps. */
  claps?: true;
  /** The fox runs in it: in the middle, or where its feet are and how high it is. */
  runs?: true | readonly [x: number, y: number, tall: number];
}

type Texts = string | readonly Texts[] | { readonly [name: string]: Texts };

export interface Offer {
  picture: Picture;
  /** All which the fox may say in it, each a phrase of `SAYS`: at most four, and they are loaded before. */
  says: Texts;
  /** Whether the song has what the game needs, such as rests. Without it, each one does. */
  fits?(song: Song): boolean;
  make(song: Song): { game: GameKind; rules: RulesChoice };
}

// NOTE: Vite replaces this by one import for each file, so the pattern must stay written here.
const files = import.meta.glob<Offer>("./offers/*.ts", { eager: true, import: "default" });
const offers = new Map(Object.entries(files).map(([file, offer]) => [/([^/]+)\.ts$/.exec(file)![1], offer]));
/** The name of each file has to be one of `PLAN`: a test sees to it. */
export const FILES: readonly string[] = [...offers.keys()];

export const isWritten = (name: GameName): boolean => offers.has(name);
export const WRITTEN: readonly GameName[] = GAME_NAMES.filter(isWritten);

export function offerOf(name: GameName): Offer {
  const offer = offers.get(name);
  if (offer === undefined) throw new Error(`There is no src/level/offers/${name}.ts yet.`);
  return offer;
}
