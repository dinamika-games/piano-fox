# The map: five worlds, fifty levels

What a child sees first, after the language and who plays: one world with its ten levels along a path. The fox stands on the next one. A tap opens the level ([LEVEL.md](LEVEL.md)), and the button with the map leads back.

| File | What it does | Browser? |
|---|---|---|
| `src/map/open.ts` | Leads from the map into a level or [the notebook](NOTEBOOK.md), and back | yes |
| `src/map/mainscreen.ts` | What both have: the landscape, the buttons in the corners, the words, the fox, who plays and how, *For an adult* | yes |
| `src/map/mappage.ts`, `map.css` | The map | yes |
| `src/map/morninground.ts` | The morning round ([SESSIONS.md](SESSIONS.md#the-morning-round)) | yes |
| `src/map/breaks.ts` | The fox yawns, here and in a level ([SESSIONS.md](SESSIONS.md#the-end-of-a-session)) | yes |
| `src/map/mapplan.ts` | Where the levels stand | no |
| `src/map/worlds.ts` | **How each world looks** | no |
| `src/progress/levels.ts` | **Which level is open, and which comes next** | no |
| `src/progress/plan.ts` | **Which game comes in which level** | no |
| `src/progress/versions.ts` | How older data is read | no |
| `src/level/titles.ts` | The title of a song in the language of the page | no |

## What one sees

* **One world at a time.** For whoever has just begun, that is one bright picture with the fox on it, and nine pale ones. The five worlds are small signs above; the closed ones are pale, with a broken edge.
* **A level** is its number, and in the last one the guest of the big adventure. Below it are its stars. An orange ring tells how many of its sublevels are won; a paw print, that it is done without a star, as by clapping.
* **The next step** has the glowing edge, the sign ▶ and the fox, as in a level. If it is in another world, the sign of that world glows. If nothing is left to do in a level, its button to the map glows.
* **Who comes back** sees the fox where it was. If the level was just passed, it cheers, and jumps on.
* **Once a day**, a card may lie over the map when the child comes: the morning round. One tap leaves it out.
* **What is closed** costs nothing: the fox wobbles, and says "Not yet!".
* **For whoever reads:** the name of the world, and the song which comes next.
* **The notebook** of the detective beside the worlds: the clues, and the songs to play freely ([NOTEBOOK.md](NOTEBOOK.md)). It is no circle, as it is no world.
* The buttons for who plays and for the language are only on the map; the one for how we play is on both.
* `?level=2-03` in the address opens a level at once, also a closed one: for looking, and for the tools.

## What is open

DESIGN.md, [section 5](../DESIGN.md#5-stars-and-progress), says: ★ opens the next level. All else here is our choice:

* **Without a star, too:** only the piano earns stars, but the user decided that who plays on the screen or claps goes on as well. So a level is *passed* with ★, or when its last sublevel before the concert is won which can be played now: *The run* on the keys, the beat game for claps.
* **The concert need not be won** to go on, but the map first leads to it, until it was begun once.
* **The next world** opens with level 10 of the one before, by the same rule.
* **What was begun or won stays open** for ever, however one plays now. Who came by clapping to level 5 finds at the piano levels 1 to 5 open, and the map leads to the first one with a star to win.
* **A song which is missing** (none now) would not be on the map, and the level after it would follow the one before it.
* **When all is passed**, the map leads to the first level which brings a star today; then nowhere, and the child plays what it likes.
* **An adult** can open more: the button in the corner, *For an adult*, *Open levels …*, then tap a level of any world. All up to it are open, and the map leads there. The first level takes it back; nothing won is lost. It asks for no sum, also since there is [the page for the parents](PARENTS.md), which has a sum and leads here, too.

`test/map.test.ts` goes through all levels at the piano, on the keys and by clapping, and there is always a next one.

## Which game comes when

In the first level are the first games of all sublevels. Later, each level brings at most one new game.

| Level | New game | Sublevel | Name in `PLAN` |
|---|---|---|---|
| 1-02 | Woodpecker | beat | `woodpecker` |
| 1-05 | Fox detective 1, the false tone | ear | `falsetone` |
| 1-07 | Sleeping bear | beat | `bear` |
| 1-08 | The fox's own song | beside the way | `ownsong` |
| 1-10 | The race | concert | `race` |
| 2-03 | Climbing tree | eye | `climbing` |
| 2-05 | Echo valley | ear | `echo` |
| 2-07 | Fox detective 2, the missing tone | ear | `missingtone` |
| 2-10 | The maze | concert | `maze` |
| 3-04 | The raft | beat | `raft` |
| 3-05 | Mother and cub | phrases | `cub` |
| 3-07 | Goose chase | eye | `goosechase` |
| 3-09 | Fox detective 3, the false rhythm | ear, clapped | `falserhythm` |
| 3-10 | The rapids | concert | `rapids` |
| 4-02 | Snowed tracks | eye | `snowedtracks` |
| 4-05 | The mill | beat | `mill` |
| 4-06 | Fox detective 4, the swapped bars | ear | `swappedbars` |
| 4-10 | The sledge ride | concert | `sledge` |
| 5-03 | Fox detective 5, the unknown song | ear | `unknownsong` |
| 5-10 | Northern lights | concert | `northernlights` |

* **Two to choose from:** a tap on a sublevel shows two large pictures. The new game is always one of them; if a child knows more than two, they take turns from level to level. Winning one of them wins the sublevel. Each keeps its own place, so changing loses nothing.
* **In world 5, *Mother and cub* stands before *The run*** (`firstFrom`; decided by the user on 2026-12-30), as it takes about two thirds of the time. The run is still there to choose.
* **What is not written yet is not offered**, and the others are there instead.
* **What the song lacks:** a game may ask for something, such as rests (`fits`). Then it is left out in other levels.
* **The big adventure** takes the place of the concert in level 10.
* **Of the detective**, only the newest case comes.
* **The fox's own song** stands beside the way: it opens with *The run*, and nothing waits for it.

How to put in a game which is written: [GAMES.md](GAMES.md#into-the-levels).

## How a world looks

All of it is in `WORLDS` in `src/map/worlds.ts`: the folder of its landscape in `public/`, a tint over it (none now), the colour of the path, its sign, and the guest of level 10.

**The landscape** is five pictures in a folder such as `public/river/`: `sky`, `paper`, `far`, `middle` and `front`, as `.webp`. `tools/meadow/make.py` makes them from the paintings in `dev/river/`: the whole and its three layers. How high they are is in `src/game/landscapes.ts`, together with the colour of the ground where a game draws it itself; a test compares it with the files.

* **Who shows which:** the map, the levels and their games that of their world; so do "Hello, piano!" and "Hello, hands!", if they are opened from there. The morning round takes the one which is on the map, and a song from the notebook that of its own world. The choice of the player and of the language have the meadow. In the code: `landscape` of `openGame` and `openHello`; without it, the meadow.
* **What is loaded:** only what is shown. When the next world is open, or the last level of this one, the map then also fetches the landscape of the next world. If another one is wanted, the old one stays until all five pictures are there, so nothing flashes.
* **The sky** of the meadow is only a wash, and is stretched over the screen. The others have roots or stars, so they keep their shape, and repeat.
* **To paint another one:** as the four, 2172 x 724 pixels, the lowest 30% with things and the middle empty. Its left and right edges need to meet only nearly: the tool moves up to about 10 pixels and small steps in colour. It also makes the far layer and the middle a little paler, as they are in the whole picture (`PALER`).

## The titles

The lines `T:` of a song do not tell their language, and ABC has no sign for it. So `src/level/titles.ts` says which title belongs to which language, and a test looks whether it is really in the file. For all other languages the first one stands there. A new language adds its titles to the song and to this table.

## What is kept

As in [LEVEL.md](LEVEL.md#what-is-kept). New are `opened`, the level up to which an adult has opened all, and in `begun` a place for each game.

**The version** is still 1, as nothing which was there has changed. When something gets another meaning, raise `VERSION`, and write into `STEPS` how one child gets from the version before to the next; the browser's data and the backup both go through it. Data of a *later* version, as of a new page in another tab, is not touched: the old page keeps nothing any more, and asks an adult to load it again.

**When a world is won**, a line below the map reminds an adult of the backup, once for each world (`src/keep/worldnote.ts`).

## What was tried

`node tools/game/map.mjs` on the built page in Chrome, on 2026-12-30: the way from the map into a level and back, closed levels and worlds, a level and a world just won, claps, an adult who opens levels, two children; all 49 levels open; the choice between two games, with stand-ins for those which are not written; and the map on six sizes of screens. Winning was written into the storage by the tool, not played.

**Not tried:** a child, a real phone or tablet, Safari and Firefox.
