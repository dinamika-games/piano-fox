import { climbOf } from "../../games/climb.ts";
import { CLIMBING_SAYS, climbingTree } from "../../games/climbingtree.ts";
import type { Offer } from "../offers.ts";
import { quarter, staff } from "../signs.ts";

const TREE =
  '<path fill="#d9b98c" stroke="#8a6a4a" d="M62 102Q70 84 69 40H86Q86 84 96 102Z"/><path fill="#b9cf86" stroke="#7f9a4e" d="M44 34A13 13 0 0 1 52 14A17 17 0 0 1 82 5A15 15 0 0 1 104 22V44A14 14 0 0 1 84 46A15 15 0 0 1 60 46A12 12 0 0 1 44 34Z"/>' +
  '<g fill="#e4573d" stroke="#4a3222" stroke-width="1.200"><circle cx="62" cy="25" r="4.500"/><circle cx="80" cy="32" r="4.500"/></g>';

/** The way from note to note counts, so it takes all lines and spaces between the lowest and the highest note of the song: in any song there are enough. */
export default {
  picture: { things: [], notes: `${staff(50, 9)}${quarter(20, 77, 20)}${quarter(39, 68, 20)}${quarter(58, 59, 20)}`, ground: TREE },
  says: CLIMBING_SAYS,
  make(song) {
    const drawn = climbOf(song);
    return { game: climbingTree(drawn.tones), rules: { kind: "reading", drawn } };
  },
} satisfies Offer;
