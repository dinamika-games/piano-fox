// Clap, piano or something else (DESIGN.md, section 9)? Two small formulas on the numbers of
// `clapfeatures.ts`, one for "is it a clap?", and if not, one for "is it the piano?".
//
// Each is a logistic regression (Cox, 1958): a sum of the numbers, each times a weight, says how
// much speaks for it. As a clap has "neither little nor much" of some, the square of each
// number counts, too, with a weight of its own. The weights are plain data in
// `clapweights.ts`, found by `tools/claps/train.mjs`; `docs/CLAPS.md` tells how well it works,
// `docs/REFERENCES.md` has the work.

import type { ClapFeatures } from "./clapfeatures.ts";
import { CLAP_WEIGHTS } from "./clapweights.ts";

/** What the formulas know of a sound: its features, and the `strength` of its onset. */
export type Measured = Omit<ClapFeatures, "level" | "highest"> & { strength: number };

export interface Formula {
  /** What speaks for it before anything is measured. */
  offset: number;
  numbers: readonly {
    name: keyof Measured;
    /** The usual value and spread in the training: we count in spreads from the usual value. */
    usual: number;
    spread: number;
    weight: number;
    squareWeight: number;
  }[];
}

export interface ClapWeights {
  clap: Formula;
  piano: Formula;
}

/** Further out than this, in spreads, there was hardly anything to learn from. */
const FURTHEST = 3;

/**
 * How much speaks for it, as the logarithm of the odds: 0 is undecided, and each unit more
 * makes the odds 2.7 times as high.
 */
export function evidenceFor({ offset, numbers }: Formula, measured: Measured): number {
  let sum = offset;
  for (const { name, usual, spread, weight, squareWeight } of numbers) {
    const x = Math.min(FURTHEST, Math.max(-FURTHEST, (measured[name] - usual) / spread));
    sum += weight * x + squareWeight * x * x;
  }
  return sum;
}

export const certaintyOf = (evidence: number) => 1 / (1 + Math.exp(-evidence));
export const evidenceOf = (certainty: number) => Math.log(certainty / (1 - certainty));

export interface Classified {
  /** What speaks for a clap, see `evidenceFor`; from 0 on, it counts as one. */
  clapEvidence: number;
  /** What it is if it is no clap. */
  otherwise: "piano" | "something else";
}

export function classify(measured: Measured, weights: ClapWeights = CLAP_WEIGHTS): Classified {
  return {
    clapEvidence: evidenceFor(weights.clap, measured),
    otherwise: evidenceFor(weights.piano, measured) >= 0 ? "piano" : "something else",
  };
}
