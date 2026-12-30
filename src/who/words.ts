// What is written about a child on the screens of `src/who/`, for whoever can read. Knows no browser.

import { PAINTED } from "../game/coat.ts";
import type { Session } from "../progress/store.ts";
import { fill, fillCounted, WHO_TEXTS as TEXTS } from "../texts.ts";

/** Its name, or which fox it has. */
export function whoIs({ name, coat = PAINTED }: Pick<Session, "name" | "coat">): string {
  return name ?? fill(TEXTS.fox, { fur: TEXTS.foxFurs[coat.fur], scarf: TEXTS.foxScarves[coat.scarf] });
}

/** By the calendar, not by hours: what was before midnight was yesterday. Both in milliseconds. */
export function lastPlayed(played: number | undefined, now: number): string {
  if (played === undefined) return TEXTS.played.never;
  // NOTE: From noon to noon, as a day has 23 or 25 hours when the clocks are changed.
  const noon = (time: number) => new Date(time).setHours(12, 0, 0, 0);
  const days = Math.round((noon(now) - noon(played)) / (24 * 3600 * 1000));
  if (days <= 0) return TEXTS.played.today;
  return days === 1 ? TEXTS.played.yesterday : fillCounted(TEXTS.played.days, days);
}

export interface Sum {
  readonly one: number;
  readonly other: number;
}

/** What has to be solved before a child is deleted: no small child can do it, nor by chance. */
export function drawSum(random: () => number = Math.random): Sum {
  const draw = () => 6 + Math.floor(4 * random());
  return { one: draw(), other: draw() };
}

export const isSolved = ({ one, other }: Sum, answer: string): boolean => /^\s*\d+\s*$/.test(answer) && Number(answer) === one * other;
