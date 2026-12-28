// Whether the device keeps up with the sound. No browser tells a page how busy the processor
// is, so we measure what we can: how long we compute for each 32 ms of sound, how much sound
// waits for us, and how much was lost.

import { GOAL_MS } from "../speed/statistics.ts";
import type { KeysHeard } from "./listener.ts";
import type { Report } from "./worker.ts";

/** About ten seconds. */
const REMEMBERED_STEPS = 312;
/** About two seconds: less tells nothing. */
const LEAST_STEPS = 62;
const STEPS_PER_REPORT = 3;
/** Up to so many steps may take longer than the goal, as in the measurement of the speed. */
const MOST_OVER = 0.05;
/** In seconds; normally less than 0.1 waits. Sound is lost from about 2.7 on. */
const MOST_WAITING = 0.5;
/** So long after sound was lost, in seconds, we still say so. */
const LOSS_COUNTS = 10;

export interface Load {
  state:
    | "starting"
    | "keeps up"
    /** More steps than wanted take too long, but no sound was lost lately. */
    | "tight"
    /** Sound was just lost, or much of it waits. */
    | "too slow";
  /** For each 32 ms of sound; undefined at the start. */
  meanMs: number | undefined;
  maxMs: number | undefined;
  /** From 0 to 1: the share of steps which took longer than the goal, 20 ms. */
  over: number;
  /** How far behind the sound we are. */
  waitingSeconds: number;
  /** Since the last `restart`. */
  lostSeconds: number;
}

export class LoadMeter {
  private steps: number[] = [];
  private heardSinceReport = false;
  /** All but the network, for each step. */
  private otherMs = 0;
  private startsAt = -Infinity;
  private lostBefore = 0;
  private lost = 0;
  private lostAt = -Infinity;
  private seconds = -Infinity;
  private waiting = 0;

  /**
   * What was before `seconds` counts no longer: the worker listens for something else, or has
   * just loaded the network, during which it cannot listen, and may lose sound.
   */
  restart(seconds: number): void {
    this.steps = [];
    this.heardSinceReport = false;
    this.startsAt = seconds;
    this.lostBefore += this.lost;
    this.lost = 0;
    this.lostAt = -Infinity;
  }

  /** `now` is the time on the clock of the sound. */
  addReport({ seconds, lostSeconds, computeMs }: Pick<Report, "seconds" | "lostSeconds" | "computeMs">, now: number): void {
    // NOTE: Chrome often leaves out some hundredths of a second right after the start.
    if (this.startsAt === -Infinity) this.startsAt = seconds + 1;
    this.seconds = seconds;
    this.otherMs = computeMs;
    this.waiting = Math.max(0, now - seconds);
    if (seconds <= this.startsAt) {
      this.lostBefore = lostSeconds;
      return;
    }
    const lost = lostSeconds - this.lostBefore;
    if (lost > this.lost) this.lostAt = seconds;
    this.lost = lost;
    // Without the network, the rest is all.
    if (!this.heardSinceReport) for (let i = 0; i < STEPS_PER_REPORT; i++) this.addStep(computeMs);
    this.heardSinceReport = false;
  }

  addHeard({ computeMs, seconds }: Pick<KeysHeard, "computeMs" | "seconds">): void {
    if (seconds <= this.startsAt) return;
    this.heardSinceReport = true;
    this.addStep(computeMs + this.otherMs);
  }

  private addStep(ms: number): void {
    this.steps.push(ms);
    if (this.steps.length > REMEMBERED_STEPS) this.steps.shift();
  }

  read(): Load {
    const { steps, waiting, lost } = this;
    const over = steps.filter((ms) => ms > GOAL_MS).length / Math.max(1, steps.length);
    const isEmpty = steps.length === 0;
    const state = () => {
      if (steps.length < LEAST_STEPS) return "starting";
      if (waiting > MOST_WAITING || this.seconds - this.lostAt < LOSS_COUNTS) return "too slow";
      return over > MOST_OVER ? "tight" : "keeps up";
    };
    return {
      state: state(),
      meanMs: isEmpty ? undefined : steps.reduce((sum, ms) => sum + ms, 0) / steps.length,
      maxMs: isEmpty ? undefined : Math.max(...steps),
      over,
      waitingSeconds: waiting,
      lostSeconds: lost,
    };
  }
}
