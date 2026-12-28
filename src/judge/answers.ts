// The tie to the decision (`src/hearing/decision.ts`): asks for one note after the other, and hands
// over what was heard in the order of time, and never faster than the decision can follow.
// So the answers are the same whether the time comes in small steps or in one leap.

import { Decision, THRESHOLDS, type Verdict } from "../hearing/decision.ts";
import type { Played } from "../input/played.ts";
import type { Expected } from "./passage.ts";

/** In seconds. The decision forgets what is older than some seconds, so it must not leap. */
const STEP = 0.05;
const KEPT = 3;

interface Sound {
  seconds: number;
  /** `undefined`: nobody knows what it was. */
  played?: Played;
}

export class Answers {
  private readonly decision: Decision;
  private readonly anyStrike: boolean;
  private coming: Sound[] = [];
  private past: Sound[] = [];
  private now = -Infinity;

  /** `anyStrike`: only claps are expected, and each key counts as one. */
  constructor(anyStrike: boolean, onAnswer: (answer: Verdict) => void) {
    this.anyStrike = anyStrike;
    this.decision = new Decision(onAnswer);
  }

  /** Until when all has been decided which could be. */
  get time(): number {
    return this.now;
  }

  begin(seconds: number): void {
    this.now = seconds;
  }

  /** The answer may come before this returns, if the note was already struck. */
  ask(keys: Expected["keys"] | undefined, since: number): void {
    this.decision.ask(keys === undefined ? undefined : { keys, since });
  }

  add(played: Played): void {
    this.coming.push({ seconds: played.seconds, played: this.anyStrike ? { ...played, what: "clap" } : played });
  }

  addUnclear(seconds: number): void {
    this.coming.push({ seconds });
  }

  advance(to: number): void {
    while (this.now < to) {
      this.now = Math.min(to, this.now + STEP);
      const ready = this.coming.filter(({ seconds }) => seconds <= this.now).sort((a, b) => a.seconds - b.seconds);
      this.coming = this.coming.filter(({ seconds }) => seconds > this.now);
      this.past = [...this.past.filter(({ seconds }) => seconds > this.now - KEPT), ...ready];
      for (const { seconds, played } of ready) {
        if (played === undefined) this.decision.addUnclear(seconds);
        else this.decision.addPlayed(played);
      }
      this.decision.setComplete(this.now);
    }
  }

  /** What may have been the expected note, although nothing could be decided; `undefined`: nothing at all. */
  doubtful(keys: Expected["keys"], from: number, to: number): Played[] | undefined {
    const sounds = this.past.filter(({ seconds, played }) => {
      if (seconds < from || seconds > to) return false;
      // As in the decision: while somebody counts aloud, much sounds which is no clap.
      return keys !== "clap" || played === undefined || (played.what === "clap" && played.certainty >= THRESHOLDS.maybeClap);
    });
    return sounds.length === 0 ? undefined : sounds.flatMap(({ played }) => played ?? []);
  }
}
