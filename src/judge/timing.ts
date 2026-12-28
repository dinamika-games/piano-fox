// Whether a strike came in time: the only place which decides that.
//
// NOTE: Provisional, a plain comparison. The limit of 120 ms, the constant delay of the device
// and the child, and a tolerance which changes (DESIGN.md, section 9, "Timing") are a task
// of their own. They fit behind `TimeRule`: one object can live longer than a try and learn
// from the strikes which it compares.

export interface Timing {
  result: "in time" | "too early" | "too late";
  /** In seconds, how much later than due; negative if earlier. */
  offset: number;
}

export interface TimeRule {
  /** All in seconds; `beat` is the length of a beat. */
  compare(struck: number, due: number, beat: number): Timing;
  /** The last moment which is still in time. */
  latest(due: number, beat: number): number;
}

/** In beats: lets most of the first graders of Kertész and Honbolygó (2023) pass, see DESIGN.md, section 9. */
const TOLERANCE = 0.25;

export const PLAIN_TIME: TimeRule = {
  compare(struck, due, beat) {
    const offset = struck - due;
    if (Math.abs(offset) <= TOLERANCE * beat) return { result: "in time", offset };
    return { result: offset < 0 ? "too early" : "too late", offset };
  },
  latest: (due, beat) => due + TOLERANCE * beat,
};
