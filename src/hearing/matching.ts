// Gives each strike which the network heard its exact time: the network knows
// the key, but only to 32 ms, and the onset detector knows when, but not what.

import type { Onset } from "./onsets.ts";
import type { Strike } from "./strikes.ts";

/**
 * A strike and an onset further apart, in seconds, do not belong together.
 *
 * NOTE: The network tells of steps of 32 ms, and was up to 27 ms off in our
 * measurements (`docs/ONSETS.md`). Children do not repeat a key within twice this time.
 */
export const MATCH_TOLERANCE = 0.05;

export interface Matches {
  /** For each strike, in the same order, its onset if there is one. */
  onsets: (Onset | undefined)[];
  /** The onsets which belong to no strike: noise, a clap, or a missed key. */
  unmatched: Onset[];
}

/**
 * The closest pairs come first. Keys which are struck together may share an
 * onset, as it is heard once; the same key may not, as it has to be struck again.
 */
export function matchStrikes(strikes: readonly Strike[], onsets: readonly Onset[]): Matches {
  const pairs: { strike: number; onset: number; distance: number }[] = [];
  strikes.forEach(({ seconds }, strike) => {
    onsets.forEach((candidate, onset) => {
      const distance = Math.abs(candidate.seconds - seconds);
      if (distance <= MATCH_TOLERANCE) pairs.push({ strike, onset, distance });
    });
  });
  pairs.sort((a, b) => a.distance - b.distance);

  const matched: (Onset | undefined)[] = strikes.map(() => undefined);
  const keysOf = onsets.map(() => new Set<number>());
  for (const { strike, onset } of pairs) {
    const { key } = strikes[strike];
    if (matched[strike] !== undefined || keysOf[onset].has(key)) continue;
    matched[strike] = onsets[onset];
    keysOf[onset].add(key);
  }
  return { onsets: matched, unmatched: onsets.filter((_, i) => keysOf[i].size === 0) };
}
