import { MISSING_TONE_SAYS, missingToneIn } from "../../games/missingtone.ts";
import { hasMissingTones, missingTones } from "../../games/missingtones.ts";
import type { Offer } from "../offers.ts";
import { quarter, staff } from "../signs.ts";

export default {
  picture: {
    things: [["hedgehog", 0.2, 0.95, 0.5]],
    notes: `${staff(30, 9)}${quarter(18, 57, 20)}<g fill="none" stroke="#4a3222"><rect x="35" y="19" width="27" height="58" rx="8" fill="#fff0c8" stroke-width="4" stroke-dasharray="7 5"/><path stroke-width="6" stroke-linecap="round" d="M42 42Q42 33 49 33Q56 33 56 40Q56 46 49 50V54"/></g><circle cx="49" cy="64" r="3.800"/>${quarter(80, 48, 20)}`,
  },
  says: MISSING_TONE_SAYS,
  fits: hasMissingTones,
  make: (song) => ({ game: missingToneIn(song), rules: { kind: "ear", song, cases: missingTones(song) } }),
} satisfies Offer;
