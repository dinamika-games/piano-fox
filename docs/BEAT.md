# The beat, and who has the turn

How the game counts for the child without hearing itself: DESIGN.md, [section 8](../DESIGN.md#8-sound-the-game-and-the-piano-share-the-air). `beat.html` lets one try it out. All numbers here come from computed rooms and recorded sounds, measured on 2026-12-28. **None comes from a real loudspeaker, microphone and piano together**; see [the end](#what-only-a-real-piano-can-tell).

## How to use it

`Air` (`src/sound/air.ts`) is the one place which knows who has the turn. A page needs one for each `AudioContext`, best that of the microphone:

```ts
const air = new Air(context, tickPlayer(context, cents), {
  onDeaf(spans) { evidence.setDeaf(spans); hearing.setDeaf(spans); },
  onTick: (tick) => evidence.addTick(tick),
  onTicking: (hertz) => hearing.setTick(hertz),
});
const beat = createBeatView();            // beat.element is an SVG; give it a place and a width
new Judge((news) => air.hear(news));      // and all else which wants the news
// In `startHearing`:  onOnset(onset) { evidence.addOnset(onset); air.addOnset(onset); }

const playing = piano.play(strikes, 0.5);
air.add(playing);                         // all which the game sounds, except the ticks
air.ticks = false;                        // only the visible beat

// With each picture:
air.update();
if (!air.isSounding) { … }                // the child's turn may begin
beat.show(beatPictureAt(air.pulse, air.audible(clock.now())));
```

* A voice, the woodpecker or an effect is told as `{ start, end }`, in seconds of `context.currentTime`. Whoever stops it early makes `end` earlier. The voice of the fox goes through `air.addVoice` instead: over it, what is very clear is still heard ([VOICE.md](VOICE.md)).
* `air.pause()` takes back all ticks, `air.resume()` allows them again. After `Judge.stop()`, call `air.update()`: without a beat there are no ticks.
* Give `Judge.setQuiet` the time `air.quietAt` when it has come.

## Who has the turn

**What counts is when a key was struck, not when we hear of it.** The network tells of a strike about 0.3 s later. If we closed the ear for a while after the last tone of the game, by the clock on the wall, we would lose the first note of a child who begins at once. So `Air` tells *spans* on the clock of the sound, and `Evidence` and `ClapFinder` leave out what was struck within them. The level of the claps is learned only from claps which count.

A span goes from 0.03 s before the first tone until

> the last key is let go + the delay from the game to its own microphone + 0.1 s

**Is this long enough?** In the computed sounds, it is more than enough:

| Sound of the game | Room, time to fade by 60 dB | What the recognition still found after its end |
|---|---|---|
| 20 tones of the game's piano, G2 to A5, through a computed phone | 0.3 s | nothing, not even between the strike and the end |
| the same, directly | 0.8 s | nothing |
| 24 spoken numbers | 0.3 s and 0.8 s | no strike, no clap, nothing unclear |
| 24 knocks | 0.3 s and 0.8 s | the same |

So what rings on is not struck again, and the span needs not wait until the damper has silenced the string (`silentAt`, up to 0.6 s later). Another recorded piano which struck a key 0.02 to 0.4 s after the end was still recognized 156 times of 160, never wrongly, and four times "not sure". The 0.1 s are for real rooms, which we have not measured.

**What it costs:** a child who strikes less than 0.1 s after the end of the fox's last tone is not heard; until the delay is known, less than about 0.25 s. After a count-in of at least a beat, this cannot happen.

### The delay

| | Until the ticks were heard | Afterwards |
|---|---|---|
| Delay of the span | what the browser tells + 0.15 s | as measured |
| Time told to `Evidence.addTick` | what the browser tells + 0.04 s | as measured |
| The visible beat | what the browser tells | the same, but at most the measured delay, and at least that less 0.15 s |

* **Browsers tell only a part of it.** `outputLatency` is an estimate, is missing in older browsers, and is 0 in Chrome before anything sounded; then we take `baseLatency`, or 0. Nothing tells how late the microphone is. Over Bluetooth the number may be quite wrong.
* **So the game listens for its own ticks** (`src/sound/roundtrip.ts`): if at least 4, and three quarters, of the last 8 ticks have an onset after the same delay (within 0.02 s, at most 0.7 s), that is it. A count-in of four beats is enough. On the built page, with its own sound led back to its microphone, it measured 100 to 101 ms for a delay of 100 ms, and 300 to 301 ms for one of 300 ms, while the browser told 32 to 48 ms.
* **What it must not take for them:** with headphones, or the sound turned off, the microphone does not hear the ticks. A child who then strikes on each beat, but 0.03 to 0.12 s early, also has a constant delay: almost a beat after the last tick. The game believed that until 2026-12-29 (e.g., 0.63 s at 80 beats a minute), and then took later right strikes for far too early, or did not count them at all, so that the next tone was called wrong. Now no delay counts which ends within 0.15 s before the next tick (`test/roundtrip.test.ts`).
* **Before the first ticks of a session, a loudspeaker over Bluetooth which the browser does not know may outlast the span:** if it is more than about 0.25 s late, the end of the fox's last tone may be heard on the child's turn. The strikes of that tone themselves lie well before. A game should therefore let the child count in once before the fox plays, or play the ticks of a count-in to the fox as well.
* **With headphones, nothing is learned here.** With a cable, nothing is needed. Over Bluetooth, the delay has to be learned from the child, which works up to about 0.3 s ([TIMING.md](TIMING.md)).
* **In a clapping game or a song, the delay already holds for the try whose count-in tells it.** If the loudspeaker is about 0.45 s late, it is known only just before the first note, and a clap along with the last tick may still be taken for one too many.
* `Timekeeper` believes a constant delay of at most 0.2 s ([TIMING.md](TIMING.md)). So it starts from `air.measuredDelay` where that is known (`Timekeeper.setDevice`), and has to learn only the rest.

### A whole round

`tools/sounds/round.mjs` plays 24 rounds with the real network, `Evidence`, `Air` and `Judge`, but computed time: the fox plays E D C or not, then come the count-in and the child, on another recorded piano, right with what they hear, 0.06 s before, or 0.06 s after it. The browser tells 30 ms, and the true delay is 60, 200 or 300 ms.

* The delay was found each time, within 1 ms. All three strikes of the fox were ignored.
* All 54 tones of the child were recognized, also the first one, whose time was right within 1 ms. 48 were judged "right", and 6 first tones "hesitated": those which came more than about 0.25 s after the planned beat, because of the 0.2 s of `Timekeeper` above. With a delay of 60 ms, all were right.
* Without a child, the first note was "missing" each time, so no tick was taken for it.
* **Until the delay is known, `Evidence` minds the ticks at the wrong time.** With 200 and 300 ms, it told of 5 or 6 keys which nobody had struck. They came during the count-in, where they do not count. With 60 ms, there were none.

In the browser, only the claps could be tried in this way: the computer was too busy with other work for the network, which lost 3 to 7 s of sound.

### Keys, the screen and MIDI

They cannot hear the game, so no span concerns them. But a child who presses a key while the fox still plays has not waited for their turn. `quietAt` is the moment when the last tone has left the loudspeaker; before it, `Echo` counts nothing, whatever the input. The microphone's extra time (delay of the room and of the microphone) is not asked of them.

**In ear games, a key counts earlier:** from 0.15 s after the beginning of the last tone on (`early` of `Echo`). Who recognizes the call at once has done nothing wrong, and a key cannot be the echo of the game. So it is for a digital piano, too ([MIDI.md](MIDI.md)).

**The microphone cannot do that**, as the tone of the child and that of the game would be mixed. But it notices that something was struck: `Frame.addOnset` takes an onset which comes later than the call itself can, and the call then comes again a second after it is over, once. These games have no ticks, so `Air.add` learns the delay from the tones of the game.

### The count-in

**The ticks do not close the ear.** Otherwise the last tick of the count-in would hide the first note of a child who comes in with the beat, or a little early. They are told to the recognition instead, see below.

**A voice which counts does close it**, as it can be taken for keys and claps. A strike counts from half a beat before the first note on, so the last spoken word has to end at least half a beat + the delay + 0.1 s before the first beat; what does not fit is only shown (`Frame.speaksUntil`). At first it had to be over only 0.05 s before the first beat, and a first clap which came a little early was lost. At 80 beats a minute, a beat has 0.75 s, so "four" cannot be spoken: better only tick on the last beat.

## The tick

Made by `src/sound/tick.ts`: a sine of 960 Hz, 40 ms long, which swells for 5 ms and fades for 20 ms. The first beat of a bar is the loudest, what lies between the beats the softest. It is tuned together with the child's piano. `Ticker` plans ticks 0.25 s ahead, compares the plan with `Pulse` at each picture and at all news, and takes back what is no longer wanted. If the page hung or was in the background, the missed ticks are left out.

### Its pitch

The network takes a tick for a key, so `Evidence` has to be told, and is then stricter with that key and its two neighbours. **960 Hz lies between A♯5 and B5, and it is told as B5 (83).** The network is then sure of neither. Told as the A♯5 below, `Evidence` would also be stricter with A5, which the child plays.

*Alone*: 60 ticks, from very soft to loud, in a computed room, told to `Evidence`; without knowing how loud the piano is, and with a soft piano. *Over the piano*: each of the 39 keys from G2 to A5 once, on two recorded pianos, softest and loudest strikes, with ticks on the strikes and between them; right of 156. "Louder" compares tick and piano tone.

| Pitch | Alone: keys which nobody played | Tick 10 dB softer: right | wrong | Tick 5 dB louder: right | wrong | invented |
|---|---|---|---|---|---|---|
| no tick | | 155 | 0 | | | |
| A♯5, 932 Hz | 18 and 18 | 152 | 1 | 147 | 1 | 1 |
| 960 Hz, told as A♯5 | 0 and 0 | 152 | 1 | 150 | 0 | 1 |
| **960 Hz, told as B5** | **0 and 0** | **153** | **1** | **154** | **0** | **1** |
| B5, 988 Hz | 34 and 38 | 152 | 0 | 150 | 0 | 7 |
| 1017 Hz, told as C6 | 1 and 0 | 151 | 0 | 150 | 0 | 0 |
| C6, 1047 Hz | 44 and 43 | 153 | 0 | 152 | 0 | 4 |
| C♯6, 1109 Hz | 38 and 44 | 153 | 0 | 150 | 1 | 5 |

* The rest of the 156 is "not sure". The differences over the piano are small, a few tones, and may be chance. Those of the tick alone are not.
* **`Evidence` has to know of the ticks:** without that, the same 960 Hz gave 52 and 71 keys which nobody played, though none with a certainty above 0.6.
* The one invented strike is a B5, which no song has.
* **A tick close to a strike moves its time by up to about 20 ms**, towards the tick. Onsets closer than 50 ms are one.
* **A very soft tone right on a loud tick can go unheard**, and is then "missing" rather than "not sure". The tick should stay softer than the child.

### Claps

A tick is not taken for a clap. But under a loud tick, a clap did not look like a clap any more. So while the game ticks, a narrow filter takes 960 Hz out before the features of a clap are measured (`src/hearing/notch.ts`). If hardly anything is left then, the sound was the tick itself, and stays as it is.

224 recorded claps of the part for study ([CLAPS.md](CLAPS.md)), in phrases of eight, with a tick near each clap and between them; "louder" compares the peaks:

| Tick | Missed without the filter | Missed with it | Invented |
|---|---|---|---|
| none | 0 | 0 | 0 |
| 15 dB softer than the clap | 1 | 0 | 0 |
| 5 dB softer | 43 | 8 | 0 |
| 5 dB louder | 186 | 134 | 0 |

A tick louder than the claps hides them, with or without the filter. The device is mostly nearer to the ear of the microphone than the hands are, so **this has to be tried on the phone**.

## The visible beat

`beatPictureAt` (`src/game/beatpicture.ts`) tells what to show, `createBeatView` (`beatview.ts`) draws it. The beats of a bar lie around a ring, the first at the top. A ball hops from one to the next and lands on the beat, so one sees the beat coming: people kept time with a ball which bounces like a real one as steadily as with a metronome (Gan et al., 2015). In the middle stands the number which one counts.

* It follows the same `Pulse` as the ticks, but by what one hears *now*.
* While the beat waits, the ball rests on its place and is hollow.
* It does without colour. Nothing flashes: the surface keeps its brightness, and only small things move (WCAG 2.2, criterion 2.3.1).
* For those who want less motion, the ball does not hop but only changes its place.
* The number is a quarter as high as the picture: at 150 px, about 6 mm on a phone. For a music stand, give it more where there is room. Not tried with a child.

## What only a real piano can tell

* Whether the tick is loud enough for the child, and still softer than the piano and the claps at the microphone.
* How long the room and the loudspeaker of the phone ring, and so whether the 0.1 s are enough.
* Whether the phone learns its delay, with its own loudspeaker and over Bluetooth, and whether its own echo canceller lets the ticks through.
* Whether the ball and the ticks seem to be together.

**To try it out** (5 minutes): open `beat.html` on the phone, on the music stand.

1. Choose *nothing*, tick *Microphone*, press *Start*, and be quiet for half a minute. The page should then say how late the microphone hears the tick. "Counted" should stay 0.
2. Choose *Hot Cross Buns*, and also *The fox plays first*. Listen to the fox, then play the phrase with the tick. "Counted" should be the number of your tones, and the first one should not be missing.
3. The same with the eight claps.
4. If you have a Bluetooth loudspeaker, repeat 1 and 2 with it.

If something is wrong, a picture of the page is enough to tell us the numbers.

To repeat the measurements, see the README.
