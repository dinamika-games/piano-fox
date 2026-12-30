// What the child did, in the one form which the rest of the game sees (DESIGN.md,
// section 9), whether the microphone, a MIDI cable, the keys of the computer or a
// finger on the screen told of it.

/** The range of the songs, E2 to A5, as MIDI numbers. Below G2, there are only some notes of world 5. */
export const LOWEST_PLAYED = 40;
export const HIGHEST_PLAYED = 81;

/**
 * Where it came from.
 *
 * NOTE: The keys of the computer and the screen are for trying out, for testing, and for
 * the rhythm games. In reading and songs they earn no stars: there, only the piano counts.
 * "midi" is a digital piano on a cable: a real piano.
 */
export type Source = "microphone" | "midi" | "computer keys" | "screen";

/**
 * What is listened for in this game. No game wants both at the same moment ("The mill" has claps between tones, and is a "piano"), so only one is
 * listened for: claps would make the network hear keys, and a key is no clap.
 */
export type Mode = "piano" | "clapping";

export interface Played {
  /** The key of the piano as a MIDI number (60 is the middle C), or a clap. */
  what: number | "clap";
  /** The moment of the strike, on the clock of the page, see `clock.ts`. */
  seconds: number;
  /**
   * From 0 to 1. What cannot be misheard, as MIDI and the keys of the computer,
   * has 1. From the microphone, also what is unlikely is told: whoever takes it
   * has to ask for enough, see `decision.ts`. It is no exact probability.
   */
  certainty: number;
  source: Source;
  /** The microphone heard it while the fox spoke, and it was clear enough not to be the voice. */
  isOverVoice?: true;
}
