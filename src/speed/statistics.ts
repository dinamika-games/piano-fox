// What the times of the steps say: figures for each minute, and the verdict.

import { STEP_MS, type StepTime } from "./pace.ts";

/** The goal of TODO.md, step 0. */
export const GOAL_MS = 20;
/** How long the measurement has to be, as phones slow down when warm. */
export const GOAL_MINUTES = 10;
/**
 * How much sound may wait before live sound is lost: 256 blocks of 512 samples
 * at 48 kHz, see `src/hearing/capture.worklet.ts`.
 */
export const LARGEST_LIVE_BACKLOG_MS = (1000 * 256 * 512) / 48000;

const MINUTE_MS = 60_000;

export interface Figures {
  count: number;
  medianMs: number;
  p95Ms: number;
  p99Ms: number;
  maxMs: number;
  /** From 0 to 1: the share of steps which took longer than 20 ms. */
  overGoal: number;
  /** The same for 32 ms, the length of the sound itself. */
  overStep: number;
}

export interface MinuteFigures extends Figures {
  /** From 1. */
  minute: number;
  /** Less than 60 only for the last one. */
  seconds: number;
  largestBacklogMs: number;
}

export type Ending =
  | "done"
  | "stopped"
  /** The page went to the background, where browsers slow it down. */
  | "hidden"
  | "failed";

export interface Measurement {
  steps: readonly StepTime[];
  plannedMs: number;
  threads: number;
  /** Undefined while it is running. */
  ending?: Ending;
}

/**
 * The smallest value which at least `percent` % of the values do not exceed
 * (the "nearest rank"; definition 1 of Hyndman and Fan, 1996).
 */
export function percentile(sorted: readonly number[], percent: number): number {
  return sorted[Math.max(0, Math.ceil((percent * sorted.length) / 100) - 1)];
}

export function figuresOf(times: readonly number[]): Figures {
  const sorted = [...times].sort((a, b) => a - b);
  const shareOver = (limit: number) => sorted.filter((time) => time > limit).length / sorted.length;
  return {
    count: sorted.length,
    medianMs: percentile(sorted, 50),
    p95Ms: percentile(sorted, 95),
    p99Ms: percentile(sorted, 99),
    maxMs: sorted[sorted.length - 1],
    overGoal: shareOver(GOAL_MS),
    overStep: shareOver(STEP_MS),
  };
}

/** How long was measured, without the full speed at the start. */
export function measuredMs({ steps, plannedMs, ending }: Measurement): number {
  if (ending === "done") return plannedMs;
  const last = steps.at(-1);
  return last === undefined ? 0 : Math.min(plannedMs, last.startMs + last.computeMs);
}

/** A step belongs to the minute in which its computing began. */
export function minutesOf(measurement: Measurement): MinuteFigures[] {
  const minutes: StepTime[][] = [];
  for (const step of measurement.steps) (minutes[Math.floor(step.startMs / MINUTE_MS)] ??= []).push(step);
  const end = measuredMs(measurement);
  const figures: MinuteFigures[] = [];
  minutes.forEach((steps, i) => {
    figures.push({
      ...figuresOf(steps.map(({ computeMs }) => computeMs)),
      minute: i + 1,
      seconds: Math.min(MINUTE_MS, end - i * MINUTE_MS) / 1000,
      largestBacklogMs: steps.reduce((largest, { waitedMs }) => Math.max(largest, waitedMs), 0),
    });
  });
  return figures;
}

export interface Verdict {
  outcome:
    | "met"
    /** Slower than the goal, but no live sound would have been lost. */
    | "missed"
    /** So late that live sound would have been lost. */
    | "behind"
    /** Not one full minute. */
    | "tooShort"
    /** The page was in the background. */
    | "invalid";
  /** The full minute with the highest 95th percentile, which decides. */
  slowest?: MinuteFigures;
  /** Full minutes. */
  minutes: number;
  /** Ten minutes with one thread, as on the published page; others are only trials. */
  decisive: boolean;
}

/**
 * THE FIGURE WHICH DECIDES: the 95th percentile of the time of a step, in the
 * slowest full minute. It has to be below 20 ms.
 *
 * NOTE: Not the mean of all, which would hide that the phone slows down when
 * warm. And not the maximum: a single late step does no harm, since the sound
 * waits for it; whether too much waited, the backlog tells.
 */
export function judge(measurement: Measurement): Verdict {
  const all = minutesOf(measurement);
  const full = all.filter(({ seconds }) => seconds >= 60);
  const slowest = full.reduce<MinuteFigures | undefined>(
    (worst, minute) => (worst === undefined || minute.p95Ms > worst.p95Ms ? minute : worst),
    undefined,
  );
  const outcome = () => {
    if (measurement.ending === "hidden") return "invalid";
    if (slowest === undefined) return "tooShort";
    if (all.some(({ largestBacklogMs }) => largestBacklogMs > LARGEST_LIVE_BACKLOG_MS)) return "behind";
    return slowest.p95Ms < GOAL_MS ? "met" : "missed";
  };
  return {
    outcome: outcome(),
    slowest,
    minutes: full.length,
    decisive: measurement.ending !== "hidden" && measurement.threads === 1 && full.length >= GOAL_MINUTES,
  };
}
