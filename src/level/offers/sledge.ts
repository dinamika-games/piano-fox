import { sledgeIn } from "../../games/sledge.ts";
import { CONCERT_TEXTS } from "../../texts.ts";
import type { Offer } from "../offers.ts";
import { quarter } from "../signs.ts";

/** A hill in the snow, and a sledge which goes down on it. */
const HILL = '<path fill="#fdfeff" stroke="#6d83a8" stroke-width="2" d="M0 58Q30 60 55 74T100 84V100H0Z"/>';
const SLEDGE = '<g transform="translate(-7 -4) rotate(20 46 66)"><path fill="none" stroke-width="3" stroke-linecap="round" d="M22 70H70Q80 70 78 60M32 70V63M60 70V63"/><path fill="#d9543f" stroke-width="2" d="M22 58H70V63H22Z"/></g>';

export default {
  picture: { things: [["fox-mother", 0.39, 0.56, 0.34], ["mouse", 0.62, 0.625, 0.46]], notes: quarter(76, 32), ground: `${HILL}${SLEDGE}` },
  says: CONCERT_TEXTS,
  make: (song) => ({ game: sledgeIn(song), rules: { kind: "concert", song, encore: true } }),
} satisfies Offer;
