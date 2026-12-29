# The screen of the level

What a child sees first, at `index.html`: the six sublevels of a level ([DESIGN.md](../DESIGN.md#3-how-a-level-works), section 3) as round pictures along a path in the meadow. The fox stands on the next one. A tap opens its game; when that is over, the fox jumps on. So far there is only level 1, *Hot Cross Buns*.

| Address | What it is |
|---|---|
| `index.html`, thus `./` | The game, for the children |
| `test.html` | The test page of step 0, which was at `index.html` before: what is heard, the speed, the tuning, and links to all pages for developers |
| `games.html` | Each game by itself, for developers |

With several children, the page first asks who is playing ([SESSIONS.md](SESSIONS.md)); the head of the fox in the upper left corner leads there, too.

The way to the test page from the game: the button in the upper right corner, then *For an adult*, *Test page*.

| File | What it does | Browser? |
|---|---|---|
| `src/main.ts` | Opens level 1 | yes |
| `src/level/levelpage.ts`, `level.css` | The screen, and opening the games | yes |
| `src/level/keeping.ts`, `src/game/keeping.ts` | What is kept of a game, and when: used by the page and by the robot | no |
| `src/level/levelplan.ts` | Where the pictures stand | no |
| `src/level/lines.ts` | What the fox says | no |
| `src/level/games.ts` | Which game with which rules belongs to a sublevel | no |
| `src/level/pictures.ts` | The six pictures, put together from the painted things | yes |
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
* **Who only claps** has *Listen* and *Hurdles*. The others are stepped over, not won. When both are won, the next step is the button in the corner: we need a piano. Back at the piano, the others come in their order.
* **On the keys of the computer or the screen**, all six work, and open the next ones. They earn no star (decided by the user), and the fox praises after *The run* and *The concert*.
* **When all six are won**, the next step is the concert, as long as it brings a star today: the first two at the piano, or the third on another day. On the same day, a little moon stands at the third star, as it sleeps until tomorrow. After that, the child plays what it likes.
* **The choice between two games** in sublevels 2 to 4 begins when a child knows two (step 2 of [TODO.md](../TODO.md)). `Sublevel.games` is a list already, and what was begun is kept with the name of its game.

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
  levels: { "1-01": {
    stars: { notes?, beat?, heart? },      // the days
    done: { listen?: "2026-12-29", … },    // when each sublevel was won first
    begun: { eye?: { game: "stones", on, state, isWon? } },   // state: KeptGame of openGame, without time
  } },
}] }
```

* **It is a list of sessions**, one for each child. Who they are, what belongs to a child and what to the device: [SESSIONS.md](SESSIONS.md).
* **It is read anew before each change**, so two open tabs do not wipe out each other.
* **What cannot be read** is put aside under `piano-fox-unreadable-…`, and not deleted. The same with data of a later version.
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
* The help comes and goes as in the table of DESIGN.md, section 4, and so does the offer of a break.
* Whatever was won, begun or earned is there when the page is opened again, whether the child left by the button or the battery was empty.
* Nobody gets stuck, and at most 70 tries go into one phrase and 50 minutes into the way to the end of the concert.
* A right key which was heard is answered within a second. Just the next sublevel is open, and none after it.

A failure names the child, the seed, the sublevel, the day, the second and the phrase. It takes about half a minute by itself (25 s at load 10). All chance has fixed seeds, two for each child; after a change of the rules, try more: `ROBOT_SEEDS=40 npx vitest run test/robot.test.ts`.

**What it found:**

* **The place in the concert was lost.** Whoever won the concert but left before the band had played, and came back another day for the third star, began at the first phrase again on each further day. Mended in `src/level/keeping.ts`.
* **"From the beginning" did not ask once more** if the page had been in the background while *Stepping stones* or *Hide and seek* offered a break, though something was won. Mended in `src/game/rules.ts`.

**How long it takes**, with 40 seeds each on 2026-12-29; the middle one, and from the least to the most:

| Who | Minutes of playing until the concert is won | Most tries for one phrase | Breaks offered |
|---|---|---|---|
| Without mistakes | 5 (5–5) | 1 (1–1) | 0 (0–0) |
| Never quite exact, by up to 90 ms | 5 (5–5) | 1 (1–2) | 0 (0–0) |
| Not heard at 7 of 100, unclearly at 3 | 7 (6–13) | 4 (2–31) | 0 (0–3) |
| Gets too fast | 9 (9–9) | 7 (7–10) | 0 (0–0) |
| Gets too slow | 12 (12–12) | 14 (14–14) | 0 (0–0) |
| Leaves notes out | 17 (9–28) | 25 (8–53) | 6 (1–12) |
| Strikes wrong keys | 19 (11–30) | 27 (11–46) | 5 (0–9) |
| Hesitates | 20 (12–43) | 21 (9–52) | 5 (1–12) |
| Gives up and comes back | 24 (16–32) | 9 (5–17) | 5 (0–13) |

These children never lose heart, and always say "once more" to a break or come back. A real one would not try a phrase 50 times. **What to watch with children:** a child who plays all right, but is badly heard, needed up to 31 tries for one phrase, since from the most help on, six right tries are needed to win it.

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
