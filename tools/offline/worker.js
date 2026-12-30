// The service worker of the built page: answers from what the page has kept on the device (src/keep/offline.ts), so that the game runs without a
// connection. `plugin.ts` writes VERSION and FILES (path: [hash, bytes]) before it. How it works, and how to switch it off: docs/OFFLINE.md.
//
// NOTE: It downloads nothing itself: a browser stops a service worker after some minutes, which is too short for a slow connection.

const SCOPE = self.registration.scope;
// NOTE: All pages of one site share the caches, as the other games on GitHub Pages do. The page makes the same names, see `placeOf`.
const CACHE = `piano-fox ${SCOPE}`;
const keyOf = (hash) => new URL(`kept/${encodeURIComponent(hash)}`, SCOPE).href;

/** As it is called in FILES, or undefined if it is none of ours. */
function fileAt(address) {
  const { origin, pathname } = new URL(address);
  if (!(origin + pathname).startsWith(SCOPE)) return undefined;
  const path = (origin + pathname).slice(SCOPE.length);
  const name = path === "" || path === "index.html" ? "./" : decodeURI(path);
  return Object.hasOwn(FILES, name) ? name : undefined;
}

const pages = async () => (await self.clients.matchAll({ type: "window", includeUncontrolled: true })).filter(({ url }) => url.startsWith(SCOPE));

// Only once all is here. Otherwise the browser forgets this one, and the one before goes on.
self.addEventListener("install", (event) => {
  event.waitUntil(
    (async () => {
      const kept = new Set((await (await caches.open(CACHE)).keys()).map(({ url }) => url));
      // The page keeps only the voice of its language, and a missing one never stops the game.
      if (!Object.entries(FILES).every(([name, [hash]]) => name.startsWith("voice/") || kept.has(keyOf(hash)))) throw new Error("Not all files are here yet.");
    })(),
  );
});

let tellActive;
const isActive = new Promise((resolve) => (tellActive = resolve));
self.addEventListener("activate", () => tellActive());

/**
 * Takes the place of the version before at once, if only one page is open, and that is just starting. Each page which goes on holds the lock until it is
 * closed (`holdVersion` in src/keep/offline.ts), so this begins only before that; and until it is over, no page goes on. However late this comes, no
 * page gets into the hands of another version.
 */
async function takeOver() {
  if ((await pages()).length > 1) return false;
  return navigator.locks?.request(CACHE, { ifAvailable: true }, async (lock) => {
    if (lock === null) return false;
    await self.skipWaiting();
    // NOTE: The browser waits until the version before has nothing to do, which may last for seconds.
    await isActive;
    return true;
  });
}

self.addEventListener("fetch", (event) => {
  // NOTE: With "reload", the page fetches the file of a newer version (`download` in src/keep/offline.ts), which often has the same name.
  if (event.request.method !== "GET" || event.request.cache === "reload") return;
  const name = fileAt(event.request.url);
  if (name !== undefined) event.respondWith(answer(event, FILES[name][0]));
});

async function answer({ request, clientId }, hash) {
  const isPage = request.mode === "navigate";
  // The pages for the developers are not kept, so they may be of another version than our files.
  const client = isPage || !clientId ? undefined : await self.clients.get(clientId);
  if (client !== undefined && !client.url.startsWith("blob:") && fileAt(client.url) === undefined) return fetch(request);
  const kept = await caches.open(CACHE).then((cache) => cache.match(keyOf(hash), { ignoreVary: true })).catch(() => undefined);
  // If the browser has lost it: with its hash, so that it rather fails than comes from another version.
  return kept ?? (isPage ? fetch(request) : fetch(request.url, { integrity: hash }));
}

self.addEventListener("message", (event) => {
  const { what, version } = event.data;
  const [port] = event.ports;
  event.waitUntil(
    (async () => {
      if (what === "version") port.postMessage(VERSION);
      if (what === "take over") port.postMessage((await takeOver()) ?? false);
      // On the first visit. Only a page of this very version, and no other which may be of an older one.
      if (what === "claim" && version === VERSION && (await pages()).length === 1) await self.clients.claim();
    })(),
  );
});
