import { FALSE_TONE_SAYS, falseToneIn } from "../../games/falsetone.ts";
import { falseTones, hasFalseTones } from "../../games/falsetones.ts";
import type { Offer } from "../offers.ts";
import { quarter, staff } from "../signs.ts";

export default {
  picture: {
    things: [["mouse", 0.2, 0.95, 0.5]],
    notes: `${staff(30, 9)}${quarter(20, 57, 20)}${quarter(43, 48, 20)}${quarter(83, 52.5, 20)}<g fill="none" stroke="#4a3222"><circle cx="45" cy="47" r="15" stroke-width="4"/><path stroke-width="8" stroke-linecap="round" d="M57 59L71 74"/></g>`,
  },
  says: FALSE_TONE_SAYS,
  fits: hasFalseTones,
  make: (song) => ({ game: falseToneIn(song), rules: { kind: "ear", song, cases: falseTones(song) } }),
} satisfies Offer;
