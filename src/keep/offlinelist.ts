// What the build tells the page about its files, see `tools/offline/plugin.ts`. Knows no browser.

export interface OfflineList {
  version: string;
  /** The page itself is "./". Each with its hash, as in `integrity`, and its size in bytes. */
  files: Record<string, [hash: string, bytes: number]>;
}

/** The `<meta>` of the page with its version. Only a built page has it. */
export const VERSION_NAME = "piano-fox-version";
export const LIST_FILE = "offline.json";
export const WORKER_FILE = "sw.js";

/** The names in the storage. NOTE: `tools/offline/worker.js` makes the same ones. */
export const cacheNameOf = (scope: string): string => `piano-fox ${scope}`;
export const placeOf = (scope: string, hash: string): string => new URL(`kept/${encodeURIComponent(hash)}`, scope).href;
