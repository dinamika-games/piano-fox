// Finds single strikes in what the network tells every 32 ms.
//
// NOTE: Only to look at what is heard. The real decision, which knows the
// expected keys, is a later task of step 0 (DESIGN.md, section 9).

import { KEY_COUNT, LOWEST_KEY } from "./keys.ts";
import type { KeysHeard } from "./listener.ts";

export interface Strike {
  /** The MIDI number of the key. */
  key: number;
  seconds: number;
  /** From 0 to 1. */
  certainty: number;
}

const THRESHOLD = 0.5;

export class StrikeFinder {
  private readonly before = new Uint8Array(KEY_COUNT);

  /** The keys which are struck in this step, but were not in the last one. */
  find({ struck, seconds }: KeysHeard): Strike[] {
    const strikes: Strike[] = [];
    for (let i = 0; i < KEY_COUNT; i++) {
      const now = struck[i] >= THRESHOLD;
      if (now && !this.before[i]) strikes.push({ key: LOWEST_KEY + i, seconds, certainty: struck[i] });
      this.before[i] = Number(now);
    }
    return strikes;
  }
}

/** The keys which sound in this step, as MIDI numbers. */
export function soundingKeys({ sounding }: KeysHeard): number[] {
  const keys: number[] = [];
  sounding.forEach((probability, i) => {
    if (probability >= THRESHOLD) keys.push(LOWEST_KEY + i);
  });
  return keys;
}
