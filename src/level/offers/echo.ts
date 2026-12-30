import { ECHO_SAYS, echoValleyIn } from "../../games/echo.ts";
import { hasMotifs, motifs } from "../../games/motifs.ts";
import type { Offer } from "../offers.ts";

const bubble = (x: number, y: number, r: number) => `<circle cx="${x}" cy="${y}" r="${r}" fill="#fffdf6" stroke="#4a3222" stroke-width="3"/>`;

export default {
  picture: {
    things: [["mouse", 0.8, 0.76, 0.5]],
    runs: [0.25, 0.78, 0.36],
    ground: '<path fill="#dbe3b2" d="M0 76Q22 66 42 84Q52 92 62 84Q80 68 100 76V100H0Z"/>',
    notes: `${bubble(48, 40, 6)}${bubble(63, 27, 7)}${bubble(81, 38, 8)}`,
  },
  says: ECHO_SAYS,
  fits: hasMotifs,
  make: (song) => ({ game: echoValleyIn(song), rules: { kind: "ear", song, echoes: motifs(song) } }),
} satisfies Offer;
