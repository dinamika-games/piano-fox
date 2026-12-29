// How late the game hears itself: from the moment when it plays a tick, by the clock of the sound,
// to the moment at which the microphone seems to have heard it. That is the delay of the loudspeaker, of the
// air and of the microphone together. Browsers tell only a part of it, some nothing, and some a wrong
// number, above all over Bluetooth. So we listen for our own ticks, whose times we know.
//
// A tick comes after the same delay each time, or nearly so; whoever claps, plays or talks
// does not. So it is the delay at which most of the last ticks have an onset.

/** In seconds: a longer delay is not looked for. Loudspeakers over Bluetooth have 0.1 to 0.3 s. */
export const LONGEST = 0.7;
/** The onsets of our ticks lie so close to the common delay, in seconds. A busy device wavers. */
const NEAR = 0.02;
/** So many of the last ticks are looked at. */
const LAST = 8;
/** At least so many must agree, and such a part of all. */
const ENOUGH = 4;
const MOST_AGREE = 0.75;
/**
 * In seconds. If nobody hears the ticks, as with headphones, but a child strikes evenly and a little early, its strikes also come after
 * the same delay each time: almost a beat after the last tick. So we believe no delay which ends so shortly before the next tick.
 * With it, all later strikes of this child would seem far too early. Children tap up to about 0.1 s ahead (docs/TIMING.md).
 */
const BEFORE_NEXT = 0.15;
/** Once it is known, notes of the child may hide some ticks. */
const STILL_AGREE = 0.4;
/** An onset is told at most so much later, in seconds, if the worker keeps up. */
const TOLD = 0.25;
/** Not at each picture, as it compares all with all. In seconds. */
const EVERY = 0.1;

export class RoundTrip {
  private ticks: number[] = [];
  private onsets: number[] = [];
  private delay: number | undefined;
  private next = -Infinity;

  /** In seconds; `undefined`: not known, as when nobody hears the ticks because of headphones. */
  get seconds(): number | undefined {
    return this.delay;
  }

  /** The game made a tick, at this moment on the clock of the AudioContext. */
  addTick(seconds: number): void {
    this.ticks = [...this.ticks, seconds].slice(-LAST);
    this.onsets = this.onsets.filter((onset) => onset >= this.ticks[0]);
  }

  /** The microphone heard something begin. */
  addOnset(seconds: number): void {
    this.onsets.push(seconds);
  }

  /** As often as you like. */
  update(now: number): void {
    if (now < this.next) return;
    this.next = now + EVERY;
    const shareOf = (delay: number) => {
      const ticks = this.ticks.filter((tick) => tick + delay + TOLD <= now);
      const late = ticks.flatMap((tick) => this.onsets.map((onset) => onset - tick).filter((one) => Math.abs(one - delay) <= NEAR).slice(0, 1));
      return { late, share: ticks.length === 0 ? 0 : late.length / ticks.length };
    };
    if (this.delay !== undefined) {
      const { late, share } = shareOf(this.delay);
      if (share >= STILL_AGREE) this.delay = median(late);
      // NOTE: A single tick tells nothing: it may be the first one after a pause.
      if (share >= STILL_AGREE || this.ticks.length < ENOUGH) return;
    }
    const gaps = this.ticks.slice(1).map((tick, i) => tick - this.ticks[i]);
    const isOfChild = (delay: number) => 2 * gaps.filter((gap) => delay < gap && delay > gap - BEFORE_NEXT).length >= gaps.length;
    let best: { delay: number; share: number } | undefined;
    for (const tick of this.ticks) {
      for (const onset of this.onsets) {
        const about = onset - tick;
        if (about < 0 || about > LONGEST || isOfChild(about)) continue;
        const { late, share } = shareOf(about);
        if (late.length < ENOUGH || share < MOST_AGREE) continue;
        const delay = median(late);
        // Of two which fit equally well, the shorter one: the other is that to the next tick.
        if (best === undefined || share > best.share + 1e-6 || (share > best.share - 1e-6 && delay < best.delay)) best = { delay, share };
      }
    }
    if (best !== undefined) this.delay = best.delay;
  }
}

function median(values: readonly number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[sorted.length >> 1];
}
