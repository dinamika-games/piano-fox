import { BEAR_SAYS, sleepingBear } from "../../games/bear.ts";
import { silencesOf } from "../../games/cave.ts";
import { passageOf } from "../../judge/passage.ts";
import { rhythmOf } from "../../music/parts.ts";
import type { Offer } from "../offers.ts";

/** Who chooses the bear wants to meet it more than once. */
const LEAST_PHRASES = 2;

export default {
  picture: { things: [["bear-asleep", 0.5, 0.9, 0.7]], notes: "", claps: true },
  says: BEAR_SAYS,
  // NOTE: Only the rests of what is clapped: with two hands, the song has rests where the other hand goes on.
  fits(song) {
    const rhythm = rhythmOf(song);
    return rhythm.phrases.filter((phrase) => silencesOf(passageOf(rhythm, [phrase], "claps")).length > 0).length >= LEAST_PHRASES;
  },
  make: (song) => ({ game: sleepingBear, rules: { kind: "clapping", song: rhythmOf(song) } }),
} satisfies Offer;
