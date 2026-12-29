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

Behind the pencil, in the box *For an adult*. It asks once more, with the picture of this fox, what will be lost, and a sum such as 7 × 8. The button works only when the sum is right, and after a wrong answer there is another one. The large button is *Do not delete*, and the fox says: "Stop! Please fetch a grown-up." Deleted is deleted; only an earlier [backup](BACKUP.md) can bring the child back.

**Nothing of the child stays**, neither its name nor what it had won: not in the second copy ([below](#nothing-which-was-won-gets-lost)), and not in what was damaged and put aside. If that is too damaged to take one child out of it, it is deleted as a whole. Tried on 2026-12-29 in Chrome with `node tools/game/sessions.mjs gone`: opened anew, killed 0.1 s after the deletion, and with only `localStorage` cleared. When killed, `localStorage` still had the child, and what was put aside came back at first; now it is cleaned again when the page opens. How long the browser keeps old bytes in its own files on the disk is up to it.

## What belongs to whom

| Belongs to the child, in `piano-fox` | Why |
|---|---|
| What it won, its stars and their days, where it was in each game | It is its own way |
| `time`: how late or early it plays, and the tolerance of its rhythm (`wider`) | It differs from child to child. A part of it is the device, so on another device it is learnt anew |
| Name and colours of the fox | |

| Belongs to the child, but only for one sitting | |
|---|---|
| The loudness of its claps, in `piano-fox-claps`, for each child and microphone | Each claps with another one. Two children can take turns without clapping anew each time; whoever has not clapped yet is asked by "Hello, hands!" |

| Belongs to the device | Why |
|---|---|
| Tuning and loudness of the piano (`piano-fox-piano`) | It is the same piano for all |
| The digital piano on the cable, and by how much its keys are shifted (`piano-fox-midi`) | [MIDI.md](MIDI.md) |
| How late the device hears itself (`piano-fox-delay`) | Loudspeaker and microphone |
| At the piano, by clapping, or on the keys (`piano-fox-way`), for two hours | It tells what stands in the room, and not who plays |
| When we asked the browser to keep the data (`piano-fox-asked-to-keep`), and whether an adult has put the note about the home screen away (`piano-fox-home-note`) | [KEEPING.md](KEEPING.md) |
| Whether the fox speaks (`piano-fox-voice`) | Who is disturbed by it is in the room. Easy to change if children want it differently |

Songs of its own, the names of the notes and how quickly each note is read will belong to the child, too (DESIGN.md).

## How it is kept

The format is in [LEVEL.md](LEVEL.md#what-is-kept). A session has got four fields more, all of which may be missing: `name`, `coat`, `played`, and `dressed`, when name or colours were changed last.

* **What was stored before** (until 2026-12-29) is a list with one session. It is read as it is: it is the first child, without a name, with the painted fox, and with all it had reached. Nothing has to be converted, so the version is still 1. Only the loudness of the claps, which holds for two hours, is measured once more.
* **A `ProgressStore` belongs to one child** from the moment it was chosen, and not to who played last on the device. So two children in two tabs do not get mixed up. If a child is deleted in one tab, the other tab stores nothing more for it, and asks who is playing.
* **The `id`** has a part drawn by lot, so that children of two devices can be told apart when their files are merged ([BACKUP.md](BACKUP.md)).
* **`updated`** tells when anything was changed, `played` when the child played last. Another name or colour is no playing.

## Nothing which was won gets lost

A child saves nothing itself. Everything is kept at each change: a phrase won, more or less help, an offer answered. A phrase which is broken off in the midst counts nothing, and begins again.

* **Where it goes on:** at the same phrase, tempo and help, in all six sublevels. The keys which were shown to who looked for a note in vain are still shown, also after a pause. Whoever closed the page at the offer of a break has had the break: it is not asked first thing.
* **What the child sees:** the fox stands on the picture where it was, with the ring for how far it is, and says "We are not done here yet."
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
