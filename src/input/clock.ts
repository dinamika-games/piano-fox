// The one clock for all that is played: that of the AudioContext, as long as one is
// followed. The browser stamps keys and touches with another clock, that of the page
// (`performance.now()`), so we have to know how far the two are apart. Without an
// AudioContext, when the microphone is off, the clock of the page counts alone.
//
// NOTE: `currentTime` stands still for some milliseconds and then jumps, as the sound is
// computed in pieces, so it is only ever late. Of the last samples we therefore take the one
// with the least delay, like the clock filter of NTP (Mills et al., 2010, section 10); see
// docs/REFERENCES.md.
//
// NOTE: A clap still seems later than a tap at the same moment, by the delay of the
// microphone. DESIGN.md, section 9, "Timing", takes such constant delays out later.

/** What we need of an AudioContext. */
export type FollowedContext = Pick<AudioContext, "currentTime" | "state">;

/** For so long, a sample counts. The two clocks drift apart far more slowly. */
const WINDOW_MS = 2000;

export class PageClock {
  private readonly pageNow: () => number;
  private context: FollowedContext | undefined;
  /** How far the context is ahead of the page, in seconds. */
  private offset = 0;
  private samples: { at: number; offset: number }[] = [];

  constructor(pageNow: () => number = () => performance.now()) {
    this.pageNow = pageNow;
  }

  /** From now on, the time of this context counts; `undefined`: that of the page. The time jumps. */
  follow(context: FollowedContext | undefined): void {
    this.context = context;
    this.samples = [];
    // Until the context runs, our clock goes on from here.
    this.offset = context === undefined ? 0 : context.currentTime - this.pageNow() / 1000;
    this.sample();
  }

  /** Compares the clocks. To be called some times a second. */
  sample(): void {
    // NOTE: A context which waits or was interrupted stands still, but the child may go on.
    if (this.context?.state !== "running") return;
    const at = this.pageNow();
    this.samples = this.samples.filter((sample) => sample.at > at - WINDOW_MS);
    this.samples.push({ at, offset: this.context.currentTime - at / 1000 });
    this.offset = Math.max(...this.samples.map(({ offset }) => offset));
  }

  /** The moment of an event from its `timeStamp`, in seconds on our clock. */
  secondsAt(timeStamp: number): number {
    this.sample();
    // Nothing was played in the future.
    return Math.min(timeStamp, this.pageNow()) / 1000 + this.offset;
  }

  now(): number {
    return this.secondsAt(this.pageNow());
  }
}
