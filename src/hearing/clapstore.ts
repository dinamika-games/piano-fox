// How loud the child clapped at the last "Hello, hands!", kept in the browser of this device.
//
// It depends on the child, on the microphone, and on how far away and in which room the child
// sits: twice as far can be up to 6 dB softer. Unlike a piano, all of that changes from one
// sitting to the next, and four claps take only some seconds. So the level is kept just for
// one sitting: it survives loading the page again, but not the change to another microphone, nor
// a longer break. Each child has its own, so that two can take turns.

import type { ClapLevel } from "./clapfinder.ts";
import { type DeviceStorage, isNumber } from "./pianostore.ts";

export interface StoredClaps extends ClapLevel {
  /** When it was measured, in milliseconds since 1970. */
  measuredAt: number;
}

/** For whom the level holds. */
export interface Clapping {
  /** The `id` of its session; empty on the pages for developers, which have no children. */
  child: string;
  /** The name of the microphone, as the browser gives it; empty if it does not. */
  microphone: string;
}

/** Before the microphone is open, nobody knows its name: then any one will do. */
export type PerhapsClapping = Pick<Clapping, "child"> & Partial<Clapping>;

export const CLAPS_STORAGE_KEY = "piano-fox-claps";
/** Version 1 kept only one child. */
const VERSION = 2;
/** One sitting, in milliseconds. */
export const SITTING = 2 * 60 * 60 * 1000;
/** In dB; softer than this, no onset would be found. */
const SOFTEST = -100;

interface Entry extends Clapping, StoredClaps {}

function readEntry(data: unknown): Entry[] {
  if (typeof data !== "object" || data === null) return [];
  const { child, microphone, level, measuredAt } = data as Record<string, unknown>;
  if (typeof child !== "string" || typeof microphone !== "string") return [];
  if (!isNumber(level) || level < SOFTEST || level > 0 || !isNumber(measuredAt)) return [];
  return [{ child, microphone, level, measuredAt }];
}

/** Of all children, what still holds. */
function readAll(storage: DeviceStorage | undefined, now: number): Entry[] {
  try {
    const data: unknown = JSON.parse(storage?.getItem(CLAPS_STORAGE_KEY) ?? "null");
    if (typeof data !== "object" || data === null) return [];
    const { version, claps } = data as Record<string, unknown>;
    const entries = version === VERSION && Array.isArray(claps) ? claps.flatMap(readEntry) : version === 1 ? readEntry(data) : [];
    // The clock of the device may have been changed, so not from the future, either.
    return entries.filter(({ measuredAt }) => measuredAt <= now && measuredAt >= now - SITTING);
  } catch {
    return [];
  }
}

/** Tells whether it was stored. */
function writeAll(storage: DeviceStorage | undefined, claps: readonly Entry[]): boolean {
  if (storage === undefined) return false;
  try {
    if (claps.length === 0) storage.removeItem(CLAPS_STORAGE_KEY);
    else storage.setItem(CLAPS_STORAGE_KEY, JSON.stringify({ version: VERSION, claps }));
    return true;
  } catch {
    return false;
  }
}

/** Undefined if nothing is stored which makes sense and holds for this child now: the loudness then does not count. */
export function loadClaps(storage: DeviceStorage | undefined, whose: PerhapsClapping, now = Date.now()): StoredClaps | undefined {
  const found = readAll(storage, now).find(({ child, microphone }) => child === whose.child && (whose.microphone === undefined || microphone === whose.microphone));
  return found === undefined ? undefined : { level: found.level, measuredAt: found.measuredAt };
}

/** Tells whether it was stored. If not, it holds until the page is closed. */
export function saveClaps(storage: DeviceStorage | undefined, { child, microphone }: Clapping, { level, measuredAt }: StoredClaps, now = Date.now()): boolean {
  // The others keep theirs.
  const others = readAll(storage, Math.max(now, measuredAt)).filter((one) => one.child !== child);
  return writeAll(storage, [...others, { child, microphone, level, measuredAt }]);
}

export function forgetClaps(storage: DeviceStorage | undefined, child: string, now = Date.now()): void {
  writeAll(storage, readAll(storage, now).filter((one) => one.child !== child));
}
