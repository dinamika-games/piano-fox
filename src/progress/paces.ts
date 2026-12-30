// How quickly a child has read on its last days, for "Goose chase": only for the goose of yesterday, and never shown as a number. Plain data,
// kept in each level (docs/LEVEL.md, "What is kept"). Knows no browser.

import type { Day } from "../game/stars.ts";
import { type PlayedOn, WAYS_TO_PLAY } from "../judge/pace.ts";

export interface Pace {
  day: Day;
  on: PlayedOn;
  /** For a note. */
  seconds: number;
}

/** Of each way to play: today, and the day before which it is compared with. */
const DAYS = 2;
/** In seconds. */
const LONGEST = 60;

const isPace = (value: unknown): value is Pace => {
  const { day, on, seconds } = (typeof value === "object" && value !== null ? value : {}) as Partial<Record<keyof Pace, unknown>>;
  return typeof day === "string" && /^\d{4}-\d\d-\d\d$/.test(day) && WAYS_TO_PLAY.some((one) => one === on) && typeof seconds === "number" && seconds >= 0 && seconds <= LONGEST;
};

/** Those which are whole. */
export const readPaces = (data: unknown): Pace[] => (Array.isArray(data) ? mergePaces(data.filter(isPace).map(({ day, on, seconds }) => ({ day, on, seconds })), []) : []);

/** The last days of both. The same day on two devices: the slower one, so the goose is never quicker than it has to be. The order makes no difference. */
export function mergePaces(some: readonly Pace[], others: readonly Pace[]): Pace[] {
  return WAYS_TO_PLAY.flatMap((on) => {
    const days = new Map<Day, number>();
    for (const one of [...some, ...others]) if (one.on === on) days.set(one.day, Math.max(one.seconds, days.get(one.day) ?? 0));
    return [...days].sort(([a], [b]) => (a < b ? -1 : 1)).slice(-DAYS).map(([day, seconds]) => ({ day, on, seconds }));
  });
}

/** Only the first chase of a day counts, as the second one is easier. A day after today comes from a wrong clock. */
export function withPace(paces: readonly Pace[], pace: Pace): Pace[] {
  const real = paces.filter(({ day }) => day <= pace.day);
  return real.some(({ day, on }) => day === pace.day && on === pace.on) ? real : mergePaces(real, [pace]);
}

/** The last one before today: rather of the same level, else of the same world, as songs of another world have other notes. */
export function earlierPace(levels: Readonly<Record<string, { paces?: readonly Pace[] }>>, level: string, on: PlayedOn, today: Day): number | undefined {
  const lastOf = (names: readonly string[]) =>
    names.flatMap((name) => (levels[name]?.paces ?? []).filter((one) => one.on === on && one.day < today)).sort((a, b) => (a.day < b.day ? -1 : a.day > b.day ? 1 : a.seconds - b.seconds)).at(-1)?.seconds;
  return lastOf([level]) ?? lastOf(Object.keys(levels).filter((name) => name.startsWith(level.slice(0, 2))));
}
