# Several children on one device

Each child has a session of its own, and finds it by its fox ([DESIGN.md](../DESIGN.md#11-sessions-and-the-page-for-the-parents), section 11). There are no accounts and no passwords. Everything, also the names, stays in the browser of this device, and nothing is sent.

| File | What it does | Browser? |
|---|---|---|
| `src/progress/store.ts` | The list of the children, who plays, and what each has reached | no |
| `src/who/whopage.ts`, `who.css` | Who is playing? A new fox, other colours, deleting | yes |
| `src/who/foxes.ts`, `signs.ts` | The fox in its colours, small and large; the sign of each scarf | yes |
| `src/who/words.ts` | What is written about a child; the sum for deleting | no |
| `src/game/coat.ts` | The colours, and how they get into the pictures ([FOX.md](FOX.md#the-colours-of-the-fox)) | no |

## What one sees

* **No child yet, or only one:** the level opens at once, and nobody is asked. So a new child is one tap away from its first game, with the painted fox.
* **From two children on**, the page first asks who is playing. Each child is a card with its whole fox, the sign of its scarf, its name if it has one, and when it played last. The cards always stand in the same order, and not the last player first, so that a child who cannot read finds its fox in the same place.
* **The head of the fox in the upper left corner of the level** tells whose level this is. A tap on it leads to the same question, and to the plus sign for a new fox.
* **A new fox** is ready at once: the first combination of colours which nobody has. The large arrow begins; colours and a name are only for whoever likes. No two children can have the same fox, as long as there are not more than 25.
* **The pencil** on a card changes colours and name. A small child may do that, too: nothing gets lost.

### Deleting

Behind the pencil, in the box *For an adult*. It asks once more, with the picture of this fox, what will be lost, and a sum such as 7 × 8. The button works only when the sum is right, and after a wrong answer there is another one. The large button is *Do not delete*, and the fox says: "Ask a grown-up!" Deleted is deleted; only an earlier [backup](BACKUP.md) can bring the child back.

**Nothing of the child stays**, neither its name nor what it had won: not in the second copy ([below](#nothing-which-was-won-gets-lost)), and not in what was damaged and put aside. If that is too damaged to take one child out of it, it is deleted as a whole. Tried on 2026-12-29 in Chrome with `node tools/game/sessions.mjs gone`: opened anew, killed 0.1 s after the deletion, and with only `localStorage` cleared. When killed, `localStorage` still had the child, and what was put aside came back at first; now it is cleaned again when the page opens. How long the browser keeps old bytes in its own files on the disk is up to it.

## What belongs to whom

| Belongs to the child, in `piano-fox` | Why |
|---|---|
| What it won, its stars and their days, where it was in each game | It is its own way |
| `time`: how late or early it plays, and the tolerance of its rhythm (`wider`) | It differs from child to child. A part of it is the device, so on another device it is learnt anew |
| Name and colours of the fox | |
| `songs`: what it has made in *The fox's own song* | [Below](#the-own-songs) |
| In each level, `phrases`: how well each phrase went, and when; and `morning`: the day of its last morning round | [Below](#the-morning-round) |
| `days`: how long it played on its last days, and `notes`: how it reads each note | For its parents ([PARENTS.md](PARENTS.md#what-is-kept-for-it)) |

| Belongs to the child, but only for one sitting | |
|---|---|
| How long it has played, in `piano-fox-sitting` | For [the yawn of the fox](#the-end-of-a-session). After 15 minutes without playing it counts no more, and it is not in the backup |
| The loudness of its claps, in `piano-fox-claps`, for each child and microphone | Each claps with another one. Two children can take turns without clapping anew each time; whoever has not clapped yet is asked by "Hello, hands!" |

| Belongs to the device | Why |
|---|---|
| Tuning and loudness of the piano (`piano-fox-piano`) | It is the same piano for all |
| The digital piano on the cable, and by how much its keys are shifted (`piano-fox-midi`) | [MIDI.md](MIDI.md) |
| How late the device hears itself (`piano-fox-delay`) | Loudspeaker and microphone |
| At the piano, by clapping, or on the keys (`piano-fox-way`), for two hours | It tells what stands in the room, and not who plays |
| When we asked the browser to keep the data (`piano-fox-asked-to-keep`), and whether an adult has put the note about the home screen away (`piano-fox-home-note`) | [KEEPING.md](KEEPING.md) |
| The language (`piano-fox-language`) | It is asked before we know who plays, and it is mostly that of the family ([LANGUAGES.md](LANGUAGES.md#the-choice)) |
| Whether the band plays along (`piano-fox-band`) | It also depends on the room, and on the piano beside it |
| Whether the fox speaks (`piano-fox-voice`) | Who is disturbed by it is in the room. Easy to change if children want it differently |

The names of the notes will belong to the child, too (DESIGN.md).

## How it is kept

The format is in [LEVEL.md](LEVEL.md#what-is-kept). A session has got four fields more, all of which may be missing: `name`, `coat`, `played`, and `dressed`, when name or colours were changed last.

* **What was stored before** (until 2026-12-29) is a list with one session. It is read as it is: it is the first child, without a name, with the painted fox, and with all it had reached. Nothing has to be converted, so the version is still 1. Only the loudness of the claps, which holds for two hours, is measured once more.
* **A `ProgressStore` belongs to one child** from the moment it was chosen, and not to who played last on the device. So two children in two tabs do not get mixed up. If a child is deleted in one tab, the other tab stores nothing more for it, and asks who is playing.
* **The `id`** has a part drawn by lot, so that children of two devices can be told apart when their files are merged ([BACKUP.md](BACKUP.md)).
* **`updated`** tells when anything was changed, `played` when the child played last. Another name or colour is no playing.

## The own songs

What a child makes in [*The fox's own song*](GAMES.md#the-foxs-own-song) is kept in `songs` of its session, from the oldest to the newest (`src/progress/ownsongs.ts`):

```ts
{ made: 1798560000000,               // when, in milliseconds
  level: "1-08",                     // where
  sharps: 0,                         // the key signature; flats are negative
  beatsPerBar: 4,                    // or 3
  tempo: 80,                         // beats a minute
  question: [{ key: 60, start: 0, length: 1 }, …],   // the two bars of the fox
  answer:   [{ key: 67, start: 0, length: 2 }, …],   // and those of the child
  heart: { on: true, changed: 1798560000000 } }      // may be missing: whether it has a heart, and since when or until when
```

`key` is a MIDI number. `start` and `length` are in quarter notes from the start of the two bars, never shorter than an eighth.

* **Two screens show them,** the game and [the notebook](NOTEBOOK.md), always the same ones in the same order, as both take them from here. For another one: `store.session.songs` has them; `songOf` (`src/music/ownsong.ts`) makes a `Song` of one, which is drawn and played as any other; `pictureOf` (`src/games/songpicture.ts`) gives the small picture by which the child knows it.
* **At most 12** (`MOST_SONGS`), as they all have to fit on the screen of a phone. With one more, the oldest without a heart goes. The child cannot delete one.
* **A heart protects a song.** The child gives it in the notebook by a tap, and takes it away by another; the game shows it, too. A song with a heart never makes room. At most 11 can have one (`MOST_HEARTS`), so the newest song always has a place; if a child wants to give one more, nothing is given, and the other hearts shake.
* **Two devices** (`mergeSongs`): of a heart, what was changed later counts. All with a heart stay, even if they are more than 12 together, and at least one without. Then each new song takes the place of that one, until the child takes some hearts away. The one thing which depends on the order of merging: a song whose heart was taken away on one device, and which has made room there, comes back from another device where it still has it.
* **It is kept as soon as it is played,** before it is heard back. The same music in the same level is kept once, with its later time.
* **The field may be missing,** so the version stays 1.

## The morning round

A session starts with two or three short phrases from earlier levels ([DESIGN.md](../DESIGN.md#5-stars-and-progress), section 5).

| File | What it does | Browser? |
|---|---|---|
| `src/progress/phrases.ts` | How well each phrase went, and when | no |
| `src/progress/morning.ts` | Whether there is a round, which phrases come, and what stays of it. The day is passed in | no |
| `src/game/morningrules.ts` | The rules of the round, around those of any song | no |
| `src/map/morninground.ts` | The card on the map, and the round as a game | yes |

**What the child sees.** On the map, a card with two pictures: the rising sun with notes and the running fox, large and glowing with the sign ▶; and beside it the number of the level where it goes on. The fox says "Good morning!", or from noon on, by the clock of the device, "Tap the picture!" (`isMorning`). What to do, the picture tells in either case: it is the large one, glows, and has the ▶. One tap on the number, on the cross, or Escape, and the round is left out for today.

**When.** All of these have to be true:

* The child has not had a round today, and did not leave one out. Whoever closed the page in the midst of it has had it.
* It has just sat down: nothing was played for 15 minutes. A page which stays open for days offers it, too, when the child comes back to it.
* It plays at the piano or on the keys. Who only claps has played no phrases.
* At least two phrases are due. So a new child never sees it, nor does who has won the first level only yesterday.
* It is known who plays: with several children, that is asked first.

**Which phrases.** Only of levels where *The run* is won, and not of the level which comes next anyway. After each time, a phrase rests for some days, by how steady it is:

| `steady` | 0 | 1 | 2 | 3 | 4 | 5 |
|---|---|---|---|---|---|---|
| Days of rest | 1 | 2 | 4 | 8 | 16 | 32 |

* Right at once on another day: one step up. One mistake: it stays where it is, but at least at 1. Two mistakes, or let go: back to 0. On the same day it can only get shakier, as whoever has just practised it knows it anyway.
* The phrase comes first which has waited longest, measured in its own rest: 4 days are much for a shaky one, and little for a steady one. Rather from different songs; with the same tones, as three phrases of *Hot Cross Buns*, only once. They are played in the order of the levels.
* What was won before this was written down counts as won on that day, with `steady` 1.

The table and its numbers are our choice, and were not tried with children.

**How it is played.** As [The run](GAMES.md), at its slow tempo, with its notes, fingers and judging. The first try is as any other. After a mistake the child looks for the note, and tries once more. If it would need help then, the phrase is let go without a word: the fox runs on to the next one, and the phrase comes back another day. So nobody is held up at the start, and a round of three phrases of world 1 took 39 s with a program which plays them, one of them wrong. At the end, the fox cheers. There are no stars, and none can be lost: only `phrases`, `morning` and `time` are written.

**How it is kept.**

```ts
levels: { "1-02": { …, phrases: [{ phrase: 0, day: "2026-12-30", mistakes: 1, steady: 1 }] } }
morning: "2026-12-30"
```

`phrase` counts as the song is written, from 0; each hand first and both together are the same phrase, and the shakiest counts. It is written by *The run*, *The concert* and each other game which plays the phrases of the song on keys, as soon as a phrase is over. Both fields may be missing, so the version stays 1. One entry is about 60 characters; with all 49 levels, that is about 17 kB for a child.

## The end of a session

After ten minutes of playing, three or four sublevels, the fox yawns and suggests a break (`src/progress/sitting.ts`, `src/map/breaks.ts`).

* **When:** only after a game was closed and the child has seen what it won, about three seconds later. Never in a game, and not when the page is opened. If the child is quicker and opens the next game, it is asked after that one.
* **What the child sees:** the large fox, which yawns again and again, "Time for a break!", and two pictures: a moon, and ▶. One tap on ▶ or the cross, and all is as before. After the moon, the fox stays with a moon beside it and one large ▶, until somebody comes back or puts the device away. With less motion, the fox does not move, with its mouth open.
* **Not again soon:** whatever the child chose, the ten minutes begin anew.
* **What counts as playing:** the time in which a game goes on, also while the fox plays and the child listens. Not the pause, a hidden page, the map, or "Hello, piano!"; and not when for 30 s there was no tone, no clap and nothing to hear, as then nobody is there.
* **A break** is 15 minutes without a game. Then the count begins at zero, also if the page stayed open. Closing the page alone is none.
* **Two children in turn** have each their own time.

The ten minutes are `LONG_ENOUGH`. There is no switch for an adult.

**Tried** on 2026-12-30, the round and the yawn: `test/morning.test.ts`, also a whole year of rounds with a moved clock; and on the built page in Chrome, `node tools/game/morning.mjs`, on the keys of the computer: when the round is offered and when not, leaving it out, playing it with a wrong phrase, the next days, the yawn, going on and the break; both cards on six sizes of screens, also by eye. **Not tried:** children, a real piano in the round, a real phone, Firefox and Safari.

## Nothing which was won gets lost

A child saves nothing itself. Everything is kept at each change: a phrase won, more or less help, an offer answered. A phrase which is broken off in the midst counts nothing, and begins again.

* **Where it goes on:** at the same phrase, tempo and help, in all six sublevels. The keys which were shown to who looked for a note in vain are still shown, also after a pause. Whoever closed the page at the offer of a break has had the break: it is not asked first thing.
* **What the child sees:** the fox stands on the picture where it was, with the ring for how far it is, and says "Tap the picture!"
* **There are two copies**, in `localStorage` and in the IndexedDB of the browser (`src/progress/mirror.ts`). Chrome alone wrote the first one too late: when we killed it 3 s after a change, the change was lost, and of 12 changes in a minute it had only the first. With the second copy, all was there when it was killed 0.2 s after a phrase was won. When the page opens, it takes the later copy; the time is in `piano-fox-kept-at`.
* **An old page beside a newer one**, in another tab, or brought back by the button of the browser: in each game, whoever is further is right. The old page may play on, but does not take back what was won in the newer one.
* **Damaged data** is put aside, also if only a part is damaged, and the game goes on with the rest. If there is no room to put it aside, it stays where it is, and nothing is written over it. A line below the pictures tells an adult.
* **Nothing can be stored:** the game goes on until the page is closed, and that line says so. If only `localStorage` is full, the other copy is enough. In a private window which stores as usual, but forgets all when it is closed, we cannot know it, and say nothing.

**Only the progress has a second copy.** After the browser was killed, "Hello, piano!", "Hello, hands!" or the choice of the keys may have to come again.

**Tried** on 2026-12-29: `test/saving.test.ts`; the robot, which now compares at each change where the child is with where it would go on; and on the built page in Chrome, `node tools/game/level.mjs killed saving`: killed in each of the six sublevels, the button of the browser, a full and a forbidden storage. Reading, changing and storing the progress took 4 ms with one child, in a Chrome slowed down six times (load 12). With 118 kB, more than nine children will have for a long time, it took 68 ms, at most 113. The hearing is not on this thread. It is short today, but look again when there are many levels.

**Not tried:** a phone, Firefox and Safari, a real empty battery (we ended only Chrome, not the computer), and killing it while the band plays, which only the robot does.

**The browser itself may delete all**, both copies at once: when it runs out of room, and Safari also when nobody has played for some time. What we do about it: [KEEPING.md](KEEPING.md).

## What was tried

On 2026-12-29:

* **Without a browser**, `test/sessions.test.ts`: what the version before had stored; two children in turn, in one page, after opening it anew, and in two tabs; deleting. In `test/robot.test.ts`, two of the robots play the whole level while another child plays between their games, and end just as they do alone.
* **On the built page in Chrome**, `node tools/game/sessions.mjs`: all this by taps, on a computer and on a phone lying and upright: old data, a second child with other colours and a name, its fox on the level, in *Listen* and in "Hello, hands!", other claps, opened anew, a wrong and a right sum. And on six sizes of screens, with two, four and nine children, whether anything is covered, outside or too small for a finger.
* **With one child**, `npm run robot` still plays the whole level twice, without a right strike called wrong, and with recorded claps, `level.mjs claps` keeps their loudness for this child.
* **By eye:** the pictures of all this, the first screen as it looks without the red or the green cones and without any colours, and all poses of the fox in each fur ([FOX.md](FOX.md#the-colours-of-the-fox)).

**Not tried:** children; whether they find their fox, and understand the plus sign and the pencil. The keyboard of a real phone, which covers half of the screen while a name is typed. The Galaxy A15, Firefox and Safari. More than nine children by eye.
