// The keys of the piano, and what is known about each of them. Apart from the
// network itself, so that the page does not load ONNX Runtime.

export const KEY_COUNT = 88;
/** The lowest key of the piano, A0, as a MIDI number. */
export const LOWEST_KEY = 21;

/** Each value is from 0 to 1, for each key from the lowest one on. */
export interface KeyProbabilities {
  /** That the key was struck in this step, also if it was sounding before. */
  struck: Float32Array<ArrayBuffer>;
  /** That the key sounds, including the step in which it is struck. */
  sounding: Float32Array<ArrayBuffer>;
}
