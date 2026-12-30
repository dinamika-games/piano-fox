import { theRun } from "../../games/therun.ts";
import { eachHandFirst } from "../../music/parts.ts";
import { RUN_TEXTS } from "../../texts.ts";
import type { Offer } from "../offers.ts";
import { quarter, staff } from "../signs.ts";

/** Where the hands play together, each phrase comes with each hand alone first. */
export default {
  picture: { things: [], notes: `${staff(52, 8.500)}${quarter(26, 82, 19)}${quarter(50, 78, 19)}${quarter(74, 73.500, 19)}`, runs: true },
  says: RUN_TEXTS,
  make: (song) => ({ game: theRun, rules: { kind: "song", song: eachHandFirst(song) } }),
} satisfies Offer;
