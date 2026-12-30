// Takes the place of the service worker when it is switched off (docs/OFFLINE.md): removes itself and all that was kept, but nothing of what a child has
// won. It does not wait for open pages, as the one before may be broken. They are not loaded anew, and get what they still need from the server.

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => {
  event.waitUntil(Promise.all([caches.delete(`piano-fox ${self.registration.scope}`), self.registration.unregister()]));
});
