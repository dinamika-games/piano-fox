import { mixedTonesOf } from "../../games/chase.ts";
import { GOOSE_SAYS, gooseChase } from "../../games/goosechase.ts";
import { PaceBook } from "../../judge/pace.ts";
import type { Offer } from "../offers.ts";
import { quarter, staff } from "../signs.ts";

/** The tones are those which each hand knows by then, so in any song there are enough. */
export default {
  picture: { things: [["goose", 0.68, 0.94, 0.46]], notes: `${staff(12, 8)}${quarter(15, 44, 20)}${quarter(35, 32, 20)}` },
  says: GOOSE_SAYS,
  make(song) {
    const pace = new PaceBook();
    return { game: gooseChase(pace), rules: { kind: "reading", drawn: mixedTonesOf(song, pace) } };
  },
} satisfies Offer;
