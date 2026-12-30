import { steppingStones } from "../../games/steppingstones.ts";
import { STONES_TEXTS } from "../../texts.ts";
import type { Offer } from "../offers.ts";
import { quarter, RIVER, staff } from "../signs.ts";
import { tonesOf } from "../songparts.ts";

/** NOTE: Reading takes the tones of the song, and no others: in level 1, C, D and E. */
export default {
  picture: {
    things: [["stone-pale", 0.24, 0.74, 0.27], ["stone-pale", 0.51, 0.61, 0.27], ["stone-pale", 0.78, 0.48, 0.27]],
    notes: `${staff(34, 11)}${quarter(23, 67)}${quarter(50, 56)}${quarter(77, 45)}`,
    ground: RIVER,
    behind: true,
  },
  says: STONES_TEXTS,
  make: (song) => ({ game: steppingStones, rules: { kind: "reading", drawn: tonesOf(song) } }),
} satisfies Offer;
