// A second copy of the progress, in the IndexedDB of the browser. NOTE: Chrome writes `localStorage` to the disk only some seconds after a
// change, and after many changes about once a minute. So if the battery is empty, or the phone ends the browser, up to a minute of playing would be
// lost. IndexedDB writes at once. What was measured: docs/SESSIONS.md.

import { type DeviceStorage, type GameStorage, isNumber } from "../hearing/pianostore.ts";
import { forgetAside, isReadable, PROGRESS_STORAGE_KEY, ProgressStore } from "./store.ts";

/** When the progress was kept last, in milliseconds since 1970, but always later than before. It is stored apart, so that the progress keeps its form. */
export const STAMP_STORAGE_KEY = "piano-fox-kept-at";

export interface Copy {
  text: string;
  at: number;
}

export interface Mirror {
  read(): Promise<Copy | undefined>;
  /** Not if it has a later one already, of another tab. */
  write(copy: Copy): void;
  /** Whether it worked the last time. */
  readonly isKept: boolean;
}

/** The storage of the page, with its copy. */
export type SafeStorage = GameStorage & {
  /** In at least one of the two places. Otherwise all is gone when the page is closed. */
  readonly isSafe: boolean;
};

const stampOf = (storage: DeviceStorage): number => {
  const at = Number(storage.getItem(STAMP_STORAGE_KEY) ?? 0);
  return isNumber(at) ? at : 0;
};

export function mirrored(storage: GameStorage, mirror: Mirror, now: () => number = Date.now): SafeStorage {
  return {
    get isKept() {
      return storage.isKept;
    },
    get isSafe() {
      return storage.isKept || mirror.isKept;
    },
    getItem: (key) => storage.getItem(key),
    removeItem: (key) => storage.removeItem(key),
    protect: (key) => storage.protect(key),
    names: () => storage.names(),
    setItem(key, value) {
      storage.setItem(key, value);
      if (key !== PROGRESS_STORAGE_KEY) return;
      const at = Math.max(now(), stampOf(storage) + 1);
      storage.setItem(STAMP_STORAGE_KEY, String(at));
      mirror.write({ text: value, at });
    },
  };
}

/** Before the page opens: takes the copy if it is later, as the browser was ended before it had written the other one. */
export async function recover(storage: GameStorage, mirror: Mirror): Promise<void> {
  const copy = await mirror.read();
  if (copy === undefined || copy.at <= stampOf(storage) || !isReadable(copy.text)) return;
  // What is there and cannot be read is put aside first.
  const before = new ProgressStore(storage).children;
  storage.setItem(PROGRESS_STORAGE_KEY, copy.text);
  storage.setItem(STAMP_STORAGE_KEY, String(copy.at));
  // Whoever was deleted just before the browser was ended is back in what was put aside, as that is only in `storage`.
  const left = new Set(new ProgressStore(storage).children.map(({ id }) => id));
  for (const child of before) if (!left.has(child.id)) forgetAside(storage, child);
}

const DATABASE = "piano-fox";
const TABLE = "progress";
const KEY = "copy";
/** In milliseconds: the page does not wait longer for its copy. */
const PATIENCE = 1500;

/** In the browser. Where it has no IndexedDB, or forbids it, there is just no copy. */
export function browserMirror(): Mirror {
  let isKept = false;
  // NOTE: Opened anew each time, so that it holds up neither another tab nor going back to a page.
  const open = () => new Promise<IDBDatabase>((resolve, reject) => {
    const asked = indexedDB.open(DATABASE, 1);
    asked.onupgradeneeded = () => void asked.result.createObjectStore(TABLE);
    asked.onsuccess = () => resolve(asked.result);
    asked.onerror = () => reject(asked.error);
  });
  async function use(mode: IDBTransactionMode, what: (table: IDBObjectStore, copy: Copy | undefined) => void): Promise<void> {
    const database = await open();
    try {
      await new Promise<void>((resolve, reject) => {
        const all = database.transaction(TABLE, mode, { durability: "strict" });
        all.oncomplete = () => resolve();
        all.onabort = all.onerror = () => reject(all.error);
        const table = all.objectStore(TABLE);
        const found = table.get(KEY);
        found.onsuccess = () => what(table, readCopy(found.result));
      });
    } finally {
      database.close();
    }
  }
  return {
    get isKept() {
      return isKept;
    },
    read: () => new Promise((resolve) => {
      window.setTimeout(resolve, PATIENCE, undefined);
      let copy: Copy | undefined;
      use("readonly", (_, found) => void (copy = found)).then(() => {
        isKept = true;
        resolve(copy);
      }, () => resolve(undefined));
    }),
    write(copy) {
      use("readwrite", (table, before) => {
        if (before === undefined || before.at < copy.at) table.put(copy, KEY);
      }).then(() => void (isKept = true), () => void (isKept = false));
    },
  };
}

function readCopy(data: unknown): Copy | undefined {
  if (typeof data !== "object" || data === null) return undefined;
  const { text, at } = data as Record<string, unknown>;
  return typeof text === "string" && isNumber(at) ? { text, at } : undefined;
}
