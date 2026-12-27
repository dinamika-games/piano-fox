// What the child did, in the one form which the rest of the game sees (DESIGN.md,
// section 9): it does not know whether the microphone, a MIDI cable, the keys of
// the computer or a finger on the screen told of it.

export interface Played {
  /** The key of the piano as a MIDI number (60 is the middle C), or a clap. */
  what: number | "clap";
  /** The moment of the strike, on the clock of the AudioContext. */
  seconds: number;
  /**
   * From 0 to 1. What cannot be misheard, as MIDI and the keys of the computer,
   * has 1. From the microphone, also what is unlikely is told: whoever takes it
   * has to ask for enough, see `decision.ts`. It is no exact probability.
   */
  certainty: number;
}
