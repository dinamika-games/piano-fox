// What the game knows may help to tell a clap: when it expects one, less is enough, and
// far from any, more is needed. This is Bayes' rule, with the expectation of the game as the odds
// before anything was heard.
//
// NOTE: Apart from the rest on purpose, and nobody has to use it. It must not hide a child's
// mistakes: a clear clap at a wrong moment still counts, and nothing becomes a clap only since
// one was expected.

import { certaintyOf, evidenceOf } from "./clapclassifier.ts";

/** In odds, as `evidenceFor`: near an expected clap, 2.7 times as likely, elsewhere as much less. */
const EXPECTED = 1;
const NOT_EXPECTED = -1;

/**
 * The certainty of a clap heard at `seconds`, if the game expects claps at the times
 * `expected`. `tolerance` is how far from them a clap is still in time (DESIGN.md, "Timing").
 */
export function withExpectation(certainty: number, seconds: number, expected: readonly number[], tolerance: number): number {
  // What cannot be misheard stays so.
  if (certainty <= 0 || certainty >= 1) return certainty;
  const near = expected.some((time) => Math.abs(time - seconds) <= tolerance);
  return certaintyOf(evidenceOf(certainty) + (near ? EXPECTED : NOT_EXPECTED));
}
