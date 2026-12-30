// The tie to the decision (`src/hearing/decision.ts`): asks for one note after the other, and hands
// over what was heard in the order of time, and never faster than the decision can follow.
// So the answers are the same whether the time comes in small steps or in one leap.

import { PAUSE } from "../hearing/clapfinder.ts";
import { Decision, type Question, THRESHOLDS, TOGETHER_SINGLE, type Verdict } from "../hearing/decision.ts";
import type { Played } from "../input/played.ts";
import type { Sound } from "./doubt.ts";
import type { Expected } from "./passage.ts";
import { type Way, wayOf } from "./timing.ts";

/** In seconds. The decision forgets what is older than some seconds, so it must not leap. */
const STEP = 0.05;
/** Longer than the beat waits for a late tone. */
const KEPT = 6;

export class Answers {
  private readonly decision: Decision;
  private readonly anyStrike: boolean;
  /** How each strike came, before it was taken for a clap. */
  private readonly ways = new WeakMap<Played, Way>();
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

  /** The answer may come before this returns, if the note was already struck. The rest as in `Question`. */
  ask(keys: Expected["keys"] | undefined, since: number, { next, together }: Pick<Question, "next" | "together"> = {}): void {
    this.decision.ask(keys === undefined ? undefined : { keys, since, next, together });
  }

  add(played: Played): void {
    const taken: Played = this.anyStrike ? { ...played, what: "clap" } : played;
    this.ways.set(taken, wayOf(played));
    this.coming.push({ seconds: played.seconds, played: taken });
  }

  /** How it was struck, although a rhythm tells each strike as a clap. */
  wayOf(played: Played): Way {
    return this.ways.get(played) ?? wayOf(played);
  }

  /**
   * From when on another strike counts after this one. The decision waits so long after each clap
   * because of the echo of the room, but in a rhythm, keys and the screen have none.
   */
  after(played: Played): number {
    return played.seconds + (this.wayOf(played) === "claps" ? PAUSE : TOGETHER_SINGLE);
  }

  /** When this key, or a clap, was clearly struck from this moment on; the decision would take the same ones. */
  strikesFrom(keys: Expected["keys"], from: number): number[] {
    const enough = keys === "clap" ? THRESHOLDS.clap : THRESHOLDS.expected;
    const strikes: Played[] = [];
    for (const { played } of this.past) {
      if (played === undefined || played.seconds < from || played.certainty < enough) continue;
      if (keys === "clap" ? played.what !== "clap" : played.what === "clap" || !keys.includes(played.what)) continue;
      const last = strikes.at(-1);
      if (last === undefined || played.seconds >= this.after(last)) strikes.push(played);
    }
    return strikes.map(({ seconds }) => seconds);
  }

  addUnclear(seconds: number): void {
    this.coming.push({ seconds });
  }

  /** The sound between these moments was lost. */
  addLost(from: number, to: number): void {
    this.coming.push({ seconds: to, lostFrom: from });
  }

  advance(to: number): void {
    while (this.now < to) this.step(to);
  }

  /** Goes on towards this moment, but only a little, as an answer may change what to wait for. */
  step(to: number): void {
    this.now = Math.min(to, this.now + STEP);
    // Of lost sound, we know from its beginning on.
    const isReady = ({ seconds, lostFrom = seconds }: Sound) => lostFrom <= this.now;
    const ready = this.coming.filter(isReady).sort((a, b) => a.seconds - b.seconds);
    this.coming = this.coming.filter((sound) => !isReady(sound));
    this.past = [...this.past.filter(({ seconds }) => seconds > this.now - KEPT), ...ready];
    for (const { seconds, played } of ready) {
      if (played === undefined) this.decision.addUnclear(seconds);
      else this.decision.addPlayed(played);
    }
    this.decision.setComplete(this.now);
  }

  /** What may have been the expected note, although nothing could be decided. */
  doubtful(keys: Expected["keys"], from: number, to: number): Sound[] {
    return this.past.filter(({ seconds, played, lostFrom = seconds }) => {
      if (seconds < from || lostFrom > to) return false;
      // As in the decision: while somebody counts aloud, much sounds which is no clap.
      if (keys !== "clap" || played === undefined) return true;
      if (played.what === "clap") return played.certainty >= THRESHOLDS.maybeClap;
      // Where a tone is no clap, the network may take a clap for a tone, but never for a clear one.
      return !this.anyStrike && this.wayOf(played) === "piano" && played.certainty >= THRESHOLDS.expected && played.certainty < THRESHOLDS.other;
    });
  }
}
