# Asking the browser to keep the data

All that a child has won is only in the browser ([SESSIONS.md](SESSIONS.md)), and a browser may delete it. So we ask it not to, and explain the home screen on iPhone and iPad ([DESIGN.md](../DESIGN.md#11-sessions-and-the-page-for-the-parents), section 11).

| File | What it does | Browser? |
|---|---|---|
| `src/keep/keeping.ts` | When to ask, and when to show the note | no |
| `src/keep/devices.ts` | Which browser it is | no |
| `src/keep/homepage.ts`, `home.css` | How to put the game on the home screen | yes |
| `addKept` in `src/backup/backuppage.ts` | Tells an adult what the browser has promised | yes |

## The rules of the browsers

Looked up on 2026-12-29.

| Browser | When it deletes | What `navigator.storage.persist()` does |
|---|---|---|
| **Chrome**, and most which are made from it | When the device runs out of room, beginning with what was not used for longest; [rarely](https://developer.mozilla.org/en-US/docs/Web/API/Storage_API/Storage_quotas_and_eviction_criteria) | [Decides by itself, without a word](https://web.dev/articles/persistent-storage): by how much the page is used, whether it is installed or bookmarked, and whether it may show notifications |
| **Firefox** | The same | [Shows a question](https://web.dev/articles/persistent-storage) to the person; [in a private window](https://github.com/mozilla-firefox/firefox/blob/main/dom/quota/StorageManager.cpp), it refuses without one |
| **Safari**, and each browser on iPhone and iPad | The same, and also when nobody has used the page for some time (below) | [Decides by itself](https://webkit.org/blog/14403/updates-to-storage-policy/), "based on heuristics like whether the website is opened as a Home Screen Web App". In its [present code](https://github.com/WebKit/WebKit/blob/main/Source/WebKit/NetworkProcess/storage/NetworkStorageManager.cpp), the answer is yes only for sites which are exempt from this deletion |

**How long does Safari wait?** The sources differ:

* Its [announcement of 2020](https://webkit.org/blog/10218/full-third-party-cookie-blocking-and-more/) says: seven days on which Safari was used, without a tap on the page. [MDN](https://developer.mozilla.org/en-US/docs/Web/API/Storage_API/Storage_quotas_and_eviction_criteria) still says so.
* In its [code](https://github.com/WebKit/WebKit/blob/main/Source/WebKit/NetworkProcess/Classifier/ResourceLoadStatisticsStore.cpp), it is 30 such days in general, and seven only for a page opened by a link with a mark of a known tracker. A [change of 10 December 2026](https://github.com/WebKit/WebKit/commit/e5f335313225d01d505a223272d2cd326833b0ff), marked as an experiment, drops the 30 days, too.
* We do not know which Safari on which device does what. So the game says "perhaps only a week".

**On the home screen** the days are counted apart, each use begins them anew, and Safari's makers ["do not expect"](https://webkit.org/blog/10218/full-third-party-cookie-blocking-and-more/) data to be deleted there.

**The data does not move there by itself.** The game on the home screen has a storage of its own. A comment of 2022 at [WebKit bug 181849](https://bugs.webkit.org/show_bug.cgi?id=181849), which is still open, says that this is by design. So the backup is the first step of the explanation, and restoring it the last.

**The files of the game**, kept for playing without a connection ([OFFLINE.md](OFFLINE.md)), are in the same storage, 50 MB. When a browser deletes, it deletes them together with what the children have won, and what we ask it to keep are both.

## When we ask

* **After a game**, back on the screen of the level, and only if something is won or begun. Never when the page opens, and never in the midst of a game.
* **At most once a day**, and never again after a yes. After a no, Chrome may say yes on another day, and nobody notices the asking.
* **In Firefox never by ourselves**, as its question would come before a child who cannot read it. There, an adult finds a button.
* **Where it is missing**, as without HTTPS, nothing happens.

**An adult sees the answer** at *For an adult*, *The page for parents …*, *Back up & restore …*, below the backup: promised, not promised, or not known. If it is not promised, there is a button to ask; on iPhone and iPad, the way to the home screen instead.

## The home screen of iPhone and iPad

A line below the pictures of the level tells an adult, with a button to the explanation. It comes only on these devices, only in the browser, and only when something is won. The cross puts it away for a week, as a child may have tapped it; *Do not remind me any more* for good. The explanation stays at *Back up & restore*.

* **An iPad** calls itself a Mac, but has a touchscreen, which no Mac has. From the home screen, `navigator.standalone` is true.
* **The steps** follow Apple's guides for the [iPhone](https://support.apple.com/guide/iphone/iphea86e5236/ios) and the [iPad](https://support.apple.com/guide/ipad/ipadc602b75b/ipados). Where *Share* is depends on the version and the settings, so the text names both places. The names of the buttons are those of an English device.
* **The pictures are our own**, and only show the idea. Apple [forbids its symbols, and what can be confused with them,](https://developer.apple.com/design/human-interface-guidelines/sf-symbols) in icons, logos and trademarks, and [people in its forum](https://developer.apple.com/forums/thread/739742) doubt that they may be on a website at all. So we copy neither its symbols nor its screens; the words name the button.
* **Since iOS 26**, each page opens from the home screen [as an app](https://webkit.org/blog/17333/webkit-features-in-safari-26-0/), if one leaves "Open as Web App" on. Before, it did so only with a manifest or with the line `apple-mobile-web-app-capable`. So this line is in `index.html`, and by now there is [a manifest](OFFLINE.md#installing-it), too.

### What is still missing

* **Offline:** the game now runs without a connection, also from the home screen, once it was opened there with one ([OFFLINE.md](OFFLINE.md)). The explanation does not say so yet, as that needs a new text.
* **The reminder of the backup after each world** comes with the second level and the map.

## What was tried

On 2026-12-29: `test/keeping.test.ts`, and on the built page in headless Chrome `node tools/game/keeping.mjs`: with the size and the name of two iPhones and an iPad, upright and lying, with `persist` granting, refusing and missing, and the pictures by eye.

**No Apple device was tried, and neither Safari nor Firefox.** It was always Chrome, only under another name. What we say of the others is from their documents and their code. Not known, above all: whether the steps look as described, whether the backup is found again from the home screen, and whether the microphone works there.
