// The day by the calendar of the child: when something was won or played, and what comes only once a day.

/** E.g., "2026-12-29". */
export type Day = string;

export const dayOf = (date: Date): Day => [date.getFullYear(), date.getMonth() + 1, date.getDate()].map((part) => String(part).padStart(2, "0")).join("-");
