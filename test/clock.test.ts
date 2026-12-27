import { describe, expect, it } from "vitest";
import { PageClock } from "../src/input/clock.ts";

/** A page and an AudioContext which computes its sound in pieces of 20 ms, and began at 5 s. */
function start(state: AudioContextState = "running") {
  const page = { ms: 0 };
  const context = {
    state,
    lost: 0,
    get currentTime() {
      if (this.state !== "running") return 0;
      return Math.max(0, Math.floor((page.ms - 5000) / 20) * 0.02 - this.lost);
    },
  };
  const clock = new PageClock(() => page.ms);
  const run = (untilMs: number) => {
    for (; page.ms < untilMs; page.ms += 7) clock.sample();
    page.ms = untilMs;
  };
  return { page, context, clock, run };
}

describe("the clock of all that is played", () => {
  it("is that of the page without an AudioContext", () => {
    const { page, clock } = start();
    page.ms = 1500;
    expect(clock.now()).toBeCloseTo(1.5, 9);
    expect(clock.secondsAt(1200)).toBeCloseTo(1.2, 9);
  });

  it("is that of the AudioContext, and finer than its pieces", () => {
    const { context, clock, run } = start();
    run(6000);
    clock.follow(context);
    run(7000);
    for (const ms of [6803, 6811, 6819, 6999]) {
      expect(Math.abs(clock.secondsAt(ms) - (ms / 1000 - 5))).toBeLessThan(0.002);
    }
  });

  it("uses the moment of the event, also if it is handled late", () => {
    const { context, clock, run } = start();
    run(6000);
    clock.follow(context);
    run(8000);
    expect(clock.now() - clock.secondsAt(7700)).toBeCloseTo(0.3, 9);
  });

  it("knows no future", () => {
    const { page, clock } = start();
    page.ms = 1000;
    expect(clock.secondsAt(5000)).toBeCloseTo(1, 9);
  });

  it("follows when the sound was interrupted and is behind from then on", () => {
    const { context, clock, run } = start();
    run(6000);
    clock.follow(context);
    run(7000);
    context.lost = 0.5;
    run(9500);
    expect(clock.now()).toBeCloseTo(4, 1);
  });

  it("goes on while the AudioContext waits, and takes its time once it runs", () => {
    const { context, clock, run } = start("suspended");
    run(6000);
    clock.follow(context);
    run(6400);
    expect(clock.now()).toBeCloseTo(0.4, 9);
    context.state = "running";
    run(7000);
    expect(clock.now()).toBeCloseTo(2, 1);
  });

  it("returns to that of the page when the microphone is turned off", () => {
    const { context, clock, run } = start();
    run(6000);
    clock.follow(context);
    run(7000);
    clock.follow(undefined);
    expect(clock.now()).toBeCloseTo(7, 9);
  });
});
