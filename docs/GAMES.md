# How to write a game

A game is one small module in `src/games/` which **only draws**. It gets the notes with their places on the screen, what happened, and the beat. It never says what is right or wrong, never opens a microphone, and never counts. All that is the frame, `src/game/`. To try it out: `games.html`.

## An example

The fox stands on the note to be played, stumbles at a mistake, and cheers when a phrase is won. This is a whole game (`src/games/trial.ts` is nearly this one):

```ts
import type { GameKind } from "../game/game.ts";

export const hop: GameKind = {
  rules: "song",
  make: ({ fox }) => ({
    hear(event) {
      if (event.what === "ask") fox.jumpTo(event.note, event.due);
      if (event.what === "verdict" && event.how === "mistake") fox.act("stumble");
    },
    over: (change) => (change === "phrase won" ? fox.act("cheer") : 1),
  }),
};
```

And this opens it over the whole page, best at a tap, as the browser then allows the sound:

```ts
openGame(document.body, {
  game: hop,
  rules: { kind: "song", song },
  fingers: true,
  listens: true,                    // with the microphone; otherwise only the keys and the screen
  kept, keep: (state) => { … },     // plain data, so that the child goes on at the same place
  onClose(isDone) { … },
});
```

The screen of the level opens all games so ([LEVEL.md](LEVEL.md)), with the `child` who plays and the `coat` of its fox ([SESSIONS.md](SESSIONS.md)). A game itself knows nothing of either: `fox` has the right colours. Three more options are for it: `onReached` when all is won, before the cheering, so that nothing is lost if the child leaves then; `onAgain`, which adds *From the beginning* to the pause; and `onWay`, if the child chose another way to play on the way. With `closes`, the game closes by itself at its end.

## The rules

`rules` says which of the four kinds of DESIGN.md, [section 3](../DESIGN.md#3-how-a-level-works), a game has:

| `kind` | What the child does | `due` at "ask" |
|---|---|---|
| `song`, `concert` | Plays in time, phrase by phrase or all of it | yes |
| `morning` | The same with short `pieces` of several songs (`part.song`), each at most twice; one which would need help is let go, change "let go": [SESSIONS.md](SESSIONS.md#the-morning-round) | yes |
| `clapping` | Claps the rhythm of the song in time. With `fogs`, the song has only even beats, and in some phrases the beat falls silent on the way (`part.fog`): [The raft](#the-raft) | yes |
| `woodpecker` | The same, after the game has knocked it. With `rhythms` instead of `song`, three rhythms are clapped back, and then the child claps which of them it was (`part.cards`): [Woodpecker](#woodpecker). With `song` and `cases`, the song is on the staff, with its tones, and one of them sounds at a false moment, `part.sounds`: [The false rhythm](#case-3-the-false-rhythm) | yes |
| `reading` | Plays each note until it is right, without a beat. With `drawn` instead of `song`, the notes are drawn by lot, and each phrase is a song of its own (`part.song`) | no |
| `ear` | Finds the tones which the game played. There are no notes on the screen. With `drawn` instead of `passages`, single tones are drawn by lot, and `part.tones` tells which ones may come. With `song` and `cases`, the notes are on the screen, and something else sounds, `part.sounds`: [Fox detective](#fox-detective). With `song` and `lineUps`, several witnesses play in turn (`part.do` `hear`), one is chosen (`choose`, by `stage.choose`), and then the child plays what is written: [The swapped bars](#case-4-the-swapped-bars). With `unknown`, each riddle is a song of its own, nothing sounds before it was played (`part.isSecret`), and then its picture is chosen (`part.pictures`): [The unknown song](#case-5-the-unknown-song). With `song` and `echoes`, some tones are played back as a whole (`part.fromStart`), and then sound with their notes, as `part.do` `hear`: [Echo valley](#echo-valley) | no |
| `free` | Whatever they like; nothing is judged. With `song`, its notes are there: [playing freely](NOTEBOOK.md#playing-freely). With `own`, the game brings its own rules, which it shares with its pictures: [The fox's own song](#the-foxs-own-song) | – |
| `listen` | Nothing: the game plays the whole song three times. The microphone stays off | – |

With `encore`, a `concert` ends with a band which plays the song once more (`part.do` is `hear`, as in `listen`).

The same game must work with and without `due`: after some mistakes, the frame also lets a child look for the notes of a `song` without the beat.

## What a game is told

All parts of `Game` (`src/game/game.ts`) are optional.

* **`begin(part)`**: a try begins, also the same one again after a mistake, a pause, or when the hearing had fallen behind. `part.passage.notes` are the notes to be played now. Put everything to its place.
* **`hear(event)`**:

  | `event.what` | |
  |---|---|
  | `ask` | This note comes next: here the fox goes. `due`: when it should land. With the microphone it may already be over, as the answer to the last note takes about 0.3 s; `jumpTo` manages that |
  | `verdict` | `how` is `right`, `mistake` or `unsure`. **At `unsure`, nothing may look like a mistake**: we did not hear it well. With a beat, `time` tells the time apart from the key: `in time`, `too early`, `too late`, `waited` (the beat did), or `unsure` |
  | `sounds` | The game itself plays now, and the child listens. In ear games also once more, then `why` is `again`. `band`: what sounds with the notes |
  | `beat`, `wait` | The beat runs, with a count-in; it stands still, as a note is late |
  | `at` | The reader has come to this note, by the beat or because it was played |
  | `played` | Only in `free` |
  | `changed` | The help has changed during the try, or a phrase of the concert is won |

* **`over(change, ending)`**: the try is over. Return for how many seconds there is something to see (0.5 to 8).
* **`placed()`**: all places are other ones now, as the phone was turned or another line of music came.
* **`draw(moment)`**: about 30 times a second, only while it is played. Do nothing if nothing moves.
* **`end()`**: the game is closed. What is in the stage goes by itself.

All times are those of what one **hears** now; `moment.now` is the same clock as `due`.

## What a game may use

`make` gets the `Stage` (`src/game/stage.ts`). From back to front: the landscape of the world of this level ([WORLDS.md](WORLDS.md#how-a-world-looks)), `behind`, the notes, `before`, `help`, the fox, and the bar with the pause, `message`, the beat, and `heard`.

* `fox.jumpTo`, `jumpAlong`, `runTo`, `act`, `stand`, `hide`. A place is a note, or `{ across: 0…1 }` on the grass. It is said once; the fox then moves by itself, also after the phone was turned. Name movements other than standing, jumping, stumbling and cheering in `movements`, so that they are loaded: `run`, `dig`, `yawn`, `wobble`, `listen`, `detective`. `act("listen", true)` holds a pose until `rest()`.
* Things and animals (hurdles, the burrow, the mouse, stars, …): name them in `things`, and show them with `createThing`, see [PICTURES.md](PICTURES.md).
* `placeOf(note)`: where its head is, in CSS pixels, and how far the lines are apart. `undefined` if its line is not shown. Ask again at `placed`.
* `lineOf(note)`: the same for its line: its ends, the clef, and the free room below. `room` (`GameKind`) asks for more of it.
* `behind` and `before`: append your own elements, and move them by `transform` or CSS, which costs least.
* `backdrop`: between the sky and the layers of the landscape, for what belongs to it, as the river of *Stepping stones*. It is as wide as the screen; `edge` tells where the coordinates of `placeOf` begin.
* `landscape`: the name of the landscape. **What a game draws of the land itself must fit into all five:** in `backdrop`, the colour `var(--ground)` is that of the ground, as for the hills of *Echo valley*. In the snow of worlds 4 and 5, the stage has the class `game-snowy`: there the river has a white bank, the climbing tree hoar frost, and *Snowed tracks* needs no snow of its own on the ground.
* `say(text)`: a short text at the top. It goes before what the page tells there, so take it away with `say("")`. The voice says it, too, as soon as nobody has to be heard: [VOICE.md](VOICE.md). So use only phrases of `SAYS`, which are `says` in `src/texts/en.ts` ([how to add a text](LANGUAGES.md#how-to-add-a-text)), at most four in a game, and better none where a picture tells it. The next try waits until the fox has finished.
* `again()`: only in ear games, sounds the call once more. `press(key, event)`: a finger touched something which stands for this key. `choose(witness)`: a finger chose one of the witnesses of *The swapped bars*, or a picture of *The unknown song*; there, `choose(picture, true)` takes it as the answer.
* `growFox(height)`: only when nothing is to be read any more. The notes disappear, and the fox is so high until the next try. Name in `large` (`GameKind`) which movements and things are shown larger, so that they are sharp.
* `mark(note, "class")`: gives a note head a CSS class.
* `help` (over the meadow) and `heard` (in the upper right corner) belong to [the help](#the-help) and to [the tone heard last](#the-tone-heard-last). A game does nothing for them, and puts nothing there; only [Climbing tree](#climbing-tree) shows its way on the keys in `help`.

Whoever plays without the microphone gets a few keys to tap at the bottom of the screen (`src/game/screenkeys.ts`), without names: the range of the song, or of both hands. From about 14 white keys on, they get up to the full width, and the hands go behind their button. On a phone, 25 white keys (the widest song) are about 32 pixels wide each, so tapping them is only a makeshift; a digital piano is the way for world 5. They always look the same and never tell which one is right. In ear games they are always there, as nothing else shows which key is meant, and a touched key sounds. A game without notes may tell with `foxHeight` how high the fox is.

The stage itself lets the missed note glow (with a ring, so not only by colour), puts dots around what we want to hear once more, and makes the notes pale which are not to be played now.

## Into the levels

A game which is written comes into the levels by **one new file**, `src/level/offers/<name>.ts`. By merely being there, it is offered; there is no list to change. Two who write games at the same time so touch no common line.

1. **The name** stands in `PLAN` already (`src/progress/plan.ts`), with its sublevel, what it is played with, and its first level ([the table](WORLDS.md#which-game-comes-when)). Its name for the screen is in `level.names` of `src/texts/en.ts`, too.
2. **Write the game** in `src/games/<name>.ts`. What the fox says in it, take from `SAYS` in that file itself, e.g. `export const BEAR_SAYS = { won: SAYS.well };`, and not from `src/texts.ts`.
3. **Write the offer:**

   ```ts
   // src/level/offers/bear.ts
   import { BEAR_SAYS, sleepingBear } from "../../games/bear.ts";
   import { rhythmOf } from "../../music/parts.ts";
   import type { Offer } from "../offers.ts";

   export default {
     picture: { things: [["bear-asleep", 0.5, 0.9, 0.7]], notes: "", claps: true },
     says: BEAR_SAYS,
     fits: (song) => …,                  // only if not every song will do
     make: (song) => ({ game: sleepingBear, rules: { kind: "clapping", song: rhythmOf(song) } }),
   } satisfies Offer;
   ```

   `picture` is what a child chooses by, without reading: it must look different from the other games of the sublevel. `signs.ts` has notes, a staff and a river; `songparts.ts` what one takes from a song.
4. **Look at it:** `games.html` has it in its list, with any song; `index.html?level=1-07` opens its level, and `&watch` writes what it is told into `gameEvents`.
5. **Test it** in a file of its own, `test/<name>.test.ts`. `test/plan.test.ts` makes each game from each song for which it is offered, and counts its phrases (at most four), without a change there. Which games a level offers: `gamesIn(sublevel, song, way)` in `src/level/games.ts`; so the robot finds a new game, too.

* **A new phrase** for the fox goes into `says` in `src/texts/en.ts`, and needs a file of the voice ([VOICE.md](VOICE.md#changing-a-text)). That is a common place: better none.
* **A big adventure** needs the rules of the kind `concert`, or level 10 brings no ★★ and ★★★. How to: [The big adventures](#the-big-adventures).
* **The fox's own song** has the sublevel `extra`: it is beside the way, and nothing waits for it.
* **Another first level:** change `from` in `PLAN`; a test sees that no level gets two new games. The first game of a sublevel has to stay the first, as what was begun in it is kept under the name of the sublevel.

## Pause

The button, Escape, a page in the background, a phone call, and a phone held upright (if the game does not say `upright`, or the notes do not fit) all pause: nothing counts, all sound stops, and the same try begins again with its count-in. Only the turned phone goes on by itself; it is noticed also if its automatic rotation is off ([LEVEL.md](LEVEL.md#turning-the-phone)). The card shows large pictures: go on, from the beginning (with `onAgain`), and out of the game.

## While it loads

Below "The fox is coming …" a ring turns, and tiny words tell what is going on: opening the microphone, loading the piano model (how many MB of 28), loading the program which runs it, starting it, loading the sound and the pictures. They come from those who do it (`Step` in `src/game/waiting.ts`), never from a timer, and are not spoken. The ring turns by CSS alone and only by its `transform`, so it goes on while the page hangs; with less motion, it grows paler and darker. "Hello, piano!", the screen of the level and `index.html` have the same ring. Whoever adds something that takes longer than half a second uses `createWaitingSign`.

`node tools/game/waiting.mjs` tries it in Chrome, also with a slow and a broken connection. On 2026-12-29, at load 7 to 11, the page was made to hang for 2 s: the ring still had 119 pictures, 33 ms apart at most.

## What is where on the screen

`src/game/stageplan.ts` shares it out, and the notes come first:

* The landscape gets 20% of the height, or less, down to 5%, if the notes would get clearly smaller, be fewer, or lose their fingers. When there are less than 72 pixels, only the strip in front looks in from below, as the flowers of the meadow.
* On a phone there is one phrase at a time; in the concert, and on larger screens, all of the song.
* **Two staffs above the keys to be tapped**, on a phone sideways: the keys need 52 pixels, and must cover no note and no finger. So the music gets no more height than what is drawn needs (`tight` in `layout.ts`), and the fox stands lower, at the start on the clef. Then nearly all notes stay as large as without the keys. In a few bars of world 5 this is not enough: there the keys are only 44 pixels high, and the notes a little smaller, down to 9 pixels from line to line on a phone with the bars of the browser. At a piano nothing changes.
* The fox is 3.2 distances of the lines high, or less, down to 2.2, so that it covers neither a finger nor the next note. It stands a little right of the note head, so that the stem comes out between its tail and its head.
* The landscape moves slowly with the music, the music never. For people who asked for less motion, the landscape stands still, and the fox only changes its place.

## The help

`src/game/help.ts` is told the same as a game, and shows the picture of the keys and the two hands. **When help is due, only the rules say** (`showKeys` and `soundsFirst`, [REPETITION.md](REPETITION.md)). How much of it is shown is in `helpsteps.ts`, and where it stands in `helpplan.ts`, both without a browser.

| Game | Picture of the keys | Hands | Tone heard last |
|---|---|---|---|
| *Stepping stones* | After three wrong keys at a note, without fingers | No: drawn notes have no fingers | Yes |
| *Climbing tree* | The same. Before that, the way on the keys, which the game draws itself: [Climbing tree](#climbing-tree) | No | Yes |
| *Goose chase* | As in *Stepping stones* | No | Yes |
| *Snowed tracks* | After three wrong keys at a note, or when a piece went wrong four times. Before that, less snow falls | No | Yes |
| *The run*, and any other game with `kind: "song"` | From the 6th try of a phrase | Yes, if the song has fingers and `fingers` is on | Yes |
| The concert | As in *The run* | Only together with the keys | Yes |
| *Hide and seek* | The keys to tap, always and without signs, also with a piano | No | No: the fox runs to it |
| *Echo valley* | The first key always, the others after three wrong keys | No | No |
| *Fox detective* | At the 7th try of the same riddle; in cases 4 and 5, after three wrong keys at a note | No | Yes |
| *Hurdles*, *Sleeping bear*, *The raft*, clapping games | No | No | Yes, a clap |
| *Listen* | No | No | A loudspeaker: nobody listens |

**A new game gets all this from its `kind`** (`helpFor`). It has nothing to call. Only an ear game without a `song` puts its keys to their place itself.

**The picture of the keys** has two parts: the whole piano with its 88 keys, small, and below it the part which is needed, large. A frame and a beam of light join them, so the child finds the place by the groups of black keys.

* The key to play has a dark disc with the finger in it, and an arrow on the small piano. The other keys of the phrase have a small ring. So nothing depends on colour.
* It goes away step by step: first the next key is shown, and the fox plays first; then only which keys the phrase needs; then nothing. Only then can the phrase be won. This fits what Winstein et al. (1994) found about guidance, see [REFERENCES.md](REFERENCES.md#learning-and-practising).
* **Keys to tap, or a picture?** Without a microphone, the large part is the keys to tap, and the signs lie on them only while help is due. At a piano, it is a picture, comes only with the help, and takes no taps.

**The hands** are seen from above, as one sees one's own. The finger to use is stretched out, orange, and has its number on a dark disc. A hand which the song does not need rests, pale. In the first third of the phrases they are clear, in the second pale, then gone; when the keys are shown, they are back. They are our own drawing, in code (`hands.ts`).

**If there is little room, the notes win.** The help stands only on the ground, below the notes. On a phone it asks for a little more ground, and gets it only if no note gets smaller and no line is lost. If the hands do not fit, or only the small piano does, there is a button with a hand beside the pause. It pauses the game and shows both large, the keys only when they are due. Then the same try begins again.

## The tone heard last

`src/game/heardcorner.ts`; what it shows is decided in `lastheard.ts`, without a browser. It tells what was heard, and never whether it was right: always the same brown, with the same little movement.

| Shown | When |
|---|---|
| An ear, some keys or two hands | Nothing was heard yet. The picture tells how one plays: at a piano, on the keys, by clapping |
| The name of the key, with its octave small beside it for an adult | A key was heard; up to four struck together |
| Two hands | A clap |
| A wave | Something sounded, and 0.6 s later we still cannot tell which key |
| A loudspeaker | The game sounds itself or is late, so nobody is heard now |

If the rules take a soft tone for the right one, or say aloud "that was E", the corner shows the same key.

To try all this, choose *As after five mistakes* on `games.html`.

## Stepping stones

`src/games/steppingstones.ts`; which notes it asks for is in [REPETITION.md](REPETITION.md#notes-drawn-by-lot).

* The stones and the river lie behind the staff, which stays as it is engraved. All of them are pale.
* The fox starts on the near bank, stands on the last stone reached, and goes ashore on the right. For each phrase won without a mistake, a water lily opens.
* At a wrong tone it wobbles on one leg and the water splashes. The heard note appears beside the right one as a dashed outline without a stem, with an arrow up or down, and the right one gets a ring. So nothing depends on colour. The words are chosen in `wrongtone.ts`.
* At "unsure", the fox stands still, and there is only a dotted ring and a kind word.
* The stone and the splash are paintings, from `tools/things/make.py`; the stone is a paler copy, see [PICTURES.md](PICTURES.md#in-a-game). The river and the lily are still painted by a program, `tools/stones/make.py`.

## Climbing tree

`src/games/climbingtree.ts`; which notes come is in `climb.ts`, the way on the keys in `keyway.ts`, the tree in `tree.ts`. The staff is a trellis on a tree, with a pale lath under each line. The child reads how far it is from the note on which the fox stands to the next one: the same again, a step, a skip, or a leap. There are 5 climbs of 8 notes, or 6 with both hands.

**How it differs from *Stepping stones*:** there, all notes lie in the river and each one is read by itself. Here

* **the first key is given.** It is shown on the keys, as only the way from there is to be read. So the low notes of the bass clef need no names;
* **only the next note is there.** It comes out when the fox stands on the last one. So the two notes which count are the last ones on the staff. Reading ahead is for other games;
* **the distances are drawn by lot,** and not the tones. If a skip down was wrong, skips down come more often.

**Which distances** (all our choice):

| Climb | Worlds 2 and 3 | Worlds 4 and 5 |
|---|---|---|
| 1 | The same again, steps | Also skips |
| 2 | Also skips | Also the smallest leap of the song |
| Later | Also the leaps of the song, one after the other | The same |

* A leap is what the song has between two notes of one hand, but at most a fifth in world 2, a sixth in worlds 3 and 4, and an octave in world 5. In one climb there are at most two kinds of leaps.
* Each distance of the climb comes at least once. At least two ways lead down, and the last note is the highest one. A climb lies within an octave.
* The trellis has all lines and spaces between the lowest and the highest note of the hand, also those which the song leaves out, or a step would lead nowhere. There are no signs but those at the clef. So each song will do, and there is no `fits`.

**The help tells the distance first, and the key last:**

| Wrong keys at a note | What is seen |
|---|---|
| 1 | The heard note with its arrow, as in *Stepping stones*, and stairs from the height of the fox to the note: one stair for each line and space |
| 2 | Also the way on the keys: a ring on the key where the fox stands, and one hop for each stair |
| 3 | The key itself, as in all games |

* In the first climb, the stairs are always there, and at its second note also the hops. This is how a child who cannot read learns that a step on the staff is one on the keys.
* The way on the keys stands where the help stands, and looks like it (`PianoPicture`, in `stage.help`). When that is due, it goes. It is the only game which puts something there.

**At a wrong key** the fox wobbles, and leaves fall from the bough. At "unsure" it pricks its ears, with a dotted ring.

**What is won:** after each climb the fox gets up on the bough. If there was no mistake, a flower at the top becomes an apple; the shape differs, not only the colour. When all are ripe, they fall down, one for each friend.

**Where the keys to tap need all the width,** the fox starts on the top of the clef, as in *The run*, and not on the grass, which is behind the keys.

**Less motion:** the apples lie there at once, no leaves fall, and the fox only changes its place.

## Goose chase

`src/games/goosechase.ts`; which notes come and how the geese run at the end is in `chase.ts`, how the time is measured in `src/judge/pace.ts`. The goose runs ahead on a way below the staff, stops below the note which is to be read, looks back, and waits. The fox follows on the notes. There are 6 phrases of 8 notes, and the hands take turns from phrase to phrase.

**How it differs from *Stepping stones* and *Climbing tree*:** those teach what a note is, and how far it is to the next one. This one is about reading many notes in a row, so

* **the notes are mixed:** the tones of the song, and all which the hand knows from before (`KNOWN`: right C4 to D5, left G2 to D4; those which have a sign at the clef only if the song has them). A phrase lies within an octave;
* **all notes of the phrase are there,** so one can look ahead, and nothing covers them: the goose is below, and the fox on what was played;
* **a note which took long comes more often,** and not only one which was wrong;
* **the time is measured**, but nobody sees it before the end.

**Nothing hurries the child.** The goose never goes on by itself, and nothing on the screen moves faster or slower than the child plays. We thought of a goose which runs at yesterday's pace beside the notes, and left it out: that would be a clock which one can lose against.

**The two geese at the end.** The goose of today runs over the meadow, with the fox behind it. Above it runs that of an earlier day, pale and with a moon; today's has a sun. Their times are as the two paces are, the slower one at most 1.7 times as long. Who is there first turns round and waits. **Then the same happens, whoever was first:** all hop, and the goose of today gets a wreath of the daisies.

| | What is seen |
|---|---|
| The first day | Only the goose of today. The next day, it is the one with the moon |
| Faster, or slower | The one or the other goose arrives first. No word tells it |
| Less than a fifth apart | Both arrive together, as chance alone makes such a difference |

* **Which day:** the last one before today, never today. First of the same level, else of the same world: songs of other worlds have other notes. So the first chase of a world has no moon.
* **The same way to play:** microphone, digital piano and keys on the screen are never compared with each other.
* What is measured, and why it is fair: [REPETITION.md](REPETITION.md#the-pace). What is kept: [LEVEL.md](LEVEL.md#what-is-kept).

**After each phrase** the fox jumps down to the goose: caught! It is a game among friends, as the fox never stole her. If there was no mistake, a bud at the top becomes a daisy; the shape differs, not only the colour.

**At a wrong key** the fox wobbles, the goose hops up startled, and the heard note stands beside the right one, as in *Stepping stones*. At "unsure" the fox pricks its ears, with a dotted ring, and the goose just waits.

**Less motion:** the goose changes its place at once. At the end, each goose appears at the finish when its time is over, so one still sees which one was first.

## Snowed tracks

`src/games/snowedtracks.ts`; which pieces of the song come is in `tracks.ts`, where the snow lies in `drifts.ts`, the fox of snow in `snowfox.ts`, and the rules in `src/judge/snow.ts`. It snows on the staff. What was played disappears, with a paw print of the fox on the snow, and then the note to be played now, too. There are 5 pieces.

**How it differs from the other reading games:** there, the note to be played is always to be seen. Here the eye has to be ahead of the hand, as that of a good reader is.

**The pieces are real music:** what comes next can be foreseen in music, and looking ahead is of use there. Each has whole bars of a phrase with 6 to 10 strikes, or 5 to 9 with both hands, and is alone on the screen, so it is large also on a phone. They are drawn by lot, so nobody can win by knowing the last game by heart. Left out is where nearly the same comes again and again, as the bass of *Amazing Grace*; then the right hand has the piece.

| Piece | World 4 | World 5 |
|---|---|---|
| 1 | Right hand; only what was played | Right hand; every other note |
| 2 | Left hand; every other note | Left hand; each note |
| 3 | Right hand; each note | Both; each note |
| 4 | Both; each note | Both; each note |
| 5 | Both; each note | Right hand; each note, and also the one after it |

* **When it falls:** on a note when the one before is struck. The first note is never covered, and nothing hurries the child before it.
* **Two at once** come only for one hand: one keeps two keys in mind, but hardly two chords.

**Nobody is ever stuck.** The snow over the note melts

* at a wrong key. The heard note stands beside the right one, as in *Stepping stones*;
* at "unsure". That costs nothing, and the time does not count;
* after 8 seconds (`MELTS_AFTER`): the fox digs. Once in a piece this is free. From the second time on, the piece comes again later.

After the snow had to go at two notes, it falls only on what was played, until the piece is over. **Each time a piece did not succeed, it comes back with one step less snow**, at last with none on what is to come. So whoever never looks ahead gets to the end as well, only later, and whoever waits each time does not win by it.

**What the snow must not tell, and must not hide.** It is as high as the staff, wherever the note was, and a little more, so it does not tell how high the note is. A note far above or below the staff just disappears. The snow ends before the next note and its accidental, and goes on over tied heads. Beams and slurs belong to no single note and would stay, so the pieces are written without them: each eighth has its own flag.

**To be seen on pale paper:** the snow has a dark blue edge and a wavy top. The note to be played now has a thicker edge. Over what is to come there is a crystal, over what was played a paw print. So nothing depends on colour.

**At the end:** for each piece won, a dashed circle at the top becomes a snowball. The five roll down and become a fox of snow, and the mouse, the rabbit and the hare come to see it. All but the animals is drawn in code.

**Less motion:** the flakes stand still, and the snow is there or gone at once. The balls lie at their places at once.

**A phone held upright** asks to be turned, as two staffs do not fit there, and nobody should have to turn it from piece to piece.

The amounts of snow, the 8 seconds and the lengths are our design. No child has tried them.

## Hurdles

`src/games/hurdles.ts`; which hurdle stands where, and when the fox runs and leaps, is in `course.ts`, without a browser. The rules are those of [clapping](REPETITION.md#clapping).

**Where things are.** The rhythm stands on one line, as it is engraved. Above the stems is a path in the grass, on which the fox runs from left to right, over the notes. A hurdle stands exactly over the head of its note; a brook begins there. Below the heads are the answers to the claps. So nothing ever covers a note, and nothing lies behind one but the paper.

**Why the note tells when to clap, and not the hurdle:**

* Nothing comes towards the child. All hurdles of the phrase stand still from the start, as the notes do, and the child has the count-in to read them. Only the fox moves, and far behind it the meadow.
* The fox runs by the engraving, where a half note is only about 1.4 times as wide as a quarter. So the way to the next hurdle does not tell the time; the notes and the beat do.
* The hurdles say less than the notes: a dotted quarter has the same one as a quarter, and at a rest there is nothing at all.
* All answers are at the note, so the eyes stay there. Nothing is said while the child claps; the words come after the phrase.

| Note, in beats | What stands there | In the air |
|---|---|---|
| less than 1 | A small hurdle | 0.66 of the note |
| 1 to less than 2 | A hurdle | 0.56 beats |
| 2 and more, also a whole or a tied note | A brook. The longer the note, the wider it is | Until 0.44 beats before the next note, at most 2.4 beats |
| a rest | Nothing: the fox runs on, and nobody claps | |

There is one leap for each clap, also at a whole note. We did not put stones into its brook, as the fox would then leap on 2, 3 and 4, where nothing is to be clapped. After 2.4 beats it lands and runs on, as in a longer flight it would only hang in the air.

**Time: the fox leaves the ground by itself when the note is due**, whether somebody claps or not. The game hears of a clap only later: from the clap to its answer on the screen, we measured 0.24 s (0.18 to 0.30 s). If the fox waited for that, it would always leap after the beat, and a child who follows it would clap late; between two eighths at 120 there are only 0.25 s. The same holds for keys and taps, so that the game looks the same for all, although their answer comes at once. What came of the clap, one sees afterwards:

| | At the note | Above it |
|---|---|---|
| Right | A paw print, mostly while the fox is still in the air | |
| Too early, too late | A little star left or right of the note, with an arrow to it | The hurdle falls, or the water splashes, and the fox slides on, startled |
| No clap | An empty ring | The same |
| A clap where no note is | A star, struck through, where it came | The fox slides |
| Not sure, or forgiven | A dotted ring in blue; for a clap too many, nothing | Nothing: the hurdle stays |

* A missing clap is only sure about half a beat after the note, so the hurdle falls when the fox is over it. It seems to have touched it with a hind paw.
* The fox never stops within the phrase, as the rhythm goes on to its end. It slides for at most 0.9 beats, and is up again for the next leap.
* After the phrase, the words tell of the first mistake. Then comes the count-in again, and the missed note glows.
* When the game sounds the rhythm first, the fox shows it with the knocks.

**Lines:** if a phrase needs several, as on a phone held upright, the fox runs out on the right and comes in on the left of the next one, one beat before its first note. There, the words are at the bottom, over the meadow.

**Less motion:** the meadow stands still, and the fox stands at each note from its time on.

**Without a microphone**, the space bar, any other key which is a tone, and a tap anywhere on the screen are claps.

A game along a rhythm asks for its room with `track` (`GameKind`), and `fox.follow` takes a whole way of runs and leaps at once. `fox.trip` lets the fox slide on it.

## Sleeping bear

`src/games/bear.ts`; where the bears sleep, when the fox hops, and which clap was in a rest, is in `cave.ts`, without a browser. The rules are those of [clapping](REPETITION.md#clapping), as in *Hurdles*. What is new is the rest: silence is played, too.

**Where things are.** Above the stems is the hall of a cave, as wide as the screen. The fox hops through it from note to note. Over each rest sleeps a bear, and the longer the rest, the larger the bear. Below the notes are paw prints, as in *Hurdles*, and below each rest an empty moon with a dashed edge. So a child sees from the start that something belongs there.

**Time:** the fox hops by itself when a note is due, for the same reason as in *Hurdles*. In a rest it does not move at all, and the bear breathes a "z" for each beat of it.

| In a rest | Below it | The bear |
|---|---|---|
| Quiet | The moon is full and golden, as soon as the next note is answered | Sleeps on |
| A clap | A star, struck through | Grunts and turns over, and the fox wobbles. It stays awake until the try is over |
| Not sure, or forgiven | A dotted ring in blue | Sleeps on |

The other mistakes have the signs of *Hurdles* at their note, and the fox stumbles. When the phrase comes again after a clap in a rest, the rest glows, and not the note after it.

**The fox says "Shh!"** after a try whose first mistake was a clap in a rest, so just before the next one. Never in the rest itself: there it would sound into the clapping of the child, and break the very silence which it asks for. For a note which came too early it says "Too early!"; "too late" has only its sign, as a game has at most four phrases, and here one learns to wait.

**A late clap never wakes the bear.** Only what the judge calls "too many" can, so a clap up to half a beat before or after its note is "too early" or "too late". Of the others, one within a quarter of a beat of a note is a clap struck twice (`silenceAt`), and is told as in *Hurdles*.

**Which rests have a bear:** all from half a beat on; those next to each other are one. At the end of a phrase, a rest needs more than half a beat, as the judge has finished before. They are found by the silence between the notes (`silencesOf`), and not by `rests` of the song: with two hands, one hand often rests while the other one plays, and nobody is quiet then. `Stage.restsBeside(note)` tells where the rests are drawn. If a rest goes on in the next line, there is a bear in both.

**It is offered** if at least two phrases have such a rest. From level 1-07 on, these are 1-07, 2-01, 2-06, 2-07, 2-09, 2-10, 3-01, 3-06, 5-01, 5-03, 5-05 and 5-06. In a phrase without a rest, the fox hops through the empty cave.

**Less motion:** the bears do not breathe, and the fox stands at each note from its time on.

## The run

`src/games/therun.ts`; when the fox runs and jumps, and what an answer looks like, is in `way.ts`, without a browser. The rules are those of [the song](REPETITION.md), nothing is added.

**Tone and time are two things, at two places,** so that a child sees which of them was right:

| | On the staff: the key | Below the staff: the time |
|---|---|---|
| Right | A pale flower opens behind the head | A paw print |
| Wrong key | The heard note as a dashed outline with an arrow, as in *Stepping stones* | A paw print, if it came in time |
| Too early, too late | The flower, if the key was right | A little star left or right, with an arrow, as in *Hurdles* |
| The beat waited | The flower | Only the outline of a paw print |
| Missing | Nothing | An empty ring |
| Not sure, or forgiven | A dotted ring in blue | Nothing, or a dotted ring in blue if only the time was not sure |

With two staffs, the signs of the time stand between them. The shapes differ, so nothing depends on colour.

**The fox lands when the note is due, and goes on when it was answered.** The microphone answers about 0.35 s after the strike.

* If the fox landed only then, it would always be late, and a child who follows it would play late. So it lands by itself, on the beat, and the flower and the paw print come under it a moment later.
* If it also left by itself, as in *Hurdles*, it would be gone when the beat has to wait for a late tone. So it stays until the answer, and balances while the beat waits. What is left of the note is enough for the way: at 80 beats a minute, 0.4 s of a quarter.
* Notes which follow in less than 0.6 s leave no time for that: there it jumps on by itself, and comes back if the beat has to wait.
* To a far note it runs on the level first, and leaps at the end. To the next line it runs out on the right, and comes in at the clef.
* It starts on the top of the clef, and so covers nothing while the child is counted in and reads.

**At a mistake** the fox stumbles, and after 1 s jumps back to the start; the words come only now. At "not sure" it pricks its ears, and goes on. **Without the beat**, when single notes are looked for, it stays off the note until this was found. When the game plays the phrase first, the fox shows it.

**A phone held upright:** `upright` in `GameKind` allows it. All lines of the phrase have to be on the screen, otherwise the game asks to turn the phone, as with two staffs.

**Less motion:** the fox only changes its place, on the beat, and nothing opens or fades.

## The mill

`src/games/mill.ts`; the tune with its rests is made in `millsong.ts`, without a browser. The rules are those of [the song](REPETITION.md), and the fox runs as in *The run*. What is new: **the rests are clapped, while the notes are played on the piano**. A child does both, or one plays and another one claps. Nobody is asked how many they are: whoever claps, claps.

**Where things are.** Below each rest are two clapping hands, until the rest is answered; then its flower and its paw print are the same as those of a note. At the top stands the mill. Each right tone turns its wheel, and each clap drops a sack of flour into the next empty outline. So a rest does as much as a note, and one sees from the start how many claps a phrase needs. When a phrase is won, the wheel goes round, and loaves stand in the place of the sacks: one for each phrase won, and an outline for each one to come.

| | At the note or rest | The mill |
|---|---|---|
| Right | Flower, and paw print if in time | A tone turns the wheel, a clap drops a sack |
| Late | The beat waits, as in *The run*; the outline of a paw | The wheel stands still meanwhile |
| A key at a rest, or no clap | An empty ring in the lane, and the fox stumbles | The wheel creaks to and fro; the outline of the sack stays empty |
| Not sure | A dotted ring in blue, the fox pricks its ears | Nothing |

**Which rests** (`millSongOf`): only the tune is played, so the right hand, as the other one has to clap. The tunes of worlds 4 and 5 have few rests, so we make some. All tones which are left begin where they did, so the song is still to be known:

1. The rests of the song, from half a beat on.
2. A note of two beats or more ends one beat earlier. What is held by a tie ends before its last note.
3. If a phrase has fewer than two claps even so, a tone of one beat which only repeats the one before it is clapped, as in the song *Bingo*.

Each sign is clapped once, where it begins, however long it is. Phrases without any rest are left out. **It is offered** if two phrases and four claps are left: from 4-05 on everywhere but in 4-08, 4-10, 5-02 and 5-08. As it is not the whole song, it brings no star.

*Sleeping bear* teaches the opposite: there, a clap in a rest wakes the bear. In both, a rest has its exact time. Whether that confuses a child, we do not know yet.

**A clap or a tone?** The two listeners of the page were made for one of both ([CLAPS.md](CLAPS.md)). Tried with `tools/claps/betweenkeys.mjs`: four recorded pianos, and between their tones claps which we made up, from 12 dB softer than a tone to 6 dB louder, half of them over a tone which still rang:

| What came | How often | A sound, but no tone | Clap finder: a clap | An unlikely tone | A clear tone | Nothing |
|---|---|---|---|---|---|---|
| A clap | 96 | **91** | 53 | 4 | 0 | 1 |
| A thump | 24 | 20 | 0 | 4 | 0 | 0 |
| A key instead | 24 | 0 | 0 | 2 | 22 | 0 |
| Nothing | 24 | 0 | 0 | 0 | 0 | 24 |

So the clap finder is not used here, as it misses almost half of the claps between tones. The piano is listened to as in each song, and **at a rest, any sharp sound which is no tone is the clap**: also a slap on the knee, or a stamp. What that means for the judge: [JUDGE.md](JUDGE.md#keys-and-claps-in-one-passage).

**What this does not prove:** real hands, rooms and phones were never heard. The claps were noise which we made up, and there are no recordings of claps on this computer. Known to be weak:

* A sound of the room can be taken for the clap, e.g., a word at the right moment. Then a sack falls which nobody has earned. In the recorded pieces with noise, this was so at 5 of 900 moments, and at none of 370 while somebody talked.
* A clap at the same moment as a key is not heard. Nothing asks for that.
* On a **digital piano over a cable**, the microphone is off. Then one claps with a tap on the screen, or with the space bar.

**Without a microphone:** a tap anywhere on the screen but on its keys and buttons is a clap, also from a second child at the same time, and so is the space bar.

**It says** "Clap along!" at the start, "Listen!", "Once more!" and "Well done!". Without the beat, it says "Clap along!" only if the clap was missed. When the fox plays first, it knocks at the rests.

**Less motion:** the wheel is at once at its next place, which is never that of another paddle, and nothing falls.

## Listen

`src/games/listen.ts`. The first sublevel of a level: the child hears the song before it reads or plays it. Nothing is judged, and it cannot be lost.

| Time | Tempo | What sounds | Who is there |
|---|---|---|---|
| 1 | Slow, as for the first star | The tune | The fox |
| 2 | The same | The tune. "Clap along, if you like" | Four friends hop with each note, as if they clapped |
| 3 | That of the song | The tune with the band. "Sing along" | Each friend hops with what it plays |

* **Tune and notes belong together:** the fox lands on each note just when it sounds, and a flower opens behind the head and stays. These are the same pictures as in *The run*, so the child knows them when it plays itself. The lines stand still: when one was left, a later one takes its place.
* **The microphone is off.** While the game sounds, it could not tell the claps from the game anyway ([BEAT.md](BEAT.md#who-has-the-turn)). So nothing is said about claps or singing, neither good nor bad, and it needs no permission and no download.
* It takes about 80 seconds with the song of level 1. Whoever leaves goes on at the same time later.
* If a song changes its tempo, all of it is played at the first one, as a `Beat` has only one. No song does so yet.

## The fox's own song

`src/games/ownsong.ts`, with its rules in `src/game/ownsong.ts`. The fox asks with two bars, the child answers with two of its own, on any keys. Then the notes of the child stand on the staff, and the fox jumps along on them while its friends hop. It teaches inventing, and seeing one's own music written. Nothing is judged, so nothing can go wrong.

| Step | What happens | It is over |
|---|---|---|
| `ask` | The fox plays its two bars. Below or beside them, two empty bars wait | When it has sounded |
| `answer` | "Your turn!" For each tone, a flower opens in the empty bars, and the fox jumps on it | See below |
| `back` | Both sound together, now written as notes | When it has sounded |
| `choose` | Pictures: **+** for a new one, the kept songs, and back to the level | By a tap |

Whoever has kept songs already begins at `choose`.

**The turn of the child begins with its first tone,** whenever that comes: no beat and no count-in. It ends (`src/judge/turn.ts`)

* after 4 s of silence, or up to 7 s for who plays slowly all the time;
* one second after the two bars are full: 8 tones with quarters in 4/4;
* with the button ✓, which is there from the first tone on.

If nothing comes for 12 s, the fox asks the same once more, twice at most, and then just waits. Noise and claps count as nothing. A pause begins the same step again.

**How it becomes notes** (`src/music/ownsong.ts`, `writeDown`). Nobody was counting, so the beat of the fox does not matter much. We look for the beat in which the tones are simplest: as few as possible off the beat, and not too far from the tempo of the fox. All our numbers there are our own choice.

* **Quarters and longer,** and eighths only if the song of the level has them. No ties: a note ends at the bar line. The microphone does not tell when a key is let go, so a note lasts until the next one of its hand.
* **A pause to think** counts at most three times the usual step, so it does not become a long rest.
* **No tone is lost,** unless there are more than fit: then the first ones stay. Of a whole palm, three keys of each hand stay.
* **The microphone:** below a certainty of 0.5 a tone is left out; the same key within 0.12 s was heard twice; and what may be an overtone of a key struck with it needs 0.9. With two recorded melodies of 160 tones each (`tools/decision/listen.mjs`, a Yamaha in quiet and a Knight in a room), 90% and 94% of the tones were written, and 2.5% and 0% too many; with 0.7, only 84% and 86%, and as many too many. 150 s of talking gave no tone. With several keys in both hands at once, it was only 65 to 73%. Singing was not tried. 👤 At a real piano, nobody has tried it yet.
* **One staff,** as long as it is easy to read there: the treble down to A3, the bass up to E4. Otherwise two, divided at the middle C. The question keeps its clef, whatever the child plays.
* **3/4 or 4/4:** two bars of 2/4 or 3/8 would be over at once, so those levels have 4/4 and 3/4, and 6/8 has 3/4.

**The question** (`src/music/question.ts`) is another one each time: tones of the tune of the level, mostly step by step, and at its end not the home tone, so that it sounds open.

**A phone held upright** shows it all, unless the child has played very much, or in both hands at once. Then the page asks to turn the phone, and plays it back after that.

**On the screen or the computer,** each key sounds, also several together. While the child plays, a flower is no note, as it is only later that we know how long it was: far below or above the staff it stays near it.

**The kept songs:** [SESSIONS.md](SESSIONS.md#the-own-songs).

## The concert

`src/games/concert.ts`. The last sublevel: the whole song on the piano, at its own tempo. It looks as *The run* does, and is judged by the same rules; after a mistake it goes on [from the current phrase](REPETITION.md#the-concert).

* **For each finished phrase, a friend comes** out of the grass, and stays whatever happens. So one sees that the phrase is safe. Its flowers stay, too. With more or less than four phrases, they come in even steps, the last one with the last phrase.
* **When all is played, the friends are a band** and play the song once more, with the fox on the notes: the mouse plays the tune an octave higher, the hedgehog the chords, the hare the bass, and the rabbit answers in the long rests. Then the notes go, all stand large in a row, hop for joy, and petals fall.
* What the band plays is worked out by `src/music/band.ts` for any song with one tune: for each half bar the chord (home, fifth or fourth) to which most of the tune belongs. 👤 Nobody has listened to it yet.

**Why the band is silent while the microphone listens.** We looked at three ways:

| | |
|---|---|
| Together with the child | The microphone hears the band as well as the child, and the network cannot tell whose tones they are. It would take the band for the child, or the child for nobody |
| In the rests between the phrases | The rests of level 1 last 1.1 s at 108 beats a minute. A piano was heard surely only 0.6 s after the end of a tone of the game ([Hide and seek](#what-we-measured)), and the child may come a little early, so hardly anything is left for the band. The song would become less sure to be heard just where the phrases begin. Many songs have no such rests |
| **After the song** | Chosen. Nobody has to be heard any more, so all may sound at once |

### The band plays along

**Only where no microphone listens:** over a MIDI cable, on the keys of the computer, and on the screen. `src/sound/accompanist.ts` plays it, `accompanimentOf` in `src/music/band.ts` works out what. The big adventures have the rules of the concert, so they have it, too.

| | |
|---|---|
| The count-in | Only the tick |
| While the child plays | A bass on the first beat of a chord, and two tones on the others; the tick goes on. No tune and no answers: the child could follow those instead of its own notes |
| The rests | The same goes on, so one hears where the beat is |
| A mistake, or a note left out | Silent at once. A missing note is known half a beat later, so not one more beat comes |
| After a mistake | Silent while the child looks for the notes, and whenever the game has slowed down to help. It comes back when all is played as written |
| The beat waits | The band waits with it. In the concert, it never does |
| The last note was right | The last bar is played to its end |
| A pause, or the piano is unplugged | Silent at once |

* **It never strikes a key which the child has at the same time,** nor one a semitone beside it. Where the child plays the bass itself, the band has none. Where less than half of what the child plays fits to one of our three chords (home, fifth, fourth), the band rests, as a wrong chord would sound like a mistake of the child. So in *Hot Cross Buns* it plays on every beat, in *Morning Mood* only on about every third. Each song has something.
* **In time:** it is planned 0.25 s ahead on the clock of the sound, by the same beat as the tick and the judge. If the page hangs for longer, a tone is left out, and never comes late. A loudspeaker which is late delays the tick and the band alike.
* **On the keys of the computer and the screen, the child hears its own tones** in the concert, also the wrong ones. Before, they were silent there, and there would be a band without a tune. In the other games in time they are still silent. A digital piano sounds by itself.
* **To switch it off:** in the pause of the concert, *With the band* / *Without the band*. The device keeps it (`piano-fox-band`). The keys sound either way.
* **How loud** it is: [SOUNDS.md](SOUNDS.md#the-band-beside-the-child).

**Tried** on 2026-12-30: `test/accompanist.test.ts`, and `node tools/game/band.mjs` on the built page in Chrome, by a computer child with a wrong key on purpose and a pause, at a load of 27 to 56. Played to the end: 1-01, 3-01 and 5-01 by a made-up digital piano and by the screen, the first two also by the keys of the computer; the race in 1-10 and the northern lights in 5-10 by the digital piano. Each tone of the band began on its beat, none was asked for too late, and after each mistake and in the pause all was silent. **Not tried:** a person who listens, a child, a real digital piano, a real phone.

**Why not with headphones and the microphone?** Then we would have to know that they are used, and a browser does not tell it reliably. We could ask an adult once, but we would not surely learn when they are pulled out, or lie on the piano; then the band sounds from the loudspeaker into the microphone. The child would also hear less of its own piano. And it would have to be very soft. We mixed the band into a recorded piano, *Hot Cross Buns* played without a mistake, and let the real network and the rules of the game listen (2026-12-30):

| The band is softer than the piano by | The child plays all right: what the game told | Nobody plays: tones of the band taken for keys, of 43 |
|---|---|---|
| No band | 17 of 17 right | |
| 10 dB | Stopped at the first note, "wrong" | 43 |
| 20 dB | Stopped at the second note, "wrong" | 43 |
| 30 dB | Stopped at the second note, "wrong" | 43 |
| 40 dB | Stopped at the fourth note, "wrong" | 42 |
| 50 dB | 17 of 17 right | 11 |

That was one recorded piano (*knight*) and one song, with the computer adding both sounds. How loud headphones are beside a child was never recorded here. So the band stays off with the microphone, and nothing is asked.

**While the band plays**, nothing is judged, the keys on the screen are gone, and a hearing which is behind does not matter. The concert is won before: whoever leaves now keeps it, and the band plays the next time.

**A phone:** sideways there are two lines of music, the later one always ready. With the keys on the screen they would lie on the lower line, so there it is one bar beside the next one. Upright, the bars stand below each other.

**Less motion:** friends are simply there, do not hop, and nothing falls.

**The delay:** if nothing is known of the device yet, a whole song may be heard as "a little early" or late. It is no mistake, but the child has to play it again. So open the concert with `kept.time` of an earlier sublevel of this child.

## The race against the hare

`src/games/race.ts`; what it shares with the other adventures is in `adventure.ts` and `stretches.ts` ([below](#the-big-adventures)). It takes the place of the concert in level 1-10, with *Ode to Joy*. The rules, the encore and the stars are those of the concert.

**Where things are.** The fox runs over the notes, as in *The run*. Below the notes of each line is a lane, on which the hare runs along. Each phrase is another stretch:

| Phrase | The lane | At a mistake |
|---|---|---|
| 1 | A brook, with a stone for each note | The water splashes |
| 2 | Hurdles | One falls over |
| 3 | The cave, where the bear sleeps, and the hare goes on tiptoe | The bear grunts and turns over |
| 4 | The open meadow, up to the chequered flag | The grass shakes |

What lies ahead is pale. A finished stretch gets its full colours and a flag with a paw print, and nothing takes it away. The mouse, the hedgehog and the rabbit come to watch, as in the concert.

**How the race is told:**

* **The hare is the beat.** It lands at each note when this is due, and never runs ahead. So who plays faster gains nothing, and who plays in time runs side by side with it.
* **It is a fair race.** After a mistake, the hare stops, looks back, and returns to the start of the phrase together with the fox. While single notes are looked for, it waits there. At "not sure" it does nothing but what the beat does, and nothing funny happens.
* **Nobody loses.** If the last stretch had no mistake, the fox is at the finish half a second before the hare, and stands higher on the podium. Otherwise both arrive together, and stand equally high. All else is the same: the flags, the band, the petals and the words.
* **Why only the last stretch decides:** a mistake at the beginning does not spoil the race, and it needs nothing kept. Who comes back in the last phrase after a mistake there still has its glowing note, so that is known, too. Who comes back only for the band finds both equally high.

**Encore:** the hare runs all of it once more with the fox, while the band plays. Only then it joins the friends.

**The lane needs no room of its own:** it is what *The run* has for the signs of the time, 2.2 distances of the lines, so no note gets smaller. The hare with its highest hop stays in it. Where the screen has more room, as on a computer, the lane and all on it are larger. The signs lie over the hare. On a phone sideways the hare is only about 20 pixels high.

**Less motion:** the hare only changes its place with each note, and nothing falls slowly or shakes.

## The badger's maze

`src/games/maze.ts`; where the paths lie, where they fork, and which stroke is the loud one, is in `sett.ts`, without a browser. It takes the place of the concert in level 2-10, with the *Surprise Symphony*, and has its rules, its encore and its stars. What it shares with the race: [below](#the-big-adventures).

**The story.** The badger walks in his sleep through his own sett, with a nightcap, exactly on the beat. The song is soft, softer, and then comes the loud chord. Nobody races and nobody can lose: the child leads him through.

**The maze follows the tune.** Below the notes lie paths on three floors. Where the tune goes up, the way goes up, where it goes down, the way goes down, and the same tone again stays on its floor. If three floors do not suffice, the way stays level, but it never leads the other way (`floorsOf`). So the picture says nothing which the notes do not say.

| | What is seen |
|---|---|
| A right tone | The lantern over the note burns, and the way to the next note gets its light: this is the right turn |
| A wrong tone, too early, too late, or none | The badger walks into the dead end of this note, still asleep. Two eyes open there in the dark, and something flies up. After 1 s, he goes back to the start of the phrase together with the fox |
| Not sure | The same as a right tone. Nothing funny happens |
| A phrase is won | Its earth gets its full colours, and the door at its end opens |

* **At each note is a fork.** Where the way turns, the dead end goes straight on, and the other way round. Where two notes are close together, there is no room for one: there he only stops.
* **The answer comes in time for the turn.** He is at the note when this is due, and leaves it about half a beat before the next one. The answer of the microphone takes about 0.35 s.
* **Five parts,** one for each phrase: roots, ladders, a cave with an echo, the bedroom, and the way out to the moon. What flies up in the dead ends differs, too.
* **The surprise:** at the first note with `ff` or `sfz` (`strokeIn`), here the low G at the end of the fourth phrase, the badger jumps up, his cap goes, and all eyes in the whole sett open. It is the lowest tone, so he stands on the lowest floor and has the most room to jump. He wakes up only if the stroke was no mistake. From then on he walks awake. A song without such a note has its surprise at the start of the last phrase.
* **The encore:** he has fallen asleep again, all lanterns burn, and the joke comes once more.
* **At the end the whole maze is seen,** also on a phone, where there were only one or two lines at a time: one long way with all lanterns, which lights up from its beginning to the moon. Upright, each phrase has two rows of it. It is behind the row of the friends. The badger stands on a mound among them, as he is none of the four.

**The lane is 3.2 distances of the lines high,** and not 2.2, as the paths lie above each other. The notes seldom pay for it: on a computer (1280 × 800), a tablet held sideways and a phone upright they stay as large. On a phone sideways the lines are 14 instead of 15 pixels apart, on a tablet upright 17 to 18 instead of 19.

**Less motion:** the badger only changes his place, wakes up without a jump, and the whole maze is lit at once.

## The rapids

`src/games/rapids.ts`; which hand plays on which bank, and where the raft drifts, is in `stream.ts`, without a browser. It takes the place of the concert in level 3-10, with *Fuchs, du hast die Gans gestohlen*, and has its rules, its encore and its stars. What it shares with the others: [below](#the-big-adventures).

**The story.** The farmers sing that the fox has stolen the goose, and the fox answers by playing their song. The hedgehog drifts down the river to them and gathers the feathers which she has lost on her way: they are the proof.

**The two staffs are the two banks, and the river flows between them, on each screen.** There is always room: the staffs have to be at least 5 distances of the lines apart anyway. So no note gets smaller, no line is lost, and a phone shows the same as a computer.

| | What is seen |
|---|---|
| The hand which plays | Its bank is green, with flowers, from its first note to its last one. The fox runs there |
| The hand which rests | The raft drifts on its side. When the hands change, it crosses the river |
| A phrase to come | At its end a post stands in the water, on which a feather hangs |
| A phrase is won | The hedgehog has the feather on his back, a lantern burns on the post, and the river gets its full colours |
| A mistake | A splash, a frog, a fish or a duck looks out of the water, and the raft turns round once. After 1 s it drifts to the start of the phrase, together with the fox |
| Not sure | The raft just goes on, as the beat does. Nothing funny happens |

* **Why the raft is on the side of the hand which rests:** there are no notes, and the fox does not hide it. In this song, played to the end on a computer and a phone, the hedgehog never came behind a note, and on the phone sometimes his white feathers and, for a moment, the logs. He passes behind the *f* in the river, which therefore has a pale edge.
* **The raft is the beat.** It glides evenly and is at each note when this is due, and its paddle strikes with each beat, as in [The raft](#the-raft). Who plays faster gains nothing.
* **Five parts:** reeds with water lilies, stones, mist, wild water, and the farm. On wild water, the raft rocks more.
* **The feathers tell how far one has come,** also on a phone, which shows only one or two lines: one for each phrase, or in even steps if there are more than eight.
* **How it differs from the race and the maze:** nobody runs ahead or behind, and there is no way to find. Something is gathered, and the picture is about the two hands.

**The finish is the same for all,** however many mistakes there were. The board of the farmers shows the goose, and the paw of the fox beside her. Then the paw falls off, and the feathers lead to the mountain in the snow. That is all we tell of her here: she is found only at the end of world 5. The hedgehog lies in the row of the friends with his raft.

**Less motion:** the raft changes its place with each note, does not rock or turn, and the paw lies on the ground at once.

**With other songs:** with one staff, the river is below the notes, as in the race. Where both hands play at once, both banks are green, the raft keeps to the middle, and is pale, as notes may stand before it.

## The sledge ride

`src/games/sledge.ts`; how the slope goes, where the brook is, and when who rises is in `slope.ts`, without a browser. It takes the place of the concert in level 4-10, with *The Can-Can*, and has its rules, its encore and its stars. What it shares with the others: [below](#the-big-adventures).

**The story.** At night, the mother of the fox and the mouse ride down through the village on a sledge, and follow the tracks of the goose in the snow. In each house somebody wakes up from the music.

**The slope lies between the two staffs,** as the river of the rapids does, so it is there on each screen. In each line, the sledge starts at the foot of the hill below the clef, goes up to the first note, and slides down to the last one.

| | What is seen |
|---|---|
| The left hand plays | The mother rises from the seat and pushes, and snow flies up behind the sledge. In [Mother and cub](#mother-and-cub), she is the left hand, too |
| The right hand plays | The mouse in front rises. In the band, it plays the tune, too |
| A phrase to come | At its end stands a house with closed shutters |
| A phrase is won | The shutters are open, the window is lit, somebody looks out, and the slope gets its full colours |
| A mistake | The sledge slides on into a heap of snow, and what stands beside the way gets a fright. They come out with white caps, and after 1 s they are back at the start of the phrase, together with the fox. The caps fall off with the first right note |
| Not sure | The sledge just goes on, as the beat does. Nothing funny happens |

* **The bumps lie between the beats,** so the sledge is down with each beat, also within a long note. It glides evenly and is at each note when this is due: who plays faster gains nothing.
* **Five parts,** one for each phrase: the hill with a snowman, the bumps, the lane with its cottages, the frozen mill, and the brook. The sledge flies over the brook at the widest gap between two notes, and lands before the next one is due.
* **How it differs from the others:** nobody runs ahead, nobody looks for the way, and nothing is gathered. It goes up and down, and there are two on it, one for each hand.
* **The riders are larger than the guests before:** on a phone sideways, the mother is 30 to 35 pixels high; the hare is about 20. The slope is only as high as leaves room for them (`roomOf`), so they never touch the staff above.
* **The tracks of the goose have a broad heel.** With a pointed one, they looked like arrows which point back.

**The finish is the same for all.** In the village, one window after the other gets light. In this light one sees the tracks: they lead up to the top of the mountain, where something green shimmers in the sky. There are no others beside them, so nobody has carried her: she went there by herself. More is not told here, as she is found only at the end of world 5.

**The can-can:** in front of it, all of them dance it in a row. Each has a skirt with frills behind it, and throws up a leg with a striped stocking. All of it is drawn in code, behind the pictures of the animals.

**Cheap to draw:** the slope stands still. Only the guest moves, by one `transform` for each picture, and the riders by two numbers which change only while one of them rises.

**Less motion:** the sledge changes its place with each note, nobody rises, the heap is there and gone at once, the windows and tracks are there from the start, and the legs stay up.

**With other songs:** with one staff, the slope is below the notes and nearly flat, and the mother rests, as there is no left hand. If no gap is wide enough, there is no brook.

## The concert under the northern lights

`src/games/northernlights.ts`; how high the lights are, their folds, and how the wing beats, is in `lights.ts`, without a browser. It takes the place of the concert in level 5-10, with *The Entertainer*, and has its rules, its encore and its stars. It is the end of the whole game. What it shares with the others: [below](#the-big-adventures).

**The story.** The goose is found, and nobody has stolen her: she has gone up to hear the northern lights. Now she conducts the last concert, and all who were met on the way come to it.

| | What is seen |
|---|---|
| A right tone | The light between the staffs grows on to the next note. It is as high as the tone, so the curtain has the shape of the tune |
| The beat | The goose trips along on the snow. Her wing is down with each beat, also in the count-in |
| Only the left hand plays | She flies up into the light, as the fox would hide her below |
| A phrase to come | At its end is a cave in the snow, with a dark star |
| A phrase is won | Somebody comes, one from each world: the woodpecker, the badger, the hedgehog, the mother of the fox. The mouse, the rabbit and the hare come on the grass, as in the concert |
| The last phrase is won | The bear, who has slept at its end, opens his eyes. He stays where he lies |
| A mistake | The light is shy: it goes behind the hill, and looks out from there with two eyes. It comes back with the next try |
| Not sure | The same as a right tone. Nothing funny happens |

* **The tune is the right hand.** Where only the left one strikes, the tone which still sounds counts, or the light would jump down at each bass note. Each phrase uses the whole height.
* **The night is pale where the notes are.** Between the staffs all is light blue, and the lights are pastel, as black notes have to stay easy to read. The dark sky comes only when nothing is to be read any more.
* **Nothing flashes,** as light which flickers can harm children with photosensitive epilepsy. A light needs 0.7 s to grow, the curtains sway to and fro within 5 to 6 s, the stars stand still, and no light goes on and off in turn.
* **Drawn cheaply:** one path and its rays for each note, without filters. In the encore, each curtain is moved as a whole.
* **Whoever stands where a note is,** as the badger at the end of a phrase, is half transparent. The goose is 85% opaque, as she is nearly white.

**The encore:** all curtains are there and sway, and the guests hop after each beat.

**The end takes 8 s,** 1 s longer than in the other concerts. It gets night, and the whole song appears in the sky from the left to the right, one curtain for each phrase. All ten stand below it, and the goose conducts on a small hill. On the moon one sees the board of the farmers from [the rapids](#the-rapids), the goose with the paw of the fox and a question mark. Then it turns round: goose and paw are in one heart. No word tells it.

**Less motion:** the goose changes her place with each note, her wing is up or down, nothing sways or hops, and the picture on the moon fades into the other one.

**With other songs:** with one staff, the night is below the notes. With more or fewer phrases than five, the guests come in even steps, the bear always last.

## The big adventures

An adventure is a concert with a way below the notes, or between the two staffs: [the race](#the-race-against-the-hare), [the maze](#the-badgers-maze), [the rapids](#the-rapids), [the sledge ride](#the-sledge-ride) and [the northern lights](#the-concert-under-the-northern-lights). `adventureOver(stage, song, options)` in `src/games/adventure.ts` makes a whole game of it: *The run*, the friends, the band and the row in front are there already, and it adds the lanes, the flags and the guest. The next one, with files of its own:

```ts
export const sledgeIn = (song: Song): GameKind => ({
  ...concert(song.phrases.length),        // its rules, its room below the notes, and what is shown large
  things: ["paw-print", "fox-mother", …], // all which stands on the lanes
  make: (stage) => adventureOver(stage, song, { guest: "fox-mother", tall: 1.2, between: true, scenes: [ … ] }),
});
```

In the offer: `rules: { kind: "concert", song, encore: true }` and `says: CONCERT_TEXTS`.

* **`scenes`**, in the order of the song. They are shared out over the phrases in even steps (`sceneOf`). Each has
  * `name`: the ground gets the CSS class `adventure-NAME`; give it a pale background.
  * `draw({ lane, notes, isEnd })`: what stands on the lane of one line. Measure it by `lane.unit`; the lane is 2.2 of them high. Keep free what the signs at the notes need (`gapsBetween`).
  * `hop`: how high the guest hops, in its own heights; 0 in all scenes: it glides evenly from note to note, as a raft or a sledge. `tall * (1 + hop)` has to stay below 2.1, or the guest gets onto the notes.
  * `startle(x, lane, drawn)`: something funny at a mistake. It is called only for mistakes, never for "not sure".
  * `way(stretch)`: how high the way is at each `x`, if it is not level. `astray(x, stretch)`: where the guest goes at a mistake, as into a dead end; without it, it looks back where it is.
* **`room`**: a higher lane than 2.2, if the `room` of the kind asks for the same. Then the notes may get smaller: measure it.
* **`wears`**: an element which moves with the guest, measured by `--tall`. **`end(stretch, what)`**: what stands at the end of a phrase instead of the flag.
* **`guest`** keeps to the beat, waits, looks back, goes back and arrives by itself. If it is one of the four friends (hare, hedgehog), it is missing among them until the end.
* **`front()`**: what stands behind the row at the end, as the podium of the race, and who stands higher. A guest who is no friend is not in the row by itself: put its picture there.
* **`along`**: one of the four friends who goes along with the guest, as the mouse on the sledge. It is missing among them until the end; draw it in `wears`.
* **`tilts`**: the guest leans as steep as its `way` is.
* **`onWon(phrases)`**: how many phrases are won now, for what the guest gathers.
* **`stopsAt`**: how far from the end the guest stops when a phrase is won, if somebody stands there.
* **`arrives()`**: how much later than the fox the guest comes to the end.
* What only one adventure has goes around the game which it returns, as `raceOver` does with `begin` and `hear`.

**Songs with two hands: `between: true`.** Below two staffs nobody can ask for room, and on a phone sideways there is none. But between them there always is, at least 5 distances of the lines in all songs, as the staffs have to be apart. So the way leads there, on each screen, and takes nothing from the notes. The sledge ride and the northern lights do so, too:

* **All of it lies behind the notes,** the guest, too: it covers no note, finger, button or word. So draw all pale, as in *Stepping stones*. The signs of the time and the fox are before it.
* **`lane.isBetween`** tells a scene that it is there. The lane is then higher than usual: `(lane.bottom - lane.top) / lane.unit` units, at least 2.8. With one staff, the same game gets the usual lane below the notes, so a scene has to do with 2.2 units, too.
* **`way(stretch)`** leads the guest around the notes. If only one hand plays, let it go on the side of the other one, as `courseOf` in `stream.ts` does.
* **If both hands play at once** anywhere in the song, there may be notes on its way. Then the guest is half transparent (`adventure-pale`): black on it is 6.4 : 1 or more on 99% of the hedgehog, and 4.4 : 1 on his darkest dot. Measure it for a darker guest. It is only where the beat is, so the notes to come stay free, but for the next one just before its time.
* **Without `between`**, there is only a lane below two staffs where the screen has at least 1.5 distances of the lines left (`lanesOf`), and else it is a concert with all four friends.

**A line which is played twice** has the scene of what comes next.

## "Hello, piano!" and "Hello, hands!"

The two screens before the first game with the microphone. `src/hello/`: when what is shown is in `flow.ts`, where it stands in `helloplan.ts`, both without a browser. What is measured, and how, is in [TUNING.md](TUNING.md) and [CLAPS.md](CLAPS.md). To try them: the two buttons on `games.html`.

```ts
if (needsHello("piano")) {                    // or "hands"; false once it is known, or was shown since the page was loaded
  openHello(document.body, {
    what: "piano",
    onClose(by) { … },                        // "piano", "claps", "keys", or undefined: they left
  });
}
```

* **`by` tells how the child can play now.** Open the games with `listens: by !== "keys"`. After "claps", there is a microphone but no piano, so only the clapping games make sense with it.
* **A digital piano on a cable** also gives "piano"; `openGame` with `midi: true` then hears it instead of the microphone ([MIDI.md](MIDI.md)).
* **Nothing has to be passed on.** What was learnt is in the browser, and `openGame` finds it.
* **To repeat it**, just call `openHello` again. A game with a beat also offers it by itself when it was not sure three times in a row, and goes on at the same place afterwards.
* Best opened by a tap, as `openGame`. The screen of the level opens it so ([LEVEL.md](LEVEL.md#how-the-child-plays)), with the `child`, whose claps these are, and the `coat` of its fox ([SESSIONS.md](SESSIONS.md)). `needsHello` takes the `child`, too.

**What happens**

| Scene | What one sees | On by |
|---|---|---|
| `welcome` | The fox asks whether it may listen. An adult reads where to put the device, what the browser will ask, that no sound is saved or sent, and how much is loaded | a tap |
| `asks` | Where the question of the browser is | the answer |
| `shows` | The game plays the five keys while they light up, or knocks while two hands clap. Now the device also hears how late it hears itself | itself |
| `key` | The key, where it is on the whole piano, and the finger. The fox listens; a paw print for each clear key. After another key, an arrow leads from it to the right one | playing |
| `claps` | Two hands clap four times without a sound, again and again, until somebody claps; then a paw print for each clap | clapping |
| `confirm` | An adult is asked, if the piano is half a semitone or more off | a tap |
| `loading` | How much of the network is here. Whatever is played lets the fox hop | itself |
| `done`, `failed`, `trouble` | What came of it, and which ways on there are | `done` closes itself after 7 s |

* **The network is loaded meanwhile**, from the moment the microphone is open, as the five keys are measured without it. The bar counts the bytes which came; the moment in which the network is made ready has no length which we know, so the bar then only moves.
* **There is a way on from each scene**, and nobody is blamed: play the clapping games, or on the keys of the computer and the screen, or simply go on. If nobody plays, the fox first points at the key (after 9 s) and then shows these ways (24 s after the last clear key, whatever noise there was).
* **If the browser holds the sound**, as during a call, the fox asks for a tap.

**What is kept,** all in `localStorage` of this device, never any sound:

| | For whom | How long |
|---|---|---|
| Tuning and loudness of the piano (`src/hearing/pianostore.ts`) | The device | Until it is measured again |
| Loudness of the claps (`src/hearing/clapstore.ts`) | The child, this microphone | Two hours |
| How late the device hears itself (`src/sound/delaystore.ts`) | This microphone | Until the next game measures it from its own ticks, which each one does |

If the browser stores nothing, all this holds until the page is closed (`gameStorage`).

**What we measured** with `tools/game/hello.mjs`, on the built page in Chrome on a computer. A recorded piano or recorded claps (dry, of one person) answered what the screen asked for, in a virtual room in which the microphone also hears the game, 0.12 s later. After it, *Stepping stones* or *Hurdles* was played with what was kept: 8 notes each.

| The piano | Kept, in cents (it was) | Then in the game |
|---|---|---|
| In tune; 35 cents flat; 21 sharp | 1; −37; 21 | 8 of 8 right, each |
| A semitone flat | −99, after an adult said yes | 8 of 8 |
| 30 dB softer; 50 dB softer and 20 cents flat | 1; −19 | 8 of 8, each |
| With noise 30 dB below the loudest tone | 1 | 8 of 8 |
| Far too loud, so clipped by the microphone | 2, and an adult is told | 7 of 8, once "not sure" |
| The first key wrong, once | 1 | 8 of 8 |
| Two semitones flat; an octave too low | Nothing, and the ways on | |
| Nobody plays; only noise | Nothing, and the ways on | |

* **Claps:** as recorded, 20 dB softer and too loud, they were found, and 8 of 8 were right in the game. With much noise, with only two claps at a time and without any, nothing was kept, and the fox showed the ways on after 16 to 35 s.
* **No microphone:** refused, missing, in use, silent, taken away, or the question of the browser not answered. Each time, *Without the microphone* led to a game which could be played with the keys. Without the network, clapping was offered.
* **The second time, nothing is loaded:** 44.1 MB the first time, 0 bytes after loading the page again, from a server which allows the browser to keep files for ten minutes. Later, the browser asks whether they changed.
* **Nobody plays, and yet it heard something: mended** on 2026-12-29. On a busy computer, the screen had said "very soft", and after three such times asked for the next key. The cause: when Chrome gets the sound too late, it puts in some hundredths of a second of zeros. Where the quiet noise of the room begins again, that looks like a strike; no tone is found in it, so it was "soft".
  * Measured with computed noise in which 10 or 20 ms were zeros 41 times a minute, thus without any load: 37 to 115 onsets a minute, and 12 to 41 of them were taken for a soft or unclear key, at any noise from -66 to -30 dB.
  * In Chrome, with such a microphone (`hello.mjs piano --only "sound is lost"`): before, it went through all five keys in 28 s and gave up. Now it waits at the first one for all 45 s, at a load of 13. Without the zeros of ours, at a load of 16 to 18, it said "very soft" once before; now nothing, at a load of 10 to 13.
  * Now a strike without a clear tone only counts if the sound became louder by 3 dB (`src/hearing/keylistener.ts`). Without other programs it had not happened before either (45 s each of silence and of noise).
* **Tried again after this change** (load 4 to 8): in tune, 50 dB softer and 20 cents flat, and in a noisy room, 8 of 8 were right, each. 30 dB softer, it was 8 of 8 in seven trials, but **7 of 8 in the first one: one right tone was called wrong.** The tool did not tell which, nor whether sound was lost, so we do not know why, and it did not come again. From now on it tells what was heard instead. The other pianos of the table were not tried again.
* **30 dB softer, 29 trials more** (2026-12-29, load 5 to 32, so mostly not on a quiet computer). No right tone was called wrong any more, so **the cause of the wrong one is still unknown**. If it comes again, the tool now prints all which the game was told.
  * In 25 trials, all eight tones were right.
  * **In one, the game got stuck:** five tones were right, and the sixth was not heard until the 40 s were over, though the tool struck again eight times in that trial (load 18). Why, we do not know, as the tool did not yet print what was heard then; it does now, from three repeated strikes on. In the 14 trials after that, it did not happen again.
  * In three, the game did not begin, as the computer was too busy (load about 20 to 40, most of it our own tests), and said so.
  * In each of the 25, one tone had to be struck twice. Since the fox speaks, a soft tone struck over its first words is not heard ([VOICE.md](VOICE.md)), and the tool had waited for ever, as it struck only once. Now it strikes again after 4 s, as a child would. That this one tone was the first one, we take from the two trials before that change, which stopped there.
* **Not tried:** a child, a real piano, a real loudspeaker with a real microphone, any browser but Chrome, a phone (only its size).

**The spoken words:** the four phrases are in `HELLO_TEXTS.says`, and go through `say` in `hellopage.ts`. What the game shows comes only after its words, and nobody has to answer before the fox has finished: [VOICE.md](VOICE.md#hello).

## The stars

`src/game/stars.ts` works out what a sublevel brings (DESIGN.md, [section 5](../DESIGN.md#5-stars-and-progress)); it shows and saves nothing. `openGame` calls `onWon(performance)` as soon as a `song` or a `concert` is won, before the band plays:

```ts
onWon: (performance) => (stars = starsAfter(stars, performance, dayOf(new Date()))),   // { notes?: day, beat?: day, heart?: day }
```

How we read the rules, where they leave something open:

* **★** also comes with the concert: who plays all phrases at the tempo of the song can play them slowly, too.
* **★★** the concert, however often a phrase had to be repeated and with whatever help on the way, as each phrase is only won without help and at full tempo.
* **★★★** on another day than ★★, by the calendar of the device. "Without any help" means: never slower, never in halves, no keys shown, and the fox did not play it first. One mistake in a phrase is allowed, as the second try has no help yet. The fingers above the notes are no help for this: they belong to the music as it is written.
* **None** if a tone which counted came from the keys of the computer or the screen, or if an adult skipped a phrase.
* What was won stays, with the day on which it was won first.

The game itself shows no stars, as it does not know those won before: that does the screen of the level ([LEVEL.md](LEVEL.md)).

## Songs with both hands

A game takes a song as it is, or one which `src/music/parts.ts` makes of it. These are songs like any other, so the rules, the stage and the help need to know nothing of it:

| | What it gives | Who uses it |
|---|---|---|
| `eachHandFirst(song)` | Each phrase in which the hands play together comes three times: the right hand alone, the left hand alone (`Phrase.plays`), then both. The resting hand stays on the staff, pale. Where the hands only take turns, and when a phrase comes back later, it comes once | *The run* |
| `rhythmOf(song)` | One rhythm on one line: in each bar that of the right hand, and that of the left one where only that plays, or where they take turns within the bar. Nobody claps two rhythms at once. A tied note is clapped once | *Hurdles* |
| `tonesOf(song)`, in `src/level/songparts.ts` | The tones of each hand, written as in the song and with its key signature. With both hands, the phrases take turns between them (6 instead of 5), each on its own staff. Within a phrase, the notes lie within an octave | *Stepping stones* |
| `climbOf(song)`, in `src/games/climb.ts` | For each hand all lines and spaces between its lowest and its highest note, at least a fifth, in the key of the song. The hands take turns as in *Stepping stones* | *Climbing tree* |
| `mixedTonesOf(song)`, in `src/games/chase.ts` | The tones of `tonesOf`, and those which each hand knows from earlier levels | *Goose chase* |
| `piecesOf(song)`, in `src/games/tracks.ts` | One to four whole bars, for one hand on its own staff or for both, without fingers. Each is a song of its own | *Snowed tracks* |
| `turnsFirst(song)`, in `src/games/turns.ts` | Each new phrase in which the hands play together comes twice: first they take turns, one half each (`Phrase.plays` and `turnsAt`), then both play all of it. All others come once | *Mother and cub* |
| `tuneOf(song)`, in `src/games/falserhythms.ts` | Only the staff of the right hand, with its tones | *The false rhythm*, *The swapped bars* |
| `millSongOf(song)`, in `src/games/millsong.ts` | The tune on one staff, with rests to clap (`Phrase.claps`) | *The mill* |
| `octaveOf(song)` | The octave which calls: from middle C up for the right hand, down for the left one. With both hands, odd levels have the upper one, even levels the lower one | *Hide and seek* |

* **Hide and seek stays one octave of white keys** in all worlds, as the user decided for world 1. Songs reach over up to 25 white keys, which would be burrows too small to tap, and black keys would need burrows of another kind.
* **The keys of the computer** move by themselves to where most tones of the song are (`Keys.reach`); the arrows still move them.
* **All of this is our design.** No child has tried it. In world 5, *each hand first* makes long songs longer: *Spring* grows from 8 to 24 phrases.

To try any song in any of these games: `games.html`. There the page can also play by itself, on the keys of the computer, as the beat tells.

## Hide and seek

`src/games/hideandseek.ts`; where all stands is in `burrows.ts`, without a browser. Which tones call, and what comes after a mistake: [REPETITION.md](REPETITION.md#calls-drawn-by-lot).

The first version, with more and more burrows, help and long sentences, was too chaotic for the user, who asked for this one (2026-12-29).

**Eight burrows in a row**, all of one size, always the same: one for each white key from middle C to the C above it, each straight over its key at the bottom of the screen. Besides them there are only the fox, the pause and the round button.

**Nothing tells where the tone comes from:** no waves, no key, no text. The child guesses:

| The child plays | What happens |
|---|---|
| The right key | The fox runs there, and the animal comes out. It stays in front of its burrow, so one sees how far one is, and where nobody has to look any more |
| Another key of the octave | The fox runs there with its magnifying glass, and nobody is there. It comes back, and the same tone sounds again, 1.2 s after the key. Who tries the next key at once does not have to wait for it |
| A black key | The same, between its two burrows |
| A key below or above the octave | An arrow over the outer burrow points back to the others: the only sign of the game |
| Something we are not sure of | The fox goes on listening, and the tone comes again |

**The two Cs are two burrows,** and the other C is a wrong key like any other. The other games take a key an octave off for a partial of the right one, and are "not sure". Here (`Guessing` in `src/judge/waiting.ts`):

* An octave alone, clearly heard, is another key. The fox runs there, or the arrow comes, about 0.6 s later than usual.
* If the key an octave below the right one was heard as well, the lower one was struck, as partials are only above a key.
* What is not clear remains "not sure", and never looks like a mistake.

**The fox says four things:** "Wrong tone!" at each wrong key, and each once in a game at most "Who's calling?" at the start, "Found it!" at the first animal, and "All found!". The tone comes again only 2 s after a wrong key, after the words: sooner, the wrong key and the tone sounded like an interval, and a child wanted to play both. After that, the picture tells it. The words stand there for 2 s.

**To hear it again:** the round button with the note, or the space bar, as often as one likes. If nobody answers for 7 s, the tone comes again by itself, at most three times.

**Keys:** on the computer, A S D F G H J K are the eight, O and what follows are too high, and the left arrow of the keyboard moves all of them an octave down.

**What this game does not show:** the corner with the [tone heard last](#the-tone-heard-last), as the fox runs to it; the advice after three unclear tones, as it is long; and the trees of the meadow. If a piano is hardly heard, an adult notices it by the fox who does not move.

**Why the answer is a key:** many six-year-olds can play which tone is higher, but cannot say it (Hair, 1977), and four- and five-year-olds answer best by playing (Webster and Schlentrich, 1982). See [REFERENCES.md](REFERENCES.md#training-the-ear).

**During the tone** the microphone does not count, so the game never takes it for an answer. What was struck meanwhile is lost, but the game notices it and soon calls again. Keys and the screen count already during the tone: [BEAT.md](BEAT.md#keys-the-screen-and-midi).

**Less motion:** the fox only changes its place.

## Echo valley

`src/games/echo.ts`. Which tones are called: `motifs.ts`; when an echo counts, and the help: `src/judge/echoes.ts`; where all is: `valley.ts`.

The fox stands on a hill and calls two to five tones of the song over the valley. For each, an empty bubble flies through the air. The child plays them back, and with each right key a bubble is full. Then an animal comes to the other hill to listen, and the notes appear: the tones sound once more, and the fox jumps along on them. When five animals are there, it is won. As in *Hide and seek*, there are few words: "Listen!" and "Your turn!" once, "Wrong tone!" and "Well done!".

**Which tones** (`motifs.ts`): five calls, of 2, 3, 3, 4 and 5 tones, never the same twice.

* Neighbours in one hand, each a single key, without a rest between, and beginning on a beat. If both hands have enough of them, the levels take turns, as in *Hide and seek*.
* At least 0.3 s from one to the next at the slow tempo, and at most 6 s in all: quicker tones run together, and with longer ones one forgets the first.
* Up to three tones there is no leap wider than a fifth, later none wider than an octave. At least half of the steps go up or down.
* All songs from 2-05 on have enough. These numbers are our choice.

**The first key is always shown**, on the keys or on their picture. Nobody can guess a pitch, but how the tune goes on from there one can hear.

**Only the keys count, not the rhythm.** Whoever looks for a key needs time, and would then be wrong with a right tone. The rhythm has its own games. The call has the rhythm of the song, and so has the reward.

**The child always begins together with the call.** After a wrong key, "not sure", the button, or 10 s without an answer, all of it sounds again, and the first bubble is the next one. If the game went on in the middle, a child who starts anew would be told that its right tone is wrong. So:

* A wrong key ends the try (`mostWrong: 1`). The call comes 2 s later.
* If something was not clear in this try, a wrong key after it is no mistake: we may have missed the tone before it.
* Once at each call, a child may also start again by itself with the first key.

**The help:**

| Wrong keys at this call | What comes |
|---|---|
| 1 | The same, at 80% of the tempo; later 65%, but not below 50 beats a minute |
| 2 | Each bubble is as high as its tone: a white key is one step, a black one half a step. So one can count it off on the keys |
| 3 | A ring on each key which is needed, but not in which order |
| 4 | Each key in its turn. With this, it is not won |

* **One slip is allowed** from three tones on. Not at two: as the first one is shown, one could guess the other.
* **Who needed more help** sees the notes, too, but no animal comes. Later, another call comes in its place, with one tone less, and with the height of the bubbles from the start; the next time also with the rings. So who cannot hear the tones wins by the eye, and who tries one key after the other needs more than twice as long as who listens (test, song 2-05).

**While it is played, nothing tells the tones:** the bubbles are in one row, the notes are hidden, and the corner with the tone heard last is not there.

**The notes** stay for 1.2 s before they sound, as long as they sound, and 2 s more. The rest of the song is pale. Nobody has to be heard then, so the keys are gone.

## Fox detective

Case 1, the false tone: `src/games/falsetone.ts`. Which tone is false: `falsetones.ts`; when a thief is caught, and the help: `src/judge/cases.ts`; what all cases show: `detective.ts`. The last two are made for the next cases, too.

**A riddle:** the staff shows how one or two bars should be. The witness, an animal, plays them with one false tone, and the magnifying glass goes along the notes. The child plays the note which should be there. Then the thief, a false tone with a mask, comes out at the height which sounded, and goes to its seat at the top. When five are caught, the game is won. On a large screen the other bars are pale.

**Which tone is false** (`falsetones.ts`):

* A scene has at least 5 strikes and 3 different keys. A song needs two scenes, else the level does not offer the game: 1-01 and 2-02.
* It is a note of at least half a beat, the highest which is struck there, as that one is heard best. If there are enough, one whose key stands only once in the scene.
* The false key belongs to the scale and to the reach of the hand. It is never an octave off, never the key of a neighbour, and never makes the scene equal to another place of the song. So it cannot be taken for another way to play the song.
* In world 1 it is three to five steps off at the first two thieves, then two or three, and one step only at the last. From world 2 on it starts nearer.

**A wrong suspicion** never hurts. The fox jumps to the note which was played, and the glass turns to and fro there. All notes with this key get a tick: they are as they should be. Then the witness repeats the bars, slower: at 80%, then 65%, but not below 50 beats a minute.

**Luck:** a child who only tries one key after the other finds each false tone soon, without listening. So a thief is caught only at the first suspicion. Else it is shown as well, but slips away, and another riddle comes later in its place. Each time one slipped away, the next at that place starts with one more clue, and with the last clue one wrong suspicion is allowed. So everybody gets to the end. The robot who listens needs 54 s, and the one who guesses among the notes 149 s.

**The clues**, one more after each second wrong suspicion:

| `part.clues` | What is seen |
|---|---|
| 0 | Nothing: the ear finds it |
| 1 | A ring where each tone sounds. One of them has no note in it. So a child who hears badly can solve it, too |
| 2 | Also a yellow disc with a border behind the false note. Now it is only to be read |
| 2, and `showKeys` | Also the key |

**To hear it again:** the button with the witness, or the space bar, as often as one likes. If nobody answers for 15 s, it comes again by itself, at most three times: one needs time to compare.

**An octave off** is another key here, as in *Hide and seek*. While the witness plays, the microphone does not count.

**Where only one line fits,** as in some songs on a phone, the bars may stand on two. While the child thinks, the glass wanders over the notes, and the lines turn with it (`stage.turnTo`). With the last clue, the line of the false note stays.

**Less motion:** the glass still goes from note to note while the witness plays, but jumps, and does not wander afterwards: only the lines still turn, each 5 s.

### Case 2, the missing tone

`src/games/missingtone.ts`; which tone is stolen: `missingtones.ts`. From level 2-07 on it comes instead of case 1.

**A riddle:** one tone of the tune is stolen. In the staff is a hole with a question mark, and when the witness plays the bars, it only knocks there. The child knows the tune from *Listen*, hears within itself what belongs there, and plays it. Then the note is back in the staff, and the thief comes out beside it. There are five thieves, as in case 1.

**How it differs from case 1:** there, the ear finds *where* something is wrong, and then the child reads the note. Here, one sees at once where, but there is nothing to read: the ear has to know *what*. So nothing may tell the height:

* The whole note is away, with its stem, its dots and its finger. The hole is as high as the staff, wherever the note was, and the glass stays in the middle. The fox leaps over the hole.
* If there are enough others, no tone is taken from under a beam, as the beam would lean towards it; never one which is tied, or has a second note on its stem.

**The knock** is that of the woodpecker, softly wooden and without a clear pitch (`knocks` of a `Passage`). A mere silence sounds like a rest, or like the end; with the knock, the rhythm goes on, and one can sing the tone within. The hole shakes with it and turns yellow, for who does not hear it. With both hands, the other hand still plays there.

**Which tone** (`missingtones.ts`):

* A scene has at least 5 strikes and 6 beats, so that one knows the tune again. Where a phrase has less, as in "Frère Jacques", 4 strikes are enough.
* It is the highest tone at its moment, in the hand which plays the tune, at least half a beat long, with others before and after it, and not the same key as both of them.
* If the song has the same bars once more with another tone there, it is never taken, as both would be right.
* Up to world 3, the first two are "led": by a step from the tone before, and by a step on to the next one, so nothing else of the scale fits. The next two are at most a third from each. The last one may be any: only who knows the tune knows it. From world 4 on, this comes one thief earlier. If a scene has no such tone, the next best one is taken.
* A song needs two scenes and five such tones. From 2-07 on, only 5-04 has too few; there, case 1 comes.

**Looking for it on the keys** belongs to the game, as one does with any tune. Each key sounds. **Two wrong keys cost nothing** (`tries` of the `CasesOptions`). Whoever goes on within two seconds is not interrupted; whoever waits hears the bars again. The key which was tried stands as a dashed outline in the hole, without a word whether it was too high or too low. With the third wrong key, the thief slips away in the end, as in case 1. The robot who knows the tone needs 80 s, and the one who guesses among the notes about 330 s.

**The help:**

| Wrong keys | What comes |
|---|---|
| 2 | The bars with the tone (`told` of the `Riddle`). Now it is to be found on the keys, and no longer in the mind. At a wrong key, an arrow points up or down |
| 4 | The outline of the note at its place, with a yellow disc. Now it is only to be read |
| 6 | The key |

A thief who slipped away comes again with the first help, then with the second. So a child who hears nothing at all catches each one at the second time: by the arrows and the outline.

**Less motion:** the hole does not shake, but still turns yellow.

### Case 3: the false rhythm

`src/games/falserhythm.ts`. Which length is false: `falserhythms.ts`; when a thief is caught, and the help: `src/judge/clappedcases.ts`.

**A riddle:** the staff shows one to four bars of the tune. The witness plays them with the right tones, but one of them comes too early or too late, so the tone before it is too short or too long. After a count-in, the child claps the bars as they are written. If the clap at the false place is right, the thief comes out where the tone sounded, and goes to its seat. There are five thieves, as in case 1.

**Does the ear count, if the staff tells it all?** Whoever can read each rhythm at sight needs not listen, and that is fine: it hears within itself how it should be, which is what this case wants. But most children of world 3 cannot do that yet. They clap what they have just heard, and that is the trap: the false rhythm is still in the ear. Only who compares it with the notes gets out of it. We thought of asking for the place of the thief first, but a tap there could be guessed, and would add a second kind of answer to a game which has to stay easy.

**Which length is false** (`falserhythms.ts`):

* A scene has whole bars, 4 to 9 claps and at most 8 beats. No two claps are closer than 0.3 s, no rest is longer than a beat at its beginning, and no tie is cut.
* One tone moves, and **the bar stays full**: the tone before it takes what this one loses, or gives it. If all which follows moved on, the beat would limp, and there would be nothing to clap to.
* It moves by at least half a beat, to a place where other notes may stand, too: on the halves of a beat, or in 6/8 on its thirds, there by two of them. So a clap at the false place is never in time at the right one, however wide an adult sets the tolerance.
* The tone before it gets at least half as long again, or a third shorter: dotted instead of even, or a long one cut short. 3.5 beats instead of 4, nobody would notice.
* The first tone never moves, nor does one after a rest: that would be a false rest.
* It never sounds as another place of the song, where the same tones come in just this rhythm.
* The first two move by a whole beat or more, if the scene allows it; the others by less.
* With both hands, only the right one is on the staff and sounds (`tuneOf`), as nobody can clap two rhythms at once. A tied note is one clap.
* A song needs two such scenes. From 3-09 on, only 5-08 has none, as it is too quick; there, case 2 or 1 comes.

**When a thief is caught** (all our choice): the clap of its tone is right, there is none at the false place, and of the others at most a quarter failed, but one always may. So clapping stays easy, and the one clap which counts is the one the game is about. A thief never slips away here, unlike in case 1: nobody claps the right rhythm by trying one thing after the other.

| What was clapped | What happens |
|---|---|
| Right at the thief | It is caught |
| Something else | "Once more!", and all comes again |
| By the microphone, one clap is missing or too many | "Once more!", but it does not count; at the second time in a row it does |
| Most claps are off by the same, and the delay is not known yet | The same, at most three times |
| Nothing | The game waits for one clap |

Below the notes are the same signs as in *Hurdles*: a paw print, a ring for a missing clap, a star with an arrow for one too early or too late.

**The help:**

| Tries | What comes |
|---|---|
| 2 | Bars below the notes show how long each tone sounded: each should begin below its note, and one does not. The fox hops from note to note as they should be clapped, and all is at 80% |
| 4 | Also a yellow disc with a border behind the note, and stripes in the false bar. Now about as many claps as there are notes are enough, so there is always a way on |
| 6 | A break is offered |

**Who hears badly** sees the false rhythm from the beginning, too: the fox hops with what sounds. With the bars, one can solve it by the eye alone.

**To hear it again,** tap the witness: then the same try begins anew, and nothing counts. While it plays, that does nothing.

**Its own tones** are never taken for claps, as the microphone does not count while the witness plays. The answer begins at least two beats later, at the beginning of a bar, as in *Woodpecker*.

**How one answers:** a clap, a tap anywhere on the screen, the space bar, or any key of a digital piano or of the computer. **Who only claps** does not get the sublevel *Ear* all the same: it is stepped over in each level, as most of its games need keys ([LEVEL.md](LEVEL.md)).

**The robot** without mistakes needs 76 s, one which leaves claps out 112 s, one which gets slower and slower 105 s (the mean of 21 songs with 3 seeds each).

**Less motion:** the bars are there at once, and the fox only changes its place.

### Case 4: the swapped bars

`src/games/swappedbars.ts`. Which bars are swapped: `swaps.ts`; how a witness is chosen and found out, and the help: `src/judge/lineups.ts`.

**A riddle:** the staff shows three bars of the tune, as they should be. The mouse, the hedgehog and the rabbit play them one after the other, but two of them in another order. The child taps the one who tells the truth. This one plays once more, and then the child plays the bars. At the end, a thief comes out of one of the two others, and goes to its seat. There are three thieves.

**How it differs from the other cases:** there, one tone is wrong, and the child looks for it. Here all tones are right, and only their order is not. So one does not listen for a tone, but for the way of the tune: does it go down here, as in the notes? And there are three to compare, of whom one is to be believed.

**The ear chooses, and playing is the test.** The staff shows the true bars, so whoever only plays what is written needs not listen. So the choice counts, not the playing:

* **A choice is a tap on the witness**, the same tap which plays it again. So nobody has to learn a second sign, and nobody chooses without having listened once more. It costs nothing, and another tap changes it. What decides is that the child then plays.
* **A false witness is found out at the first tone where it has played something else than what is written.** Until then all was the same, so the child sees *where* the bars were swapped. The key was right, and is called right; the mask of a thief comes out of the witness. Whoever plays the false tone which the witness has played, has chosen it as well.
* **It is solved only if the first witness whom one has put to the test is the true one.** Else one goes on with those who are left, but in the end the thief slips away, and other bars come in their place later, as in case 1.

We thought of three written versions, as on the boards of *Woodpecker*. But then somebody would have to know by heart which of them is the song, and on a phone there is no room for them. The child could also have chosen by playing one of three versions; but nobody plays bars on purpose which it does not see.

**Which bars** (`swaps.ts`):

* A scene has three whole bars of one phrase, 6 to 14 tones, and lasts at most 10.5 s at the slow tempo. If three bars of an even time would be longer, it has three half bars, as in *Swan Lake*.
* Only the right hand is on the staff and sounds (`tuneOf`), and it has no chords there. In world 4, both hands together are hard to play at sight, and the microphone is often unsure of them ([REPETITION.md](REPETITION.md)). The order of the bars is in the tune anyway.
* Each bar begins with a tone, and none is held over a bar line, or it would be cut.
* Bars which change their places differ in at least two tones, and by a third or more, or in the rhythm.
* A false order never sounds as another place of the song. If three bars have less than two false orders left, they are no scene.
* In the first two riddles, both false witnesses begin with another bar, if there are two such orders. In the last one, one of them begins right, so one has to listen on.
* A song needs two scenes. From 4-06 on, only 5-06 and 5-10 have too few; there, an earlier case comes.

**To hear it again,** tap the witness, as often as one likes. In the first round, those who have not played yet are pale, and wait. The space bar plays all three again, or the one who was chosen. If nobody is chosen for 15 s, all play again, at most three times.

**Where the witnesses stand:** while one listens and chooses, there are no keys to be tapped, so the witnesses are large on the meadow. When the child has to play, they go up into the bar. Whoever plays before one is chosen sees them hop. At a piano, too, one taps the screen here, at least once for each riddle. `keepsGround` of the `GameKind` keeps the notes away from there, also on a phone.

**Wrong keys** at the bars cost nothing, as this game is for the ear: the fox wobbles, and waits. Nothing sounds in between (`playsOn` of the `Part`), as the child is in the midst of a tune. After three wrong keys at a note, this key is shown, and goes away with the note.

**The help**, one more for each witness who was found out:

| `part.clues` | What is seen while a witness plays |
|---|---|
| 0 | The glass goes along the notes as they are written |
| 1 | Also a ring where each tone sounds. With a false witness, the rings are not at the notes. So a child who hears badly can solve it, too |
| 2 | The fox leaps to the notes which really sound: with a false witness to and fro, with the true one straight on. Nothing has to be read |

The witnesses also get slower: at 80%, then 65%, but not below 50 beats a minute. What helped is there from the start when a riddle comes again in the same place. From the third time on, one false witness is allowed, and then both, so everybody gets to the end.

**Its own sound** is never taken for the child: while a witness plays, the microphone does not count.

**The robot** who listens needs 213 s, the one who takes any witness 714 s, and one who hears nothing but sees the clues 449 s (4-06, the mean of six seeds).

**Less motion:** the witnesses change their place at once and do not hop, and the fox only changes its place.

### Case 5: the unknown song

`src/games/unknownsong.ts`. Which songs: `unknowntunes.ts`; their pictures: `tunepictures.ts`; when a song is found: `src/judge/unknownsongs.ts`. It is the last case.

**A riddle:** the song has lost its picture; at the top is only an empty one with a question mark. The child plays the notes, and then hears them once as a whole, while the fox dances over them. Now three pictures stand on the meadow. A tap on one plays its song, and the tick takes it. If it was the right one, it hangs at the top, and a thief comes out of a wrong one. There are three songs.

**How it differs from the other cases:** there, the staff is compared with what somebody plays. Here nobody plays before the child does. So reading leads to a tune, and the tune to something the child knows.

**The songs** are 17 beginnings from the levels 1-02 to 5-01, each with 6 to 15 tones and at most 10 s long:

* The child has met them on the map. Only songs of earlier levels come, so never that of the level itself.
* They are easier than the song of the level, as nobody recognizes a tune over which one stumbles. The first is from world 1, the second for the left hand in the bass clef, the third from world 3 or later. Only one hand plays.
* Key, clef and tones are as in the level, and they sound at the full tempo of the song. Without fingers, as in all reading games.
* They are written once more in `unknowntunes.ts`, so that the game needs not load 17 files. A test compares each tone with the song of its level.

**The pictures** show what the song tells of: a star, a lamb, a cake with candles. So who cannot read can answer. No other screen has a picture for a song, so they are new, and drawn in code. A song is left out if nothing in it can be drawn so that a child would know it, as the *Ode to Joy*. Two birds never stand together, nor two pictures of the night or two plants.

**Whoever does not know the song, or the picture,** taps the pictures and compares by ear. That is always enough, so the game also works for a child who has not played those levels, or who knows the tune with other words. All three sound in the same octave as the notes, as else one would only have to hear whether it is high or low.

**Nothing tells the answer before:**

* Until the last note is played, nothing sounds but the keys the child touches, neither by the space bar nor by waiting (`isSecret` of the `Part`), and there are no pictures.
* The title is nowhere: not on the screen, not in the title of the page, and the buttons are only counted for a screen reader. **So a blind child has to listen to them.**

**A tap costs nothing, only the tick counts.** With one tap as the answer, nobody could compare first. The question mark at the top, or the space bar, plays the unknown song again. If nothing is chosen for 15 s, it sounds by itself, at most three times. A tap in the short break after a song is kept, as a child often taps just when the song ends.

**A wrong picture** was put there by a thief: one sees its mask. The unknown song sounds again, and one goes on with the others. In the end the thief slips away, and another song comes in its place later. So whoever only guesses needs much longer, but everybody gets to the end:

| The same place | What is there from the start | How many wrong ones are allowed |
|---|---|---|
| First time | Three pictures | None |
| Second time | Also a ring where each tone of a picture sounds, as after a wrong one. With the right one, each ring is around a note. So a child who hears badly can solve it | None |
| Third time | Only two pictures | One |

**Wrong keys** cost nothing: the fox wobbles, and waits. After three at a note, this key is shown, and goes away with the note. At "unsure" the fox only pricks its ears.

**The end of the detective:** the three pictures hang on a string, and the mouse, the hedgehog and the rabbit come. The thieves take off their masks: they are only tones, and wanted to be in a song, too. Where the goose is, nobody tells here; that belongs to the northern lights.

**The robot** who knows the song needs 114 s, the one who takes any picture 329 s, and one who hears nothing but sees the rings 204 s (5-03, the mean of six seeds).

**A phone held upright** asks to be turned, once at the beginning. Three songs with an upbeat, among them the cake and the tree, do not fit there, and nobody should have to turn it in the midst of the game. Sideways, the keys are larger, too.

**Less motion:** nothing hops or swings, the fox only changes its place, and the thieves come to the end without masks.

**Not tried:** whether children know the pictures. In a language in which a song has other words, its picture may say nothing, as the star for "Morgen kommt der Weihnachtsmann"; then only the ear helps.

### How to write a case

A case has files of its own, and uses these:

1. If it is answered on the keys, write a `CasesOptions` as `falseTones` does: `draw` gives the name of a riddle, and `riddleOf` makes of it what is read (`passage`), what the witness plays (`sounds`), and what is to be played (`answer`, one note or more). In the offer: `rules: { kind: "ear", song, cases }`. The order, the slower repeats, the clues, slipping away and keeping it are then there. A case which is clapped has the rules of case 3, `ClappedCasesOptions`; one answered by a choice needs others, but can take the look alone.
2. `sounds` must have as many notes as `passage`, each at the same index, as the rings and the glass follow them. Where a tone is missing, its `keys` are empty, or only those of the other hand, and `knocks` tells when it knocks. `testify` goes by the moments of the notes which it is given, so for bars in another order give it the written notes, or those which sound, as case 4 does. With `told`, something else sounds from the first clue on. `part.answer` tells the game which note is looked for.
3. In the game, make a `Detective(stage)` (with `placeOf`, if the glass must not tell how high a note is), and give the kind `things: WITNESSES` and `room: CASE_ROOM`. Call `begin(notes, song, progress)` at each try; `testify(notes, beat, length, …)` at `sounds`; `hush()` at a verdict; `clear(notes)` for a wrong suspicion; `showThief(where, d, isCaught)` in `over`; and pass on `placed`, `draw` and `end`. `after(seconds, act)` is for what comes later; `hush` forgets it. With several witnesses, `isAlone` is `false`, and the case shows them itself, with `drawWitness`.

## Woodpecker

`src/games/woodpecker.ts`; the three rhythms: `threerhythms.ts`; where all stands: `bark.ts`; which one was clapped: `src/judge/whichone.ts`; the knock: `src/sound/knock.ts`.

**Three boards** hang beside the tree, one below the other. The way is from the ear over the picture of the time to the notes:

| Part | What the woodpecker does | What the child sees | What the child does |
|---|---|---|---|
| 1, three times | Knocks a rhythm. Each knock leaves a hole on the board | The holes stand as far apart as the knocks in time. No notes | Claps it back, while a light goes over the holes. At the end the holes become notes |
| 2, three times | Knocks one of the three, in an order drawn by lot | All three, written, with a question mark. Which one it is, nothing shows | Claps it. The board which was clapped gets paw prints, and a tick if it was the right one |

Part 2 begins only when all three are won in part 1. The rules of part 1 are those of [clapping](REPETITION.md#clapping), with `echo`: the first help is to see the notes while one listens.

**The three rhythms** are not written by hand:

* Each has whole bars, mostly two, at most 8 beats, 3 to 9 claps, and begins with a clap in each bar. Two claps are at least 0.3 s apart at the slow tempo.
* First come bars as they follow each other in the song, then its bars in another order, and at last plain bars, with eighths only if the song has them. So a song of even quarters also gets three.
* Any two differ by at least three claps. What is only a sixteenth earlier or later is no difference, as it would still be in time. In 1-04 only two claps were possible.

**Which one was it?** All boards are judged at the same time, with the same tolerance as in all clapping games. A board was clapped if at most one clap is missing, too many or off the beat, and if it fits better than the others. For another board than the right one, it has to fit better by two claps. So a clap which the microphone has missed never makes a right answer a wrong one.

| What was clapped | What happens |
|---|---|
| The right board | A tick, the fox cheers, the next one |
| Another board | That board swings, with paw prints on what was clapped, and the same is knocked again |
| None, by the microphone | "Not sure": nothing looks like a mistake |
| None, by keys or the screen | The same is knocked again |
| Nothing | The game waits for one clap |

**The fox says** "Listen!" before the knocks, and after them "Your turn!" in part 1, "Which one was it?" in part 2, during the count-in. After a try which went wrong it says nothing, as a game has at most four phrases: "Listen!" comes at once with the next knocks.

**The help in part 2:** after two such tries one wrong board goes away, after four the other one, and the last one is knocked at 80%. After six, a break is offered. With one board left there is nothing to choose, so about as many claps as it has are enough, also if they are not in time. Found with help counts as found, as the same rhythm was already won in part 1.

**During the knocks** the microphone does not count ([BEAT.md](BEAT.md)). The answer begins at least two beats after the last knock, at the beginning of a bar, so nobody claps into the knocks.

**The woodpecker** is one picture, shown twice: once without its head, and once only the head, which goes back before each knock. A ring at its beak shows each knock also to who does not hear it.

**Less motion:** the head stands still, the light goes from beat to beat, and no board swings.

## The raft

`src/games/raft.ts`; the rides, and where all is on the river: `river.ts`, without a browser. The rules are those of [clapping](REPETITION.md#clapping), with `fogs`. The child claps the beat, and not the rhythm of the song, and at last keeps it going alone.

**No notes are on the screen** (`withoutNotes`). There is one float for each beat, and the first of a bar is larger and has a flag. The raft glides evenly from the left bank to the right one, and is just above a float when that beat is due. So the way tells the time, unlike in *Hurdles*, where the notes do.

**Four rides**, about a minute without mistakes. `ridesOf` makes a song of even beats for them, in the metre of the song of the level. For each ride which is won, a lantern on the far bank is lit.

| Ride | Beats | From the second bar on (in 2/4 and 6/8, the third) |
|---|---|---|
| 1 | 8, or 9 in 3/4 | Clear |
| 2 | The same | Thin fog: the tick is silent, but one still sees the beat |
| 3 | The same | Thick fog: nothing tells the beat any more |
| 4 | 12 | Thick fog, for longer |

**The tempo** is the slow one of the song, but at least 60, as a very slow beat is not easier. It is never faster than the song is meant: 6/8 has 54 and 50.

**In thick fog**, nothing may give the beat away: the paddle rests, the visible beat and the meadow are gone, and the raft only glides on. A ring around its lamp tells that a clap was heard, and never whether it was right. What was right or not, one sees when the fog has gone, at the end or after a mistake.

**After a mistake** the fog goes at once, and the tick is back, so the child can come in again. This ride cannot be won any more, anyway. With "not sure", the fog stays.

**With the help, there is less fog**, and it comes back step by step: none when the ride is slower or halved, thin fog when the game shows it first, all of it in the try which wins.

**How a child is judged there:** the beat goes with it, within limits: [JUDGE.md](JUDGE.md#alone-with-the-beat). Also outside of the fog, a clap may be as far off as in the first level, 0.375 beats, as it still belongs to no other beat.

**Time:** the paddle strikes by itself when a beat is due, for the same reason as in *Hurdles*. It comes back through the air, so one sees the next stroke coming.

| | Below the float | The raft |
|---|---|---|
| Right | A paw print | Goes straight; if it was a little off, it leans a little |
| Too early | The sign of *Hurdles* | The bow dips, and the fox wobbles |
| Too late, or no clap | The same | The stern dips, and the fox wobbles |
| A clap too many | The same | Goes straight, and the fox wobbles |
| Not sure, or forgiven | A dotted ring in blue; for a clap too many, nothing | Nothing |

After about a beat, the raft rights itself. The fox never falls into the water.

**Less motion:** the raft goes from float to float. In thick fog that would tell the beat, so there it stays where the fog begins. The fog does not move in any case.

**The song does not sound along.** The microphone would hear it, and take it for claps.

## Mother and cub

`src/games/cub.ts`; which hand plays when is in `turns.ts`, how the mother moves in `mother.ts`, both without a browser. The rules, the answers and the words are those of *The run*. New is that each hand has a fox of its own: the cub, which is the fox of the child, runs over the upper staff, and its mother over the lower one.

**From taking turns to side by side.** Where the hands play together, a phrase comes twice (`turnsFirst`):

1. **In turns:** one hand plays up to the bar line closest to the middle, and the other one goes on from there. From phrase to phrase, another hand begins, so that both play about the same. What rests stays on the staff, pale. If a phrase cannot be shared like this, the right hand plays all of it.
2. **Side by side:** both play all of it.

*The run* brings such a phrase three times (each hand alone, then both). So this one is shorter where the hands play together: without mistakes, about two thirds of it in world 5. In world 3, the songs have the hands in turn already, so nothing is added.

**Whose turn it is** is told by three things, none of which is only a colour:

* Behind the staff of the hand which plays is a band of light with an edge. With both hands, both staffs have one.
* The fox of the other hand waits, and is pale.
* One to two beats before a hand has to begin, three strokes appear over its first note, its light goes on, and the mother hops. For so long, both are lit. If a fox has to run to another line, it sets out earlier, and is lit from then on.

A short rest does not end a turn: up to a bar where the hands play together, as the bass of a waltz rests often (`turnsOf`).

**Nothing plays along.** The waiting fox does not play its part as company: while the child plays, the game must be silent, or the microphone hears the game (DESIGN.md, [section 8](../DESIGN.md#8-sound-the-game-and-the-piano-share-the-air)).

**At a mistake, the one stumbles whose key it was** (`missedBy`); if only the time was wrong, all who had a key there. Then both go back, as they run together. Each key has its own answer: those which were right get their flower also if another one was wrong, and what was heard instead is drawn beside the key which was meant. At "not sure", the keys which were not heard get a dotted ring, and their fox pricks its ears. It never stumbles there.

**The mother is one painted picture.** She jumps, runs, stumbles and cheers by being lifted, tilted, squashed and stretched. `FoxActor` moves her as it moves the fox, so she lands in time, too. She is 1.4 times as high as the cub, but smaller where she would cover a note to come of either hand (`sizeOfMother`), down to about the height of the cub.

**At the end,** both stand large before the child, and one flower opens for each phrase.

**Less motion:** both stand at each note from its time on, and only change their places.

## What we measured

On 2026-12-28 with `node tools/game/check.mjs`, on the built page in Chrome without a window, in the sizes of a computer, a tablet both ways, and a Galaxy A15 sideways, with and without the bars of the browser.

* **The help** (2026-12-29, `node tools/game/help.mjs`, on the built page in Chrome, load 14 to 22):
  * **What covers what:** in *The run*, the concert and *Stepping stones*, with one staff, and *The run* also with two, on six sizes of screens, with the keys to tap and as at a piano, neither the keys, the hands, the buttons nor the corner lay on anything of the music, nor on each other. As the computer was too busy for the real network, a stand-in told that it is silent at the piano. So this is only about the places.
  * **Sizes:** a hand is 119 to 123 by 150 to 155 pixels on the computer and the tablet. On a phone, the hands are behind the button. The small piano is 14 to 29 pixels high. With two staffs on a phone only the small piano fits, 3 pixels below the notes.
  * **Steps:** from the 6th try on, played without mistakes by the computer, there was first the next key, then the keys of the phrase, then three tries without any, and the last of these won the phrase.
  * **Not seen yet:** children, a real piano, the Galaxy A15. With World 5 on a phone with the bars of the browser, the notes themselves do not fit; this is for step 4.
* **Contrast:** black on the darkest dot of the landscape behind the notes is at least 16 : 1, usually 19 : 1, with one staff and with two. (WCAG 2.2 asks for 4.5 : 1 for text.) The lines were 12 to 24 pixels apart.
  * **The landscapes of worlds 2 to 5** (2026-12-30): 13 levels with all their games on the built page, on a computer, a tablet upright and a phone upright, some also on a phone sideways. Behind the notes, the darkest dot of the landscape was at least 16.0 : 1, where high notes reach into the sky of world 5, and elsewhere 17.4 : 1 or more. We then painted that sky thinner: computed from the pictures, from 47 pixels below the upper edge on, where the first notes were, no dot of any sky is below 16.1 : 1. What the games themselves draw there is darker, as before: the river 14.4 : 1, a flake of *Snowed tracks* 12.1 : 1 on a phone sideways and 13.8 : 1 elsewhere, the trunk of *Climbing tree* 9.9 : 1, which only the end of the staff crosses.
* **The standing fox hid** no finger and no note to come, in *Hot Cross Buns* and in a made-up song with two staffs. There it is small, 31 to 39 pixels high, instead of 67 to 77.
* **Drawing:** in the size of the phone, the page computed 8 to 18% of the time while it was played, and 30 to 58% when Chrome made the processor 6 times slower. The laptop was busy with other work (a load of 9 to 12 on 12 threads), hence the range. In a pause it computed nothing (below 1%).
  * This is one thread. The network has another one, in its worker, so they do not wait for each other as long as the phone has a free core.
  * So we draw 30 pictures a second and not 90, and the layers of the landscape are moved by the browser itself.
  * **Not measured: the Galaxy A15**, and what its graphics processor does. Look at *Computing* on the test page there first.
* **Hearing:** with computed tones in place of a microphone, the real network heard the first notes, and the fox went on to the next ones. No real piano has been tried with a game.
* **Stepping stones:** black on the darkest dot, the thin outline of a stone, is 12.7 to 13.3 : 1, usually 16 : 1, so the 12 : 1 of the other scenes holds here, too. (With the stones painted by our program, it had been 10 : 1.) The fox hid no note to come. In the size of the phone, the page computed 8% of the time while it was played, and 54% when Chrome made the processor 6 times slower (the plain game at the same time: 9% and 33%; load 6 to 11).
* **Hurdles** (2026-12-29, `node tools/game/hurdles.mjs`, on the built page in Chrome, load 5 to 20):
  * **The computer played** *Hot Cross Buns* with the space bar at 60, 80 and 120 beats a minute: without mistakes, 17 of 17 claps were right, and all four phrases won, at each tempo. With every sixth clap left out, the fox stumbled, and the same phrase came again.
  * **Claps from a file as the microphone:** recorded ones of one person, 10 tries at 80 beats a minute, in exact time. All 41 right claps were taken as right. A clap in the rest and a missing one were each forgiven once and counted the second time; claps 0.3 s too early and 0.3 s too late were told as such. From a clap to its paw print: 244 ms (median of 41; 183 to 297), without the delay of the screen and of a real microphone. The fox left the ground 9 to 59 ms after the note was due (one picture is 33 ms), once 136 ms, at the very start.
  * **What covers what:** in about 195 pictures each, on six sizes of screens, in the song and in one with eighths and ties, neither the fox nor a hurdle nor an answer lay over a head, stem, flag, beam or rest. To try the check itself, we moved the path 40 pixels down, and it told of it.
  * **Sizes:** the fox is 51 to 59 pixels high with the song of level 1, on a phone held upright 45. With many eighths, it is only 34 there. Black on the darkest dot behind the notes is at least 17.9 : 1.
  * **Drawing:** in the size of the phone, the page computed 25% of the time, and 87% when Chrome made the processor 6 times slower, at a load of about 17 (*Stepping stones* at the same time: 16% and 86%; the plain game slowed down: 51%). This is more than on the quieter computer above, so do not compare them. The fox runs all the time, so there is always something to draw, but the network does not run in clapping games.
  * **Not tried:** children, a real microphone in a room, the Galaxy A15, Firefox and Safari.
* **Hide and seek** (2026-12-29, `node tools/game/hideandseek.mjs`, on the built page in Chrome; load 6 to 29):
  * **From the beginning to the end,** with the keys of the computer, 1 s after each tone: 29 s for who knows, 123 s for who guesses without remembering where the fox has just looked (37 keys), 192 s for who always strikes middle C. Since then, the tone waits 0.8 s longer after each wrong key, so who guesses needs up to about half a minute more.
  * **A recorded piano** through a microphone which also hears the game, played by who guesses: 96 s (Steinway) and 95 s (Kawai), 27 strikes each, of which 3 and 2 were "not sure".
  * **A finger** on the key, on the burrow and on the button did what it should. On six sizes of screens, with and without less motion, all eight burrows and keys were on the screen, each burrow over its key, nothing was covered, and nothing told the answer.
  * **The two Cs** (`node tools/game/octave.mjs`: four recorded pianos, all loudnesses, a quiet and a noisy room, 104 strikes of each C). A right C was never called wrong, 200 of 208 were right, and the rest was not clear. With the other C, 154 of 208 were empty, 51 "not sure", 3 not heard, and none was taken for the right one. Before the rule for the lower octave, 16 were, nearly all on the Kawai: middle C was heard as both.
* **Listen and the concert** (2026-12-29, `node tools/game/concert.mjs`, on the built page in Chrome, load 3 to 54, as other programs were at work):
  * **Listen** played the song three times to its end, without asking for the microphone; for each of the 51 tones a flower opened, and nothing was judged.
  * **The concert, played on the keys of the computer,** was won without mistakes in one go. After a wrong key in the second or the third phrase, it asked for this one note, and then went on from the start of this phrase, not of the song. After two mistakes in a phrase, there was help and then the same without it. Then the band played, and all came to the front. A finger (made by Chrome's tools) played the first phrase and a half on the phone, both ways.
  * **What covers what:** nothing in the song of level 1, on six sizes of screens, with all friends there. This also found that the fox ran out of the picture over the next notes if two lines stood side by side and Chrome had set one 0.03 pixels higher; *The run* had the same mistake. Mended. **Open:** with two staffs and quick notes (*World 3*) on the computer, the fox was over a note to come in 2 of 173 pictures. We suspect the jump to the next line, but did not look into it.
  * **Recorded pianos in exact time** (`node tools/game/wholesong.mjs`: the real network, decision and rules, with the ticks and quiet noise in the sound, but without a browser). They played the whole song at 108 beats a minute, on the beat and up to 0.2 s before or after it, for the first time and after a song which was in time. **No right strike was called a mistake:**

    | | Right strikes called a mistake | Up to 0.13 s off the beat |
    |---|---|---|
    | Knight, Steinway, Kawai | 0 of 633 | Won in one go in all 30 trials |
    | Yamaha | 0 of 207 | Won in one go in 4 of 10; in the others, one tone was "not sure" and its phrase was asked for again |

    0.2 s off the beat was forgiven the first time, and told as too early or too late once the game knew the child. An E instead of C was told as wrong for the first three pianos; with the Yamaha it was "not sure".
  * **A recorded piano as the microphone of the page:** the Steinway played all 17 notes right and in time, and won (load 4; from the strike to its answer 327 ms, the median of 17). Later, on the quiet computer (11:50 to 11:57), the others did as well; **no right strike was called a mistake:**

    | | Load | Called a mistake | Without an answer | From the strike to its answer (median) | |
    |---|---|---|---|---|---|
    | Knight | 5.1 | 0 of 17 | 0 | 309 ms | Won, all in time |
    | Kawai | 5.0 | 0 of 17 | 0 | 319 ms | Won, all in time |
    | Yamaha | 3.8 | 0 of 17 | 3 | 320 ms | One E of the last phrase was not heard, so it asked for this phrase again, and the file was over |

    In another trial with the Knight, the file was 86 to 90 ms too early, so all 17 notes were "too early". The game blamed nobody, and took it as getting to know the child. Earlier, on the busy computer, with the file 120 and 130 ms off, one right strike each had been called a mistake in two trials; the tool tells such trials, and they do not count.
  * **Not tried:** children, a real piano and microphone in a room, the Galaxy A15, Firefox and Safari. Nobody has listened to the band.
* **The run** (2026-12-29, `node tools/game/run.mjs`, on the built page in Chrome, load 3 to 25, as other programs were at work):
  * **The computer played** *Hot Cross Buns* at 80 beats a minute: without mistakes, 17 of 17 notes were right and in time. A wrong key, a wrong key too early, a right one too early or late, and a missing one each showed what the table above says. A finger (made by Chrome's tools) played a phrase on the keys of the screen, on the phone both ways, with and without less motion.
  * **What covers what:** in 221 to 248 pictures each, neither the fox, also in flight, nor a sign lay over a note to come. That was on six sizes of screens, in the song, in one with eighths and in one with two staffs, where the upright phone asks to be turned. Before a note is played, the fox covers at most 5% of its head. With one staff it is 45 to 77 pixels high, with two 27 to 33.
  * **Contrast:** black on the darkest dot behind the notes is at least 16.2 : 1, on a flower 14 : 1 (computed from its colour).
  * **Recorded pianos as the microphone,** at 80 beats a minute, through the real network. **No right strike was called a mistake** in the two trials in which the time of the sound was sure:

    | | Load | Right strikes called a mistake | From the strike to its answer |
    |---|---|---|---|
    | Steinway, 12 tries | 4 to 13 | 0 of 38 | 349 ms (median of 33; 137 to 494) |
    | Knight, 6 tries | below 8, then up to 18 | 0 of 26 | 430 ms (median of 23; 322 to 716), but 320 to 370 ms in the first three tries |

    Of these strikes, 10 and 5 had no answer: they were not heard, the sound was lost, or the try had ended before them. The fox landed 22 and 42 ms after the notes were due (medians; at most 125; one picture is 33 ms). A late tone made the beat wait, a missing one was forgiven the first time, and a tone 0.3 s too early was told as such. An E instead of D, just after an E, was not heard as a wrong tone but forgiven.
  * **All four pianos, on 2026-12-29 from 10:42 on** (`run.mjs hear --quiet 8`, 7 trials of six to nine tries). It was quiet at first (a load of 4 to 6, of which about 3 are our own Chrome and network), but other programs often came in between:

    | | Load | Right strikes called a mistake | From the strike to its answer (median) |
    |---|---|---|---|
    | Knight, first trial | 5 | 0 of 26 | 325 ms |
    | Knight, second trial, after the repair below | 5.5 to 6 | 0 of 26 | 316 ms |
    | Steinway, both trials | 4 to 20 | 0 of 52 | 306 and 341 ms |
    | Kawai, both trials | 7 to 17 | 0 of 52 | 343 and 350 ms |
    | Yamaha, first trial (the second one was given up each time, at the latest in its last try, as the sound was shifted or the computer too busy; no right strike was called a mistake until then) | 5 to 6 | 0 of 9 | 321 ms |

  * **A right D was called wrong, without any lost sound: a real bug, mended.** The second trial with the Knight had failed twice before, with 1 of 26 each (load 4 to 6, 0 ms lost). In the second of them, the game did not count the first E, and then took the right D for a wrong E.
    * **Why:** the game listens for its own ticks, to learn how late the device is ([BEAT.md](BEAT.md)). A file as the microphone does not have these ticks, just as with headphones. Then the strikes of a child who plays evenly and a little early can pass for them, almost a beat late: about 0.7 s. With such a delay, the rules give exactly this verdict, and the fox lands too late, as it did from the third try on.
    * **What is sure:** a test shows that the old rule learned such delays, and that the next right phrase was then called a mistake (`test/roundtrip.test.ts`). That it did so in this very trial was not recorded: it only fits. The trial after the repair had no mistake, and all 26 strikes got their answer, but there the old rule, which ran beside the new one, had learned nothing wrong either.
    **C instead of D was heard as wrong** in all trials which got that far, with each piano at least once, but for one: with the Knight, the C was once too uncertain (0.61), so the game was "not sure". D 0.3 s too early was told as such with the Knight, the Steinway and the Kawai. The Yamaha stops at its loud E4, which is hardly heard ([below](#what-we-measured)): the game is not sure, and asks for the phrase again, while the file plays on.
  * **Three mistakes of our tool, not of the game,** which had looked like it:
    * A tone longer than its recording (1.6 s) broke off in full sound. In the slower try this gave 8.4 s of "lost sound" with each piano, at any load, and thus "not sure". The damper now falls before the end.
    * After a phrase which was not won, the game asks for it again, but the file plays the next one. In a trial with the Yamaha this counted as "9 of 26 right strikes called a mistake", with only 10 ms of sound lost: the game had asked for E, and heard C. With or without the beat, the game and the file may be out of step as well. Such strikes are now told apart, and do not count.
    * **Shifted sound is real, also on a quiet computer:** in 10 of the first 18 trials, all strikes came 60 to 111 ms too early for the game (once 230 ms, at a load of 18). It happens between the three tones which tell where the file is and the first try; we did not find out why. The tool gives such a trial up. Only the file is off: a child plays to the tick which it hears.
  * **Trials which do not count:** on the busy computer (a load of 25 to 45), one such trial with the Knight called 13 strikes mistakes before the tool noticed the shift. In others, the game said that the device is too busy, and did not begin.
  * **Not tried:** children, a real piano and microphone in a room, the Galaxy A15, Firefox and Safari; and how much the page computes in this game (`check.mjs paint`).
* **From the sound to the picture** (`node tools/game/listen.mjs --times 3`): recorded pianos play phrases with one wrong tone from a file as the microphone, with the loudness which "Hello, piano!" would have stored. The child plays on without looking, which is the worst case, as a tone which we miss shifts all the others. It counts how many right strikes were called wrong; "before" is the version of commit 060a92c:

  | Right strikes called wrong | Knight | Steinway | Kawai | Yamaha | All |
  |---|---|---|---|---|---|
  | Quiet computer (load 3 to 5), before | 0 of 24 | 0 of 24 | 0 of 24 | 9 of 24 | **9 of 96** |
  | The same, now | 0 of 24 | 0 of 24 | 0 of 24 | 0 of 24 | **0 of 96** |
  | Other programs at work (load 6 to 49), before | 1 of 24 | 0 of 24 | 11 of 24 | 8 of 24 | **20 of 96** |
  | The same (load 5 to 50), now | 0 of 24 | 0 of 24 | 0 of 24 | 0 of 24 | **0 of 96** |

  The two busy rows were measured in turns, but the load changed by itself, so they were not equally busy for each piano. The quiet row "now" was measured before the last rules were added (the key which rings on, and a child who begins too early); these only excuse more. One second for an excused key was 1.5 s in the busy row. With the final rules, only four more trials were possible, at a load of 24 to 29: nobody was blamed, but the hearing was 2 to 4 s behind in all of them, so only 3 of 32 right strikes were heard. Busy, 31 of 96 right strikes were not heard at all (before: 22), most of them in the three trials in which the piano began before the game was ready.

  * **Why a right tone was called wrong**, in short: a tone which was not heard shifted the rest; and lost sound made ringing tones seem struck again. Both, and what we do now: [REPETITION.md](REPETITION.md#a-tone-which-we-missed) and [DECISION.md](DECISION.md#lost-sound).
  * **When the hearing is far behind:** with other programs at work (a load of 28 to 63), a step took 37 to 69 ms, the hearing was 4 to 8 s behind, and 6 to 9 s of sound were lost. In all 8 trials the game noticed it, told the child that it did nothing wrong and the adult what to do, and blamed nobody.
  * **The final rules, on 2026-12-29** (`--times 3 --loading 20`, 12 trials): again **0 of 96** right strikes were called wrong, and 16 were not heard. The computer was quiet only when we began (a load of 0.8, before our own Chrome and network); then other programs compiled and computed beside it, on and off, so the load was 6 to 18:

    | | Load | Not heard | Wrong tone told | Came to the end |
    |---|---|---|---|---|
    | Steinway | 5.5 to 7.5 | 0 of 24 | 2 of 3 | 3 of 3 |
    | Kawai | 14 to 17 | 0 of 24 | 2 of 3 | 3 of 3 |
    | Knight | 11 to 18 | 10 of 24 | 1 of 3 | 1 of 3 |
    | Yamaha | 5.8 to 13 | 6 of 24 | 1 of 3 | 0 of 3 |

    All 10 of the Knight belong to its first two trials, at a load of 15 to 18, in which the game needed more than 20 s to load, so the piano began before it; in the third one, it was all right. The Yamaha is the hard case below, and its third trial began too early as well. When the load was below 8, a step took 9 to 10 ms, the hearing was at most 0.1 s behind, and no sound was lost. In the second phrase of each piano, the wrong tone was not told, as it repeats the one before it, and that is excused once ([DECISION.md](DECISION.md#lost-sound)).
  * **On a quiet computer to the end** (2026-12-29, 11:35 to 11:44, the same command): again **0 of 96** right strikes were called wrong.

    | | Load | Not heard | Wrong tone told | Came to the end |
    |---|---|---|---|---|
    | Knight | 4.3 to 5.3 | 0 of 24 | 2 of 3 | 3 of 3 |
    | Steinway | 3.9 to 4.8 | 0 of 24 | 2 of 3 | 3 of 3 |
    | Yamaha | 4.2 to 4.6 | 5 of 24 | 1 of 3 | 1 of 3 |
    | Kawai | 4.7 to 12 | 7 of 24 | 2 of 3 | 2 of 3 |

    In the ten trials below a load of 6, a step took 9 to 10 ms, the hearing was at most 0.1 s behind, and no sound was lost. The 7 of the Kawai belong to one trial, in which other programs came in (a load of 12): 0.4 s of sound were lost, and the game said so and began again. The one wrong tone in three which was not told is again the one which repeats the tone before it.
  * **Open:** whether a real microphone loses 10 or 20 ms without a sign, as Chrome's file does, above all on the Galaxy A15.
  * **The loud E4 of the Yamaha** is hardly heard, and so is its F4 sometimes. The phrases of this piano do not come to their end, as a file cannot answer the question to play once more. It is not clipped (its peak is at 0.4), and neither is the loudness to blame alone: that E4 is the loud G4 of the collection, moved down by three semitones, and has a certainty of 0.30 to 0.35 at any loudness. The softer recordings of E4 have 0.85 and 0.91, and E4 made from the C4 has 0.98. So it is this one recording, with the shift. We changed no threshold for it, as the Yamaha is one of the pianos held out, and keep it as a hard case.
* **The last tone of a phrase:** it had seemed that E and D of *Hot Cross Buns* are heard, but the last C is not. `tools/decision/lasttone.mjs` played these three tones from four recorded pianos and computed ones through the network, the decision and the rules, in exact time.
  * The C was right in 29 of 30 cases in which the piano kept to the beat or came late as a whole, and the sound went on for at least 0.5 s: loud, soft, short, with and without a beat. In the other one, late on the Yamaha, the network hardly heard the first E (0.13), so the game took the D for a wrong E, and never came to the C: a false "wrong". Since then, such a note is "missing", and a missed tone does not make the next one wrong ([REPETITION.md](REPETITION.md#a-tone-which-we-missed)). So neither the key, nor the end of the phrase, nor the rest after it is to blame.
  * It stayed open in all 5 cases in which the sound ended 0.2 s after the strike, as the recognition needs about 0.3 s more. A file played as microphone may end so; a real microphone does not.
  * It was never asked for in all 5 cases in which the piano played faster than the beat: then the D is too early, and the music stops there, as it should.
  * On an overloaded computer (a load of 15 to 23 on 12 threads), the network fell seconds behind, and tones were lost, any of them. Which of the three it was in the first trial cannot be told any more.
