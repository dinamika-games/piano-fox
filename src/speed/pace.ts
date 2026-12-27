// Lets the network compute step after step, at the pace of live sound or at full
// speed, and writes down how long each step took.

import { NETWORK_RATE, STEP_SIZE } from "../hearing/soundstream.ts";

/** How much sound a step has: 32 ms. */
export const STEP_MS = (1000 * STEP_SIZE) / NETWORK_RATE;

/** One step at the pace of live sound; the times are counted from the start. */
export interface StepTime {
  /** When the computing began. */
  startMs: number;
  computeMs: number;
  /**
   * How long the sound had waited by then: the backlog. A timer of the browser
   * is late by a few ms, so this is not zero on a fast device either.
   */
  waitedMs: number;
}

export interface Clock {
  now(): number;
  /** Waits until about `time`, and not at all if it has passed. */
  waitUntil(time: number): Promise<void>;
}

type Compute = (step: number) => Promise<unknown>;

/** Step after step without a pause. */
export async function runAtFullSpeed(
  compute: Compute,
  clock: Clock,
  count: number,
): Promise<{ computeMs: number[]; totalMs: number }> {
  const computeMs: number[] = [];
  const begin = clock.now();
  for (let n = 0; n < count; n++) {
    const start = clock.now();
    await compute(n);
    computeMs.push(clock.now() - start);
  }
  return { computeMs, totalMs: clock.now() - begin };
}

/**
 * One step each 32 ms, as from a microphone, for `durationMs`.
 *
 * NOTE: The steps are due at fixed times from the start, so that late timers do
 * not add up. What is late is computed at once. Live, sound is dropped when too
 * much waits; here, nothing is, so that the backlog shows how far behind it is.
 */
export async function runAtLivePace(
  compute: Compute,
  clock: Clock,
  durationMs: number,
  onStep: (time: StepTime) => void,
): Promise<void> {
  const begin = clock.now();
  for (let n = 0; n * STEP_MS < durationMs; n++) {
    const due = begin + n * STEP_MS;
    await clock.waitUntil(due);
    const start = clock.now();
    if (start - begin >= durationMs) return;
    await compute(n);
    onStep({ startMs: start - begin, computeMs: clock.now() - start, waitedMs: Math.max(0, start - due) });
  }
}

/**
 * The smallest step of the clock. Browsers make it coarse on purpose: Chrome
 * 0.1 ms, or 0.005 ms on a page with cross-origin isolation, see
 * https://developer.chrome.com/blog/cross-origin-isolated-hr-timers
 * Both are fine enough for a step of several ms.
 */
export function clockResolution(now: () => number, changes = 20): number {
  let smallest = Infinity;
  let last = now();
  for (let seen = 0; seen < changes; ) {
    const time = now();
    if (time === last) continue;
    smallest = Math.min(smallest, time - last);
    last = time;
    seen++;
  }
  return smallest;
}
