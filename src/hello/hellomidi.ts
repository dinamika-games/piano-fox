// "Hello, piano!" with a digital piano on a cable: the same five keys, which now only tell whether it is the piano we hear, and whether it
// sends the right numbers. By its settings, it may send all keys an octave higher or lower, or transposed. We cannot know that from the
// child, which may have taken the wrong key, so an adult is asked. Knows no browser.

import { ASKED_KEYS } from "../hearing/tuning.ts";

export type HelloMidiState =
  | { state: "asking"; key: number; heard?: number }
  /** All which was heard was so many semitones too high. */
  | { state: "shifted"; semitones: number }
  | { state: "done" };

/** So many times in a row the same distance from the asked key. */
const SAME = 3;

export class HelloMidi {
  private readonly waiting = [...ASKED_KEYS];
  private distance = 0;
  private count = 0;
  state: HelloMidiState = { state: "asking", key: ASKED_KEYS[0] };

  add(heard: number): HelloMidiState {
    if (this.state.state !== "asking") return this.state;
    const { key } = this.state;
    const distance = heard - key;
    if (distance === 0) {
      this.count = 0;
      this.waiting.shift();
      this.state = this.waiting.length === 0 ? { state: "done" } : { state: "asking", key: this.waiting[0] };
      return this.state;
    }
    this.count = distance === this.distance ? this.count + 1 : 1;
    this.distance = distance;
    this.state = this.count >= SAME ? { state: "shifted", semitones: distance } : { state: "asking", key, heard };
    return this.state;
  }
}
