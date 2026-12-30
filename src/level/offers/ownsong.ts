import { ownSongRules } from "../../game/ownsong.ts";
import { OWN_SAYS, ownSong } from "../../games/ownsong.ts";
import { keysToInvent } from "../../music/question.ts";
import type { Offer } from "../offers.ts";
import { quarter, staff } from "../signs.ts";

const PENCIL =
  '<path fill="#f0a04b" stroke-linejoin="round" d="M56 68L60 55L81 21L92 28L71 62Z"/><path fill="#fffdf6" stroke-linejoin="round" d="M56 68L60 55L71 62Z"/><path d="M56 68L57.500 63L61 65.500Z"/>';

export default {
  // Notes which are just being written.
  picture: { things: [], notes: `${staff(38, 9)}${quarter(17, 65, 22)}${quarter(39, 56, 22)}${PENCIL}` },
  says: OWN_SAYS,
  make(song) {
    const own = ownSongRules(song);
    return { game: ownSong(own), rules: { kind: "free", own, tones: keysToInvent(song) } };
  },
} satisfies Offer;
