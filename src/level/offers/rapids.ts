import { rapidsIn } from "../../games/rapids.ts";
import { CONCERT_TEXTS } from "../../texts.ts";
import type { Offer } from "../offers.ts";
import { pair, quarter, staff } from "../signs.ts";

/** The river between the two staffs, and a raft on it. */
const WATER = '<path class="level-river" d="M0 45H100V79H0Z"/><path fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" d="M6 52q4 -4 8 0t8 0M70 51q4 -4 8 0t8 0M4 73q4 -4 8 0t8 0M74 74q4 -4 8 0t8 0"/>';
const RAFT = '<path fill="#c4915c" stroke-width="2" d="M26 66H74Q78 66 78 69.500T74 73H26Q22 73 22 69.500T26 66Z"/><path fill="#a86b40" stroke-width="2" d="M70 55L78 79"/>';

export default {
  picture: { things: [["hedgehog", 0.47, 0.675, 0.52]], notes: `${staff(20, 5)}${pair(24, 36)}${staff(82, 5)}${quarter(66, 34)}`, ground: `${WATER}${RAFT}` },
  says: CONCERT_TEXTS,
  make: (song) => ({ game: rapidsIn(song), rules: { kind: "concert", song, encore: true } }),
} satisfies Offer;
