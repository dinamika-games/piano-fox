// How long a child has played on its last days, for the page for the parents. Plain data, kept with the child (docs/LEVEL.md, "What is kept"). Knows no
// browser.

import type { Day } from "../game/stars.ts";

export interface PlayedDay {
  day: Day;
  /** Whole seconds in which a game went on, as `sitting.ts` counts them. */
  seconds: number;
}

/** So many days are kept, of those on which it played. */
const DAYS = 14;
const LONGEST = 24 * 3600;

const isPlayedDay = (value: unknown): value is PlayedDay => {
  const { day, seconds } = (typeof value === "object" && value !== null ? value : {}) as Partial<Record<keyof PlayedDay, unknown>>;
  return typeof day === "string" && /^\d{4}-\d\d-\d\d$/.test(day) && typeof seconds === "number" && Number.isInteger(seconds) && seconds > 0 && seconds <= LONGEST;
};

/** Those which are whole. */
export const readDays = (data: unknown): PlayedDay[] => (Array.isArray(data) ? mergeDays(data.filter(isPlayedDay).map(({ day, seconds }) => ({ day, seconds })), []) : []);

/**
 * The last days of both. NOTE: The same day on two devices counts as the longer one, and not as both together: otherwise the same backup, read twice, would
 * add its time twice.
 */
export function mergeDays(some: readonly PlayedDay[], others: readonly PlayedDay[]): PlayedDay[] {
  const days = new Map<Day, number>();
  for (const { day, seconds } of [...some, ...others]) days.set(day, Math.max(seconds, days.get(day) ?? 0));
  return [...days].sort(([a], [b]) => (a < b ? -1 : 1)).slice(-DAYS).map(([day, seconds]) => ({ day, seconds }));
}

/** A day after today comes from a wrong clock. */
export function withSeconds(days: readonly PlayedDay[], seconds: number, today: Day): PlayedDay[] {
  const real = days.filter(({ day }) => day <= today);
  const before = real.find(({ day }) => day === today)?.seconds ?? 0;
  const now = Math.min(LONGEST, before + Math.round(seconds));
  return now > 0 ? mergeDays(real, [{ day: today, seconds: now }]) : real;
}
