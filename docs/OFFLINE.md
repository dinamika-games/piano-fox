# Without a connection

After one complete visit, the whole game runs without a connection, also a level which was never opened. It can be installed as an app. Nothing about the player leaves the device, and no other site is asked for anything.

| File | What it does | Browser? |
|---|---|---|
| `src/keep/offline.ts`, `offline.css` | Downloads all files in the background, and changes to a new version when the page opens | yes |
| `src/keep/offlinelist.ts` | The names in the storage and in the list | no |
| `tools/offline/worker.js` | The service worker: answers from what was kept | yes |
| `tools/offline/switchedoff.js` | Takes its place when it is [switched off](#how-to-switch-it-off) | yes |
| `tools/offline/plugin.ts` | Makes `sw.js` and `offline.json` in the build | no |
| `public/manifest.webmanifest` | Name, colours and icons of the app | |

We wrote it by hand, without a package: the service worker has about 70 lines.

## How it works

* **The build lists all files of the game** with their hashes, in `offline.json` for the page and in `sw.js` for the service worker. It follows the names in the files, beginning with `index.html`. So the pages for the developers are left out, and need a connection. All of `public/` is in the list but the notices.
* **Of the voices, only that of the chosen language is kept** (`forLanguage`); the texts of all languages are. The service worker does not wait for a voice. Who chooses another language without a connection only reads its words, and hears them after the next visit with one.
* **The page downloads them, not the service worker.** A browser stops a service worker which works for some minutes, and then a slow connection would never get to the end. It begins three seconds after the map is there, takes one file after the other, the small ones first, and waits while a game is open, before it takes the next.
* **Each file is stored under its hash**, and only if the hash is right. So whatever breaks the download off, the next visit goes on from there; and an update loads only what has changed.
* **The service worker is installed only when all is there.** Until then, the game runs from the server as before.
* **On the first visit**, it then serves the open page as well, if this is of the same version and the only one. So the connection may be lost right after that.

## Updates

No page ever gets files of two versions, and nothing changes during a game.

1. When the page opens, it looks for a new `offline.json`, and loads what has changed in the background. The old version goes on.
2. The new service worker is installed, and waits. As long as a tab with the old version is open, the old files stay.
3. It takes over when all tabs were closed, or when the page is opened or loaded anew as the only one. In the latter case, `startNewest` asks for it before anything else is loaded, and then loads the page once more. That is the only place where the game loads itself anew for this.
4. The page of the new version then deletes the files which it does not need.

**A lock decides who is first.** Each page takes it before it goes on, and keeps it until it is closed; the new service worker takes it to take over, and keeps it until it is in charge. So, however slow the device is:

* If the worker answers too late, after a second, the page has the lock and goes on with the old version. The worker then finds it taken, and waits for another time.
* If the worker has the lock, no page goes on, also none which was opened in the midst of it, until the new version is there.

This was needed: the browser lets the new one begin only when the old one has nothing left to do. On a busy computer, this lasted for more than five seconds, and as long as we only waited for a fixed time, a page of the old version then got the files of the new one. After two seconds, we load the page anew, which also ends what the old one still does. If the new version is still not there ten seconds later, there is the button to try again.

NOTE: Without the [Web Locks](https://developer.mozilla.org/en-US/docs/Web/API/Web_Locks_API) (before Safari 15.4), the new version waits until all tabs are closed.

**If a file of the old version is gone from the server**, nobody misses it, as all of them are on the device. Only a page which is open since before all was kept may miss one, as until now: then a level or game does not open until the page is loaded anew.

**If the browser itself has lost a file** (they delete all or nothing, so this should not happen), the service worker takes it from the server only if it has the same hash. The next visit loads it again.

**A page of the game knows its version** from a `<meta>`; with it, it finds out if another tab has changed the version while it was opening.

## If something fails

| What | What happens |
|---|---|
| The connection breaks | We try again when the browser is connected again, or after a minute, five times in all. Then at the next visit |
| Too little room | What was just loaded is deleted, so that room is left for what the children win. The next visit tries again |
| No service worker, no storage, a private window which forbids it, no HTTPS | The game runs as without it, and nothing is downloaded for it |
| The person has asked the browser to save data (`navigator.connection.saveData`, in Chrome) | The same |
| The files on the server are just being replaced | The hash is wrong, so we try again as with a broken connection |

NOTE: Chrome 159 told 10 GB of room even where only 20 MB were allowed. So we cannot trust the answer, and have to be ready for a "no" at each file.

## How to switch it off

If the service worker turns out to be broken, in `vite.config.ts` write

```ts
const OFFLINE = false;
```

and publish. Then `sw.js` is another one, which deletes all kept files and itself. Nothing which a child has won is touched. To try it: `PIANO_FOX_OFFLINE=off npm run build`.

* **Never just remove `sw.js`, or the plugin.** Whoever has the old one would keep it, as browsers do not take a missing file for an order to remove it. It has to stay at the same address, for as long as somebody may come back who has it.
* **It takes one more opening.** The browser asks for `sw.js` each time the page is opened, whatever the old one does. That time, one still sees the broken page; the next time, the game is there from the server.
* It does not wait for open tabs, and does not load them anew. If such a tab then needs a file of the old version, it has to be loaded anew.
* To switch it on again, write back the old line.

## On this computer

`npm run dev` never has a service worker, and takes away one which was there from a built page at the same address.

`npm run preview` has it only with `?offline` in the address, once. Otherwise you would see an old build after each change, or Piano Fox in place of another project at the same port. The tools in `tools/game/` do not get it either. With `npm run phone`, Chrome refuses it because of our own certificate. Over a USB cable, the port forwarding of `chrome://inspect` should give the phone `http://localhost:4173/?offline`; not tried yet.

## Installing it

* **Computer and Android:** the browser offers it in its menu. The manifest takes `icon-192`, `icon-512` and `maskable-512` of `public/icons/`, which `tools/fox/icons.py` made from the painting `dev/fox.png` ([FOX.md](FOX.md#icons)). The colours are those of the page while it loads.
* **iPhone and iPad:** `touch-180.png`, the manifest and the line `apple-mobile-web-app-capable`. The game on the home screen has a storage of its own ([KEEPING.md](KEEPING.md)), so it has to be opened there once with a connection, until the line at the lower edge is gone.
* All addresses are relative, so it works in a folder of GitHub Pages. NOTE: All pages of `….github.io` share one storage; ours is named by its folder, and we touch no other.

## What one sees

On the first visit, a thin orange line at the lower edge of the map and of the level grows until all is there, and vanishes. It has no words, and is not there during a game. An update shows nothing. How much of the network is loaded is still told where a game waits for it.

## How much it is

On 2026-12-30, with the voice of one language: 246 files, **50 MB on the device**: the network 27.9 MB, ONNX Runtime 14.8 MB, all else 7.1 MB, of which the landscapes of the five worlds have 0.7 MB. Over the wire about 35 MB, with gzip. The browser may keep some of it a second time in its own cache. A further language adds only its texts: its voice, about 0.2 MB, is loaded where it is chosen.

NOTE: Who plays only with a digital piano or on the screen needs neither the network nor its program, but gets them all the same: whether somebody will want the microphone without a connection, we cannot know.

## What was tried

On 2026-12-30: `test/offline.test.ts`, and on built pages in Chrome 159 without a window `node tools/game/offline.mjs`, with a server of its own which sends what GitHub Pages does, in a sub-folder:

* **The first visit at 6 MB/s:** the map was there after 1.2 MB, in 2 to 5 s, and a game with the microphone could be begun while the rest was missing. Though both the game and the download want the network, it was sent once.
* **The server stopped:** on the same page, after loading it anew, four levels never opened before, a game with the microphone, and each of the 206 files; and a key of a recorded piano was heard rightly.
* **From A to B**, with A gone from the server: with one tab, with two, and in a game.
* **From A to B with a slow service worker**, 8 seconds late at each step, stuck for good, and with a second tab opened in the midst.
* **Switched off**, from a good and from a broken one, and on again.
* **The connection broken** in the midst of the network; too little room, told and not told by the browser; no service worker; refused; a private window of Chrome, where it all works until it is closed.
* **Chrome says that it can be installed.** Nobody has installed it.

**Not tried:** any phone or tablet, Safari, Firefox, and GitHub Pages itself. The computer was busy (load 20 to 40), so a game counts as begun, too, if it said that the device is too busy.
