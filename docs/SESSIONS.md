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

Behind the pencil, in the box *For an adult*. It asks once more, with the picture of this fox, what will be lost, and a sum such as 7 × 8. The button works only when the sum is right, and after a wrong answer there is another one. The large button is *Do not delete*, and the fox says: "Stop! Please fetch a grown-up." Deleted is deleted; there is no copy until the backup is built.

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
| How late the device hears itself (`piano-fox-delay`) | Loudspeaker and microphone |
| At the piano, by clapping, or on the keys (`piano-fox-way`), for two hours | It tells what stands in the room, and not who plays |
| Whether the fox speaks (`piano-fox-voice`) | Who is disturbed by it is in the room. Easy to change if children want it differently |

Songs of its own, the names of the notes and how quickly each note is read will belong to the child, too (DESIGN.md).

## How it is kept

The format is in [LEVEL.md](LEVEL.md#what-is-kept). A session has got three fields more, all of which may be missing: `name`, `coat` and `played`.

* **What was stored before** (until 2026-12-29) is a list with one session. It is read as it is: it is the first child, without a name, with the painted fox, and with all it had reached. Nothing has to be converted, so the version is still 1. Only the loudness of the claps, which holds for two hours, is measured once more.
* **A `ProgressStore` belongs to one child** from the moment it was chosen, and not to who played last on the device. So two children in two tabs do not get mixed up. If a child is deleted in one tab, the other tab stores nothing more for it, and asks who is playing.
* **The `id`** has a part drawn by lot, so that children of two devices can be told apart when their files are merged.
* **`updated`** tells when anything was changed, `played` when the child played last. Another name or colour is no playing.

## What was tried

On 2026-12-29:

* **Without a browser**, `test/sessions.test.ts`: what the version before had stored; two children in turn, in one page, after opening it anew, and in two tabs; deleting. In `test/robot.test.ts`, two of the robots play the whole level while another child plays between their games, and end just as they do alone.
* **On the built page in Chrome**, `node tools/game/sessions.mjs`: all this by taps, on a computer and on a phone lying and upright: old data, a second child with other colours and a name, its fox on the level, in *Listen* and in "Hello, hands!", other claps, opened anew, a wrong and a right sum. And on six sizes of screens, with two, four and nine children, whether anything is covered, outside or too small for a finger.
* **With one child**, `npm run robot` still plays the whole level twice, without a right strike called wrong, and with recorded claps, `level.mjs claps` keeps their loudness for this child.
* **By eye:** the pictures of all this, the first screen as it looks without the red or the green cones and without any colours, and all poses of the fox in each fur ([FOX.md](FOX.md#the-colours-of-the-fox)).

**Not tried:** children; whether they find their fox, and understand the plus sign and the pencil. The keyboard of a real phone, which covers half of the screen while a name is typed. The Galaxy A15, Firefox and Safari. More than nine children by eye.
