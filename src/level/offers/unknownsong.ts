import { UNKNOWN } from "../../games/tunepictures.ts";
import { UNKNOWN_SONG_SAYS, unknownSong } from "../../games/unknownsong.ts";
import { hasUnknownSongs, unknownSongs } from "../../games/unknowntunes.ts";
import type { Offer } from "../offers.ts";
import { quarter, staff } from "../signs.ts";

export default {
  picture: {
    things: [],
    // Notes, and a picture which nobody knows yet.
    notes: `${staff(54, 7)}${quarter(14, 78, 20)}${quarter(32, 71, 20)}${quarter(68, 64, 20)}${quarter(86, 75, 20)}<g transform="rotate(-6 50 32)"><rect x="29" y="7" width="42" height="46" rx="6" fill="#fff0c8" stroke="#4a3222" stroke-width="3.500"/><g transform="translate(29 9) scale(0.42)" fill="none" stroke="#4a3222" stroke-linecap="round">${UNKNOWN}</g></g>`,
  },
  says: UNKNOWN_SONG_SAYS,
  fits: hasUnknownSongs,
  make: (song) => ({ game: unknownSong, rules: { kind: "ear", unknown: unknownSongs(song) } }),
} satisfies Offer;
