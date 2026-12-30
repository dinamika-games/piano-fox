import { CUB_SAYS, motherAndCub } from "../../games/cub.ts";
import { turnsFirst } from "../../games/turns.ts";
import type { Offer } from "../offers.ts";
import { quarter, staff } from "../signs.ts";

/** Two staffs, and on each one of them. Where the hands play together, they take turns in each phrase first. */
export default {
  picture: { things: [["fox-mother", 0.42, 0.99, 0.32]], notes: `${staff(60, 5)}${quarter(74, 74, 14)}`, runs: true },
  says: CUB_SAYS,
  fits: ({ written }) => written.hands.length > 1,
  make: (song) => ({ game: motherAndCub, rules: { kind: "song", song: turnsFirst(song) } }),
} satisfies Offer;
