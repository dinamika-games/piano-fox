import { tuneOf } from "../../games/falserhythms.ts";
import { SWAPPED_BARS_SAYS, swappedBarsIn } from "../../games/swappedbars.ts";
import { hasSwappedBars, swappedBars } from "../../games/swaps.ts";
import type { Offer } from "../offers.ts";
import { quarter, staff } from "../signs.ts";

export default {
  picture: {
    things: [["mouse", 0.27, 0.85, 0.38], ["hedgehog", 0.5, 0.95, 0.38], ["rabbit", 0.73, 0.85, 0.38]],
    // Two bars change their places.
    notes: `${staff(32, 7)}<path d="M50 32V60" stroke="#4a3222" stroke-width="3"/>${quarter(22, 53, 14)}${quarter(37, 49, 14)}${quarter(63, 42, 14)}${quarter(79, 46, 14)}<g fill="none" stroke="#a55a00" stroke-width="4.500" stroke-linecap="round" stroke-linejoin="round"><path d="M30 23Q50 5 70 23M62 21L70 23L71 14M38 21L30 23L29 14"/></g>`,
  },
  says: SWAPPED_BARS_SAYS,
  fits: hasSwappedBars,
  make(song) {
    const tune = tuneOf(song);
    return { game: swappedBarsIn(tune), rules: { kind: "ear", song: tune, lineUps: swappedBars(tune) } };
  },
} satisfies Offer;
