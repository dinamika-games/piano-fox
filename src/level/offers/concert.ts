import { concert } from "../../games/concert.ts";
import { CONCERT_TEXTS } from "../../texts.ts";
import type { Offer } from "../offers.ts";
import { pair, quarter } from "../signs.ts";

export default {
  picture: { things: [["hare", 0.66, 0.84, 0.5], ["hedgehog", 0.31, 0.88, 0.62], ["mouse", 0.53, 0.94, 0.62]], notes: `${pair(20, 38)}${quarter(60, 30, 20)}` },
  says: CONCERT_TEXTS,
  make: (song) => ({ game: concert(song.phrases.length), rules: { kind: "concert", song, encore: true } }),
} satisfies Offer;
