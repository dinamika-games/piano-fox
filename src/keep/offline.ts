// Keeps the whole game on the device, so that it runs without a connection: downloads all in the background, and then hands it to the service worker,
// `tools/offline/worker.js`. Whatever fails here, the game runs as without it. See docs/OFFLINE.md.

import { readAll } from "../hearing/download.ts";
import { currentLanguage } from "../language/current.ts";
import { cacheNameOf, forLanguage, LIST_FILE, type OfflineList, placeOf, VERSION_NAME, WORKER_FILE } from "./offlinelist.ts";
import "./offline.css";

/** In bytes: so much stays free for what the children win. */
const SPARE = 50e6;
/** In milliseconds. The pictures and the song of the first screen come first. */
const RESTS_FIRST = 3000;
const TRY_AGAIN = 60_000;
const TRIES = 5;
/** In milliseconds: so long the start waits for the service worker. */
const PATIENCE = 1000;
const TAKES_OVER = 2000;
const TAKES_OVER_LAST = 10_000;

/** The browser gives no room, so there is no use in trying again. */
export class NoRoom extends Error {}

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

// ------------------------------------------------------------------ keeping the files

export interface Keeping {
  scope: string;
  cache: Pick<Cache, "keys" | "put" | "delete">;
  fetch(address: string, options: RequestInit): Promise<Response>;
  estimate(): Promise<StorageEstimate>;
  /** Resolves when nothing more important is going on. */
  isFree(): Promise<void>;
  onProgress(share: number): void;
}

/** What is there already stays, so whatever breaks this off, it goes on from there. */
export async function keepFiles({ files }: OfflineList, { scope, cache, fetch, estimate, isFree, onProgress }: Keeping): Promise<void> {
  const kept = new Set((await cache.keys()).map(({ url }) => url));
  // The small ones first: with them alone, much is won.
  const missing = Object.entries(files).filter(([, [hash]]) => !kept.has(placeOf(scope, hash))).sort(([, [, a]], [, [, b]]) => a - b);
  if (missing.length === 0) return;
  const all = Object.values(files).reduce((sum, [, bytes]) => sum + bytes, 0);
  const lacking = missing.reduce((sum, [, [, bytes]]) => sum + bytes, 0);
  const { quota, usage = 0 } = await estimate();
  if (quota !== undefined && quota - usage < lacking + SPARE) throw new NoRoom("There is too little room.");
  let done = all - lacking;
  onProgress(done / all);
  const added: string[] = [];
  for (const [path, [hash, bytes]] of missing) {
    await isFree();
    const answer = await download(new URL(path, scope).href, hash, fetch, (loaded) => onProgress((done + Math.min(loaded, bytes)) / all));
    const place = placeOf(scope, hash);
    try {
      await cache.put(place, answer);
    } catch (error) {
      // NOTE: The rest would be of no use, and take the room from what the children win.
      for (const one of [...added, place]) await cache.delete(one).catch(() => false);
      throw new NoRoom(String(error));
    }
    added.push(place);
    done += bytes;
    onProgress(done / all);
  }
}

export async function deleteOthers({ files }: OfflineList, { scope, cache }: Pick<Keeping, "scope" | "cache">): Promise<void> {
  const wanted = new Set(Object.values(files).map(([hash]) => placeOf(scope, hash)));
  for (const { url } of await cache.keys()) if (!wanted.has(url)) await cache.delete(url);
}

/** Fails if it is not the very file: a new version may be on its way to the server just now, or an old one still in the browser. */
async function download(address: string, hash: string, fetch: Keeping["fetch"], onLoaded: (bytes: number) => void): Promise<Response> {
  // NOTE: First what the browser has itself, as the game has loaded much of it already. Only "reload" gets past our service worker, which answers with
  // the version before.
  for (const cache of ["default", "reload"] as const) {
    const answer = await fetch(address, { cache, priority: "low" });
    if (!answer.ok) continue;
    const content = await readAll(answer, ({ loaded }) => onLoaded(loaded));
    if (hashOf(await crypto.subtle.digest("SHA-256", content)) !== hash) continue;
    const headers = new Headers(answer.headers);
    // It is unpacked now, and with its size, the game can tell how far it is.
    headers.delete("Content-Encoding");
    headers.set("Content-Length", String(content.length));
    return new Response(content, { headers });
  }
  throw new Error(`${address} is not the one of this version.`);
}

const hashOf = (digest: ArrayBuffer) => `sha256-${btoa(String.fromCharCode(...new Uint8Array(digest)))}`;

// ------------------------------------------------------------------ the page and its service worker

const versionOf = () => document.querySelector<HTMLMetaElement>(`meta[name="${VERSION_NAME}"]`)?.content;
/** `undefined`: none, as in some private windows, and without HTTPS. */
const workers = (): ServiceWorkerContainer | undefined => navigator.serviceWorker;

function ask(worker: ServiceWorker, what: "version" | "take over"): Promise<unknown> {
  const { port1, port2 } = new MessageChannel();
  const answer = new Promise((resolve) => (port1.onmessage = ({ data }) => resolve(data)));
  worker.postMessage({ what }, [port2]);
  return Promise.race([answer, sleep(PATIENCE)]);
}

const scopeOf = () => new URL("./", document.baseURI).href;

/**
 * From now on until it is closed, no newer version takes over this page. `false`: one is doing so just now. NOTE: The worker asks for the same lock, see
 * `takeOver` there; without locks, it never takes over before all pages are closed.
 */
function holdVersion(): Promise<boolean> {
  return new Promise((resolve, reject) => {
    if (navigator.locks === undefined) return resolve(true);
    navigator.locks
      .request(cacheNameOf(scopeOf()), { mode: "shared", ifAvailable: true }, (lock) => {
        resolve(lock !== null);
        return lock === null ? undefined : new Promise(() => {});
      })
      .catch(reject);
  });
}

/** Resolves when the new version is in charge; `false`: not within this time. */
const isTakenOver = (ms: number): Promise<boolean> =>
  navigator.locks.request(cacheNameOf(scopeOf()), { mode: "shared", signal: AbortSignal.timeout(ms) }, () => true).catch(() => false);

/**
 * Before anything else is loaded: if a newer version is ready and no other tab plays, changes to it. Then the page is loaded anew, and this never
 * resolves. This is the only place where that happens, so never in a game. Fails if the new version neither comes nor lets us go on.
 */
export async function startNewest(): Promise<void> {
  const version = versionOf();
  if (version === undefined || !workers()?.controller) return;
  /** It was loaded anew for this already. */
  const isRenewed = history.state?.renewed === true;
  let isHeld = true;
  try {
    const waiting = (await workers()!.getRegistration())?.waiting;
    // If it does not answer in time, it comes too late: then we have the lock.
    if (waiting && !isRenewed) await ask(waiting, "take over");
    isHeld = await holdVersion();
    if (isHeld) {
      // NOTE: Not `controller`, which may be behind for a moment. Another one: a version took over while this page was opening.
      const active = (await workers()!.getRegistration())?.active;
      if (isRenewed || !active || (await ask(active, "version")) === version) return;
    }
  } catch (error) {
    return console.warn(error);
  }
  // NOTE: Loading anew also ends what the version before still does for this page, for which the browser waits.
  if (!isHeld && !(await isTakenOver(isRenewed ? TAKES_OVER_LAST : TAKES_OVER)) && isRenewed) throw new Error("The new version does not come.");
  history.replaceState({ ...history.state, renewed: true }, "");
  location.reload();
  return new Promise(() => {});
}

/** On this computer only with `?offline`: the next page at the same address may be another build, or another project. */
const isHere = () => ["localhost", "127.0.0.1", "[::1]"].includes(location.hostname) && !new URLSearchParams(location.search).has("offline");
/** The person asked the browser to save data. */
const savesData = () => (navigator as { connection?: { saveData?: boolean } }).connection?.saveData === true;

/** In the background, and never fails. `screen`: the main one, which is hidden during a game. */
export async function keepOffline(screen: HTMLElement): Promise<void> {
  const container = workers();
  if (versionOf() === undefined || container === undefined || !("caches" in globalThis)) return;
  if (!container.controller && (isHere() || savesData())) return;
  // Not for a new version, as the game is here already.
  const line = container.controller ? undefined : document.createElement("div");
  if (line !== undefined) {
    line.className = "offline-line";
    line.setAttribute("aria-hidden", "true");
    screen.append(line);
  }
  const options = {
    async isFree() {
      while (screen.hidden) await sleep(1000);
    },
    onProgress: (share: number) => line?.style.setProperty("--share", String(share)),
  };
  await sleep(RESTS_FIRST);
  for (let i = 1; i <= TRIES; i++) {
    try {
      await keepNewest(container, options);
      break;
    } catch (error) {
      console.warn(`Not kept for playing without a connection: ${String(error)}`);
      if (error instanceof NoRoom || (error as Error).name === "SecurityError") break;
      // NOTE: Not each browser notices that there is no connection.
      if (navigator.onLine) await sleep(TRY_AGAIN);
      else await new Promise((resolve) => addEventListener("online", resolve, { once: true }));
    }
  }
  line?.remove();
}

async function keepNewest(container: ServiceWorkerContainer, options: Pick<Keeping, "isFree" | "onProgress">): Promise<void> {
  const scope = scopeOf();
  const answer = await fetch(new URL(LIST_FILE, scope), { cache: "no-cache" });
  // It was switched off.
  if (answer.status === 404) return;
  if (!answer.ok) throw new Error(`${LIST_FILE}: ${answer.status}`);
  const list = forLanguage((await answer.json()) as OfflineList, currentLanguage().code);
  const register = () => container.register(new URL(WORKER_FILE, scope), { scope, updateViaCache: "none" });
  const before = await container.getRegistration(scope);
  const isNew = before?.scope !== scope;
  // NOTE: This one gives up at once, as the files are missing. But if the browser allows none, we know it before we download.
  if (isNew) await register();
  const cache = await caches.open(cacheNameOf(scope));
  // Nothing newer is on its way, so what is left is of versions before.
  if (container.controller && list.version === versionOf() && !before?.waiting) await deleteOthers(list, { scope, cache });
  await keepFiles(list, {
    scope,
    cache,
    fetch: (address, more) => fetch(address, more),
    estimate: async () => (await navigator.storage?.estimate?.()) ?? {},
    ...options,
  });
  if (isNew) await register();
  // If the server has an even newer one by now, its files are missing, and it comes at the next visit.
  else await before!.update().catch(() => {});
  if (container.controller) return;
  // The first visit: from now on, this page needs no connection either.
  void container.ready.then(async ({ active }) => {
    if (await holdVersion()) active?.postMessage({ what: "claim", version: versionOf() });
  });
}
