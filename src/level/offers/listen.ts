import { listen } from "../../games/listen.ts";
import { LISTEN_TEXTS } from "../../texts.ts";
import type { Offer } from "../offers.ts";
import { pair } from "../signs.ts";

export default {
  picture: { things: [["rabbit", 0.36, 0.9, 1]], notes: pair(60, 42) },
  says: LISTEN_TEXTS.hear,
  make: (song) => ({ game: listen, rules: { kind: "listen", song } }),
} satisfies Offer;
