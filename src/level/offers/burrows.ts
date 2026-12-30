import { hideAndSeekIn } from "../../games/hideandseek.ts";
import { HIDE_TEXTS } from "../../texts.ts";
import type { Offer } from "../offers.ts";
import { quarter } from "../signs.ts";
import { CALLS_TEMPO, octaveOf } from "../songparts.ts";

const { again: _button, ...says } = HIDE_TEXTS;

export default {
  picture: { things: [["burrow", 0.5, 0.93, 0.68], ["mouse", 0.5, 0.925, 0.7]], notes: quarter(44, 27, 20) },
  says,
  make(song) {
    const octave = octaveOf(song);
    return { game: hideAndSeekIn(octave), rules: { kind: "ear", drawn: { tones: octave }, tempo: CALLS_TEMPO } };
  },
} satisfies Offer;
