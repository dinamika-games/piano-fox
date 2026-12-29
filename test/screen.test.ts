// Keeping the screen on and starting the sound, with a page and a browser of our own.

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { IDLE, keepScreenOn, keepScreenOnWhileUsed } from "../src/screen.ts";
import { startSound, startWithTap } from "../src/sound/start.ts";

class Page extends EventTarget {
  hidden = false;
  show(isShown: boolean) {
    this.hidden = !isShown;
    this.dispatchEvent(new Event("visibilitychange"));
  }
  tap() {
    for (const type of ["pointerup", "touchend", "click"]) this.dispatchEvent(new Event(type));
  }
}

/** Takes each lock back when the page is hidden, as browsers do. */
class Locks {
  held = 0;
  asked = 0;
  answer: () => Promise<void> = async () => {};
  private all: (() => void)[] = [];
  constructor(page: Page) {
    page.addEventListener("visibilitychange", () => {
      if (page.hidden) this.takeBack();
    });
  }
  takeBack() {
    for (const end of this.all.splice(0)) end();
  }
  request = async () => {
    this.asked++;
    await this.answer();
    this.held++;
    const lock = Object.assign(new EventTarget(), { release: async () => end() });
    let isHeld = true;
    const end = () => {
      if (!isHeld) return;
      isHeld = false;
      this.held--;
      lock.dispatchEvent(new Event("release"));
    };
    this.all.push(end);
    return lock;
  };
}
const refuse = () => Promise.reject(new Error("NotAllowedError"));
const settle = () => vi.advanceTimersByTimeAsync(0);
const idle = (share: number) => vi.advanceTimersByTimeAsync(1000 * IDLE * share);

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

describe("the screen", () => {
  it("stays on, also after the page was in the background", async () => {
    const page = new Page();
    const locks = new Locks(page);
    const screen = keepScreenOnWhileUsed(page, () => locks);
    await settle();
    expect(locks.held).toBe(1);
    page.show(false);
    await settle();
    expect(locks.held).toBe(0);
    page.show(true);
    await settle();
    expect(locks.held).toBe(1);
    screen.stop();
    await settle();
    expect(locks.held).toBe(0);
    page.tap();
    page.show(true);
    await settle();
    expect([locks.held, vi.getTimerCount()]).toEqual([0, 0]);
  });

  it("may turn off when nobody plays, and stays on again as soon as somebody does", async () => {
    const page = new Page();
    const locks = new Locks(page);
    const screen = keepScreenOnWhileUsed(page, () => locks);
    await idle(0.9);
    screen.used();
    await idle(0.9);
    expect(locks.held).toBe(1);
    await idle(0.2);
    expect(locks.held).toBe(0);
    page.tap();
    await settle();
    expect(locks.held).toBe(1);
    await idle(1.1);
    expect(locks.held).toBe(0);
    screen.used();
    await settle();
    expect(locks.held).toBe(1);
  });

  it("asks again at the next tap if the browser refused, or took it back", async () => {
    const page = new Page();
    const locks = new Locks(page);
    locks.answer = refuse;
    keepScreenOnWhileUsed(page, () => locks);
    await settle();
    expect(locks.held).toBe(0);
    page.tap();
    await settle();
    expect(locks.held).toBe(0);
    locks.answer = async () => {};
    page.tap();
    await settle();
    expect(locks.held).toBe(1);
    locks.takeBack();
    page.tap();
    await settle();
    expect(locks.held).toBe(1);
  });

  it("never holds two locks, and none which nobody wants any more", async () => {
    const page = new Page();
    const locks = new Locks(page);
    let answer = () => {};
    locks.answer = () => new Promise((resolve) => (answer = resolve));
    const screen = keepScreenOnWhileUsed(page, () => locks);
    page.tap();
    page.show(false);
    page.show(true);
    expect(locks.asked).toBe(1);
    screen.stop();
    answer();
    await settle();
    expect(locks.held).toBe(0);
  });

  it("asks once more if the page was away while the browser thought about it", async () => {
    const page = new Page();
    const locks = new Locks(page);
    let fail = () => {};
    locks.answer = () => new Promise((_, reject) => (fail = () => reject(new Error("InvalidStateError"))));
    keepScreenOnWhileUsed(page, () => locks);
    page.show(false);
    page.show(true);
    locks.answer = async () => {};
    fail();
    await settle();
    expect([locks.held, locks.asked]).toEqual([1, 2]);
  });

  it("goes off as usual in a browser which cannot keep it on, and nothing else happens", async () => {
    const page = new Page();
    const screen = keepScreenOnWhileUsed(page, () => undefined);
    await settle();
    page.tap();
    page.show(false);
    page.show(true);
    await settle();
    screen.stop();
    const refused = vi.fn();
    const stop = keepScreenOn(refused, page, () => undefined);
    await settle();
    expect(refused).toHaveBeenCalledTimes(1);
    stop();
  });

  it("stays on for a measurement, however long nobody does anything", async () => {
    const page = new Page();
    const locks = new Locks(page);
    const stop = keepScreenOn(() => {}, page, () => locks);
    await idle(5);
    expect(locks.held).toBe(1);
    stop();
    expect(locks.held).toBe(0);
  });
});

/** An AudioContext which starts only by a tap which counts. */
class Sound {
  state: AudioContextState | "interrupted" = "suspended";
  isAllowed = false;
  isFrozen = false;
  resumed = 0;
  private readonly start = performance.now();
  private waiting: (() => void)[] = [];
  private stoodAt = 0;
  get currentTime() {
    return this.state === "running" && !this.isFrozen ? (performance.now() - this.start) / 1000 : this.stoodAt;
  }
  resume = async () => {
    this.resumed++;
    if (this.state === "interrupted") throw new Error("InvalidStateError");
    if (!this.isAllowed) return new Promise<void>((resolve) => this.waiting.push(resolve));
    this.state = "running";
    for (const resolve of this.waiting.splice(0)) resolve();
  };
  suspend = async () => {
    this.state = "suspended";
    this.isFrozen = false;
  };
}
type Context = Parameters<typeof startWithTap>[0];

describe("the sound", () => {
  it("starts at the first tap which counts", async () => {
    const [page, sound] = [new Page(), new Sound()];
    const end = startWithTap(sound as unknown as Context, page);
    await vi.advanceTimersByTimeAsync(5000);
    expect(sound.state).toBe("suspended");
    sound.isAllowed = true;
    page.tap();
    await settle();
    expect(sound.state).toBe("running");
    end();
  });

  it("starts again after a call, by itself or by the next tap", async () => {
    const [page, sound] = [new Page(), new Sound()];
    sound.isAllowed = true;
    startWithTap(sound as unknown as Context, page);
    await settle();
    sound.state = "interrupted";
    page.tap();
    await settle();
    expect(sound.state).toBe("interrupted");
    sound.state = "suspended";
    page.tap();
    await settle();
    expect(sound.state).toBe("running");
    sound.state = "suspended";
    page.show(false);
    await settle();
    expect(sound.state).toBe("suspended");
    page.show(true);
    await settle();
    expect(sound.state).toBe("running");
  });

  it("is woken if it says that it runs, but stands still", async () => {
    const [page, sound] = [new Page(), new Sound()];
    sound.isAllowed = true;
    startWithTap(sound as unknown as Context, page);
    await vi.advanceTimersByTimeAsync(2000);
    const resumed = sound.resumed;
    page.tap();
    await vi.advanceTimersByTimeAsync(2000);
    // It was left alone while all was well.
    expect(sound.resumed).toBe(resumed);
    sound.isFrozen = true;
    let runs = false;
    void startSound(sound as unknown as Context).then(() => (runs = true));
    page.tap();
    await vi.advanceTimersByTimeAsync(500);
    expect(runs).toBe(false);
    await vi.advanceTimersByTimeAsync(1000);
    expect([runs, sound.isFrozen, sound.state, sound.resumed]).toEqual([true, false, "running", resumed + 1]);
  });
});
