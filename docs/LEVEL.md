# The screen of the level

What opens from the map ([WORLDS.md](WORLDS.md)): the six sublevels of a level ([DESIGN.md](../DESIGN.md#3-how-a-level-works), section 3) as round pictures along a path in the meadow. The fox stands on the next one. A tap opens its game; when that is over, the fox jumps on. When nothing is left to do, the button to the map glows.

| Address | What it is |
|---|---|
| `index.html`, thus `./` | The game, for the children |
| `test.html` | The test page of step 0, which was at `index.html` before: what is heard, the speed, the tuning, and links to all pages for developers |
| `games.html` | Each game by itself, for developers |

With several children, the page first asks who is playing ([SESSIONS.md](SESSIONS.md)); on the map, the head of the fox in the upper left corner leads there, too.
At the very first opening, it asks for the language before all else, and later the globe on the map does; both only if there is more than one ([LANGUAGES.md](LANGUAGES.md#the-choice)).

The way to the test page from the game: the button in the upper right corner, then *For an adult*, *Test page*.

| File | What it does | Browser? |
|---|---|---|
| `src/main.ts` | Asks for the language if need be ([LANGUAGES.md](LANGUAGES.md)), then opens the map | yes |
| `src/level/levelpage.ts`, `level.css` | The screen, the choice between two games, and opening them | yes |
| `src/map/mainscreen.ts` | What it has in common with the map | yes |
| `src/level/keeping.ts`, `src/game/keeping.ts` | What is kept of a game, and when: used by the page and by the robot | no |
| `src/level/levelplan.ts` | Where the pictures stand | no |
| `src/level/lines.ts` | What the fox says | no |
| `src/level/games.ts` | Which games a sublevel offers with this song, and each with its rules | no |
| `src/level/offers/` | One file for each game: its picture, its words, its rules ([GAMES.md](GAMES.md#into-the-levels)) | no |
| `src/level/pictures.ts` | Draws these pictures from the painted things | yes |
| `src/progress/sublevels.ts` | What is open, and what comes next | no |
| `src/progress/store.ts` | What is kept | no |
| `src/progress/way.ts` | How the child plays now | no |

## Without reading

* **The next step** is the largest picture, has a glowing edge and the sign ▶, and the fox stands on it. There is never more than one.
* **Each picture shows what comes** in its game, and a small sign what one needs for it: an ear, keys, or hands.
* **Won** is a paw print. **In the midst of it** is an orange ring, as far closed as the game is won. **Not open yet** is pale, with a broken edge. So nothing depends on colour alone.
* A tap on a picture which is not open costs nothing: the fox wobbles on the right one, and says so.
* The names below the pictures are for whoever reads. What the fox says stands at the bottom.
* The pictures are at least 86 pixels wide, on all devices we look at. In a row on a computer and a phone lying; to and fro on a tablet held upright; in two rows of three on a phone held upright.

## What is open, and what comes next

DESIGN.md says that each sublevel can be repeated at any time, and that they are six in this order. The user decided on 2026-12-29 that they open one after the other, and that only the real piano earns stars. The rest are our choices:

* **They open one after the other** (decided by the user), as soon as the one before is won, no matter by which way to play. What was won stays open for ever.
* **Who only claps** has *Listen* and *Hurdles*. The others are stepped over, not won, also *Ear* from 3-09 on, where one of its games is clapped. When both are won, the next level is open. Back at the piano, the others come in their order.
* **On the keys of the computer or the screen**, all six work, and open the next ones. They earn no star (decided by the user), and the fox praises after *The run* and *The concert*.
* **When all six are won**, the next step is the concert, as long as it brings a star today: the first two at the piano, or the third on another day. On the same day, a little moon stands at the third star, as it sleeps until tomorrow. After that, the child plays what it likes.
* **The choice between two games** begins when a child knows two: a tap shows two large pictures ([WORLDS.md](WORLDS.md#which-game-comes-when)). A small second picture on the stop tells of it.

## How the child plays

The button in the upper right corner shows it, and changes it: at the piano, only by clapping, or without the microphone.

* **At first, it is the piano.** *Listen* needs no microphone, so the first question for it comes at the second sublevel, by "Hello, piano!". "Hello, hands!" comes at *Hurdles*. Each opens by itself only if it is needed (`needsHello`), and can be repeated in the same place, under *For an adult*.
* **What the child chooses there**, or in the midst of a game, holds from then on, for one sitting of two hours, as the loudness of its claps. The next day it may be back at the piano.
* **A digital piano on a cable** is also "at the piano". Then nobody has to clap: the clapping games are played on any key ([MIDI.md](MIDI.md)).
* **What was learnt goes on:** the tuning, the loudness and the delay of the device are in the browser ([GAMES.md](GAMES.md#hello-piano-and-hello-hands)), and `time`, how late this child is, is kept here and given to each game. So the concert knows it from the run.

## Pause

As in all games ([GAMES.md](GAMES.md#pause)), with three pictures: go on, from the beginning, out of the game. *From the beginning* asks once more if something is won already, as that is lost then. A game which was left goes on at the same phrase, whether it was left by the button, by closing the page, or as the battery was empty. If the page is in the background when a game has finished loading, it waits in the pause.

A game closes by itself at its end. Whoever leaves while the game still cheers, or while the band plays, has won it all the same. The band then plays at the next tap on the concert, on the same day.

## The screen and the sound

**The screen stays on while somebody plays** (`src/screen.ts`, with the [Screen Wake Lock API](https://www.w3.org/TR/screen-wake-lock/)): on this screen, in the games, and in the two Hellos.

* **After five minutes without a tap, a tone or a clap, it may turn off** as usual, for the battery; the game then goes into its pause. Our choice: longer than any pause for thought, and than *Listen* and the band. A tap or a tone keeps it on again. While something is loaded, it stays on, too.
* **In the background**, the browser takes the lock back. We ask for it again when the page returns.
* **Refused or missing:** nothing is said, and nothing else changes. The next tap asks again. Safari grants it only within some seconds after a tap, or if it did so before ([its code](https://github.com/WebKit/WebKit/blob/main/Source/WebCore/Modules/screen-wake-lock/WakeLock.cpp)), so there the lock begins with the first tap. A browser may also ignore the wish with a low battery, and does not tell.
* `keepScreenOn`, for the speed measurement and the recordings, holds it to the end, whatever happens.

**The sound starts with the first tap** (`src/sound/start.ts`).

* **What counts as a tap** is the same list in the [HTML Standard](https://html.spec.whatwg.org/multipage/interaction.html#activation-triggering-input-event), in [Safari](https://webkit.org/blog/13862/the-user-activation-api/) and in the [code of Firefox](https://github.com/mozilla-firefox/firefox/blob/main/dom/events/EventStateManager.cpp); Chrome [says](https://developer.chrome.com/blog/autoplay) "click, tap, etc.":

  | Counts | Does not count |
  |---|---|
  | `keydown`, but not Escape or a key of the browser itself | Escape |
  | `mousedown`; `pointerdown` of a mouse | `pointerdown` of a finger or a pen |
  | `pointerup` of a finger or a pen; `touchend` | `touchstart`, scrolling, moving the mouse, a tone at the piano |

  So we listen to `pointerup`, `touchend`, `keydown` and `click`: with each tap which counts, one of them comes.
* **The AudioContext of a game without a microphone is made within the tap** which opens the game. So one tap is enough. With the microphone, it comes later; that is allowed as well, as whoever may listen may also sound ([code of Safari](https://github.com/WebKit/WebKit/blob/main/Source/WebCore/Modules/webaudio/AudioContext.cpp)). If a browser still wants a tap, the game shows ▶.
* **After a call or another app**, the game waits in its pause. Each tap, and coming back to the page, tries to start the sound. During the call, the browser refuses ([Web Audio API](https://webaudio.github.io/web-audio-api/#dom-audiocontext-resume)): then the pause stays, until a later tap.
* **Safari may say "running" though the clock of the sound stands still** ([WebKit bug 263627](https://bugs.webkit.org/show_bug.cgi?id=263627)). If it stands for a second, we suspend and resume it, which helped the author of a comment there.

**What was tried** (2026-12-29, `node tools/game/awake.mjs idle`, on the built page in headless Chrome, load 4 to 9): all was as it should be.

* Before the first tap nothing sounded. One tap was enough for the sound and the lock, with the mouse and with a finger, also while the screen drew itself anew.
* With another tab in front, the lock was gone and the game in its pause; on return, the lock was back. When the sound was suspended, as for a call, the game went into its pause, and a tap brought both back.
* With the lock refused, or missing, "Listen" played all the same.
* Nobody touched it: after 280 seconds there was a lock, after 310 none, and after a tap again.
* The whole level still plays through on the keys of the computer, and the pause works (`level.mjs keys`, `level.mjs pause`).
* **A bug which this found:** if the level drew itself anew while the finger was on a picture, the browser told no click, and the tap was lost. Now the picture itself takes no part in the tap, only its button, which stays.

**Not tried:** a phone, a real call, a real screen which turns off, Safari and Firefox. What we say of them is from their documents and their code.

## Turning the phone

**The page follows the phone also if its automatic rotation is off** (`src/turning.ts`, `turning.css`), in everything a child opens: this screen, the games, the Hellos, who is playing, the backup.

* **Why by ourselves:** no page may change that setting. A browser lets a page turn the screen at most in full screen or as an installed app ([Screen Orientation](https://www.w3.org/TR/screen-orientation/)), and Safari on an iPhone not at all. So we ask the sensor where down is ([Device Orientation and Motion](https://www.w3.org/TR/orientation-event/)), and turn `<body>` by CSS.
* **When:** the phone has been held within 30° of the new side for 0.8 seconds. Lying flat (less than 25°), it stays as it was. A phone which turns the screen itself is faster; only what is missing is turned, so never twice. These numbers are our choice.
* **On an iPhone,** a page may feel this only if somebody allows it, after a tap. So the card "Turn the phone!" has the button "It does not turn?" there. Until then, and without a sensor, all is as before.
* **While something is typed,** the page stands as the phone thinks, as its keyboard does.
* Only with a touchscreen as the main input: a laptop may have such a sensor, too.

**For whoever writes styles or pages:** `<body>` is the screen. So use `cqw`, `cqh`, `@container screen (…)` and `var(--safe-top)`, never `vw`, `vh`, `@media (orientation)` or `env(safe-area-inset-top)`; `test/turning.test.ts` watches over it. Measure by `clientWidth` and `offsetLeft`, as `getBoundingClientRect` and `clientX` tell places on the glass. `touch-action` means the directions of the glass, too.

`node tools/game/turning.mjs` tries it on the built page in Chrome, with a sensor, a notch and a finger which Chrome makes up. **Not tried:** a real phone, Safari and Firefox.

## What is kept

In `localStorage`, under `piano-fox`, after each change:

```ts
{ app: "piano-fox", version: 1, last: "…", sessions: [{
  id, created, updated,
  name?, coat?: { fur, scarf }, dressed?, played?,   // who it is, when that was chosen, and when it played last
  time,                                    // Timekeeper.state
  opened?: "2-05",                         // an adult has opened all levels up to this one
  morning?: "2026-12-30",                  // the last morning round: SESSIONS.md
  songs?: [{ made, level, … }],            // The fox's own song: SESSIONS.md
  days?: [{ day, seconds }],               // how long it played on its last days: PARENTS.md
  notes?: [{ key, day, first, seconds }],  // how it reads each note: PARENTS.md
  levels: { "1-01": {
    stars: { notes?, beat?, heart? },      // the days
    done: { listen?: "2026-12-29", … },    // when each sublevel was won first
    begun: { eye?: { game: "stones", on, state, isWon? } },   // state: KeptGame of openGame, without time.
                                           // The first game of a sublevel has its name, each other one its own, as "woodpecker"
    phrases?: [{ phrase, day, mistakes, steady }],   // how well each phrase went (src/progress/phrases.ts)
    paces?: [{ day, on, seconds }],        // Goose chase: the last two days for each way to play (src/progress/paces.ts)
  } },
}] }
```

* **It is a list of sessions**, one for each child. Who they are, what belongs to a child and what to the device: [SESSIONS.md](SESSIONS.md).
* **It is read anew before each change**, so two open tabs do not wipe out each other.
* **What cannot be read** is put aside under `piano-fox-unreadable-…`, and not deleted. Data of a later version stays where it is, and this page keeps nothing any more ([WORLDS.md](WORLDS.md#what-is-kept)).
* If the browser stores nothing, it holds until the page is closed, and an adult is told.
* **To another device**, through a file: [BACKUP.md](BACKUP.md).
* **That the browser itself does not delete it**, and the line for an adult on iPhone and iPad: [KEEPING.md](KEEPING.md).
* **How nothing gets lost**, with a second copy: [SESSIONS.md](SESSIONS.md#nothing-which-was-won-gets-lost).

## For the next tasks

* **Spoken words:** [VOICE.md](VOICE.md). `LEVEL_TEXTS.says` has four phrases of `SAYS`; which picture to tap, the fox shows by standing on it.
* **To watch a game from outside:** with `?watch` in the address, all a game is told is written into `gameEvents` of the window, as on `games.html`. `tools/game/level.mjs` plays with it.

## The robot

It plays the whole level as a child does, once without a browser and once in Chrome.

### Without a browser, in `npm test`

`test/robot.test.ts`; the child, its microphone and its clock are in `test/robot.ts`, who the children are in `test/robots.ts`. **Real are** the song, the order in which the sublevels open, the rules, the frame of the games, the beat, how the delay is learnt, the stars, what the fox says and all which is stored. **Made up are** the child, the microphone and the clock.

| Who | Where it has to come to |
|---|---|
| Without mistakes; hesitates; strikes wrong keys; leaves notes out; never quite exact; too fast; too slow; gives up and comes back another day; plays right, but is not heard at 7 of 100 strikes and unclearly at 3 | All six sublevels, ★★, and ★★★ on another day |
| Without mistakes, on the keys of the computer | All six, without a star |
| On a digital piano, whose cable is pulled out several times in the midst of a try | All six, ★★ and ★★★, without a mistake, an offer or any help |
| Wrong keys and wrong moments, on a digital piano | All six, ★★ and ★★★ |
| Only claps | *Listen* and *Hurdles*, then it needs a piano |
| Only guesses in *Hide and seek*, else without mistakes | All six, ★★ and ★★★ |
| Nonsense: silence, claps on and on, claps now and then | *Listen*, and nothing in any later game within four minutes each |
| Nonsense with keys: always C, always E, any keys, up and down the keys | *Listen* and *Hide and seek*, which one may win by guessing; nothing in any other game within four minutes each, and no star |

**What it watches on the way**, with its own notes of what was really struck:

* As long as the child itself has made no mistake in a try, nothing it plays is called one, and nothing is right which was not played.
* A phrase is won only by whoever played each of its notes in time, without help. A wrong key does not move on (but for the eighth one at a call of *Hide and seek*), and in a song the music stops.
* The help comes and goes as in the table of DESIGN.md, section 4, a mistake gives just the next step of it, and the offer of a break comes in time.
* Whatever was won, begun or earned is there when the page is opened again, whether the child left by the button or the battery was empty.
* Nobody gets stuck, and at most 70 tries go into one phrase and 50 minutes into the way to the end of the concert.
* A right key which was heard is answered within a second. Just the next sublevel is open, and none after it.

A failure names the child, the seed, the sublevel, the day, the second and the phrase. It takes about half a minute by itself (25 s at load 10). All chance has fixed seeds, two for each child; after a change of the rules, try more: `ROBOT_SEEDS=40 npx vitest run test/robot.test.ts`.

**All songs.** `test/robotsongs.test.ts` lets it play the levels of worlds 2 to 5 as well, in the six first games. Usually it plays six songs, with something new for the rules in each, as two children without mistakes and two with. All 49 songs, as twelve children:

```sh
ROBOT_ALL=1 npx vitest run test/robotsongs.test.ts -t "world 4"   # 3 minutes for world 1, up to 17 for world 5, all five side by side
```

One of its children forgets one hand now and then. The one which is often not heard is replaced by one which is heard as well as in the tables without the softest tones (nothing at 1.6 of 100, unclear at 1.2): with 1 tone in 10 not heard, the longer phrases took the made-up child hours, once 95 minutes for four phrases. **Whoever plays very softly cannot get through the later worlds**; the rule for tones which were not heard may have to be decided anew for long phrases.

**All games in all levels.** `test/robotgames.test.ts` takes from the plan and the offers which games each level really has, 501 in the 50 levels, and plays each one. Usually, that is each game once without mistakes and once with some, and one child which goes from the first level to the last through those which bring a new game: some 95 s of computing, two minutes at load 37. All of them, as nine children, and the whole way through all levels as four:

```sh
ROBOT_ALL=1 npx vitest run test/robotgames.test.ts -t "world 4"     # 4 minutes for world 1, 13 for world 4, up to an hour for world 5, at load 40
ROBOT_ALL=1 npx vitest run test/robotgames.test.ts -t "whole way"
```

On the whole way, the child goes to the one clear next level each time (`nextLevel`), and to all stars. No level was empty, nothing held it up, and who always takes the first of two games meets all of them.

**How long each game takes**, in minutes on the clock of the made-up child, one seed each, on 2026-12-30, with the rule that [a mistake takes back only one step of the help](REPETITION.md#a-mistake-while-the-help-is-taken-away): the middle one of all levels, and in brackets the longest and its level. "Slips" makes 1 mistake in 20 strikes at first, "wrong keys" 3 in 10; both learn, and never lose heart.

| Game | Levels | Without mistakes | Slips | Wrong keys |
|---|---|---|---|---|
| Listen | 49 | 2.3 (3.9: 5-06) | - | - |
| Hide and seek | 38 | 0.4 (0.4: 1-01) | 0.4 (0.4: 1-01) | 0.6 (0.6: 1-01) |
| Fox detective 1, the false tone | 10 | 0.8 (1.4: 1-08) | 0.8 (1.4: 1-08) | 1.3 (2.2: 1-08) |
| Echo valley | 21 | 1.4 (2.0: 4-08) | 1.5 (2.5: 2-09) | 3.9 (8.8: 4-08) |
| Fox detective 2, the missing tone | 8 | 0.9 (1.5: 3-06) | 0.9 (1.5: 3-06) | 1.1 (1.8: 3-06) |
| Fox detective 3, the false rhythm | 5 | 1.1 (1.2: 4-03) | 1.2 (1.6: 4-03) | 1.4 (1.6: 4-03) |
| Fox detective 4, the swapped bars | 5 | 3.4 (3.6: 4-06) | 3.2 (3.8: 4-06) | 3.5 (3.8: 4-06) |
| Fox detective 5, the unknown song | 6 | 1.9 (1.9: 5-03) | 1.5 (1.5: 5-03) | 2.3 (2.3: 5-03) |
| Stepping stones | 38 | 1.0 (1.2: 4-06) | 1.9 (3.4: 4-06) | 8.3 (17.1: 5-05) |
| Climbing tree | 27 | 1.2 (1.2: 3-01) | 1.6 (3.7: 4-01) | 10.5 (15.5: 5-02) |
| Goose chase | 12 | 1.1 (1.2: 5-10) | 2.3 (3.4: 4-08) | 14.9 (16.8: 4-08) |
| Snowed tracks | 9 | 0.9 (1.0: 5-07) | 0.9 (2.0: 4-09) | 4.7 (8.0: 5-08) |
| Hurdles | 37 | 1.1 (2.0: 5-06) | 1.4 (4.9: 1-10) | 5.3 (12.1: 5-01) |
| Woodpecker | 36 | 1.6 (2.1: 1-09) | 1.6 (2.6: 4-08) | 2.3 (7.0: 4-08) |
| Sleeping bear | 7 | 1.1 (1.6: 2-07) | 2.2 (4.0: 2-07) | 5.4 (14.9: 2-10) |
| The raft | 13 | 0.8 (1.0: 5-02) | 1.5 (1.8: 5-02) | 8.9 (9.9: 5-02) |
| The mill | 6 | 1.0 (1.9: 5-05) | 1.8 (6.3: 5-05) | 24.9 (44.6: 5-05) |
| The run | 50 | 1.1 (5.7: 5-06) | 2.1 (17.9: 4-09) | 24.2 (148.7: 5-06) |
| Mother and cub | 26 | 2.1 (3.8: 5-06) | 5.0 (13.3: 5-05) | 42.0 (94.3: 5-06) |
| The concert | 45 | 1.2 (2.0: 5-06) | 2.4 (8.6: 5-05) | 16.7 (41.3: 5-05) |
| The race | 1 | 1.3 | 1.8 | 20.5 |
| The maze | 1 | 1.6 | 2.1 | 22.0 |
| The rapids | 1 | 1.4 | 3.3 | 25.8 |
| The sledge ride | 1 | 0.6 | 1.1 | 12.6 |
| Northern lights | 1 | 1.2 | 4.4 | 33.1 |
| The fox's own song | 42 | 0.6 (0.6: 1-09) | - | - |

The three longest games by world, each without mistakes; with slips; with wrong keys:

| World | The run | Mother and cub | The concert |
|---|---|---|---|
| 1 | 0.6 (1.0); 0.8 (1.2); 12.3 (23.4) | – | 0.7 (1.3); 0.9 (4.1); 10.3 (18.9) |
| 2 | 0.9 (1.3); 1.3 (3.8); 14.1 (30.4) | – | 1.1 (1.7); 1.6 (4.0); 9.1 (16.7) |
| 3 | 0.9 (1.1); 1.5 (4.5); 23.7 (29.9) | 1.0 (1.1); 1.4 (4.5); 25.6 (28.8) | 1.0 (1.4); 2.3 (4.4); 18.0 (21.8) |
| 4 | 2.9 (4.1); 5.0 (17.9); 43.6 (109.0) | 2.0 (2.7); 3.5 (8.2); 33.5 (74.0) | 1.3 (1.7); 2.8 (5.6); 18.8 (31.6) |
| 5 | 4.8 (5.7); 12.1 (16.4); 105.0 (148.7) | 3.2 (3.8); 9.4 (13.3); 77.5 (94.3) | 1.6 (2.0); 4.1 (8.6); 31.7 (41.3) |

The games without a beat were measured before 4-07 had its song, and are without it.

**What the rule of one step has changed:** the run before and now, with more seeds, as one alone tells little. 8 seeds for each song with slips, and 3 with wrong keys. The middle one, and in brackets the longest, in minutes; without mistakes nothing changes.

| World | Slips, before | Slips, now | Wrong keys, before | Wrong keys, now |
|---|---|---|---|---|
| 1 | 1.0 (8.0) | 1.0 (5.9) | 14 (40) | 10 (28) |
| 2 | 1.4 (13) | 1.4 (5.5) | 19 (43) | 12 (33) |
| 3 | 1.7 (9.9) | 1.7 (6.2) | 30 (42) | 23 (32) |
| 4 | 5.3 (33) | 5.1 (15) | 68 (151) | 50 (111) |
| 5 | 16 (54) | 13 (29) | 143 (192) | 109 (159) |

**Too long for a child** (DESIGN.md: two to four minutes for a sublevel; we look at more than five):

* **The run in world 5**, even without mistakes: 5.1 to 5.7 minutes in 5-01, 5-02, 5-04, 5-05 and 5-06, as each phrase comes three times. No other game is above 5 minutes without mistakes.
* **Who slips now and then** needs more than 5 minutes in the run in 15 of the 20 songs of worlds 4 and 5 (up to 18 in 4-09, and 16 in 5-06), in *Mother and cub* in 9 of 10 songs of world 5 and four of world 4, in the concert of 4-09 and of 4 songs of world 5, and in the mill of 5-05.
* **Who strikes many wrong keys** needs more than 5 minutes nearly everywhere where a phrase has to be played in time, already in world 1, and up to 2.5 hours in the run of world 5. Such a child would have stopped long before.
* **One cause was the way out of the help:** one mistake led back to the most help. Since 2026-12-30 it takes back only one step, which takes away the worst cases, but not the rest. What remains: the longer the phrase, the rarer is a try without any mistake; and in world 5, each phrase comes three times. As an experiment, "slips" did not learn at all, and always missed 1 strike in 20. Three seeds each, before and now: the run of 3-05 took 1, 51 and 398 minutes, and now 1, 47 and 73; that of 4-09 took 81, 99 and 545, and now 10, 55 and 217, with up to 388 tries for one phrase. Since then, *Mother and cub* stands first in world 5 (decided by the user on 2026-12-30), which takes about two thirds of the time. Shorter phrases would be the next thing to try.

**What it found:**

* **Right playing was called wrong in quick songs,** as the next note was taken for a part of the chord ([DECISION.md](DECISION.md#the-verdict)), and after two missed tones in a row ([JUDGE.md](JUDGE.md#where-the-later-rules-fit-in)). Mended.
* **Mended in part:** the child which is off by up to 90 ms was called "too late" a few times in the concerts of two quick songs, 3-05 and 5-05. The delay which was learnt from its strikes was wrong by some 70 ms there, and at 100 beats a minute, a quarter of a beat is only 150 ms. The cause: by chance, its strikes seemed to run away, so only the start of the try counted for the delay. Long tries now need a clearer drift ([TIMING.md](TIMING.md)). With 300 made-up children in these two songs, the wrong calls went from 34 to 15, and the children who met one from 6 to 3. Why the rest remain is not looked into; an even stricter rule did not help in a smaller trial.
* **In 501 games in all levels, no fault of a game or a rule** (2026-12-30). What the robot complained of was its own: it did not know that a phrase of a single note cannot be halved, so that the fox plays it first instead; it had forgotten the mistakes in *Echo valley* when it came back; and if the key of a chord was not heard, and the same key came again at once, it did not expect that the second one is asked for. Before, it also looked at what is kept only for the first game of each sublevel; now for each.
* **The place in the concert was lost.** Whoever won the concert but left before the band had played, and came back another day for the third star, began at the first phrase again on each further day. Mended in `src/level/keeping.ts`.
* **"From the beginning" did not ask once more** if the page had been in the background while *Stepping stones* or *Hide and seek* offered a break, though something was won. Mended in `src/game/rules.ts`.

**How long it takes**, with 40 seeds each on 2026-12-30; the middle one, and from the least to the most:

| Who | Minutes of playing until the concert is won | Most tries for one phrase | Breaks offered |
|---|---|---|---|
| Without mistakes | 5 (5–5) | 1 (1–1) | 0 (0–0) |
| Never quite exact, by up to 90 ms | 5 (5–5) | 1 (1–1) | 0 (0–0) |
| Not heard at 7 of 100, unclearly at 3 | 6 (5–10) | 4 (1–20) | 0 (0–2) |
| Gets too fast | 8 (8–8) | 7 (7–9) | 0 (0–0) |
| Gets too slow | 11 (11–12) | 13 (13–13) | 0 (0–0) |
| Leaves notes out | 14 (7–22) | 20 (4–34) | 4 (0–9) |
| Strikes wrong keys | 15 (10–23) | 17 (6–26) | 3 (0–6) |
| Hesitates | 18 (10–26) | 17 (7–29) | 4 (0–8) |
| Gives up and comes back | 19 (12–26) | 7 (5–13) | 3 (0–7) |

With the old rule, by which a mistake led back to the most help, it was 16 minutes for who leaves notes out, 18 with wrong keys, and 19 for who hesitates, with up to 38, 42 and 37 tries for one phrase.

These children never lose heart, and always say "once more" to a break or come back. A real one would not try a phrase 30 times. **What to watch with children:** a child who plays all right, but is badly heard, needed up to 20 tries for one phrase, since from the most help on, six right tries are needed to win it.

**Does it notice faults?** On 2026-12-29 we put 39 faults into copies of the game, one at a time, in the rules, the help, the beat, the stars, the order and what is stored. **It noticed 35.** At first it had noticed fewer; we then taught it to look for more, so this number says how it does with faults it was improved on, and not how it would do with new ones. The four others:

* A right tone after one which was not heard is called wrong, and two changes which make the tolerance narrower, but not below the 90 ms by which its unsteady child is off. Tests of the single rules notice these three.
* One changed nothing which can be seen, as another line does the same.

**What it cannot see:** pictures, sound, the voice, the real microphone and its network, "Hello, piano!" and "Hello, hands!"; for these there is Chrome. Without a beat, its children look at the fox and play the asked note; who plays on without looking is in `test/promises.test.ts`. It counts as an own mistake of the child also what the microphone makes of the notes after it. How often its children err and how fast they learn is our choice, and no measurement.

### In Chrome

```sh
npm run robot                  # builds the page, and plays the level twice, side by side
npm run robot -- --seed 2      # with other mistakes
```

It plays once without mistakes and once with wrong keys, notes left out and notes too late, on the keys of the computer. It leaves each game in the midst of it and comes back, answers the offers, and tells of each right strike which was called a mistake. On that first run there was none. With a recorded piano: `node tools/game/level.mjs piano`; with a made-up digital one: `midi` and `midi-mistakes`.

**Each game in each level:** `node tools/game/alllevels.mjs` opens all levels on the built page, on a computer and on a phone held sideways, starts each game which is offered, and leaves it again: does it begin without an error, and are all its notes within the screen? Nobody plays there. About an hour for each device.

**CI does not run it**, not even a short version:

* **The pictures are missing there.** No game opens without the fox, and the pictures are in Git LFS, which CI does not fetch, to spare the quota.
* **It lasts too long.** Music has its own time: on the first run it took 6.9 minutes without mistakes and 11.7 with 41 of them (load 7 to 29 on 12 cores). Even one sublevel, with starting Chrome, would be a minute or more.
* **It would fail without a reason.** On a machine which is busy, the page hangs, a strike comes too late, and the game rightly says so. A test which now and then fails for nothing is soon ignored.
* The rules, in which nearly all can go wrong which a child would notice, are tested without it at each push.

So run it by hand after a change of the pages, and before publishing.

## What was tried

With `tools/game/level.mjs`, on the built page in Chrome 2026-12-29, on a computer which was busy with other work. A program was the child, and knew what to play from `gameEvents`; so this tells that the parts fit together, not that a child finds its way.

* **The whole level, from the first screen to the end of the concert:** on the keys of the computer (6.5 minutes); with a finger on the screen of a phone lying (7.1); on the keys with reduced motion on a tablet held upright (8.0). In each sublevel but the first, the page was loaded anew in the midst, and the game went on at the same phrase.
* **With a recorded piano** the same, in one go (7.5 minutes): 15 cents flat, by a made-up microphone which also hears the game. "Hello, piano!" came before the second sublevel, "Hello, hands!" before the fourth, and neither came again after the page was loaded anew. ★ after the run, ★★ after the concert; no right note was called wrong, two were *not sure*. The third star, on another day, is only in the unit tests.
* **On an overloaded computer** (load 34 on 12 cores), the game told in the run and the concert that it hears too late, and stopped, as it should.
* **By clapping only,** with recorded claps, chosen in "Hello, piano!": *Listen* and *Hurdles*, and then the way to the piano is shown.
* **Pause:** nothing goes on in it; going on, leaving and coming back, and beginning anew do what they say; when the page was in the background, the game waits for a tap.
* **What covers what:** in six states of the level, on six sizes of screens, no picture, name, button or line lies over another one, or outside.

**Not tried:** children, a real piano and microphone, the Galaxy A15, Firefox and Safari, a real call.
