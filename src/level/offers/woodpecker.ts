import { rhythmsOf, threeRhythmsOf } from "../../games/threerhythms.ts";
import { woodpecker, WOODPECKER_SAYS } from "../../games/woodpecker.ts";
import { rhythmOf } from "../../music/parts.ts";
import type { Offer } from "../offers.ts";

export default {
  picture: { things: [["woodpecker", 0.52, 0.94, 0.8]], notes: "", claps: true },
  says: WOODPECKER_SAYS,
  make(song) {
    const three = threeRhythmsOf(rhythmOf(song));
    return { game: woodpecker(three), rules: { kind: "woodpecker", rhythms: rhythmsOf(three) } };
  },
} satisfies Offer;
