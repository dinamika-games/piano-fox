// How loud the child clapped at the last "Hello, hands!", kept in the browser of this device.
//
// It depends on the child, on the microphone, and on how far away and in which room the child
// sits: twice as far can be up to 6 dB softer. Unlike a piano, all of that changes from one
// sitting to the next, and four claps take only some seconds. So the level is kept just for
// one sitting: it survives loading the page again, but not the change to another child or
// microphone, nor a longer break.

import type { ClapLevel } from "./clapfinder.ts";
import { type DeviceStorage, isNumber } from "./pianostore.ts";

export interface StoredClaps extends ClapLevel {
  /** When it was measured, in milliseconds since 1970. */
  measuredAt: number;
}

/** For whom the level holds. */
export interface Clapping {
  /** The session of the child; empty as long as there are none (step 2 of TODO.md). */
  child: string;
  /** The name of the microphone, as the browser gives it; empty if it does not. */
  microphone: string;
}

/** Before the microphone is open, nobody knows its name: then any one will do. */
export type PerhapsClapping = Pick<Clapping, "child"> & Partial<Clapping>;

export const CLAPS_STORAGE_KEY = "piano-fox-claps";
const VERSION = 1;
/** One sitting, in milliseconds. */
export const SITTING = 2 * 60 * 60 * 1000;
/** In dB; softer than this, no onset would be found. */
const SOFTEST = -100;

/** Undefined if nothing is stored which makes sense and holds for this child now: the loudness then does not count. */
export function loadClaps(storage: DeviceStorage | undefined, whose: PerhapsClapping, now = Date.now()): StoredClaps | undefined {
  try {
    const data: unknown = JSON.parse(storage?.getItem(CLAPS_STORAGE_KEY) ?? "null");
    if (typeof data !== "object" || data === null) return undefined;
    const { version, child, microphone, level, measuredAt } = data as Record<string, unknown>;
    if (version !== VERSION || child !== whose.child) return undefined;
    if (whose.microphone !== undefined && microphone !== whose.microphone) return undefined;
    if (!isNumber(level) || level < SOFTEST || level > 0 || !isNumber(measuredAt)) return undefined;
    // The clock of the device may have been changed, so not from the future, either.
    if (measuredAt > now || measuredAt < now - SITTING) return undefined;
    return { level, measuredAt };
  } catch {
    return undefined;
  }
}

/** Tells whether it was stored. If not, it holds until the page is closed. */
export function saveClaps(storage: DeviceStorage | undefined, whose: Clapping, { level, measuredAt }: StoredClaps): boolean {
  if (storage === undefined) return false;
  try {
    const { child, microphone } = whose;
    storage.setItem(CLAPS_STORAGE_KEY, JSON.stringify({ version: VERSION, child, microphone, level, measuredAt }));
    return true;
  } catch {
    return false;
  }
}

export function forgetClaps(storage: DeviceStorage | undefined): void {
  try {
    storage?.removeItem(CLAPS_STORAGE_KEY);
  } catch {
    // It was not stored, either.
  }
}
