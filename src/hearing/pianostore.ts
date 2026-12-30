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

/** With `length` and `key`, one can also find what is stored under names which one does not know. */
export type DeviceStorage = Pick<Storage, "getItem" | "setItem" | "removeItem"> & Partial<Pick<Storage, "length" | "key">>;

export const namesIn = (storage: DeviceStorage): string[] => Array.from({ length: storage.length ?? 0 }, (_, i) => storage.key?.(i) ?? "");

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
/** What is on the device under these names stays there as it is. */
const untouched = new Set<string>();
/** Only to try whether anything can be stored. */
const TRIAL_KEY = "piano-fox-trial";

/** What would be lost if this page is loaded anew, for `bringBack`; `undefined`: nothing, as the browser has stored all. */
export function takeAlong(): object | undefined {
  return memory.size === 0 && untouched.size === 0 ? undefined : { memory: [...memory], untouched: [...untouched] };
}

/** On the page which was loaded anew, before anything is read. Then all is as it was before. */
export function bringBack(taken: unknown): void {
  const { memory: kept, untouched: names } = (taken ?? {}) as { memory?: [string, string][]; untouched?: string[] };
  for (const [key, value] of kept ?? []) memory.set(key, value);
  for (const key of names ?? []) untouched.add(key);
}

export interface GameStorage extends DeviceStorage {
  /** Whether the browser stores all we gave it, and would store more. */
  readonly isKept: boolean;
  /** Of all that is stored, also by other pages of this site. */
  names(): string[];
  /** What is stored there cannot be put aside, so from now on nothing is written over it, and what is new holds until the page is closed. */
  protect(key: string): void;
}

/** For the game: as `deviceStorage`, but what the browser refuses to store holds at least until the page is closed. */
export function gameStorage(device = deviceStorage()): GameStorage {
  return {
    get isKept() {
      if (device === undefined || memory.size > 0 || untouched.size > 0) return false;
      try {
        device.setItem(TRIAL_KEY, "1");
        device.removeItem(TRIAL_KEY);
        return true;
      } catch {
        return false;
      }
    },
    names() {
      try {
        return [...new Set([...memory.keys(), ...(device === undefined ? [] : namesIn(device))])];
      } catch {
        return [...memory.keys()];
      }
    },
    protect(key) {
      untouched.add(key);
    },
    getItem(key) {
      const own = memory.get(key);
      if (own !== undefined) return own;
      if (untouched.has(key)) return null;
      try {
        return device?.getItem(key) ?? null;
      } catch {
        return null;
      }
    },
    setItem(key, value) {
      memory.delete(key);
      try {
        if (device === undefined || untouched.has(key)) throw new Error("There is no storage.");
        device.setItem(key, value);
      } catch {
        memory.set(key, value);
      }
    },
    removeItem(key) {
      memory.delete(key);
      if (untouched.has(key)) return;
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
