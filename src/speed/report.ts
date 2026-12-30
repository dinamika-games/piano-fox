// The result as short text, which the user copies and sends to us.

import { fill, SPEED_TEXTS } from "../developertexts.ts";
import {
  type Figures,
  figuresOf,
  GOAL_MINUTES,
  GOAL_MS,
  judge,
  type Measurement,
  type MinuteFigures,
  minutesOf,
} from "./statistics.ts";

/** What was measured, and on what. */
export interface Setup {
  /** Processor threads, as the browser tells. */
  processorThreads: number;
  /** The browser and the device, as far as the browser tells. */
  browser: string;
  /** The file of the network, to tell versions apart. */
  modelName: string;
  modelBytes: number;
  /** Its SHA-256, of which the report has the beginning. */
  modelHash: string;
  runtimeVersion: string;
  clockMs: number;
}

export interface FullSpeed {
  computeMs: readonly number[];
  totalMs: number;
}

const ms = (time: number) => time.toFixed(1);
const percent = (share: number) => `${(100 * share).toFixed(1)}%`;

function describeFigures(figures: Figures): string {
  return fill(SPEED_TEXTS.figures, {
    median: ms(figures.medianMs),
    p95: ms(figures.p95Ms),
    p99: ms(figures.p99Ms),
    max: ms(figures.maxMs),
    overGoal: percent(figures.overGoal),
    overStep: percent(figures.overStep),
  });
}

export function describeMinute(minute: MinuteFigures): string {
  const text = minute.seconds < 60 ? SPEED_TEXTS.partOfMinute : SPEED_TEXTS.minute;
  return fill(text, {
    minute: minute.minute,
    seconds: Math.round(minute.seconds),
    figures: describeFigures(minute),
    backlog: Math.round(minute.largestBacklogMs),
  });
}

/** The verdict and what limits it, one sentence or two in each line. */
export function describeVerdict(measurement: Measurement): string[] {
  const { outcome, slowest, minutes, decisive } = judge(measurement);
  const lines: string[] = [SPEED_TEXTS.verdicts[outcome]];
  if (slowest !== undefined) {
    lines.push(fill(SPEED_TEXTS.figureUsed, { p95: ms(slowest.p95Ms), minute: slowest.minute, goal: GOAL_MS }));
  }
  if (!decisive && outcome !== "invalid") {
    lines.push(fill(SPEED_TEXTS.onlyTrial, { minutes, threads: measurement.threads, goalMinutes: GOAL_MINUTES }));
  }
  return lines;
}

export function writeReport(
  measurement: Measurement,
  setup: Setup,
  fullSpeed: FullSpeed | undefined,
  failure?: string,
): string {
  const lines = [
    SPEED_TEXTS.reportTitle,
    ...describeVerdict(measurement),
    "",
    fill(SPEED_TEXTS.setup, {
      browser: setup.browser,
      processorThreads: setup.processorThreads,
      threads: measurement.threads,
      model: setup.modelName,
      bytes: setup.modelBytes,
      hash: setup.modelHash.slice(0, 12),
      runtime: setup.runtimeVersion,
      clock: setup.clockMs.toFixed(3),
    }),
    SPEED_TEXTS.endings[measurement.ending ?? "running"],
  ];
  if (failure !== undefined) lines.push(failure);
  lines.push("");
  if (fullSpeed !== undefined) {
    const count = fullSpeed.computeMs.length;
    lines.push(
      fill(SPEED_TEXTS.fullSpeedResult, {
        count,
        mean: ms(fullSpeed.totalMs / count),
        figures: describeFigures(figuresOf(fullSpeed.computeMs)),
      }),
    );
  }
  lines.push(...minutesOf(measurement).map(describeMinute));
  return lines.join("\n");
}
