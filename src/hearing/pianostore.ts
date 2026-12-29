// What we know about the piano next to this device: for the device, not for the
// child (DESIGN.md, section 9), so apart from the sessions.

import { MOST_CENTS } from "./tuning.ts";

export interface StoredPiano {
  /** Below 0: the piano is flat; see `PianoTuning`. */
  cents: number;
  certainty: number;
  /** How loud a typical key was, in dB. */
  level: number;
  /** When it was measured, in milliseconds since 1970. */
  measuredAt: number;
}

export const PIANO_STORAGE_KEY = "piano-fox-piano";
const VERSION = 1;

export type DeviceStorage = Pick<Storage, "getItem" | "setItem" | "removeItem">;

/** Undefined where the browser forbids to store: then even asking for it throws. */
export function deviceStorage(): DeviceStorage | undefined {
  try {
    return window.localStorage;
  } catch {
    return undefined;
  }
}

/** What the browser did not keep, as long as the page is open. */
const memory = new Map<string, string>();

/**
 * For the game: as `deviceStorage`, but what the browser refuses to store holds at least until the page is closed.
 * `isKept` tells which of the two it was the last time.
 */
export function gameStorage(device = deviceStorage()): DeviceStorage & { readonly isKept: boolean } {
  let isKept = device !== undefined;
  return {
    get isKept() {
      return isKept;
    },
    getItem(key) {
      const own = memory.get(key);
      if (own !== undefined) return own;
      try {
        return device?.getItem(key) ?? null;
      } catch {
        return null;
      }
    },
    setItem(key, value) {
      memory.delete(key);
      try {
        if (device === undefined) throw new Error("There is no storage.");
        device.setItem(key, value);
        isKept = true;
      } catch {
        memory.set(key, value);
        isKept = false;
      }
    },
    removeItem(key) {
      memory.delete(key);
      try {
        device?.removeItem(key);
      } catch {
        // It was not stored, either.
      }
    },
  };
}

/** Undefined if nothing is stored, or nothing which makes sense: the piano then counts as tuned. */
export function loadPiano(storage: DeviceStorage | undefined): StoredPiano | undefined {
  try {
    const data: unknown = JSON.parse(storage?.getItem(PIANO_STORAGE_KEY) ?? "null");
    if (typeof data !== "object" || data === null) return undefined;
    const { version, cents, certainty, level, measuredAt } = data as Record<string, unknown>;
    if (version !== VERSION || !isNumber(cents) || Math.abs(cents) > MOST_CENTS) return undefined;
    if (!isNumber(certainty) || !isNumber(level) || !isNumber(measuredAt)) return undefined;
    return { cents, certainty, level, measuredAt };
  } catch {
    return undefined;
  }
}

/** Tells whether it was stored. If not, it holds until the page is closed. */
export function savePiano(storage: DeviceStorage | undefined, piano: StoredPiano): boolean {
  if (storage === undefined) return false;
  try {
    storage.setItem(PIANO_STORAGE_KEY, JSON.stringify({ version: VERSION, ...piano }));
    return true;
  } catch {
    return false;
  }
}

export function forgetPiano(storage: DeviceStorage | undefined): void {
  try {
    storage?.removeItem(PIANO_STORAGE_KEY);
  } catch {
    // It was not stored, either.
  }
}

export const isNumber = (value: unknown): value is number => typeof value === "number" && Number.isFinite(value);
