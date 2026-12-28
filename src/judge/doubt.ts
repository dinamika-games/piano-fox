// Why we are not sure: what to tell the child depends on it, as other things help when somebody talks
// than when a tone was too soft. What it is taken from, and how often it is right: docs/REPETITION.md.
//
// It is never the fault of the child, and no word or picture may look so.

import { THRESHOLDS } from "../hearing/decision.ts";
import type { Played } from "../input/played.ts";
import type { Expected } from "./passage.ts";

/**
 * - "unclear": something sounded, and nothing tells against the expected keys
 * - "some keys": of several keys together, only some were heard
 * - "octave": the same note, but higher or lower
 * - "other key": another key, but not clearly
 * - "talking": one sound after the other, as when somebody talks
 */
export type Why = "unclear" | "some keys" | "octave" | "other key" | "talking";
/** The same for a whole try. "Not heard": there was no sound at all. */
export type Trouble = Why | "not heard";
export const TROUBLES: readonly Trouble[] = ["unclear", "some keys", "octave", "other key", "talking", "not heard"];

export interface Doubt {
  why: Why;
  /** With a beat: whether something sounded when the note was due. */
  inTime?: boolean;
}

/** `played` is `undefined` if nobody knows what it was. */
export interface Sound {
  seconds: number;
  played?: Played;
}

/** In seconds: what comes closer together is one sound. */
const APART = 0.1;
/** From so many sounds at one note on, somebody talks. */
const TALKING = 3;
/** From this certainty on, another key tells against the expected one. */
const AGAINST = 0.2;

/** After so many times in a row "not sure", the way to play is in question, not the child: tell what may help. */
export const MOST_UNSURE = 3;

export function whyOf(keys: Expected["keys"], sounds: readonly Sound[]): Why {
  let count = 0;
  let last = -Infinity;
  for (const seconds of sounds.map((sound) => sound.seconds).sort((a, b) => a - b)) {
    if (seconds - last < APART) continue;
    count++;
    last = seconds;
  }
  if (count >= TALKING) return "talking";
  if (keys === "clap") return "unclear";
  const certaintyOf = (isMeant: (key: number) => boolean) =>
    Math.max(0, ...sounds.map(({ played }) => (played !== undefined && played.what !== "clap" && isMeant(played.what) ? played.certainty : 0)));
  const isOctave = (key: number) => keys.some((one) => key !== one && (key - one) % 12 === 0);
  if (certaintyOf((key) => !keys.includes(key) && !isOctave(key)) >= AGAINST) return "other key";
  const heard = keys.filter((one) => certaintyOf((key) => key === one) >= THRESHOLDS.expected);
  if (keys.length > 1 && heard.length > 0) return "some keys";
  return certaintyOf(isOctave) >= AGAINST ? "octave" : "unclear";
}
