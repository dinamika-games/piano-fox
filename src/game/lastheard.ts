// The tone heard last (DESIGN.md, section 7): what the corner of the screen shows, so that the child sees that somebody listens, and an
// adult sees why something was not accepted. It tells what was heard and never what we think of it. Knows no browser.

import { THRESHOLDS } from "../hearing/decision.ts";
import type { Played } from "../input/played.ts";

export type Shown =
  /** Nothing yet. */
  | { is: "listening" }
  /** Nobody listens now, as the game itself sounds. */
  | { is: "not listening" }
  /** From the lowest to the highest key. */
  | { is: "keys"; keys: readonly number[] }
  | { is: "clap" }
  /** There was a sound, but we cannot tell which key it was. */
  | { is: "a sound" };

/** All in seconds. Struck within this time, keys are shown together, as in `HeardLog`. */
const TOGETHER = 0.1;
/**
 * So long we wait before we tell of an unclear sound: mostly the clear key comes with it, or the rules take it for the right one.
 * As long as `QUIET` in `decision.ts`.
 */
const WAITS = 0.6;
/** More than this nobody can read in a corner. */
const MOST = 4;

export class LastHeard {
  private shown: Shown = { is: "listening" };
  /** When it was struck, and how often something new came. */
  private at = -Infinity;
  private count = 0;
  private unclear: { seconds: number; due: number } | undefined;

  /** Grows with each new tone, also if it is the same one again. */
  get number(): number {
    return this.count;
  }

  /** All which the microphone, the keys or the screen tell. */
  add({ what, seconds, certainty }: Played, now: number): void {
    if (certainty < (what === "clap" ? THRESHOLDS.clap : THRESHOLDS.other)) {
      if (certainty >= (what === "clap" ? THRESHOLDS.maybeClap : THRESHOLDS.expected)) this.addUnclear(seconds, now);
      return;
    }
    if (what === "clap") return this.show({ is: "clap" }, seconds);
    const isTogether = this.shown.is === "keys" && Math.abs(seconds - this.at) <= TOGETHER && !this.shown.keys.includes(what);
    const keys = this.shown.is === "keys" && isTogether ? [...this.shown.keys, what] : [what];
    this.show({ is: "keys", keys: keys.sort((a, b) => a - b).slice(0, MOST) }, seconds, !isTogether);
  }

  /** Something sounded, and nobody knows what. */
  addUnclear(seconds: number, now: number): void {
    if (seconds > this.at + TOGETHER) this.unclear ??= { seconds, due: now + WAITS };
  }

  /** The rules took these keys for played, although each alone was not clear: then we show no other ones than they. */
  accept(keys: readonly number[], seconds: number): void {
    const isShown = this.shown.is === "keys" && this.shown.keys.join() === [...keys].sort((a, b) => a - b).join();
    if (isShown && Math.abs(seconds - this.at) <= TOGETHER) return;
    // It was struck before what is shown now.
    if (seconds < this.at - TOGETHER) return;
    this.show({ is: "keys", keys: [...keys].sort((a, b) => a - b).slice(0, MOST) }, seconds, Math.abs(seconds - this.at) > TOGETHER);
  }

  /** `listens`: we would hear something now. */
  shownAt(now: number, listens: boolean): Shown {
    if (this.unclear !== undefined && now >= this.unclear.due) this.show({ is: "a sound" }, this.unclear.seconds);
    return listens ? this.shown : { is: "not listening" };
  }

  private show(shown: Shown, seconds: number, isNew = true): void {
    this.shown = shown;
    this.at = seconds;
    if (isNew) this.count++;
    if (this.unclear !== undefined && this.unclear.seconds <= seconds + TOGETHER) this.unclear = undefined;
  }
}
