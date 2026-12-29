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
| `clapping` | Claps the rhythm of the song in time | yes |
| `woodpecker` | The same, after the game has knocked it | yes |
| `reading` | Plays each note until it is right, without a beat. With `drawn` instead of `song`, the notes are drawn by lot, and each phrase is a song of its own (`part.song`) | no |
| `ear` | Finds the tones which the game played. There are no notes on the screen. With `drawn` instead of `passages`, single tones are drawn by lot, and `part.tones` tells which ones may come | no |
| `free` | Whatever they like; nothing is judged | – |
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

`make` gets the `Stage` (`src/game/stage.ts`). From back to front: the landscape, `behind`, the notes, `before`, `help`, the fox, and the bar with the pause, `message`, the beat, and `heard`.

* `fox.jumpTo`, `jumpAlong`, `runTo`, `act`, `stand`, `hide`. A place is a note, or `{ across: 0…1 }` on the grass. It is said once; the fox then moves by itself, also after the phone was turned. Name movements other than standing, jumping, stumbling and cheering in `movements`, so that they are loaded: `run`, `dig`, `yawn`, `wobble`, `listen`, `detective`. `act("listen", true)` holds a pose until `rest()`.
* Things and animals (hurdles, the burrow, the mouse, stars, …): name them in `things`, and show them with `createThing`, see [PICTURES.md](PICTURES.md).
* `placeOf(note)`: where its head is, in CSS pixels, and how far the lines are apart. `undefined` if its line is not shown. Ask again at `placed`.
* `lineOf(note)`: the same for its line: its ends, the clef, and the free room below. `room` (`GameKind`) asks for more of it.
* `behind` and `before`: append your own elements, and move them by `transform` or CSS, which costs least.
* `backdrop`: between the sky and the meadow, for what belongs to the landscape, as the river of *Stepping stones*. It is as wide as the screen; `edge` tells where the coordinates of `placeOf` begin.
* `say(text)`: a short text at the top. It goes before what the page tells there, so take it away with `say("")`. The voice says it, too, as soon as nobody has to be heard: [VOICE.md](VOICE.md). So use only phrases of `SAYS` in `src/texts.ts`, at most four in a game, and better none where a picture tells it. The next try waits until the fox has finished.
* `again()`: only in ear games, sounds the call once more. `press(key, event)`: a finger touched something which stands for this key.
* `growFox(height)`: only when nothing is to be read any more. The notes disappear, and the fox is so high until the next try. Name in `large` (`GameKind`) which movements and things are shown larger, so that they are sharp.
* `mark(note, "class")`: gives a note head a CSS class.
* `help` (over the meadow) and `heard` (in the upper right corner) belong to [the help](#the-help) and to [the tone heard last](#the-tone-heard-last). A game does nothing for them, and puts nothing there.

Whoever plays without the microphone gets a few keys to tap at the bottom of the screen (`src/game/screenkeys.ts`), without names, if 15 white ones are enough. They always look the same and never tell which one is right. In ear games they are always there, as nothing else shows which key is meant, and a touched key sounds. A game without notes may tell with `foxHeight` how high the fox is.

The stage itself lets the missed note glow (with a ring, so not only by colour), puts dots around what we want to hear once more, and makes the notes pale which are not to be played now.

## Pause

The button, Escape, a page in the background, a phone call, and a phone held upright (if the game does not say `upright`, or the notes do not fit) all pause: nothing counts, all sound stops, and the same try begins again with its count-in. Only the turned phone goes on by itself; it is noticed also if its automatic rotation is off ([LEVEL.md](LEVEL.md#turning-the-phone)). The card shows large pictures: go on, from the beginning (with `onAgain`), and out of the game.

## While it loads

Below "The fox is coming …" a ring turns, and tiny words tell what is going on: opening the microphone, loading the piano model (how many MB of 28), loading the program which runs it, starting it, loading the sound and the pictures. They come from those who do it (`Step` in `src/game/waiting.ts`), never from a timer, and are not spoken. The ring turns by CSS alone and only by its `transform`, so it goes on while the page hangs; with less motion, it grows paler and darker. "Hello, piano!", the screen of the level and `index.html` have the same ring. Whoever adds something that takes longer than half a second uses `createWaitingSign`.

`node tools/game/waiting.mjs` tries it in Chrome, also with a slow and a broken connection. On 2026-12-29, at load 7 to 11, the page was made to hang for 2 s: the ring still had 119 pictures, 33 ms apart at most.

## What is where on the screen

`src/game/stageplan.ts` shares it out, and the notes come first:

* The landscape gets 20% of the height, or less, down to 5%, if the notes would get clearly smaller, be fewer, or lose their fingers. When there are less than 72 pixels, only the flowers in front look in from below.
* On a phone there is one phrase at a time; in the concert, and on larger screens, all of the song.
* The fox is 3.2 distances of the lines high, or less, down to 2.2, so that it covers neither a finger nor the next note. It stands a little right of the note head, so that the stem comes out between its tail and its head.
* The landscape moves slowly with the music, the music never. For people who asked for less motion, the landscape stands still, and the fox only changes its place.

## The help

`src/game/help.ts` is told the same as a game, and shows the picture of the keys and the two hands. **When help is due, only the rules say** (`showKeys` and `soundsFirst`, [REPETITION.md](REPETITION.md)). How much of it is shown is in `helpsteps.ts`, and where it stands in `helpplan.ts`, both without a browser.

| Game | Picture of the keys | Hands | Tone heard last |
|---|---|---|---|
| *Stepping stones* | After three wrong keys at a note, without fingers | No: drawn notes have no fingers | Yes |
| *The run*, and any other game with `kind: "song"` | From the 6th try of a phrase | Yes, if the song has fingers and `fingers` is on | Yes |
| The concert | As in *The run* | Only together with the keys | Yes |
| *Hide and seek* | The keys to tap, always and without signs, also with a piano | No | No: the fox runs to it |
| *Hurdles*, clapping games | No | No | Yes, a clap |
| *Listen* | No | No | A loudspeaker: nobody listens |

**A new game gets all this from its `kind`** (`helpFor`). It has nothing to call. Only an ear game puts its keys to their place itself.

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

## The concert

`src/games/concert.ts`. The last sublevel: the whole song on the piano, at its own tempo. It looks as *The run* does, and is judged by the same rules; after a mistake it goes on [from the current phrase](REPETITION.md#the-concert).

* **For each finished phrase, a friend comes** out of the grass, and stays whatever happens. So one sees that the phrase is safe. Its flowers stay, too. With more or less than four phrases, they come in even steps, the last one with the last phrase.
* **When all is played, the friends are a band** and play the song once more, with the fox on the notes: the mouse plays the tune an octave higher, the hedgehog the chords, the hare the bass, and the rabbit answers in the long rests. Then the notes go, all stand large in a row, hop for joy, and petals fall.
* What the band plays is worked out by `src/music/band.ts` for any song with one tune: for each half bar the chord (home, fifth or fourth) to which most of the tune belongs. 👤 Nobody has listened to it yet.

**Why the band is silent while the child plays.** We looked at three ways:

| | |
|---|---|
| Together with the child | The microphone hears the band as well as the child, and the network cannot tell whose tones they are. It would take the band for the child, or the child for nobody |
| In the rests between the phrases | The rests of level 1 last 1.1 s at 108 beats a minute. A piano was heard surely only 0.6 s after the end of a tone of the game ([Hide and seek](#what-we-measured)), and the child may come a little early, so hardly anything is left for the band. The song would become less sure to be heard just where the phrases begin. Many songs have no such rests |
| **After the song** | Chosen. Nobody has to be heard any more, so all may sound at once |

With headphones or a MIDI cable, the band can play along: that is a task of step 4. Until then, the tick and the visible beat are all there is, as in the other games.

**While the band plays**, nothing is judged, the keys on the screen are gone, and a hearing which is behind does not matter. The concert is won before: whoever leaves now keeps it, and the band plays the next time.

**A phone:** sideways there are two lines of music, the later one always ready. With the keys on the screen they would lie on the lower line, so there it is one bar beside the next one. Upright, the bars stand below each other.

**Less motion:** friends are simply there, do not hop, and nothing falls.

**The delay:** if nothing is known of the device yet, a whole song may be heard as "a little early" or late. It is no mistake, but the child has to play it again. So open the concert with `kept.time` of an earlier sublevel of this child.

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

## What we measured

On 2026-12-28 with `node tools/game/check.mjs`, on the built page in Chrome without a window, in the sizes of a computer, a tablet both ways, and a Galaxy A15 sideways, with and without the bars of the browser.

* **The help** (2026-12-29, `node tools/game/help.mjs`, on the built page in Chrome, load 14 to 22):
  * **What covers what:** in *The run*, the concert and *Stepping stones*, with one staff, and *The run* also with two, on six sizes of screens, with the keys to tap and as at a piano, neither the keys, the hands, the buttons nor the corner lay on anything of the music, nor on each other. As the computer was too busy for the real network, a stand-in told that it is silent at the piano. So this is only about the places.
  * **Sizes:** a hand is 119 to 123 by 150 to 155 pixels on the computer and the tablet. On a phone, the hands are behind the button. The small piano is 14 to 29 pixels high. With two staffs on a phone only the small piano fits, 3 pixels below the notes.
  * **Steps:** from the 6th try on, played without mistakes by the computer, there was first the next key, then the keys of the phrase, then three tries without any, and the last of these won the phrase.
  * **Not seen yet:** children, a real piano, the Galaxy A15. With World 5 on a phone with the bars of the browser, the notes themselves do not fit; this is for step 4.
* **Contrast:** black on the darkest dot of the landscape behind the notes is at least 16 : 1, usually 19 : 1, with one staff and with two. (WCAG 2.2 asks for 4.5 : 1 for text.) The lines were 12 to 24 pixels apart.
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
