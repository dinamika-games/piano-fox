// How the child plays now: at the piano, only by clapping, or on the keys of the computer and the screen. It belongs to the
// place where it sits, so it is kept for one sitting, as the loudness of its claps: tomorrow it may be back at the piano.

import { SITTING } from "../hearing/clapstore.ts";
import { type DeviceStorage, isNumber } from "../hearing/pianostore.ts";
import type { Way } from "../hello/flow.ts";

export const WAY_STORAGE_KEY = "piano-fox-way";
const VERSION = 1;
const WAYS: readonly Way[] = ["piano", "claps", "keys"];

/** The piano, if nothing else was chosen in this sitting. */
export function loadWay(storage: DeviceStorage, now = Date.now()): Way {
  try {
    const data: unknown = JSON.parse(storage.getItem(WAY_STORAGE_KEY) ?? "null");
    if (typeof data !== "object" || data === null) return "piano";
    const { version, by, at } = data as Record<string, unknown>;
    if (version !== VERSION || !isNumber(at) || at > now || at < now - SITTING) return "piano";
    return WAYS.find((way) => way === by) ?? "piano";
  } catch {
    return "piano";
  }
}

/** Also whenever a game begins, as the sitting then goes on. */
export function saveWay(storage: DeviceStorage, by: Way, now = Date.now()): void {
  storage.setItem(WAY_STORAGE_KEY, JSON.stringify({ version: VERSION, by, at: now }));
}
