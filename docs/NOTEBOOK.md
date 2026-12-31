# The detective's notebook

One tap on the notebook beside the five worlds on the map. In it are the clues of the story ([DESIGN.md](../DESIGN.md#the-story-who-stole-the-goose)) and the songs which the child has won, to hear and to play as it likes; and those which it has made itself.

| File | What it does | Browser? |
|---|---|---|
| `src/notebook/notebook.ts` | **Which clues there are, and what is found and won** | no |
| `src/notebook/cluepictures.ts` | What one sees through the magnifying glass | no |
| `src/notebook/notebookpage.ts`, `notebook.css` | The book | yes |
| `src/notebook/playing.ts` | Opens a song, to hear or to play | yes |
| `src/games/freely.ts` | A song played freely | yes |
| `src/games/following.ts` | Where in the song the child is, so that the fox goes along | no |
| `src/progress/ownsongs.ts` | The hearts of the own songs ([SESSIONS.md](SESSIONS.md#the-own-songs)) | no |

## What one sees

* **A page for each world,** with the same signs as on the map, and one with a pencil for the own songs. It opens at the world which the map shows, and leads back to that of the last page.
* **On the one side the two clues** of this world, through a magnifying glass. A tap makes one large. **On the other side its songs,** with the numbers which they have on the map. Upright, the clues are above.
* **The picture of a song** is that of [The unknown song](GAMES.md#case-5-the-unknown-song), if it has one: so a child gets to know them before that game. The others show their first notes. The title is for whoever reads.
* **What is not there yet** is pale, with a broken edge: a question mark for a clue, the number for a song. The number tells where to look for it, and nothing tells what it will be. A tap says "Not yet!"
* **When something new is in it,** the notebook on the map jumps three times.
* **Its own words** are three, only written: "Notebook", "Play freely" and "Give a heart" (`notebook` in `src/texts/en.ts`). The last one is only for a screen reader, which also tells whether the heart is given; so it has no other name for taking it away.

## The clues

Nothing is stored for them: each follows from what was won. So whoever has played before there was a notebook has all at once, and the backup needs nothing new.

| Level | Brought by | One sees | What the games have told by then |
|---|---|---|---|
| 1-05 | Case 1 | A white feather in the grass | – |
| 1-10 | The race | An empty nest: the goose is gone | DESIGN.md: "In the meadow the goose is gone" |
| 2-07 | Case 2 | A footprint, too broad for a fox | – |
| 2-10 | The maze | The badger asleep | He walks in his sleep, so it was not him |
| 3-09 | Case 3 | A strange tune | – |
| 3-10 | The rapids | Feathers from the river to a snowy mountain | The same, at its end |
| 4-06 | Case 4 | Tracks in the snow, past a house | The mother follows them from the start of the sledge ride |
| 4-10 | The sledge ride | The tracks alone up to the top, and something green in the sky | The same, at its end |
| 5-03 | Case 5 | Two masks on a string, and notes | The thieves were only tones |
| 5-10 | The northern lights | The goose below the lights | The same, at its end |

* **That of an adventure comes only when it is won,** as it shows what one sees at its end. Who goes on without having won it has an empty place there.
* **That of a case comes with any game for the ear in its level,** as we do not store which of the two it was; or with the song. So who only claps, and can play only one of the cases, has these five as well, but not those of the adventures.
* A new clue: a line in `CLUES`, a picture in `CLUE_PICTURES`, and a look at this table whether it tells too much.

## Which songs are won

Those of each level which is passed in any way of playing ([WORLDS.md](WORLDS.md#what-is-open)). Clapping asks for the least, the game for the beat, and that counts for all: so no song goes away if somebody plays at the piano tomorrow. At the piano, a song may therefore be here one or two games before its level is done on the map.

## Playing freely

A tap on a song shows two pictures: hear it, or play it. Who only claps has no keys, and hears it at once.

**To hear it** is the third time of [*Listen*](GAMES.md#listen): at the tempo of the song, with the band. These are its rules and its pictures, begun at `{ heard: 2 }`. The own songs have the band, too.

**To play it** (`freely.ts`): the notes of the whole song are there, with their fingers, and the fox waits on the clef. "Freely" means:

* **No beat, no count-in, no tempo.** The child plays whenever and as fast as it likes, and may stop and think.
* **The fox goes along with what fits.** At each tone of the song, a flower opens and the fox jumps there. The lines turn with it.
* **What does not fit is no mistake, and nothing happens.** Whoever invents something in between, tries out a chord, or plays only a part of it is just as right. The corner shows each tone which was heard, as always.
* **It begins where the child begins.** After a note which was left out, two fitting tones are enough to find back; anywhere else in the song, three.
* **After the last note,** the fox and its friends are glad. Then the song is open again. It ends when the child leaves by the pause.
* **Nothing is kept:** nothing is won, no phrase for the morning round, no reading for the parents. Only the time counts as playing, for the yawn of the fox.

**Why not *The run* or the concert:** they stop at a wrong tone and go back, and wait for the beat. That is right for learning a song, but it is the opposite of free. **Why the fox goes along at all:** without it, a child would have to find by itself which line comes next, and on a phone nobody would turn it.

The rules are those of `free`, which judge nothing, with the notes of a song: `{ kind: "free", song }`.

## What was tried

`test/notebook.test.ts`: the clues and songs of a new child, in the midst, with all, and by clapping only; the hearts, also on two and three devices; and the fox goes along with each of the 50 songs from its first to its last note.

On the built page in Chrome, `node tools/game/notebook.mjs`: see its head. With the keys of the computer:

| What | Result |
|---|---|
| A new child, one in the midst of world 2, one with everything, one with 12 own songs; on computer, tablet and phone, upright and on its side; two of them also from right to left | Nothing lies over anything else or leaves the screen. The page of 12 own songs scrolls on a phone upright, and on its side if the bars of the browser are there |
| 1-01, 1-06, 3-10 and 5-09 played freely, with another key, one note left out, a pause, and once more | The fox went along to the end, and nothing won, no phrase and no reading changed |
| 1-01 and an own song heard with the band | To the end, then back to the same page |
| Hearts for 12 songs | 11 are given, for the 12th the others shake; the game shows the same ones |
| Only with Tab, Enter and Escape; by clapping only | Works; who claps hears the song at once |
| All 49 songs won, on a processor made six times as slow, on a busy computer | The notebook opened after 0.7 s, a page after 0.2 to 0.6 s; the titles and notes of a page came within 3.5 s |

On an upright phone a song is heard and played only after the phone is turned, as in all games. In 5-09, the finger number of one high note is cut off at the top, in *Listen* as well: it is so in the drawing of the notes, not in the notebook.

**Not tried:** a child; whether it understands the clues, the heart and "Not yet!"; a microphone and a real piano in the free playing, where a tone which is heard wrongly just does nothing; a real phone, Firefox and Safari.
