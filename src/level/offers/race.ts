import { raceIn } from "../../games/race.ts";
import { CONCERT_TEXTS } from "../../texts.ts";
import type { Offer } from "../offers.ts";
import { pair } from "../signs.ts";

/** The finish, with its chequered flag. */
const FINISH =
  '<path stroke-linecap="round" d="M80 86V22"/><path fill="#fffdf6" d="M80 22H56V40H80Z"/><path stroke="none" d="M80 22H74V28H80ZM68 22H62V28H68ZM74 28H68V34H74ZM62 28H56V34H62ZM80 34H74V40H80ZM68 34H62V40H68Z"/>';

export default {
  picture: { things: [["hare", 0.4, 0.88, 0.52]], notes: `${pair(18, 34)}${FINISH}` },
  says: CONCERT_TEXTS,
  make: (song) => ({ game: raceIn(song), rules: { kind: "concert", song, encore: true } }),
} satisfies Offer;
