// Asks the browser to keep the data of this page, also when it needs room; and remembers for how long an adult does not want to read about the
// home screen. The rules of each browser: docs/KEEPING.md.

import type { Day } from "../game/stars.ts";
import type { DeviceStorage } from "../hearing/pianostore.ts";
import type { Session } from "../progress/store.ts";
import { asksThePerson, type Browser, isAppleTouch, isOnAppleHomeScreen } from "./devices.ts";

/** The day on which we asked last. */
export const ASKED_STORAGE_KEY = "piano-fox-asked-to-keep";
/** The day on which the note was put away, or `ALWAYS`. */
export const HOME_STORAGE_KEY = "piano-fox-home-note";
const ALWAYS = "always";
/** In days: a child may have put it away. */
const NOTE_RESTS = 7;

/** `navigator.storage`; missing without HTTPS and in old browsers. */
export type Keeper = Partial<Pick<StorageManager, "persist" | "persisted">> | undefined;
/** "unknown": this browser cannot tell. */
export type Promised = "yes" | "no" | "unknown";

export async function isPromised(keeper: Keeper): Promise<Promised> {
  try {
    const answer = await keeper?.persisted?.();
    return answer === undefined ? "unknown" : answer ? "yes" : "no";
  } catch {
    return "unknown";
  }
}

/** Firefox shows its question then, so only at the wish of an adult. */
export async function askToKeep(keeper: Keeper): Promise<Promised> {
  try {
    const answer = await keeper?.persist?.();
    return answer === undefined ? "unknown" : answer ? "yes" : "no";
  } catch {
    return "no";
  }
}

/** Whether there is anything to lose. */
export const isAnythingWon = (children: readonly Session[]): boolean =>
  children.some(({ levels }) => Object.values(levels).some(({ done, begun }) => Object.keys(done).length + Object.keys(begun).length > 0));

/**
 * After a game, without a word: only where the browser decides by itself, and at most once a day. A no of today may be a yes later, as Chrome looks at how
 * often the page is used.
 */
export async function askQuietly(keeper: Keeper, storage: DeviceStorage, browser: Browser, children: readonly Session[], today: Day): Promise<void> {
  if (asksThePerson(browser) || !isAnythingWon(children) || storage.getItem(ASKED_STORAGE_KEY) === today) return;
  if (keeper?.persist === undefined || (await isPromised(keeper)) === "yes") return;
  storage.setItem(ASKED_STORAGE_KEY, today);
  await askToKeep(keeper);
}

/** Whether to tell an adult about the home screen. */
export function needsHomeNote(storage: DeviceStorage, browser: Browser, children: readonly Session[], today: Day): boolean {
  if (!isAppleTouch(browser) || isOnAppleHomeScreen(browser) || !isAnythingWon(children)) return false;
  const away = storage.getItem(HOME_STORAGE_KEY);
  if (away === ALWAYS) return false;
  const days = (Date.parse(today) - Date.parse(away ?? "")) / 86_400_000;
  // NOTE: Also if it is no day, or one after today.
  return !(days >= 0 && days < NOTE_RESTS);
}

export const putHomeNoteAway = (storage: DeviceStorage, how: Day | typeof ALWAYS): void => storage.setItem(HOME_STORAGE_KEY, how);
