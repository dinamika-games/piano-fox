// Merges the children of two devices, for the backup (docs/BACKUP.md). Nothing which was won on either side is lost, whichever is newer; and
// which of the two is merged into which makes no difference. Knows no browser.

import { type Coat, freeCoat, isSameCoat, PAINTED } from "../game/coat.ts";
import type { Day } from "../game/stars.ts";
import type { Begun, LevelProgress, Session } from "./store.ts";
import { SUBLEVELS } from "./sublevels.ts";

/** Without what belongs to this device: when the strikes came here, and how late its loudspeaker and microphone are. How steady the child is stays. */
export function portable({ time: { share, wider } = {}, ...child }: Session): Session {
  const time = { ...(share === undefined ? {} : { share }), ...(wider === undefined ? {} : { wider }) };
  return { ...child, ...(Object.keys(time).length === 0 ? {} : { time }) };
}

/** What `portable` has left out, as it is known on this device. `here`: the same child on it, if there is one. */
export function withDevice(child: Session, here: Session | undefined): Session {
  if (here?.time === undefined) return child;
  const { share: _share, wider: _wider, ...device } = here.time;
  const time = { ...child.time, ...device };
  return Object.keys(time).length === 0 ? child : { ...child, time };
}

/** Somebody has only opened the page: there is nothing to keep, and it would only stand beside the restored children. */
export const isUntouched = ({ name, coat, played, created, updated, levels }: Session): boolean =>
  name === undefined && coat === undefined && played === undefined && updated === created && Object.keys(levels).length === 0;

type Key = readonly (number | string)[];

/** The one with the larger key, compared from its first part on. NOTE: The last part has to tell any two apart, or the order would matter. */
function laterOf<T>(one: T, other: T, keyOf: (value: T) => Key): T {
  const [a, b] = [keyOf(one), keyOf(other)];
  const at = a.findIndex((part, i) => part !== b[i]);
  return at < 0 || a[at] > b[at] ? one : other;
}

/** The same for the same content, in whatever order the fields were written. */
const textOf = (value: unknown): string =>
  JSON.stringify(value, (_, one: unknown) => (typeof one === "object" && one !== null && !Array.isArray(one) ? Object.fromEntries(Object.entries(one).sort(([a], [b]) => (a < b ? -1 : 1))) : one)) ?? "";

/** Whether both have the same content. */
export const isSameContent = (one: unknown, other: unknown): boolean => textOf(one) === textOf(other);

/** What was won on either side, on the first of both days. */
function firstDays<Name extends string>(one: Partial<Record<Name, Day>>, other: Partial<Record<Name, Day>>): Partial<Record<Name, Day>> {
  const all: Partial<Record<Name, Day>> = { ...one };
  for (const [name, day] of Object.entries(other) as [Name, Day][]) {
    const mine = all[name];
    if (mine === undefined || day < mine) all[name] = day;
  }
  return all;
}

/** Whoever has won more phrases is further; then the later one. NOTE: A concert which is won waits only for its band, so what was begun after it is worth more. */
const furthest = ({ isWon, on, state }: Begun): Key => [isWon ? 0 : (state.progress?.won ?? 0), isWon ? 1 : 0, on, textOf(state)];

function mergeLevels(one: LevelProgress, other: LevelProgress): LevelProgress {
  const level: LevelProgress = { stars: firstDays(one.stars, other.stars), done: firstDays(one.done, other.done), begun: {} };
  for (const { name } of SUBLEVELS) {
    // NOTE: Who has not won it yet is behind who has, however far it is on the way there. What was begun after winning it goes on.
    const sides = [one, other].filter(({ done }) => (done[name] !== undefined) === (level.done[name] !== undefined));
    const [begun, too] = sides.flatMap((side) => side.begun[name] ?? []);
    if (begun !== undefined) level.begun[name] = too === undefined ? begun : laterOf(begun, too, furthest);
  }
  return level;
}

/** The same child on two devices, both as `portable`. */
export function mergeChild(one: Session, other: Session): Session {
  const names = [...new Set([...Object.keys(one.levels), ...Object.keys(other.levels)])].sort();
  const levels = Object.fromEntries(names.map((name) => {
    const [a, b] = [one.levels[name], other.levels[name]];
    return [name, a === undefined || b === undefined ? (a ?? b) : mergeLevels(a, b)];
  }));
  const updated = Math.max(one.updated, other.updated);
  const played = Math.max(one.played ?? 0, other.played ?? 0);
  // The later look, also if a name was taken away.
  const lookOf = ({ name, coat }: Session) => textOf({ name, coat });
  const { name, coat, dressed } = laterOf(one, other, (side) => [side.dressed ?? 0, side.dressed === undefined ? side.updated : 0, lookOf(side)]);
  const { time } = laterOf(one, other, (side) => [Number(side.time !== undefined), side.updated, textOf(side.time)]);
  return {
    id: one.id, created: Math.min(one.created, other.created), updated,
    ...(played > 0 ? { played } : {}),
    ...(name === undefined ? {} : { name }),
    ...(coat === undefined ? {} : { coat }),
    ...(dressed === undefined ? {} : { dressed }),
    ...(time === undefined ? {} : { time }),
    levels,
  };
}

/** All children of both sides, as `portable`, from the oldest to the newest, as each device has them. Two with the same name both stay. */
export function mergeChildren(mine: readonly Session[], theirs: readonly Session[]): Session[] {
  const all = new Map<string, Session>();
  for (const child of [...mine, ...theirs]) {
    const same = all.get(child.id);
    all.set(child.id, same === undefined ? child : mergeChild(same, child));
  }
  const children = [...all.values()].sort((a, b) => a.created - b.created || (a.id < b.id ? -1 : 1));
  const real = children.filter((child) => !isUntouched(child));
  return tellApart(real.length === 0 ? children.slice(0, 1) : real, [mine, theirs]);
}

const coatOf = ({ coat = PAINTED }: Session): Coat => coat;

/** Who cannot read finds its fox by its colours. So if two devices bring the same fox, the child which is there for a shorter time gets another one. */
function tellApart(children: readonly Session[], sides: readonly (readonly Session[])[]): Session[] {
  const told = [...children];
  for (const [i, child] of told.entries()) {
    // With very many children, two on the same device may share a fox already.
    const wasSame = (one: Session) => sides.some((side) => [one, child].every(({ id }) => side.some((own) => own.id === id && isSameCoat(coatOf(own), coatOf(child)))));
    if (!told.slice(0, i).some((one) => isSameCoat(coatOf(one), coatOf(child)) && !wasSame(one))) continue;
    const taken = told.map(coatOf);
    const coat = freeCoat(taken);
    // NOTE: Later than its old look, so that the same backup does not bring that back; but earlier than any which is chosen from now on.
    if (!taken.some((one) => isSameCoat(one, coat))) told[i] = { ...child, coat, dressed: (child.dressed ?? 0) + 1 };
  }
  return told;
}
