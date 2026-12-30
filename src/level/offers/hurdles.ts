import { hurdles } from "../../games/hurdles.ts";
import { rhythmOf } from "../../music/parts.ts";
import { HURDLES_TEXTS } from "../../texts.ts";
import type { Offer } from "../offers.ts";

export default {
  picture: { things: [["hurdle", 0.5, 0.9, 0.78]], notes: "", claps: true },
  says: HURDLES_TEXTS,
  make: (song) => ({ game: hurdles, rules: { kind: "clapping", song: rhythmOf(song) } }),
} satisfies Offer;
