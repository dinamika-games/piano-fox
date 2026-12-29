// Finds the claps among the onsets (DESIGN.md, section 9): asks the classifier, minds how loud
// this child claps, and waits a little after each clap, so that the echo of the room does not
// count. It knows nothing of the game; for that, see `clapexpectation.ts`.

import type { Played } from "../input/played.ts";
import { certaintyOf, classify, type ClapWeights } from "./clapclassifier.ts";
import type { ClapFeatures } from "./clapfeatures.ts";
import { isOnlyVoice, isWithin, type Span } from "./deaf.ts";
import type { Onset } from "./onsets.ts";

/** From this certainty on, it is a clap. The training sets the offset of the formula so. */
export const CLAP_CERTAINTY = 0.5;
/** While the fox speaks, a clap has to be at least so certain: no syllable of its voice was, and nine of ten claps louder than it were (docs/VOICE.md). */
export const CLAP_OVER_VOICE = 0.9;
/** Seconds after a clap in which nothing is accepted. Sixteenths at 120 beats a minute leave 0.125. */
export const PAUSE = 0.09;
/** All claps are told at most so many seconds after they happened, if the worker keeps up. */
export const CLAP_DELAY = 0.15;
/** What is less certain is not worth telling the game. */
const LEAST_CERTAINTY = 0.1;

/**
 * How loud this child claps on this device. "Hello, hands!" measures it, as the median of
 * `ClapFeatures.level` of four claps. Without it, the loudness does not count.
 */
export interface ClapLevel {
  /** In dB, as `ClapFeatures.level`. */
  level: number;
}

/**
 * So many dB softer than usual, a clap may be. Of the people measured by Repp (1987, as quoted by
 * Papadakis and Stavroulakis, 2020), the most uneven one had a standard deviation of 5.2 dB, so
 * this is more than twice that.
 */
export const SOFTER = 12;
/** What each further dB takes from the evidence. */
const PER_DECIBEL = 1;

export interface SoundHeard {
  what: "clap" | "piano" | "something else";
  /** The time of the onset, on the clock of the AudioContext. */
  seconds: number;
  /** From 0 to 1: that it was a clap, whatever `what` says. */
  certainty: number;
  /** Only the level of the child speaks against a clap; see `ClapLevelFollower`. */
  tooSoft: boolean;
  /** The fox spoke then, but the clap was clear. */
  isOverVoice?: true;
  features: ClapFeatures;
}

/** Whether it is a clap by its sound alone, however soft. */
export const soundsLikeClap = ({ what, tooSoft }: Pick<SoundHeard, "what" | "tooSoft">) => what === "clap" || tooSoft;

export class ClapFinder {
  private readonly onSound: (sound: SoundHeard) => void;
  private readonly weights: ClapWeights | undefined;
  private level: ClapLevel | undefined;
  private last = -Infinity;
  private deaf: readonly Span[] = [];

  /** `weights` only for the tools; otherwise those of `clapweights.ts` count. */
  constructor(onSound: (sound: SoundHeard) => void, weights?: ClapWeights) {
    this.onSound = onSound;
    this.weights = weights;
  }

  /** From now on; `undefined`: not known. */
  setLevel(level: ClapLevel | undefined): void {
    this.level = level;
  }

  /** When the game itself sounds, as the woodpecker, from `Air` (`src/sound/air.ts`): nothing of it is told, nor pauses for a clap. */
  setDeaf(spans: readonly Span[]): void {
    this.deaf = spans;
  }

  /** Takes the onsets of the range "claps", in the order of time. */
  add(features: ClapFeatures, { strength, seconds }: Pick<Onset, "strength" | "seconds">): void {
    const isDeaf = isWithin(this.deaf, seconds);
    if (seconds - this.last < PAUSE || (isDeaf && !isOnlyVoice(this.deaf, seconds))) return;
    const { clapEvidence, otherwise } = classify({ ...features, strength }, this.weights);
    const missing = this.level === undefined ? 0 : Math.max(0, this.level.level - SOFTER - features.level);
    const certainty = certaintyOf(clapEvidence - PER_DECIBEL * missing);
    // What else sounded then is the voice, and nobody needs to know.
    if (isDeaf && certainty < CLAP_OVER_VOICE) return;
    const isClap = certainty >= CLAP_CERTAINTY;
    if (isClap) this.last = seconds;
    const tooSoft = !isClap && certaintyOf(clapEvidence) >= CLAP_CERTAINTY;
    this.onSound({ what: isClap ? "clap" : otherwise, seconds, certainty, tooSoft, features, ...(isDeaf ? { isOverVoice: true } : {}) });
  }
}

/** For the game: also what is probably no clap, but not what surely is none. */
export function playedOf({ seconds, certainty, isOverVoice }: SoundHeard): Played | undefined {
  if (certainty < LEAST_CERTAINTY) return undefined;
  return { what: "clap", seconds, certainty, source: "microphone", ...(isOverVoice ? { isOverVoice } : {}) };
}
