# The piano of the game

What the game itself plays: to *Listen*, in the echo games, and before a phrase is repeated. The code is in `src/sound/`; `sounds.html` plays it.
The tick, and that the game does not listen while it sounds, are in [BEAT.md](BEAT.md).

## How it is used

```ts
// loadPiano is that of src/hearing/pianostore.ts: how far the child's piano is off
const context = new AudioContext();          // or Hearing.context, if the microphone is on
startWithTap(context);                       // the first tap starts the sound, also after a phone call
clock.follow(context);                       // the PageClock of all inputs

const piano = new GamePiano(context, await loadPianoSound(context), loadPiano(deviceStorage())?.cents);
const playing = piano.play(strikesOf(phrase, phrase.tempo.slow), context.currentTime + 0.5);
await playing.quiet;                         // now the child may answer
```

* **All times are those of the AudioContext**, thus those of `Played` and of `PageClock`. `playing.start` tells when the phrase really starts: if the asked moment is already over, the whole phrase is later, and nothing is swallowed.
* **`quiet`** comes when the last tone has died away and has also left the loudspeaker, as far as the browser tells its delay (`outputLatency`; Bluetooth is often much later). It does not know the echo of the room; for the microphone, give `playing` to `Air` ([BEAT.md](BEAT.md)), which does. `silentAt` is the same moment on the clock, without that delay, and known at once. `piano.quiet()` waits for all that was asked to play.
* **`stop()`** fades all out within 20 ms, also what is still to come. Then `quiet` comes, too.
* If the browser holds the AudioContext, as during a call, the music waits, and `quiet` with it. If the AudioContext is closed, as when the microphone is given up, it is quiet; make a new `GamePiano` then. The loaded tones can be used again.
* **A key which is struck again** is let go 60 ms before. **The tones of a chord** are softer, by the square root of their number, so that a chord is about as loud as one tone.
* **Loud and soft** (`src/music/dynamics.ts`): the game plays the signs of a song, for both hands, wherever they stand, until the next one: pp 0.6, p 0.72, mp 0.86, mf 1, f 1.2, ff 1.45 of the usual loudness; an accent and sfz 1.15 of what is there. So from pp to ff there are 7.7 dB: the joke of the *Surprise Symphony* is heard, but nobody is frightened, and pp is not lost on a phone. Songs without signs sound as before. The band is as loud as its tune. On the real tones, the loudest moment of all songs is the encore of 5-08 with 0.95, after the limiter, which bends 5 of 100,000 samples there; the others stay below 0.8. When the microphone does not count depends only on the times, not on the loudness. The child is never judged by it.
* Keys outside E2 to A5 are refused.

## The tones

Ten recorded tones, every fourth key from F♯2 to F♯5, so each key is made from one at most two semitones away (A5: three). They come from the grand piano *Steinway B* of the Versilian Community Sample Library, CC0; see [NOTICES.md](NOTICES.md). It was chosen for its clean recordings: silent before each tone, nearly in tune, and equally loud. We take the middle one of three layers of loudness.

`tools/sounds/make.mjs` makes the file from the originals, whose SHA-256 it checks:

1. The mean of both channels, cut 5 ms before the strike; 5.5 s for the lowest tone, 3.5 s for the highest, faded out over the last second.
2. **Tuned**: `measureKey`, with which we also measure the child's piano, found them 0.7 to 5 cents flat. They are now in tune, each with A4 at 440 Hz, and `playbackRateFor` shifts all by what the child's piano is off.
3. **Heard on a phone**: a tiny loudspeaker hardly plays what is below about 800 Hz, and the low keys have most of their sound there. We hear their pitch from the higher partials alone (Schouten et al., 1962), if these are loud enough. So everything below 600 Hz is lowered, by up to 9 dB, until a phone takes away at most 6 dB, if that is possible.
4. **Equally loud**: the loudness (ITU-R BS.1770) as it is and that through our imagined phone have the same mean for all tones.
5. One channel, 32 kHz, 14 bits, FLAC.

**The file has 602 kB** for 45 s, a fiftieth of the network. It is loaded when the first sound is wanted (`loadPianoSound`), and takes 9 MB of memory at 48 kHz.

### Why FLAC

| | Size | Browsers |
|---|---|---|
| **FLAC**, 14 bits | 602 kB | Chrome, Edge, Firefox from 51, Safari from 11 |
| FLAC, 16 bits | 870 kB | The same |
| MP3, 64 kbit/s | 364 kB | All |
| WAV, 16 bits | 2.9 MB | All |

FLAC gives the very same samples in each browser. MP3 adds a short silence at the start, whose length depends on the encoder, and not every browser takes it away again; the strikes would then be early or late by that. Opus is smaller, too, but older versions of Safari read it only in a container of their own. The versions are those which MDN tells.

### If the file cannot be loaded

Then the tones are computed: sums of fading partials, at the same places, so nothing else changes. This happens after an error, or after 15 s of waiting. `loadPianoSound` never fails; it tells the reason in `problem`, and tries again when it is called the next time. Computed tones sound like a simple electric piano.

## The band beside the child

In the concert without the microphone, the band plays along with the child ([GAMES.md](GAMES.md#the-band-plays-along)), with a quarter of the usual loudness (`ALONG` in `src/sound/bandsetting.ts`). It follows the signs of the song, as the tune does. Measured by `node tools/sounds/band.mjs` on 2026-12-30: Chrome computes the concert with the code of the game, the tune on the piano of the game, as for who plays on the screen.

| Song | Band against tune, all of it | The same on a phone | Tune above the band at a strike, median and least | Peak of all |
|---|---|---|---|---|
| 1-01 | −9.4 LU | −10.5 | 11.2 and 10.5 dB | 0.43 |
| 3-01 | −10.9 | −11.1 | 11.7 and 10.7 | 0.48 |
| 4-04 | −11.8 | −11.2 | 12.3 and 10.9 | 0.56 |
| 5-01 | −12.5 | −14.2 | 11.1 and 10.3 | 0.67 |
| 5-08 | −16.1 | −16.5 | 12.0 and 9.8 | 0.87 |

* **At each strike the child is about 10 dB louder** than the band, or more. While a long tone of the child fades, a chord of the band may be up to 11 dB louder than what is left of it.
* **The tick stays clear:** at its pitch, it is at least 14 dB above the band.
* **No clipping:** only in 5-08 the limiter bends 38 samples.
* **In time:** the band starts 0.1 to 0.6 ms before the beat, as all recorded tones do. After a mistake it is silent within 75 ms, a picture and 20 ms of fading.
* **It costs nearly nothing:** two tones a beat at most. In Chrome, the pictures of the game took as long with the band as without it, within what a busy computer lets us see.

**Nobody has listened to it.** With `--keep DIRECTORY` the tool writes each song as a WAV file. A digital piano may be louder or softer than ours; there, only the loudness of the computer can be changed.

## What we measured

By `tools/sounds/check.mjs` on 2026-12-28: Chrome 159 without a window computes the sound with the code of the game (`OfflineAudioContext`, 48 kHz), and we look at the samples. **Nobody has listened to it yet, and no real phone has played it.**

| All 42 keys from E2 to A5 | Recorded tones | Computed tones |
|---|---|---|
| Pitch, by the partials together (`measureKey`) | −0.1 to 1.1 cents off | −0.1 to 0.1 |
| The same on a piano 35 cents flat or 60 sharp | −0.2 to 1.2 cents off | |
| Lowest partial alone, by another method | −5.0 to 4.5 cents off | 0.0 |
| Strike after the asked moment | −0.4 to 0.0 ms | 0.9 to 2.7 ms |
| Loudness as it is | −21.7 to −18.9 LUFS | −24.8 to −22.8 |
| Loudness on a phone (imagined) | −27.6 to −23.8 LUFS | −31.7 to −26.6 |
| Peak, of 1 | 0.33 to 0.44 | 0.16 to 0.40 |

* **The lowest partial** of the tones F♯2 and A♯2 is 5 cents too low and 4.5 too high, while their other partials fit. That lies in the strings, and we cannot correct it by playing faster or slower. In such low tones the higher partials give the pitch. If somebody hears a false step between G♯2 and A2, take another recorded tone there.
* **The phone is imagined**: a loss of 12 dB per octave below 800 Hz. If it is 500 or 1000 Hz, the keys differ by about 3 or 3.5 dB from the softest to the loudest.
* **Chords** of three to six keys reach at most 0.51, and the made-up music with two hands 0.56. Above 0.8, a curve bends the sound, so that it never exceeds 1; that was not needed anywhere.
* **The end**: a tone let go at 1.25 s was told to be silent at 1.818 s, and that was the last sample which was not zero, at −95 dB. Low keys die away within 0.6 s, high ones within 0.34 s.
* **Stopping** at 0.6 s gave zeros from 0.62 s on. The largest step between two samples was smaller than in the music before, so there is no click.
* **In the built page**, with its Content Security Policy, in Chrome and in Firefox: nothing is loaded before the first tap, then it sounds after 0.3 to 0.6 s; stopped, it is quiet after 60 to 70 ms, which includes the delay of the loudspeaker.
* **Firefox** 154 gives the same numbers as Chrome, within 0.1 dB and 0.1 cents; computed tones start up to 0.5 ms later. It cannot stop a computed piece in the middle, so stopping was only seen on its page.

### What our network hears

The made-up music of `notes.html`, at the tempo of the song, without what goes below E2. A strike counts as heard if the network finds its key within 0.1 s.

| Music | As it is | On a phone | Computed tones |
|---|---|---|---|
| World 1: single tones, right hand | 18 of 18, 0 invented | 17 of 18, 0 invented | 18 of 18, 3 invented |
| World 2: left hand, some chords | 27 of 29, 2 invented | 26 of 29, 13 invented | 26 of 29, 5 invented |
| World 3: both hands | 37 of 37, 0 invented | 36 of 37, 1 invented | 35 of 37, 1 invented |
| World 4: 6/8, both hands | 57 of 59, 1 invented | 54 of 59, 5 invented | 49 of 59, 3 invented |
| World 5: sixteenths, both hands | 49 of 50, 6 invented | 48 of 50, 9 invented | 43 of 50, 4 invented |
| Chords and seconds | 65 of 70, 2 invented | 61 of 70, 12 invented | 51 of 70, 2 invented |
| **All** | **253 of 263, 11 invented** | 242 of 263, 40 invented | 222 of 263, 18 invented |

"On a phone" is through our imagined loudspeaker, with a little noise. Most of its invented keys come in the music with low keys, probably since their lowest partials are gone. The game itself never listens to its own piano; this only shows that the right keys sound at the right time.

**The songs in `songs/`** are checked the same way by `node tools/sounds/check.mjs --songs`, slow and fast. It also asks the decision of the game for each strike, with the key which is expected, as this is what counts. *Hot Cross Buns*: "right" for all 17 strikes, at both tempos, also on the imagined phone.
