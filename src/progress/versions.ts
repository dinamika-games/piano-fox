// The version of what is stored of the children, in the browser and in a backup, and how older ones are read. Knows no browser. See docs/WORLDS.md.

/**
 * NOTE: Raise it only when something which is there gets another meaning or place, and write into `STEPS` how to get there from the version before. A new
 * field which may be missing needs no new version: then a page of before, still open in another tab, can go on with the rest.
 */
export const VERSION = 1;

/** From this version to the next one: changes one child, as it was stored, before anything of it was checked. */
export type Steps = Readonly<Record<number, (child: Record<string, unknown>) => Record<string, unknown>>>;
const STEPS: Steps = {};

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);

/**
 * The children in the form of today. "newer": a later version of the game has stored them, and we would damage them. `undefined`: there is no such version.
 */
export function upgraded(sessions: readonly unknown[], version: unknown, steps: Steps = STEPS, now = VERSION): unknown[] | "newer" | undefined {
  if (typeof version !== "number" || !Number.isInteger(version) || version < 1) return undefined;
  if (version > now) return "newer";
  const way = Array.from({ length: now - version }, (_, i) => steps[version + i]);
  return sessions.map((child) => way.reduce<unknown>((one, step) => (isObject(one) ? step(one) : one), child));
}
