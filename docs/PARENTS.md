# The page for the parents

What an adult sees of a child, and what an adult can set ([DESIGN.md](../DESIGN.md#11-sessions-and-the-page-for-the-parents), section 11). Everything is read from what is stored in this browser. Nothing is sent.

**Where:** the button in the upper right corner, *For an adult*, *The page for parents …*, and then a sum such as 7 × 8.

| File | What it does | Browser? |
|---|---|---|
| `src/parents/parentspage.ts`, `parents.css` | The page | yes |
| `src/parents/overview.ts` | What the stored data tell | no |
| `src/parents/skip.ts` | Leaves out a part of a game, or a level | no |
| `src/parents/score.ts` | Phrases line by line, as on paper | yes |
| `src/parents/paper.ts`, `paper.css` | A song for the printer | yes |
| `src/credits.ts` | Whose work is in the game: a small list at the end of the page, closed at first and in English, with links to the licenses and to the notices in `public/` | no |
| `src/progress/notes.ts` | How the child reads each note: listens to the reading games | no |
| `src/progress/days.ts` | How long it played on each day | no |
| `src/backup/gate.ts` | The sum, for this page and for the backup | yes |

`openParents(parent, { … })` needs nothing of the map or the level; `src/map/mainscreen.ts` opens it.

## What it tells

With several children, their foxes stand at the top, and one tap shows another child. That does not change who plays. The page never puts two children side by side, and it shows no marks. **Where too little is known, the box is not there.** A new child has only one sentence.

| Box | From | Rule |
|---|---|---|
| Played lately | `played`, `days` | The last seven days with today: on how many days, and about how many minutes; from ten on, in steps of five |
| Levels won | `levels` | Those which open the next one. A tap shows their songs |
| Read quickly | `notes` | At least 5 of the last 8 times are known, 8 of 10 were right at once, and half of them took 2 seconds or less |
| Mixed up | `notes` | Of the last 8 times for each of two notes, the one was struck for the other at least twice, whichever way round. At most three pairs |
| Still hard | `phrases` | `steady` is 0: two or more mistakes the last time, or let go. At most four, the latest first, with their notes |

There is no chart: a few plain sentences say all of it.

**All these numbers are our choice**, above all the 2 seconds. They were not tried with children. They stand at the top of `overview.ts`.

### What is kept for it

Two new fields of a child ([LEVEL.md](LEVEL.md#what-is-kept)). Both may be missing, so older data stays readable, and the version is still 1. What was played before 30 December 2026 is not in them.

```ts
days:  [{ day: "2026-12-30", seconds: 640 }]                       // the last 14 days on which it played
notes: [{ key: 64, day: "2026-12-30", first: [64, 65, 64], seconds: [1.2, 0.9] }]   // for each note, the last 8 times
```

* **`seconds` of a day** is the same time as that for the yawn of the fox ([SESSIONS.md](SESSIONS.md#the-end-of-a-session)): only while a game goes on and somebody is there.
* **`first`** is the key which was struck first for the note, the same one if it was right at once. As only 8 are kept, what was learnt soon hides what was wrong.
* **`seconds` of a note** go from the right key before it to its own, as in [the pace](REPETITION.md#the-pace), and only if it was right at once.
* **Only where notes are read** without a beat: *Stepping stones*, *Climbing tree* and *Goose chase*. In songs in time, a wrong key may have many other reasons, and in *Snowed tracks* the notes are gone.
* **What does not count:** a note like the one before it; one whose key was shown; one at which we were not sure; chords. A pair with an octave between is kept, but not told, as the microphone may have been wrong.
* **Different ways to play are not told apart.** On the screen one looks for the keys longer, so there fewer notes seem quick.
* **Size:** about 100 characters for each note, thus 3 kB for a child who reads 30 notes.

## What one can set

* **Leave out a part** of the game in which the child is: the same `skip` as in the rules, done on what is stored (`skipPart`). It works in each game but *Listen* and *The fox's own song*. The child goes on with the next part. After the last one, the game counts as played, and the next game is open, but there is no star. A phrase which was left out is among the hard ones, and comes back in the morning round.
* **Leave out a level** (`levelToSkip`): it sets `opened` to the level after the next one, as *Open levels …* does. Nothing counts as won, and the level stays open. It can be undone until the page is closed.
* **How exact the rhythm is:** *As usual*, *More patient* and *Very patient* are 1, 1.5 and 2 for `Timekeeper.setWider` ([TIMING.md](TIMING.md)). It holds from the next game on, in each game in time, and never beyond 0.45 beats, as the next beat begins at a half. *Hurdles* in the first level and the games in the fog are as patient as 1.5 by themselves, so there only *Very patient* changes something.
* None of this counts as playing (`isByAdult` of `ProgressStore`).

The buttons to *Hello, piano!*, *Hello, hands!*, *Open levels …*, the language (once there is a second one) and the [backup](BACKUP.md) lead to what was there before. The backup asks no second sum. The levels and the claps belong to a child: if another one is shown than the one who plays, it plays from then on.

**Without the sum** one still gets to *Open levels …*, *Listen to the piano again* and *Listen to the claps again*, on the card *For an adult*, as before.

## Songs on paper

Any song, with or without the fingers, by the print of the browser itself. `paper.ts` puts the song onto the page, where nobody sees it, and the styles for `print` leave out all else.

* Black notes on white, 180 mm wide, which fits on A4 and on Letter. The staff is 8.5 mm high.
* Each phrase begins on a new line. No line is torn apart between two pages.
* The composer and the source are those of the song file, so they are not translated.
* The song stays on the page until the next one, or until the page is closed: some browsers go on at once after `print()`, and look at it only later.

## What was tried

On 2026-12-30:

* **Without a browser**, `test/parents.test.ts`: merging in any order, the backup, older data; each rule above; leaving out part by part to the end in each game, in its first and its last level, each time stored and opened anew; leaving out all levels one after the other; and strikes which are too early as usual, but in time with more patience, in *The run*, *Mother and cub*, *The concert* and *Hurdles*.
* **On the built page in Chrome**, `node tools/game/parents.mjs`: a new child, one of some weeks, and two on one device; all buttons and the way back; by the keyboard alone; a game played on the keys with wrong ones, of which the page then tells; three songs as PDF; six devices, also from right to left, with pictures.

**Not tried:** parents and children; a real screen reader; a real printer, and printing on a phone, in Safari and in Firefox; real translations.
