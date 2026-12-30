# Back up and restore

All children of a device go into one file, and that file is added to the children of another device, or replaces them ([DESIGN.md](../DESIGN.md#11-sessions-and-the-page-for-the-parents), section 11). Nothing is sent: the file is made in the browser, and an adult carries it over.

**Where:** the button in the upper right corner, *For an adult*, *The page for parents …*, a sum such as 7 × 8, and there *Back up & restore …* ([PARENTS.md](PARENTS.md)). The lines which remind of it lead there directly, and then it asks the sum itself. `openBackup(parent, { store, storage, isAdult, onClose })` needs nothing else of the page; `isAdult`: the sum is solved already.

| File | What it does | Browser? |
|---|---|---|
| `src/progress/merge.ts` | Merges the children of two devices | no |
| `src/backup/backupfile.ts` | Writes the file, reads and checks it | no |
| `src/backup/words.ts` | What happens to each child, in words | no |
| `src/backup/backuppage.ts`, `backup.css` | The screens | yes |
| `src/backup/download.ts` | Gives the file to the browser, or to the sheet of iPhone and iPad | yes |
| `ProgressStore.restore` in `src/progress/store.ts` | Stores it, or leaves all as it was | no |

Below the two, the same page tells whether the browser has promised to keep the data ([KEEPING.md](KEEPING.md)).

## The file

`piano-fox-2026-12-29.json`: the day, and no name of a child. In it is JSON:

```ts
{ app: "piano-fox", file: "backup", version: 1, about: "…", saved: 1798560000000, sessions: [ … ] }  // as in LEVEL.md
```

* **All children, always.** DESIGN.md says so, and nobody has to think of whom they have forgotten.
* **In it:** what belongs to a child ([SESSIONS.md](SESSIONS.md#what-belongs-to-whom)): name, colours, stars and their days, where it was in each game, its [own songs](SESSIONS.md#the-own-songs), and of its time how steady it plays (`share`) and the tolerance an adult has set (`wider`).
* **Not in it:** what belongs to the device: the tuning and loudness of the piano, its delay, how one plays, the voice, the loudness of the claps. Also not when the child struck lately (`strikes`), as the delay of this device is a part of that. The other device learns it anew within some phrases. If the file comes back to its own device, what is known there stays.
* **The names of the children are in it**, and the screen says so.
* **Older versions** are read by the same steps as the data in the browser ([WORLDS.md](WORLDS.md#what-is-kept)); so far there is only version 1. A newer one is refused.

## Merging

Children are the same if their `id` is, which is drawn by lot when a child begins. For the same child on both sides:

| What | Which one stays |
|---|---|
| Stars, and won sublevels | Those of both, each with the earlier day |
| Where it is in a game | Where more phrases are won; with as many, the later one. Never a mixture of both |
| A game begun on one side, and won on the other | It is won. What was begun after winning it goes on |
| Name and colours | Those which were chosen later. For this, `dressed` is stored since this version; before, the side which was changed last |
| `paces`, how quickly it has read (*Goose chase*) | Of both, the last two days for each way to play; of the same day, the slower one, which is kinder |
| `phrases`, how well each phrase went | For each phrase the later day; of the same day, the shakier one, so that it comes back rather sooner |
| `morning`, the day of the last morning round | The later one, so there are no two on one day |
| `days`, how long it played | For each day the longer time, of the last 14 days. Not both together, or the same file twice would add it twice; so who played on both devices on one day has a little too little |
| `notes`, how it reads each note | For each note the side which has read it later; of the same day, the one which knows more |
| Its own songs | Those of both, each once; if there are more than 12, all with a heart and the newest of the others. Of a heart, what was changed later counts. Besides `paces`, this is the only thing which can get less |
| `share`, `wider` | Those of the side which was changed last |

So it makes no difference which device is merged into which, nothing which was won gets less, and the same file twice changes nothing.

* **Two children with the same name** both stay, and it says so. Did one child begin on both devices by itself, it has two foxes then: we cannot know it, so the screen asks the adult to look, and to delete one behind its pencil.
* **Two children with the same fox**, such as the first child of each device: who cannot read could not tell them apart. So the one which began later gets free colours. It is shown before.
* **A child which was deleted here but is in the file** comes back, and it says so. We do not note who was deleted, as nothing shall stay of them.
* **A child which was never played**, without name and colours, is made when an adult only opens "Who is playing?". It is left out of the file, and goes away when others come.

**Replacing** stands apart from the other buttons and asks once more, with the pictures of who is deleted, who goes back, and who comes. There one can first save what is here.

## Files which are no good

Before anything changes, one sees what is in the file. A file is refused if it is of another program, of a newer version, cut off, without a child, or larger than 5 MB; there is a sentence for each, and "Nothing was changed."

A file can come from anywhere, so each value is checked: the `id`, days which exist, numbers in their range, times not after now, colours which we have, songs whose notes fit into their bars, at most 100 children, and not more than 20 000 characters for one game. What does not fit is left out, and the screen says that something is missing. Texts are only ever shown as text, never as HTML. If the browser has no room, all stays as it was.

## Phones and tablets

* **Android, Chrome:** the file goes into *Downloads*. The picker shows all files: with `accept`, one which another app has stored as `application/octet-stream` could not be chosen ([reported here](https://github.com/kaboome-org/kaboome/issues/61)).
* **iPhone and iPad:** Safari knows the `download` attribute since iOS 13 ([WebKit bug 167341](https://bugs.webkit.org/show_bug.cgi?id=167341)). There, somebody also reported that a file lost its name if the page was opened from the home screen. So from there, we open the sheet of the system instead ([`navigator.share`](https://developer.mozilla.org/en-US/docs/Web/API/Navigator/share)), with *Save to Files*. If it is refused, we try the download.

## What was tried

On 2026-12-29:

* **Without a browser**, `test/backup.test.ts`: 5000 made-up pairs of devices (1000 in `npm test`): either order gives the same, nothing is less than before, nothing is invented, and a second time changes nothing. 500 devices through the text of a file. A file cut off at each seventh character, and one in which each single value was exchanged for 16 kinds of nonsense: all games still open.
* **On the built page in Chrome**, `node tools/game/backup.mjs`: two browsers with profiles of their own, a tablet and a computer, and really downloaded files. Two children move to a device which was never used, and one goes on at the same phrase. Both play on, and each gets the file of the other. Replacing, six bad files, and one with code in the names. The screens on six sizes, also by eye.

**Not tried:** a real phone or tablet, with its picker and its folder for downloads; Safari, Firefox; the sheet of iPhone and iPad.
