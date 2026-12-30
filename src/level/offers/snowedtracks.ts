import { SNOW_SAYS, snowedTracks } from "../../games/snowedtracks.ts";
import { hasTracks, tracksOf } from "../../games/tracks.ts";
import type { Offer } from "../offers.ts";
import { quarter, staff } from "../signs.ts";

/** A staff with two notes, and snow over the place of the one between them. */
const SNOW =
  '<path fill="#e6eff8" stroke="#57769a" stroke-width="2.500" stroke-linejoin="round" d="M36 25Q42 15 49 24Q56 14 63 25V82Q50 86 36 82Z"/>' +
  '<path fill="none" stroke="#2f4f75" stroke-width="2.500" stroke-linecap="round" d="M49.500 41V65M39 47L60 59M39 59L60 47"/>';

export default {
  picture: { things: [["paw-print", 0.17, 0.53, 0.6]], notes: `${staff(33, 10)}${quarter(80, 58, 24)}${SNOW}` },
  says: SNOW_SAYS,
  fits: hasTracks,
  make: (song) => ({ game: snowedTracks, rules: { kind: "reading", snowed: tracksOf(song) } }),
} satisfies Offer;
