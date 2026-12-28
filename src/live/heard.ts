// The last tones and claps, as the live view shows them.

import { median } from "../hearing/tuning.ts";

export interface HeardKey {
  /** The MIDI number. */
  key: number;
  /** From 0 to 1. */
  certainty: number;
}

/** One key, several struck together, or a clap. */
export interface HeardTone {
  seconds: number;
  /** From the lowest to the highest; empty for a clap. */
  keys: HeardKey[];
  certainty: number;
}

/** Struck within so many seconds, keys are shown as one chord. Children do not play faster. */
const TOGETHER = 0.1;
/** So many tones or claps are remembered. */
export const REMEMBERED_TONES = 6;
const REMEMBERED_DELAYS = 10;

export class HeardLog {
  /** The newest comes first. */
  tones: HeardTone[] = [];
  /** How many claps there were. */
  claps = 0;
  private delays: number[] = [];

  /** `now` is when we got to know it, on the same clock. */
  addKey({ key, certainty, seconds }: HeardKey & { seconds: number }, now: number): void {
    this.addDelay(now - seconds);
    const last = this.tones.at(0);
    const isTogether =
      last !== undefined && Math.abs(seconds - last.seconds) < TOGETHER && !last.keys.some((other) => other.key === key);
    if (!isTogether) {
      this.add({ seconds, keys: [{ key, certainty }], certainty });
      return;
    }
    last.keys = [...last.keys, { key, certainty }].sort((a, b) => a.key - b.key);
    last.certainty = Math.min(last.certainty, certainty);
  }

  addClap({ seconds, certainty }: { seconds: number; certainty: number }, now: number): void {
    this.addDelay(now - seconds);
    this.claps++;
    this.add({ seconds, keys: [], certainty });
  }

  private add(tone: HeardTone): void {
    this.tones = [tone, ...this.tones].slice(0, REMEMBERED_TONES);
  }

  private addDelay(seconds: number): void {
    this.delays = [...this.delays, seconds].slice(-REMEMBERED_DELAYS);
  }

  /** In seconds from the strike to the answer: the last one, and the median of the last ten. */
  get delay(): { last: number; median: number } | undefined {
    const last = this.delays.at(-1);
    if (last === undefined) return undefined;
    return { last, median: median(this.delays) };
  }
}
