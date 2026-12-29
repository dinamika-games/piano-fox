# The voice of the fox

What the fox says is shown and spoken, so that a child who cannot read can play. The language is English for now, and the voice is provisional; German, Croatian/Bosnian/Serbian and the final voices come in step 5 of [TODO.md](../TODO.md).

**The user listened to a sample of 19 texts and finds the voice ok** (2026-12-29); nobody has listened to all 179 files yet. What is measured here was measured by programs, on the same day, with the first 178 files. The four about [who is playing](SESSIONS.md) came later, as did three for a [digital piano](MIDI.md), and the four phrases of *Hide and seek*, and nobody has listened to them.
**The user finds long texts again and again annoying for a child** (2026-12-29), and wants three or four phrases of about two words. So far, only *Hide and seek* is so: "Who's calling?", "Not here!", "Found it!", "All found!", each once in a game at most.

## In short

* The sentences are files, spoken beforehand by a program on our own computer. The browser's own speech differs from device to device, some browsers send the text to a server, and nobody can tell beforehand how long a sentence will last.
* 179 files, 7.7 minutes, 2.4 MB together, 14 kB each on average. A game loads only what it may say, in the background, and never waits for it.
* The fox never speaks while the child plays in time, nor while the game sounds. Whoever knows already what to do just plays, claps or taps, and the fox is silent.
* If a file cannot be loaded, the words are only shown, as before.

## Changing a text

```
npm run voice                                  # speaks what is new or has changed, and deletes what is no longer said
npm run voice -- --again hide.won run.now      # these anew: they sound a little different each time
```

`src/voice/sentences.ts` collects the sentences from `src/texts.ts`, so there is no second list of texts. `test/voice.test.ts` fails if a text has no file, if it was changed after its file was made, or if a game shows a text which cannot be said. Commit the files together with the text; they go through Git LFS.

To install the program once (it needs `ffmpeg`, too):

```
export PIANO_FOX_VOICE=~/piano-fox-voice       # any folder outside of the project
python3 -m venv $PIANO_FOX_VOICE/venv
$PIANO_FOX_VOICE/venv/bin/pip install -r tools/voice/requirements.txt
npm run voice                                  # the first time, it downloads the voice (about 110 MB)
```

Nothing is sent anywhere: only the program and its voice are downloaded. It is [Piper](https://github.com/OHF-Voice/piper1-gpl) with `en_GB-cori-high`; why we may use them is in [LICENSES.md](LICENSES.md#the-voice).

### Sentences with something in them

"That was E. We need D, one step down." is made of three pieces: "That was E.", "We need D,", "one step down." So 12 names and the distances make all of them, 100 files instead of thousands. Each piece is spoken as a sentence or part of a sentence of its own, and they are joined where one pauses anyway. In `WRONG_TONE_TEXTS`, ` | ` shows where.
The names of the notes are written once, in `NOTE_NAMES`. For H instead of B, or do re mi, only these pieces have to be spoken again.

### Another language, or another voice

A language is a folder, `public/voice/<language>/`, with an `index.json`; now there is only `en`, whose name is in `src/voice/voice.ts`, `tools/voice/make.py` and the test. Another voice is another file for the program, or other files with the same names. The pieces above may need other joints in another language. If a real person speaks, see [RECORDINGS.md](RECORDINGS.md#what-may-be-published) first.

## When the fox speaks

`Speaker` (`src/voice/speaker.ts`) follows what is shown, and says each text once when it is new. The numbers are our choice, not measured with children.

* **Not the same again at each try:** in a game, a sentence rests for 60 s, on the screen of the level for 20 s, in "Hello, piano!" for 30 s. It is still shown. The memory holds over all screens.
* **Before a try with a beat,** the count-in waits until the sentence is over, but not if the child plays, claps or taps. What comes up during the count-in is only said if it is over in time before the first beat ([BEAT.md](BEAT.md#the-count-in)).
* **Without a beat,** as in *Stepping stones*, the child may begin at once, and the fox speaks meanwhile.
* **In a phrase, and while the game plays, there is silence.** What would come too late is not said at all.
* **To hear it again:** a tap on the words, or on the loudspeaker beside them. In the pause, there is a large button for it, as the words may be gone by then.
* **To switch it off:** in the pause, and on the screen of the level behind the button in the corner. The device keeps it (`piano-fox-voice`). The words are still shown, and a tap on them still says them.

### The first sentence

No browser lets a page sound before the first tap. So a child who cannot read sees a large loudspeaker beside the words, which swells softly. A tap on it, or anywhere else, lets the fox say what to do; a tap on the glowing picture begins the game at once, as before. For who asked for less motion, it stands still with a yellow ring.
Not seen with children: whether they tap the loudspeaker, the picture, or nothing.

### Hello

In "Hello, piano!", what the game plays or claps comes only after its words, and the time in which nobody answers is not counted while the fox speaks. The tones of the child are not measured under the voice, as this would spoil the tuning: whoever strikes a key too early is asked by the light once more. Claps silence the fox, if they are clear.

## What the microphone makes of it

The microphone hears the fox, too, and a voice can be taken for keys. So while it speaks, and until it has left the loudspeaker and the room (`Air.addVoice`), only what is very clear counts:

* a key from a certainty of 0.7 on (`OVER_VOICE`), a clap from 0.9 on (`CLAP_OVER_VOICE`); otherwise 0.1 is enough for a key;
* **it silences the fox**, and counts if it is what the game asked for. If not, it is *no mistake*, since it may have been the voice, and the child simply plays again;
* the ticks of the game are not measured meanwhile, so no syllable is taken for the delay of the loudspeaker.

Keys of the computer and taps on the screen cannot be the voice. They always count, and silence it.

### How the limits were chosen

`tools/voice/listen.mjs` plays the files into a computed room, 6 dB softer than they are, and lets the real network and the real finder of claps listen. For comparison, the child plays a recorded upright, or claps with recorded hands, over the voice.

| At least so certain | The voice alone is a key, in 5.3 minutes: any key | one of the five keys of world 1 | Right keys heard, as loud as the voice | Right keys heard, 10 dB softer |
|---|---|---|---|---|
| 0.1 | 527 | 88 | 44 of 45 | 41 of 45 |
| 0.5 | 59 | 9 | 39 | 31 |
| **0.7** | **12** | **1** | **36** | **24** |
| 0.9 | 2 | 0 | 29 | 12 |

| At least so certain | The voice alone is a clap, in 7.7 minutes | Claps heard, 6 dB louder than the voice | Claps heard, as loud |
|---|---|---|---|
| 0.5 | 3 | 172 of 178 | 144 of 178 |
| 0.7 | 0 | 169 | 136 |
| **0.9** | **0** | **166** | **115** |

The first table was made with 119 of the 178 files, the second with all.

* After the end of a sentence, nothing of it was heard as a key or a clap.
* **So over the voice, one key in five is not heard if it is as loud, and almost half if it is much softer.** Then the child has to play again, or wait until the fox has finished. Nothing tells them that they were wrong.
* The game also needs the tone to be *the asked one* to count it, so a false key of the voice counts as right only if it happens to be that very key.

### In the browser

With `node tools/game/level.mjs`, on the built page in Chrome, with its Content Security Policy. The page heard itself through a made-up microphone, 0.12 s later, as loud as it is; the network and the finder of claps were the real ones. The computer was busy with other work (load 8 to 32 on 12 cores).

* **Nobody plays, and the fox speaks almost without a pause** (`silent`), a minute each:

  | Game | Voice | False keys or claps |
  |---|---|---|
  | *Stepping stones* | 63 s | 0 |
  | *Hide and seek*, with its former long sentences | 62 s | 0 |
  | *Hurdles* | 53 s | 0 |
  | *The run* | 55 s | 0 from the voice; 1 or 2 from the ticks of the count-in, B♭5 or B5, which are above all keys of the songs. They come with the voice switched off, too |

* **The child strikes the right key half a second after the fox began** (`over`): 7 of 12 counted at once, and the fox was silent after 0.36 s (at most 1.04 s), which is about how long we need to know a key. The other 5 were not heard, and counted when struck again. None was called wrong. Once the voice itself was taken for a wrong key; the fox stopped, and nothing else happened.
* **The whole level is still won:** on the keys of the computer in 7.4 minutes, without a mistake; with a recorded piano and recorded claps, also without a mistake and with two stars, but in two parts, as the computer was once too busy for the network. Only clapping: 17 of 17 right. After the page was opened anew in the midst of a sublevel, the fox spoke for 9 to 13 s until its end.
* **Claps right at the beginning of a sentence may be lost:** in "Hello, hands!", two claps 0.6 s after "Now you! Clap four times." had begun were not heard, and the fox asked again.
* **When the game says that the device is too busy,** the voice is not the reason: at a load of 40, it said so with the voice switched off as well.

## The files

Measured on the finished files, all 178:

| | From | Middle | To | The piano of the game |
|---|---|---|---|---|
| Loudness (ITU-R BS.1770) | −20.8 LUFS | −20.4 | −20.2 | −21.7 to −18.9 |
| Loudest sample | 0.32 | 0.50 | 0.70 | |
| Silence at the start | 3 ms | 25 ms | 54 ms | |
| Silence at the end | 19 ms | 64 ms | 183 ms | |

So nothing is clipped. MP3 with 22.05 kHz, one channel and 40 kbit/s, as each browser can decode it. The fox speaks 1.15 times as slowly as the voice would by itself.

A speech recognizer (Whisper `base.en`, [Radford et al., 2022](REFERENCES.md#the-voice-of-the-fox), on this computer) listened to 112 of the 122 whole sentences: 80 it wrote down exactly, and 32 with similar words in some places, e.g., "dry paws" became "dry pores". None was cut off or had a gap. It cannot judge the short pieces with the names of the notes: of "That was C♯." it made nonsense. So **these names are what a person should listen to first**. It only shows that no word is missing or garbled, not that it sounds well.

## Not known

* **Listened to by a person: only the sample of 19 texts**, which the user finds ok. Not yet for all the others: whether each sounds friendly, whether each word is right and well stressed, whether the joints of the pieces are heard, whether it is too slow or too fast.
* **Children:** whether they understand a British voice, wait politely instead of playing, or find it annoying after a week.
* **A real loudspeaker and microphone in a room**, and the Galaxy A15: how loud the voice is there beside the piano, and what its echo makes of the numbers above.
* Firefox and Safari. All was tried in Chrome only.
