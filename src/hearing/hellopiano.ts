// The part of "Hello, piano!" (DESIGN.md, section 9) which decides what to ask
// next: five single keys, and again those which were not clear.

import type { KeyMeasured } from "./keylistener.ts";
import { AGREEING, ASKED_KEYS, combineKeys, type KeyTuning, median, MOST_CENTS, type PianoTuning, type TuningProblem } from "./tuning.ts";

export type HelloPianoState =
  /** `again` tells why the last strike did not count, if so. */
  | { state: "asking"; key: number; again?: "soft" | "unclear" | "other key" | "disagrees" }
  | { state: "done"; tuning: PianoTuning }
  | { state: "failed"; problem: TuningProblem };

/** A key is left out after so many strikes which did not count. */
const MOST_TRIES = 3;

export class HelloPiano {
  private readonly measured = new Map<number, KeyTuning>();
  private waiting: number[] = [...ASKED_KEYS];
  private tries = 0;
  private askedAgain = false;
  state: HelloPianoState = { state: "asking", key: ASKED_KEYS[0] };

  /** Takes what was measured, and gives the new `state`. */
  add(measured: KeyMeasured): HelloPianoState {
    const problem = "problem" in measured ? measured.problem : undefined;
    // Nobody played.
    if (problem === "nothing") return this.state;
    if (this.state.state !== "asking" || measured.key !== this.state.key) return this.state;
    // NOTE: Off by a semitone counts, as the whole piano may be so flat. If only
    // this key is, it will disagree with the others.
    const again =
      "problem" in measured ? problem : Math.abs(measured.cents) > MOST_CENTS ? ("other key" as const) : undefined;
    if (again !== undefined && ++this.tries < MOST_TRIES) {
      this.state = { state: "asking", key: measured.key, again };
      return this.state;
    }
    if (!("problem" in measured) && again === undefined) this.measured.set(measured.key, measured);
    this.tries = 0;
    this.waiting.shift();
    if (this.waiting.length > 0) this.state = { state: "asking", key: this.waiting[0] };
    else this.finish();
    return this.state;
  }

  private finish(): void {
    const keys = [...this.measured.values()];
    const tuning = combineKeys(keys);
    if (typeof tuning !== "string") {
      this.state = { state: "done", tuning };
      return;
    }
    if (tuning === "disagree" && !this.askedAgain) {
      // Probably some wrong keys: only these once more, and those which were never clear.
      this.askedAgain = true;
      const middle = median(keys.map(({ cents }) => cents));
      this.waiting = ASKED_KEYS.filter((key) => {
        const measured = this.measured.get(key);
        return measured === undefined || Math.abs(measured.cents - middle) > AGREEING;
      });
      this.state = { state: "asking", key: this.waiting[0], again: "disagrees" };
      return;
    }
    this.state = { state: "failed", problem: tuning };
  }
}
