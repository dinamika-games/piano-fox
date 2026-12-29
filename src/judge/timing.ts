// Whether a strike came in time: the only place which decides that. What it learns from the
// child, between two tries, is in `timekeeper.ts`. Why these numbers: docs/TIMING.md.

import type { Played } from "../input/played.ts";

/** How it was struck: "piano" by the microphone, "midi" over a cable. Each way has a delay of its own: that of the device, and the habit of the child. */
export type Way = "claps" | "piano" | "midi" | "computer keys" | "screen";
export const WAYS: readonly Way[] = ["claps", "piano", "midi", "computer keys", "screen"];

export function wayOf({ source, what }: Pick<Played, "source" | "what">): Way {
  if (source !== "microphone") return source;
  return what === "clap" ? "claps" : "piano";
}

/** What a try goes by. It must not change while the try runs: that would be unfair. */
export interface TimeRule {
  /** So much earlier or later is still in time, both in seconds; `beat` is the length of a beat. */
  tolerance(beat: number): number;
  /** How much later than due a strike seems although it was in time, in seconds. */
  delay: Readonly<Record<Way, number>>;
  /**
   * The ways whose delay is only a guess yet. "Too early" and "too late" may then be the fault of
   * the device, and must not count as a mistake of the child.
   */
  learning?: readonly Way[];
}

export type Timing = "in time" | "too early" | "too late";

/** `offset`: how much later than due it was struck, without the constant delay. */
export function timingOf(offset: number, tolerance: number): Timing {
  if (Math.abs(offset) <= tolerance) return "in time";
  return offset < 0 ? "too early" : "too late";
}

/** In beats: lets most of the first graders of Kertész and Honbolygó (2023) pass, see DESIGN.md, section 9. */
export const WIDE = 0.25;
/** In seconds: it is never stricter than this, however quick the beat and however steady the child. */
export const STRICTEST = 0.12;
/** In beats: from half a beat on, a strike belongs to another beat, however much an adult widens. */
const WIDEST = 0.45;

/** `share` is in beats; `wider` is what an adult has set, 1 or more. */
export function toleranceOf(beat: number, share = WIDE, wider = 1): number {
  const widened = Math.max(STRICTEST, share * beat) * Math.max(1, wider);
  return Math.max(STRICTEST, Math.min(widened, WIDEST * beat));
}

/** Learns nothing and takes out no delay. */
export const PLAIN_TIME: TimeRule = {
  tolerance: (beat) => toleranceOf(beat),
  delay: { claps: 0, piano: 0, midi: 0, "computer keys": 0, screen: 0 },
};
