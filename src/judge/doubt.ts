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
 * - "missed one": a later note was clearly heard, so we probably missed the asked one (`whereabouts.ts`)
 * - "lost sound": the device was too slow, and nobody knows what sounded meanwhile
 */
export type Why = "unclear" | "some keys" | "octave" | "other key" | "talking" | "missed one" | "lost sound";
/** The same for a whole try. "Not heard": there was no sound at all. */
export type Trouble = Why | "not heard";
export const TROUBLES: readonly Trouble[] = ["unclear", "some keys", "octave", "other key", "talking", "missed one", "lost sound", "not heard"];

export interface Doubt {
  why: Why;
  /** With a beat: whether something sounded when the note was due. */
  inTime?: boolean;
}

/** `played` is `undefined` if nobody knows what it was. */
export interface Sound {
  seconds: number;
  played?: Played;
  /** The sound was lost from here until `seconds`: anything may have been struck. */
  lostFrom?: number;
}

export const isLost = ({ lostFrom }: Sound): boolean => lostFrom !== undefined;

/** In seconds: what comes closer together is one sound. */
const APART = 0.1;
/** From so many sounds at one note on, somebody talks. */
const TALKING = 3;
/** From this certainty on, another key tells against the expected one. */
const AGAINST = 0.2;

/** After so many times in a row "not sure", the way to play is in question, not the child: tell what may help. */
export const MOST_UNSURE = 3;

/** In seconds: in lost sound, there may have been a strike for each of these. */
const LOST_STRIKE = 0.25;

/**
 * Whether no other key than these was clearly heard.
 *
 * NOTE: On a busy computer, Chrome cuts 10 or 20 ms out of the sound now and then, and nothing tells it. The network then
 * takes a tone which still rings for struck again, with full certainty. So the key which was right before, heard once more,
 * is no mistake the first time (docs/DECISION.md, "Lost sound").
 */
export function isOnly(keys: readonly number[], played: readonly Played[]): boolean {
  const clear = played.filter(({ certainty }) => certainty >= THRESHOLDS.extra);
  return clear.length > 0 && clear.every(({ what }) => what !== "clap" && keys.includes(what));
}

/** How many strikes there may have been. */
export function countOf(sounds: readonly Sound[]): number {
  let count = 0;
  let last = -Infinity;
  for (const { seconds, lostFrom } of [...sounds].sort((a, b) => a.seconds - b.seconds)) {
    if (lostFrom !== undefined) count += Math.ceil((seconds - lostFrom) / LOST_STRIKE);
    else if (seconds - last >= APART) {
      count++;
      last = seconds;
    }
  }
  return count;
}

export function whyOf(keys: Expected["keys"], sounds: readonly Sound[]): Why {
  if (sounds.some(isLost)) return "lost sound";
  if (countOf(sounds) >= TALKING) return "talking";
  if (keys === "clap") return "unclear";
  const certaintyOf = (isMeant: (key: number) => boolean) =>
    Math.max(0, ...sounds.map(({ played }) => (played !== undefined && played.what !== "clap" && isMeant(played.what) ? played.certainty : 0)));
  const isOctave = (key: number) => keys.some((one) => key !== one && (key - one) % 12 === 0);
  if (certaintyOf((key) => !keys.includes(key) && !isOctave(key)) >= AGAINST) return "other key";
  const heard = keys.filter((one) => certaintyOf((key) => key === one) >= THRESHOLDS.expected);
  if (keys.length > 1 && heard.length > 0) return "some keys";
  return certaintyOf(isOctave) >= AGAINST ? "octave" : "unclear";
}
