import { MILL_SAYS, millIn } from "../../games/mill.ts";
import { hasMill, millSongOf } from "../../games/millsong.ts";
import type { Offer } from "../offers.ts";
import { quarter } from "../signs.ts";

/** Between the hands above and the signs in the corners below: the wheel in its brook, on its left a tone, on its right a rest. */
const WHEEL = `<g fill="none" stroke-width="3">${[0, 45, 90, 135].map((turn) => `<path transform="rotate(${turn} 50 68)" d="M50 50V86M46 51H54M46 85H54"/>`).join("")}<circle cx="50" cy="68" r="12"/></g>`;
const REST = '<path fill="none" stroke-width="3" d="M78 38L84 46Q77 51 85 59"/><path fill="none" stroke-width="3.500" d="M85 59Q76 56 81 65"/>';

export default {
  picture: { things: [], ground: '<path class="level-river" d="M0 84Q12 79 25 84T50 84T75 84T100 84V100H0Z"/>', notes: `${WHEEL}${quarter(18, 60)}${REST}`, claps: true },
  says: MILL_SAYS,
  fits: (song) => hasMill(millSongOf(song)),
  make(song) {
    const own = millSongOf(song);
    return { game: millIn(own), rules: { kind: "song", song: own } };
  },
} satisfies Offer;
