// The tick while the child plays (DESIGN.md, section 8). It is planned a little ahead on the clock
// of the sound, as the timers of a page come late whenever it is busy (Wilson, 2013). At each look, the plan
// is compared with what the `Pulse` wants by now, and what is no longer wanted is taken back.
// Knows no browser: `TickPlayer` in `tickplayer.ts` makes the sound.

import type { Tick } from "../judge/count.ts";

/** In seconds: so far ahead we plan. More than a page hangs now and then, and less than a beat. */
export const AHEAD = 0.25;
/** Two times so close are the same tick. */
const SAME = 0.001;

/** Plays one tick at this moment of the AudioContext, and returns how to take it back. */
export type PlayTick = (seconds: number, kind: Tick["kind"]) => () => void;

interface Planned {
  seconds: number;
  takeBack: () => void;
}

export class Ticker {
  private readonly playTick: PlayTick;
  private readonly onSounded: (seconds: number) => void;
  private planned: Planned[] = [];

  /** `onSounded` is told of each tick which was not taken back, as soon as its moment has come. */
  constructor(playTick: PlayTick, onSounded: (seconds: number) => void = () => {}) {
    this.playTick = playTick;
    this.onSounded = onSounded;
  }

  /**
   * Many times a second, and at all news. `wanted` gives the ticks of a time, as `Pulse.ticks`; without it,
   * all are taken back. `now` is `currentTime` of the AudioContext.
   */
  update(now: number, wanted?: (from: number, to: number) => readonly (Pick<Tick, "kind"> & { seconds: number })[]): void {
    const sounded = this.planned.filter(({ seconds }) => seconds <= now);
    this.planned = this.planned.filter(({ seconds }) => seconds > now);
    for (const { seconds } of sounded) this.onSounded(seconds);

    // NOTE: What we missed, e.g., in the background, is left out: late ticks would only confuse.
    const ticks = wanted?.(now, now + AHEAD).filter(({ seconds }) => seconds > now) ?? [];
    const isSame = (one: { seconds: number }, other: { seconds: number }) => Math.abs(one.seconds - other.seconds) < SAME;
    for (const one of this.planned) if (!ticks.some((tick) => isSame(tick, one))) one.takeBack();
    this.planned = ticks.map(({ seconds, kind }) => this.planned.find((one) => isSame(one, { seconds })) ?? { seconds, takeBack: this.playTick(seconds, kind) });
  }
}
