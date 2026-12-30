import { mazeIn } from "../../games/maze.ts";
import { CONCERT_TEXTS } from "../../texts.ts";
import type { Offer } from "../offers.ts";
import { pair } from "../signs.ts";

/** Paths with their dead ends. */
const PATHS =
  '<g fill="none" stroke-linecap="round" stroke-linejoin="round"><path stroke="#94704c" stroke-width="9" d="M4 88H28V66H12M28 88H72V64H96M72 88H92M52 88V72"/><path stroke="#ffd766" stroke-width="5.500" d="M4 88H28V66H12M28 88H72V64H96M72 88H92M52 88V72"/></g>';

export default {
  picture: { things: [["badger", 0.44, 0.88, 0.42]], notes: pair(18, 30), ground: PATHS },
  says: CONCERT_TEXTS,
  make: (song) => ({ game: mazeIn(song), rules: { kind: "concert", song, encore: true } }),
} satisfies Offer;
