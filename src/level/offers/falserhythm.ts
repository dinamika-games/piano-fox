import { FALSE_RHYTHM_SAYS, falseRhythmIn } from "../../games/falserhythm.ts";
import { falseRhythms, hasFalseRhythms, tuneOf } from "../../games/falserhythms.ts";
import type { Offer } from "../offers.ts";
import { quarter, staff } from "../signs.ts";

export default {
  picture: {
    things: [["hedgehog", 0.22, 0.95, 0.45]],
    // Below the notes, how long each one is; one of them is too long.
    notes: `${staff(34, 8)}${quarter(26, 56, 17)}${quarter(50, 52, 17)}${quarter(78, 48, 17)}<g fill="none" stroke="#3b6ea5" stroke-width="6"><path d="M20 76H40M46 76H86"/></g><path d="M50 88H92" stroke="#7a3b12" stroke-width="6" stroke-dasharray="4 3"/>`,
    claps: true,
  },
  says: FALSE_RHYTHM_SAYS,
  fits: hasFalseRhythms,
  make(song) {
    const tune = tuneOf(song);
    return { game: falseRhythmIn(tune), rules: { kind: "woodpecker", song: tune, cases: falseRhythms(tune) } };
  },
} satisfies Offer;
