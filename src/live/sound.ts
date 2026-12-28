// What the level says about the microphone: whether it is too loud for it, or whether
// nothing at all comes from it.

import type { Report } from "../hearing/worker.ts";

/**
 * NOTE: Some browsers and devices do not tell that a microphone is switched off, and just
 * send zeros, or only the last bit of 16, which is at most -90 dB. A room is never so quiet,
 * and a microphone adds noise of its own. But one with noise suppression may send zeros while
 * nobody plays, so the message says how to find out.
 */
const NO_SOUND = -85; // dB
/** For so long, in seconds, as a microphone may need a moment to start. */
export const NO_SOUND_AFTER = 3;
/** Single samples at the limit do no harm. */
const LEAST_CLIPPED = 3;
/** So long the warning stays, in seconds, or nobody could read it. */
export const CLIPPING_SHOWN = 4;

export type SoundState = "fine" | "too loud" | "no sound";

export class SoundWatch {
  private lastSound: number | undefined;
  private lastClipped = -Infinity;

  /** Takes all reports, one after the other. */
  add({ seconds, level, clipped }: Pick<Report, "seconds" | "level" | "clipped">): SoundState {
    if (level > NO_SOUND || this.lastSound === undefined) this.lastSound = seconds;
    if (clipped >= LEAST_CLIPPED) this.lastClipped = seconds;
    if (seconds - this.lastSound >= NO_SOUND_AFTER) return "no sound";
    return seconds - this.lastClipped < CLIPPING_SHOWN ? "too loud" : "fine";
  }
}
