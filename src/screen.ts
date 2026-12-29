// Keeps the screen on with the Screen Wake Lock API (Cáceres, 2026, see docs/REFERENCES.md), as nobody touches it at the piano.
//
// * The browser takes the lock back when the page goes to the background, so we ask again when it returns.
// * It may refuse, or not know it at all: then the screen turns off as usual, and nothing else changes.
// * Safari grants it only within some seconds after a tap, or if it was granted so before. So after a refusal, the next tap asks again.
//
// More on it: docs/LEVEL.md, "The screen and the sound".

import { TAPS } from "./sound/start.ts";

/** Without a tap, a tone or a clap for so long, nobody plays any more, and the battery counts; in seconds. */
export const IDLE = 5 * 60;

/** What we need of the page; a test has its own. */
export type ScreenPage = EventTarget & { readonly hidden: boolean };
export type WakeLocks = { request(type: "screen"): Promise<EventTarget & { release(): Promise<void> }> };

export interface ScreenKeeper {
  /** Somebody plays: from now on, the screen stays on for `IDLE` again. Costs nothing, so tell it as often as you like. */
  used(): void;
  /** For good. */
  stop(): void;
}

/** One lock, which is asked for again as long as it is wanted. */
class ScreenLock {
  isWanted = true;
  private lock: { release(): Promise<void> } | undefined;
  private isAsking = false;
  /** Somebody asked while the browser had not answered yet. */
  private asksAgain = false;
  private readonly page: ScreenPage;
  private readonly locks: () => WakeLocks | undefined;
  private readonly onRefused: () => void;

  constructor(page: ScreenPage, locks: () => WakeLocks | undefined, onRefused: () => void) {
    this.page = page;
    this.locks = locks;
    this.onRefused = onRefused;
  }

  async ask(): Promise<void> {
    if (!this.isWanted || this.lock !== undefined || this.page.hidden) return;
    if (this.isAsking) {
      this.asksAgain = true;
      return;
    }
    this.isAsking = true;
    this.asksAgain = false;
    try {
      // NOTE: Older browsers do not have it, and one with a low battery may refuse.
      const locks = this.locks();
      if (locks === undefined) throw new Error("This browser cannot keep the screen on.");
      const lock = await locks.request("screen");
      if (this.isWanted) {
        this.lock = lock;
        lock.addEventListener("release", () => {
          if (this.lock === lock) this.lock = undefined;
          if (this.isWanted) this.onRefused();
        });
      } else lock.release().catch(() => {});
    } catch {
      if (this.isWanted) this.onRefused();
    }
    this.isAsking = false;
    // E.g., the page went to the background and came back meanwhile.
    if (this.asksAgain) await this.ask();
  }

  letGo(): void {
    this.isWanted = false;
    const { lock } = this;
    this.lock = undefined;
    lock?.release().catch(() => {});
  }
}

const locksOfBrowser = (): WakeLocks | undefined => navigator.wakeLock;

/** Until the end, also if nobody does anything, as for a measurement. Returns how to let the screen turn off again. */
export function keepScreenOn(onRefused: () => void = () => {}, page: ScreenPage = document, locks = locksOfBrowser): () => void {
  const lock = new ScreenLock(page, locks, onRefused);
  const ask = () => void lock.ask();
  ask();
  page.addEventListener("visibilitychange", ask);
  for (const tap of TAPS) page.addEventListener(tap, ask, { capture: true, passive: true });
  return () => {
    page.removeEventListener("visibilitychange", ask);
    for (const tap of TAPS) page.removeEventListener(tap, ask, { capture: true });
    lock.letGo();
  };
}

/** As long as somebody plays: each tap counts by itself, and what is heard has to be told by `used`. */
export function keepScreenOnWhileUsed(page: ScreenPage = document, locks = locksOfBrowser): ScreenKeeper {
  const lock = new ScreenLock(page, locks, () => {});
  let timer: ReturnType<typeof setTimeout> | undefined;
  let usedAt = 0;
  let isStopped = false;
  // NOTE: One timer for all, not a new one with each tone.
  const look = () => {
    const left = usedAt + 1000 * IDLE - performance.now();
    timer = left > 0 ? setTimeout(look, left) : undefined;
    if (timer === undefined) lock.letGo();
  };
  const used = () => {
    if (isStopped) return;
    usedAt = performance.now();
    lock.isWanted = true;
    if (timer === undefined) look();
    void lock.ask();
  };
  const onVisibility = () => {
    if (!page.hidden) used();
  };
  used();
  page.addEventListener("visibilitychange", onVisibility);
  for (const tap of TAPS) page.addEventListener(tap, used, { capture: true, passive: true });
  return {
    used,
    stop() {
      isStopped = true;
      clearTimeout(timer);
      page.removeEventListener("visibilitychange", onVisibility);
      for (const tap of TAPS) page.removeEventListener(tap, used, { capture: true });
      lock.letGo();
    },
  };
}
