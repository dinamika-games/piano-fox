# The voice of the fox

What the fox says is shown and spoken, so that a child who cannot read can play. It speaks [nine languages](#which-voices-speak); the English voice is provisional. In a [language](LANGUAGES.md) without a voice, the words are only shown.

**Decided by the user after trying it with long texts** (2026-12-29): all is much shorter, about two words, and what the fox begins, it says to its end. Before, there were 179 files of up to 7.5 s, and whoever played, clapped or tapped cut them.
The user listened to a sample of 19 of the former texts and finds the voice ok. Nobody has listened to the present files yet, in any language.

All numbers in this document are those of the English files, unless another language is named.

## In short

* **29 phrases, 27 s in all**, the longest 1.3 s ("Time for a break!"). They are in `says` in `src/texts/en.ts`. Besides these, only [the stories](STORIES.md) are spoken, once each, in English and German: 20 sentences of up to six words and 3 s. Each game and each screen has at most four of them, the same ones wherever they fit; a test counts them.
* **What the fox begins, it says to its end.** Only a pause, leaving, and switching the voice off stop it. Whatever goes on by itself waits.
* **Most events have no words:** the picture tells them. What is for an adult is one short sentence, and only shown.
* The phrases are files, spoken beforehand by a program on our own computer. The browser's own speech differs from device to device, some browsers send the text to a server, and nobody can tell beforehand how long a phrase will last.
* A missing file, a sound which the browser holds, or the voice switched off never stops the game; then the words are only shown.

## Changing a text

```
npm run voice                                  # speaks what is new or has changed, and deletes what is no longer said
npm run voice -- --again found turn      # these anew: they sound a little different each time
npm run voice -- --language de           # those of another language
npm run voice -- --language de --all     # all of them anew
```

Before adding a phrase to `says`, look whether a picture or one of the others does it. `test/voice.test.ts` fails if a phrase has no file, if it was changed after its file was made, if it is longer than four words, if no screen says it, or if a screen has more than four. Commit the files together with the text; they go through Git LFS.

**A phrase which is said in several languages** has to be made in each one with a voice; the test tells which are missing.

**"Shh!" is made in another way:** the program spells it as three letters, and a "sh" without a vowel becomes a hum. So it says "Hush!", and `make.py` takes the "sh" from it and makes it longer (`hiss_of`). For each language, `hiss` in its file in `tools/voice/models/` names a word with this sound, as "Tusch!" in German. The Italian and the Spanish voice have no clear "sh"; they get the English file, as noise belongs to no voice. French says the word "Chut !", and Polish "Ciii!".

**Piper says a phrase a little differently each time, and sometimes badly.** So `make.py` lets it say each one eight times, and takes the best by measurement (`best`): of a usual length, with little noise before the first word, and with no pause which the others do not have. It cannot tell whether it sounds friendly.

To install the program once (it needs `ffmpeg`, too):

```
export PIANO_FOX_VOICE=~/piano-fox-voice       # any folder outside of the project
python3 -m venv $PIANO_FOX_VOICE/venv
$PIANO_FOX_VOICE/venv/bin/pip install -r tools/voice/requirements.txt
npm run voice                                  # the first time, it downloads the voice (about 110 MB)
```

Only for Bosnian/Croatian/Serbian, on Debian or Ubuntu, without any rights of an administrator; it takes the program from the packages of the distribution, and installs nothing:

```
mkdir -p $PIANO_FOX_VOICE/rhvoice && cd $PIANO_FOX_VOICE/rhvoice
apt-get download rhvoice librhvoice-core10 librhvoice-audio2 libportaudio2 libsonic0 libglibmm-2.4-1t64 libsigc++-2.0-0v5
for package in *.deb; do dpkg -x $package .; done
```

Nothing is sent anywhere: only the programs and their voices are downloaded, each voice from a certain commit, and its hash is checked. Most languages are spoken by [Piper](https://github.com/OHF-Voice/piper1-gpl), Japanese by [Open JTalk](https://open-jtalk.sourceforge.net/), and Bosnian/Croatian/Serbian by [RHVoice](https://github.com/RHVoice/RHVoice). Why we may use them is in [LICENSES.md](LICENSES.md#the-voice).

### Another language, or another voice

A language is a folder, `public/voice/<code>/`, with an `index.json`. For another one:

1. Its texts have to be there: `says` in `src/texts/<code>.ts`.
2. Describe its voice in `tools/voice/models/<code>.json`, as in `en.json`: which one, from where, its hashes, and how much slower it speaks. First see whether its license lets us use it ([LICENSES.md](LICENSES.md#the-voice)); many do not. Write into `public/voice/NOTICE.md` who has to be named, and add the voice to `COMPUTED_VOICES` in `tools/recordings/rules.mjs`, or the hook of git refuses the files ([RECORDINGS.md](RECORDINGS.md#what-may-be-published)).
3. `npm run voice -- --language <code>`.
4. **Look at how the program reads each phrase**, as [below](#what-the-programs-misread), and put what is wrong into `reads`.
5. Set `hasVoice: true` in `src/texts/<code>.ts`. A test fails if it does not fit the folder, and the tests of the files run for each language which has one.

With `hasVoice: false`, no file is asked for, there is no loudspeaker beside the words, and none to switch on or off. No other language is spoken instead.

Another voice is another file for the program, or other files with the same names. If a real person speaks, see [RECORDINGS.md](RECORDINGS.md#what-may-be-published) first.

## Which voices speak

**Decided by the user on 2026-12-30**, with samples of 19 voices at hand: `kerstin` for German, and women in all other languages. We need the right to publish the sound, also commercially; what the sources say is in [LICENSES.md](LICENSES.md#the-other-languages), and whom we name in the [notice](../public/voice/NOTICE.md).

| Language | Voice | Slower than by itself | All 29 phrases | To know |
|---|---|---|---|---|
| English | Piper `en_GB-cori-high` | 1.15 | 27 s | Provisional |
| German | Piper `de_DE-kerstin-medium` | 1.15 | 29 s | |
| French | Piper `fr_FR-siwis-medium` | 1.15 | 26 s | |
| Italian | Piper `it_IT-paola-medium` | 1.15 | 25 s | |
| Spanish | Piper `es_ES-sharvard-medium`, speaker 1 | 1.15 | 27 s | From Spain; made from few recordings |
| Polish | Piper `pl_PL-gosia-medium` | 0.95 | 28 s | Speaks slowly by itself, so it is made a little faster |
| Turkish | Piper `tr_TR-antalia-medium` | 1.15 | 25 s | **The weakest one**, [see below](#what-a-speech-recognizer-understood). Its recordings are mostly long sentences, as of a call centre. A phrase of two words alone it garbles, so it says "Haydi bakalım: " before each, which is cut away (`before`) |
| Japanese | Open JTalk `tohoku-f01-neutral` | 1 | 30 s | Older and more artificial. Neutral, as "happy" is much higher (middle 390 Hz against 306 Hz) |
| Bosnian/Croatian/Serbian | RHVoice `Karmela` | 1 | 28 s | Croatian; older and more artificial |

A phrase which would be longer than 1.45 s is said a little faster, in steps of 0.05, rather than shortened.

**These stay silent:**

| Language | Why |
|---|---|
| Chinese | `zh_CN-chaowen-medium` is free ([CC0](https://github.com/OHF-Voice/voice-datasets)), but no source says whether a woman speaks: neither its card, nor the page of the recordings |
| Arabic | Only a man, `ar_JO-clartts-medium`, a low voice as in an old audiobook. All vowel signs would have to be written for it, and "دورك الآن" sounds different for a girl and a boy |
| Albanian | Only a man, `sq_AL-edon-medium`, and nobody says who speaks |
| Hindi | [Indic Tiny TTS](https://huggingface.co/sulabhkatiyar/indic-tiny-tts-hindi), a woman, but the conditions of its [recordings](https://huggingface.co/datasets/ai4bharat/Rasa) can be read only after a login |
| Korean | All found are non-commercial or of unknown origin |

### What the programs misread

We looked at the sounds which the program makes of each phrase (`phonemize` of Piper, the labels of Open JTalk), and put what is wrong into `reads` in `tools/voice/models/<code>.json`. In `[[ ]]` are the sounds themselves. NOTE: Keep the "!" within the brackets, or it is lost, and with it the melody. **No native speaker has checked this.**

| Language | Mended |
|---|---|
| German | "dran" had a long a, "ruft" a short u, and the "chs" of "Fuchs" and "Erwachsenen" was the ch of "Buch" |
| French | "Chut" had lost its t |
| Italian | "Suona" had three syllables and a closed o, "è" was "e" (and), "Buongiorno" had an open o, and the t of "te" was short |
| Spanish | nothing |
| Polish | "Wszystko" had a long o; "Ciii!" has a long i |
| Turkish | "sağa", "çağır", "Tilkine" and "Hangisiydi", as a speech recognizer did not understand them. The program marks the stress of many words wrongly, as of "Dinle" and "yıldız"; but the voice was trained with the same marks, and with the right ones it was understood no better, so we left them |
| Japanese | It gets the usual characters instead of hiragana, so that it finds the words and their melody. "弾こう" was read as "hajikō"; the melody of "もう一回" and of "呼んでる" was wrong (`accents`) |
| Bosnian/Croatian/Serbian | RHVoice does not show its sounds, so we only know what a speech recognizer understood |

## When the fox speaks

`Speaker` (`src/voice/speaker.ts`) follows what is shown, and says each text once when it is new. The numbers are our choice, not measured with children.

* **Nothing cuts it:** not playing, not clapping, not tapping, not a new text. A new one waits until the fox has finished and taken a breath (0.25 s). Only one waits; if something else is shown meanwhile, it is forgotten.
* **Whatever goes on by itself waits** as long as `isBusy`: the next try, the count-in, the music, the call which comes again, a question, the end of a game, and in "Hello, piano!" what the game shows and the end. As a phrase takes about a second, nobody waits long.
* **From screen to screen:** if the child taps to go on, the fox finishes over the next screen, whose own words wait. All screens share one `Memory`, which knows what sounds. Whatever would silence it, as closing its AudioContext, waits for `voiceIsOver`. The microphone of a game counts only after it.
* **An answer over the voice counts**, see below.
* **Not the same again at each try:** in a game, a phrase rests for 60 s, on the screen of the level for 20 s, in "Hello, piano!" for 30 s. It is still shown. The memory holds over all screens.
* **What comes up during the count-in** is only said if it is over in time before the first beat ([BEAT.md](BEAT.md#the-count-in)). In a phrase, and while the game plays, there is silence: what would come too late is not said at all.
* **To hear it again:** a tap on the words, or on the loudspeaker beside them. In the pause, there is a large button for it, as the words may be gone by then.
* **To switch it off:** in the pause, and on the screen of the level behind the button in the corner. The device keeps it (`piano-fox-voice`). The words are still shown, and a tap on them still says them.

`test/robot.test.ts` lets the robot play all sublevels while the fox speaks at each occasion (`test/talker.ts`), and fails if a phrase is cut or something begins over it. `node tools/game/level.mjs voice` does it in Chrome, with a child who strikes and taps at each phrase.

### The first sentence

No browser lets a page sound before the first tap. So a child who cannot read sees a large loudspeaker beside the words, which swells softly. A tap on it, or anywhere else, lets the fox say what to do; a tap on the glowing picture begins the game at once, as before. For who asked for less motion, it stands still with a yellow ring.
Not seen with children: whether they tap the loudspeaker, the picture, or nothing.

### Hello

In "Hello, piano!", what the game plays or claps comes only after its words, and the time in which nobody answers is not counted while the fox speaks. The tones of the child are not measured under the voice, as this would spoil the tuning: whoever strikes a key too early is asked by the light once more. The voice has an AudioContext of its own, as that of the microphone goes with the microphone.

## What the microphone makes of it

The microphone hears the fox, too, and a voice can be taken for keys. So while it speaks, and until it has left the loudspeaker and the room (`Air.addVoice`), only what is very clear counts:

* a key from a certainty of 0.7 on (`OVER_VOICE`), a clap from 0.9 on (`CLAP_OVER_VOICE`); otherwise 0.1 is enough for a key;
* it counts if it is what the game asked for. If not, it is *no mistake*, since it may have been the voice, and the child simply plays again. The fox finishes in either case;
* the ticks of the game are not measured meanwhile, so no syllable is taken for the delay of the loudspeaker.

Keys of the computer and taps on the screen cannot be the voice. They always count.

### How the limits were chosen

All numbers from here to the end of the section were measured with the former, long sentences, whose words were the same kind of sound.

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

### In the other languages

`node tools/voice/listen.mjs alone de`, on 2026-12-30: the present 29 files of each language, about half a minute of speech, in each of three rooms. For the keys, each room was heard twice, as beside a loud piano and as beside a soft one.

| Language | A key, from 0.5 on | from 0.7 on, as over the voice | one from C4 to G4, from 0.7 on | A clap, from 0.5 on | from 0.9 on, as over the voice |
|---|---|---|---|---|---|
| English | 79 | 37 | 3 | 7 | 1 |
| German | 107 | 36 | 0 | 2 | 0 |
| French | 76 | 18 | 3 | 1 | 0 |
| Italian | 88 | 38 | 2 | 0 | 0 |
| Spanish | 63 | 11 | 1 | 9 | 1 |
| Polish | 81 | 28 | 3 | 1 | 0 |
| Turkish | 14 | 4 | 0 | 0 | 0 |
| Japanese | 42 | 13 | 8 | 3 | 0 |
| Bosnian/Croatian/Serbian | 67 | 18 | 0 | 0 | 0 |

**So no other voice is taken for keys or claps clearly more often than the English one.** The Japanese one is most often taken for a key from C4 to G4, but only 8 times in 6 rounds of half a minute. After the end of a phrase, nothing was heard from 0.5 on in any language. Not measured: whether a child is heard over these voices. A few Italian, German and Polish phrases were made once more after this.

### In the browser

With `node tools/game/level.mjs`, on the built page in Chrome, with its Content Security Policy. The page heard itself through a made-up microphone, 0.12 s later, as loud as it is; the network and the finder of claps were the real ones. The computer was busy with other work (load 8 to 32 on 12 cores).

* **Nobody plays, and the fox speaks almost without a pause** (`silent`), a minute each:

  | Game | Voice | False keys or claps |
  |---|---|---|
  | *Stepping stones* | 63 s | 0 |
  | *Hide and seek*, with its former long sentences | 62 s | 0 |
  | *Hurdles* | 53 s | 0 |
  | *The run* | 55 s | 0 from the voice; 1 or 2 from the ticks of the count-in, B♭5 or B5, which are above all keys of the songs. They come with the voice switched off, too |

* **The child strikes the right key half a second after the fox began** (`over`): 7 of 12 counted at once. The other 5 were not heard, and counted when struck again. None was called wrong. Once the voice itself was taken for a wrong key, and nothing happened.
* **The whole level is still won:** on the keys of the computer in 7.4 minutes, without a mistake; with a recorded piano and recorded claps, also without a mistake and with two stars, but in two parts, as the computer was once too busy for the network. Only clapping: 17 of 17 right. After the page was opened anew in the midst of a sublevel, the fox spoke for 9 to 13 s until its end.
* **Claps right at the beginning of a sentence may be lost:** in "Hello, hands!", two claps 0.6 s after "Now you! Clap four times." had begun were not heard, and the fox asked again.
* **When the game says that the device is too busy,** the voice is not the reason: at a load of 40, it said so with the voice switched off as well.

## The files

Measured on the 178 former English files; the present ones are made in the same way:

| | From | Middle | To | The piano of the game |
|---|---|---|---|---|
| Loudness (ITU-R BS.1770) | −20.8 LUFS | −20.4 | −20.2 | −21.7 to −18.9 |
| Loudest sample | 0.32 | 0.50 | 0.70 | |
| Silence at the start | 3 ms | 25 ms | 54 ms | |
| Silence at the end | 19 ms | 64 ms | 183 ms | |

So nothing is clipped. MP3 with 22.05 kHz, one channel and 40 kbit/s, as each browser can decode it. The fox speaks 1.15 times as slowly as the voice would by itself.

### What a speech recognizer understood

It only shows that no word is missing or garbled, not that it sounds well. All ran on this computer.

* **The former English sentences:** Whisper `base.en` ([Radford et al., 2022](REFERENCES.md#the-voice-of-the-fox)) listened to 112 of the 122 whole sentences of that time: 80 it wrote down exactly, and 32 with similar words in some places, e.g., "dry paws" became "dry pores". None was cut off or had a gap.
* **The present phrases in all languages** (2026-12-30): Whisper `large-v3` was told the language, and got each phrase alone, without any context. It is right if the words are the same, in Japanese also if they are written with other characters.

| Language | Right, of the 28 phrases without "Shh!" | The others |
|---|---|---|
| English | 26 | "All found!", "Ask a grown-up!" |
| German | 28 | |
| French | 28, "Chut !" as well | |
| Italian | 25 | Nearly: "Toccate", "Toca la figura", "Chiamò in grande" |
| Spanish | 28 | |
| Polish | 28 | Of "Ciii!", it made "Cześć" |
| Turkish | 22 | **Not understood: "Daha sağa!" and "Bravo!"**, in any of about ten takes. Nearly: "Bir büyüğünü çağır!", "Bu ses değildi!", and "buldum" (I found) for "buldun" (you found), twice |
| Japanese | 28 | |
| Bosnian/Croatian/Serbian | 27 | "Prerano!" became "Prejera no" |

"Shh!" is no word, and cannot be judged in this way. What was not understood in Italian, German, Polish and Turkish was made up to five times more, and the last take is there. So a repeated run may be a little worse in these languages.

## Not known

* **No person has listened to the present files yet, in any language:** whether each sounds friendly, and whether it is too slow or too fast. Nor has a native speaker checked the pronunciation. "Shh!" was only measured: nothing but noise, 85% of it between 2 and 5 kHz and the middle at 3.5 kHz, as in a spoken "sh", without any pitch.
* Whether a child understands by the pictures alone what is no longer said.
* **Children:** whether they understand a British voice, or find it annoying after a week.
* **A real loudspeaker and microphone in a room**, and the Galaxy A15: how loud the voice is there beside the piano, and what its echo makes of the numbers above.
* Firefox and Safari. All was tried in Chrome only.
