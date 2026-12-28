// Gives the strikes of the network their exact times, live; see `matching.ts`.
//
// NOTE: Only to show what is heard. The decision has its own evidence, see `evidence.ts`.

import type { KeysHeard } from "./listener.ts";
import { matchStrikes } from "./matching.ts";
import type { Onset } from "./onsets.ts";
import { type Strike, StrikeFinder } from "./strikes.ts";

export interface TimedStrike extends Strike {
  /** Whether the onset detector heard it, too. Otherwise the time is only that of the network. */
  exact: boolean;
}

// What is older than this, in seconds, is forgotten.
const REMEMBERED = 3;

export class StrikeTimes {
  private readonly finder = new StrikeFinder();
  private onsets: Onset[] = [];
  private strikes: Strike[] = [];

  addOnset(onset: Onset): void {
    if (onset.range === "keys") this.onsets.push(onset);
  }

  /** The new strikes in this step. The onsets come before the network tells of them. */
  add(heard: KeysHeard): TimedStrike[] {
    const isRecent = ({ seconds }: { seconds: number }) => seconds > heard.seconds - REMEMBERED;
    this.onsets = this.onsets.filter(isRecent);
    this.strikes = this.strikes.filter(isRecent);
    const strikes = this.finder.find(heard);
    if (strikes.length === 0) return [];
    this.strikes.push(...strikes);
    const matched = matchStrikes(this.strikes, this.onsets).onsets.slice(-strikes.length);
    return strikes.map((strike, i) => ({
      ...strike,
      seconds: matched[i]?.seconds ?? strike.seconds,
      exact: matched[i] !== undefined,
    }));
  }
}
