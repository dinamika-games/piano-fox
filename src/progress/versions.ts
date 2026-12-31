// The version of what is stored of the children, in the browser and in a backup, and how older ones are read. Knows no browser. See docs/WORLDS.md.

/**
 * NOTE: Raise it only when something which is there gets another meaning or place, and write into `STEPS` how to get there from the version before. A new
 * field which may be missing needs no new version: then a page of before, still open in another tab, can go on with the rest.
 */
export const VERSION = 2;

/** From this version to the next one: changes one child, as it was stored, before anything of it was checked. */
export type Steps = Readonly<Record<number, (child: Record<string, unknown>) => Record<string, unknown>>>;
const isObject = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);

/**
 * Until 31 December 2026, there were three stars for each level, and the pace of earlier days in "Goose chase". Both are gone. The first star told that all
 * phrases were won, the second one the concert: so that stays won.
 */
function withoutRewards(level: unknown): unknown {
  if (!isObject(level)) return level;
  const { stars, paces: _paces, ...rest } = level;
  const { notes, beat } = isObject(stars) ? stars : {};
  const won = { ...(notes === undefined ? {} : { phrases: notes }), ...(beat === undefined ? {} : { concert: beat }) };
  return { ...rest, ...(isObject(rest.done) || Object.keys(won).length > 0 ? { done: { ...won, ...(isObject(rest.done) ? rest.done : {}) } } : {}) };
}

const STEPS: Steps = {
  1: (child) => (isObject(child.levels) ? { ...child, levels: Object.fromEntries(Object.entries(child.levels).map(([name, level]) => [name, withoutRewards(level)])) } : child),
};

/**
 * The children in the form of today. "newer": a later version of the game has stored them, and we would damage them. `undefined`: there is no such version.
 */
export function upgraded(sessions: readonly unknown[], version: unknown, steps: Steps = STEPS, now = VERSION): unknown[] | "newer" | undefined {
  if (typeof version !== "number" || !Number.isInteger(version) || version < 1) return undefined;
  if (version > now) return "newer";
  const way = Array.from({ length: now - version }, (_, i) => steps[version + i]);
  return sessions.map((child) => way.reduce<unknown>((one, step) => (isObject(one) ? step(one) : one), child));
}
