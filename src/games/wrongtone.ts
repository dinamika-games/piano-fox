// The words for a wrong tone (DESIGN.md, section 4): "That was E. We need D, one step down." Knows no browser.

import type { Distance } from "../judge/distance.ts";
import { fill, noteName, WRONG_TONE_TEXTS as TEXTS } from "../texts.ts";

/** In steps: nobody counts further, and each number needs a file of the voice. */
export const OCTAVE = 7;
/** Between the pieces of `WRONG_TONE_TEXTS`. */
export const PIECES = " | ";

export function wrongToneText({ heard, wanted, steps, semitones }: Distance): string {
  const isUp = semitones > 0;
  const count = Math.abs(steps);
  const text =
    semitones % 12 === 0 ? (isUp ? TEXTS.octaveUp : TEXTS.octaveDown)
    : count === 0 ? (isUp ? TEXTS.nextUp : TEXTS.nextDown)
    : count === 1 ? (isUp ? TEXTS.oneUp : TEXTS.oneDown)
    : count > OCTAVE ? (isUp ? TEXTS.farUp : TEXTS.farDown)
    : isUp ? TEXTS.up : TEXTS.down;
  return fill(text.replaceAll(PIECES, " "), { heard: noteName(heard), wanted: noteName(wanted), count });
}
