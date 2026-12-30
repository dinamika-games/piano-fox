import { northernLightsIn } from "../../games/northernlights.ts";
import { CONCERT_TEXTS } from "../../texts.ts";
import type { Offer } from "../offers.ts";
import { pair } from "../signs.ts";

/** Curtains of light over the snow. */
const LIGHTS =
  '<path fill="#454b8c" stroke="none" d="M0 0H100V100H0Z"/><g stroke="none"><path fill="#9ff0c4" d="M4 74V34Q14 14 24 30T44 22V74Q24 80 4 74Z"/><path fill="#c9b8fa" d="M44 74V22Q56 8 66 26T82 24V74Q62 80 44 74Z"/><path fill="#9fe3ee" d="M82 74V24Q92 18 100 32V74Q92 78 82 74Z"/></g><path fill="none" stroke="#fff" stroke-width="1.500" d="M14 70V34M24 72V38M34 70V32M56 71V26M66 72V36M75 70V32M91 70V34"/><path fill="#fdfeff" stroke="#6d78ad" stroke-width="2" d="M-2 80Q24 66 50 76T102 74V102H-2Z"/>';

export default {
  picture: { things: [["goose", 0.42, 0.87, 0.52]], notes: pair(66, 50), ground: LIGHTS },
  says: CONCERT_TEXTS,
  make: (song) => ({ game: northernLightsIn(song), rules: { kind: "concert", song, encore: true } }),
} satisfies Offer;
