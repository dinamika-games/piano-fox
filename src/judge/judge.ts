// Where all comes together: what was played goes in, with the present time, and what happened
// and what is next comes out. Knows no browser, no timer and no sound. See docs/JUDGE.md.

import type { Played } from "../input/played.ts";
import type { News, Tell, Try } from "./try.ts";

/** In seconds. The events of keys, touch and MIDI may be handled so much later than they happened. */
export const EVENT_DELAY = 0.05;
/** The next try may begin so far in the past, as the last verdict came later than its strike. */
const KEPT = 3;

export class Judge {
  private readonly tell: Tell;
  private current: Try | undefined;
  private complete = -Infinity;
  private played: Played[] = [];
  private unclear: number[] = [];
  private lost: (readonly [from: number, to: number])[] = [];

  /** `tell` may begin the next try at once, also in the midst of the news of the last one. */
  constructor(tell: Tell) {
    this.tell = tell;
  }

  /**
   * Begins a try, instead of the one which still runs, if any: that one tells no more news.
   * After the end of another try, `ending.until` is a good start: so nothing gets lost which was
   * struck before we knew of the end.
   */
  begin(next: Try, seconds: number): void {
    this.current = next;
    next.start(seconds, (news) => this.pass(next, news));
    for (const played of this.played) next.add(played);
    for (const unclear of this.unclear) next.addUnclear(unclear);
    for (const [from, to] of this.lost) if (to > seconds) next.addLost(Math.max(from, seconds), to);
    // What is known already counts at once.
    if (this.current === next) next.advance(this.complete);
  }

  /** From the microphone, the keys, the screen or MIDI, in any order. */
  add(played: Played): void {
    this.played.push(played);
    this.current?.add(played);
  }

  /** From `Evidence.onUnclear`. */
  addUnclear(seconds: number): void {
    this.unclear.push(seconds);
    this.current?.addUnclear(seconds);
  }

  /** From `Evidence.onLost`: the device was too slow, and the sound between these moments was lost. */
  addLost(from: number, to: number): void {
    this.lost.push([from, to]);
    this.current?.addLost(from, to);
  }

  /** The loudspeaker has been silent since this moment, after `play`. */
  setQuiet(seconds: number): void {
    this.current?.setQuiet(seconds);
  }

  /**
   * To be called many times a second, but a test or a robot may leap.
   *
   * `heardUntil` is until when the microphone has told all, with a piano `Evidence.onComplete`;
   * `undefined` if it is off. As long as it is on, we wait for it: a note which may still be
   * told of is not missing.
   */
  setTime(now: number, heardUntil = Infinity): void {
    // When the microphone is turned on, it may be behind what we know already.
    this.complete = Math.max(this.complete, Math.min(now - EVENT_DELAY, heardUntil));
    this.current?.advance(this.complete);
    // Not before: after a leap, a new try may have begun in the midst of it.
    this.played = this.played.filter(({ seconds }) => seconds > this.complete - KEPT);
    this.unclear = this.unclear.filter((seconds) => seconds > this.complete - KEPT);
    this.lost = this.lost.filter(([, to]) => to > this.complete - KEPT);
  }

  /** The delay in the `TimeRule` of the try has become known in the count-in. Only before its first verdict. */
  retime(): void {
    this.current?.retime?.();
  }

  /** Gives up the current try, which still tells its end. */
  stop(): void {
    this.current?.stop();
  }

  private pass(from: Try, news: News): void {
    if (from !== this.current) return;
    if (news.what === "end") this.current = undefined;
    this.tell(news);
  }
}
