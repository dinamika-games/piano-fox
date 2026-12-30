# Right, wrong or not sure?

The game knows which key it expects, hears what was played, and has to say one of three things ([DESIGN.md](../DESIGN.md), section 9). A false "wrong" is the worst error, as a child stops trusting a game which is unjust.
Works are cited in full in [REFERENCES.md](REFERENCES.md).

## How it works

1. **Evidence** (`src/hearing/evidence.ts`). For each key which the network believes to be struck, also if only a little (from 10% on), one event `{ what, seconds, certainty, source }` (`src/input/played.ts`). The keys of the computer and of the screen give the same with a certainty of 1, as a digital piano on a cable does ([MIDI.md](MIDI.md)), and need no evidence.
2. **Decision** (`src/hearing/decision.ts`). It compares these events with the expected keys, by **two thresholds**: a relaxed one for the expected keys, and a strict one for all others. That is the idea of Benetos, Klapuri and Dixon (2012).

### The certainty of a strike

It is what the network says of the strike, made smaller by what does not look like a piano. It is no exact probability.

| It counts less if | Because |
|---|---|
| the key does not sound in the 0.1 s afterwards | A voice, a tick or a bang is gone by then, a piano tone rings on |
| there is no onset at the same time, or a weak one | A key is struck suddenly |
| a neighbouring key was struck shortly before or after, or the network is unsure between two neighbours | A voice glides, and its pitch may lie between two keys |
| the game itself makes a tick of this pitch | The network takes a tick for a key |

### The verdict

| Verdict | When |
|---|---|
| **Right** | Each expected key has at least 20%, and no other key has 70% or more |
| **Wrong** | Another key has at least 90%, or 70% beside the expected ones |
| **Not sure** | Anything else which sounded |

* **An octave, a twelfth or two octaves** from an expected key never count as wrong, since they are partials: the network now and then hears them beside the right key. Alone, they give "not sure". The verdict lists what was heard, so the game can say "the same note, but higher".
* **If an expected key has less than 50%** and another one is clear, the first may be only an echo of the other. Then it is "not sure".
* **Several keys** may come within 150 ms of the first one. What comes within 60 ms of a single key belongs to it. A missing key is never "right". In the levels 1 to 3 of world 4, where children play with both hands for the first time, they may come within 250 ms (`TOGETHER_AT_FIRST`); this number is ours, and nobody has tried it.
* **At a quick tempo, the next note may already sound within these 150 ms**, as in the sixteenths of *William Tell*. The question knows its keys (`next`) if it is due in less than twice that time. Then they are no wrong keys, and count for the next question. Before, right playing was called wrong there.
* **A wrong key which is corrected** is wrong. If the game then asks for the same key again from the end of the last verdict on (`until`), the correction already counts as the next answer.
* **The same key again** has to be struck again. What rings on is no strike, and what was struck before the question does not count.
* **"Not sure" waits** until nothing else came for 0.6 s, or for 2.5 s at most. So a clear key after a cough is simply right, and the game does not ask while somebody talks. The question stays open after it.
* **After a gap in the sound**, the network takes all that rings for new. For 0.25 s, only strikes with a clear onset count, the rest is "not sure". The rules are told as well (`Evidence.onLost`), so that a tone in the gap is never "missing" or wrong: [Lost sound](#lost-sound).
* **If nothing is heard**, nothing is said. That is also what a key gets which is too soft for the onset detector.

"Right" and "wrong" come **0.29 s after the strike** (median; 95% within 0.30 s), plus the time for computing. 0.16 s of it is the network, which looks ahead.

## What we measured

By `tools/decision/measure.mjs` on 2026-12-28; README.md tells how to repeat it.

**The sounds** are made from recorded tones (CC0) of four pianos, G2 to A5:

* **For tuning:** an upright (Knight) and a grand piano (Steinway). All thresholds were chosen with these.
* **Held out:** another upright (Yamaha) and another grand piano (Kawai), and other speakers. We looked at the results only when all was fixed, and changed nothing afterwards. (One number, of speech without a piano, was seen earlier by accident; nothing was changed because of it.)
* The upright of VSCO 2, with which the earlier measurements of this project were made, turned out to be the *Knight*: loudness and tuning agree tone by tone. So it is on the side for tuning.

*Single tones* are melodies of 160 strikes, 0.33 to 0.73 s apart, with ringing tones and the same key again, in eight versions for each piano: quiet; 25 dB softer; noise 20 dB below the tones; a computed room; a small microphone; 35 cents flat, uneven by about 7 cents and corrected; with the tick of the game at each strike; and with somebody talking, 12 dB below. *Two hands* are two to four keys within 40 ms, sometimes 120 ms.
**A wrong answer** is the same sound with another key expected: mostly 1 or 2 semitones away, sometimes up to an octave. How children really err, we guess.

### The goals

| Measure | Goal | On the sounds for tuning | Held out | The true share may be up to | Met? |
|---|---|---|---|---|---|
| A right single tone called wrong | below 1 in 200 | 1 of 2560 (1 in 2560) | 8 of 2560 (1 in 320) | 1 in 162 | Not shown: too few cases |
| The same, if nobody talks | below 1 in 200 | 0 of 2240 | 0 of 2240 | 1 in 584 | Yes |
| A right single tone answered with "not sure" | below 1 in 30 | 38 of 2560 (1 in 67) | 214 of 2560 (1 in 12) | 1 in 11 | No |
| The same, without the softest tones of each piano | below 1 in 30 | 8 of 2175 (1 in 272) | 63 of 2192 (1 in 35) | 1 in 27 | Not shown: too few cases |
| Another single tone accepted | below 1 in 30 | 7 of 2560 (1 in 366) | 22 of 2560 (1 in 116) | 1 in 77 | Yes |
| Two hands: right, called wrong | below 1 in 200 | 0 of 720 | 0 of 720 | 1 in 188 | Not shown: too few cases |
| Two hands: right, answered with "not sure" | below 1 in 30 | 257 of 720 (1 in 2.8) | 343 of 720 (1 in 2.1) | 1 in 1.9 | No |
| Two hands: one key another one, accepted | below 1 in 10 | 0 of 704 | 4 of 703 (1 in 176) | 1 in 69 | Yes |
| Two hands: a key missing, accepted | below 1 in 10 | 0 of 671 | 4 of 678 (1 in 170) | 1 in 66 | Yes |
| Two hands: a key too many, accepted | below 1 in 10 | 249 of 720 (1 in 2.9) | 239 of 720 (1 in 3.0) | 1 in 2.7 | No |

*The true share may be up to* is the upper end of the 95% interval of Wilson (1927) for the held-out sounds. **It is still too optimistic**: it takes the strikes for independent, but they come from a few recorded tones of two pianos. "No verdict" counts as "not sure".

### What this says

* **Single tones, nobody talks: no right tone was called wrong**, in 2240 held-out ones and 2240 others. This goal is met on these sounds.
* **While somebody talks, it is not met:** 8 of 320 held-out right tones were called wrong, 1 in 40. All false "wrong" come from there. It was the voice which the game heard as a clear key: before the child played, or afterwards when the tone itself was not heard. In the average over all sounds it is 1 in 320, but that only says that one of our eight sounds has a voice.
* **"Not sure" is too frequent for soft tones.** With all tones, the goal is clearly missed on the held-out pianos (1 in 12). Most of these are the softest recorded tones; without them it is 1 in 35, just below the goal, and too close to be sure. The softest tones of the Kawai are 25 to 46 dB below its loudest; whether children play so softly, only recordings can show.
* **Mostly, nothing at all was heard of such a tone** ("no verdict"). The rules of a song would call it missing, so there it must not count as a mistake at once: [REPETITION.md](REPETITION.md#when-we-are-not-sure).
* **Wrong single tones are accepted rarely**, 1 in 116. A tone wrong by an octave is accepted most often, 1 in 19, and mostly gets "not sure".
* **Of clearly wrong tones, 6 of 10 are called wrong**; the others get "not sure". That is the price of the strict threshold.
* **Two hands: right answers get "not sure" far too often**, almost every second time. On the Knight, the network did not hear one key in nine in quiet, and one in five with noise, mostly high ones above low ones; and with three or four keys, it is enough that one is missing. No threshold brings back what the network does not hear. This needs plan B, or another way to look for an expected key, before world 4.
* **Two hands: a missing or an exchanged key is accepted rarely, a key too many in every third case.** Ewert et al. (2016) also found extra notes the hardest. Section 9 accepts this: an extra key stops the song only when it is clearly heard.
* **A neighbouring key touched together with the right one** is called wrong in about half of the held-out cases, if it was struck nearly as loudly.

**On the sounds for tuning** (each cell: right / wrong / not sure)

| | The right tone | Another tone |
|---|---|---|
| all | 2521 / 1 / 38 | 7 / 1757 / 796 |
| distance: 1 | – | 15 / 4209 / 1536 |
| distance: 12 | – | 65 / 19 / 5676 |
| distance: 2 | – | 11 / 4214 / 1535 |
| distance: 5 | – | 8 / 4207 / 1545 |
| distance: 7 | – | 14 / 4203 / 1543 |
| distance: the key before | – | 8 / 1840 / 640 |
| loudness: 1 | 354 / 1 / 30 | 1 / 212 / 172 |
| loudness: 2 | 1129 / 0 / 5 | 4 / 809 / 321 |
| loudness: 3 | 1038 / 0 / 3 | 2 / 736 / 303 |
| nobody talks | 2208 / 0 / 32 | 2 / 1539 / 699 |
| piano: knight | 1253 / 0 / 27 | 5 / 835 / 440 |
| piano: steinway | 1268 / 1 / 11 | 2 / 922 / 356 |
| sound: detuned | 317 / 0 / 3 | 0 / 220 / 100 |
| sound: gaps | 200 / 0 / 120 | 1 / 142 / 177 |
| sound: noisy | 308 / 0 / 12 | 1 / 220 / 99 |
| sound: quiet | 316 / 0 / 4 | 0 / 222 / 98 |
| sound: room | 319 / 0 / 1 | 0 / 202 / 118 |
| sound: small | 318 / 0 / 2 | 0 / 229 / 91 |
| sound: soft | 312 / 0 / 8 | 0 / 217 / 103 |
| sound: talking | 313 / 1 / 6 | 5 / 218 / 97 |
| sound: ticks | 318 / 0 / 2 | 1 / 229 / 90 |
| without the softest tones | 2167 / 0 / 8 | 6 / 1545 / 624 |

**Held out** (each cell: right / wrong / not sure)

| | The right tone | Another tone |
|---|---|---|
| all | 2338 / 8 / 214 | 22 / 1510 / 1028 |
| distance: 1 | – | 17 / 3626 / 2117 |
| distance: 12 | – | 309 / 53 / 5398 |
| distance: 2 | – | 25 / 3620 / 2115 |
| distance: 5 | – | 19 / 3620 / 2121 |
| distance: 7 | – | 27 / 3610 / 2123 |
| distance: the key before | – | 15 / 1585 / 857 |
| loudness: 1 | 215 / 2 / 151 | 1 / 84 / 283 |
| loudness: 2 | 892 / 2 / 42 | 10 / 604 / 322 |
| loudness: 3 | 855 / 4 / 17 | 7 / 548 / 321 |
| loudness: 4 | 376 / 0 / 4 | 4 / 274 / 102 |
| nobody talks | 2051 / 0 / 189 | 14 / 1335 / 891 |
| piano: kawai | 1114 / 5 / 161 | 8 / 736 / 536 |
| piano: yamaha | 1224 / 3 / 53 | 14 / 774 / 492 |
| sound: detuned | 291 / 0 / 29 | 0 / 186 / 134 |
| sound: gaps | 198 / 0 / 122 | 1 / 127 / 192 |
| sound: noisy | 269 / 0 / 51 | 1 / 183 / 136 |
| sound: quiet | 300 / 0 / 20 | 3 / 190 / 127 |
| sound: room | 287 / 0 / 33 | 6 / 163 / 151 |
| sound: small | 303 / 0 / 17 | 1 / 210 / 109 |
| sound: soft | 297 / 0 / 23 | 1 / 199 / 120 |
| sound: talking | 287 / 8 / 25 | 8 / 175 / 137 |
| sound: ticks | 304 / 0 / 16 | 2 / 204 / 114 |
| without the softest tones | 2123 / 6 / 63 | 21 / 1426 / 745 |

**On the sounds for tuning** (each cell: right / wrong / not sure)

| | All right | One key another one | One key missing | One key too many |
|---|---|---|---|---|
| all | 463 / 0 / 257 | 0 / 256 / 448 | 0 / 0 / 671 | 249 / 335 / 136 |
| keys: 2 | 242 / 0 / 66 | 0 / 146 / 162 | 0 / 0 / 306 | 98 / 186 / 24 |
| keys: 3 | 186 / 0 / 136 | 0 / 95 / 212 | 0 / 0 / 292 | 120 / 128 / 74 |
| keys: 4 | 35 / 0 / 55 | 0 / 15 / 74 | 0 / 0 / 73 | 31 / 21 / 38 |
| piano: knight | 207 / 0 / 153 | 0 / 115 / 237 | 0 / 0 / 336 | 128 / 156 / 76 |
| piano: steinway | 256 / 0 / 104 | 0 / 141 / 211 | 0 / 0 / 335 | 121 / 179 / 60 |
| sound: noisy | 140 / 0 / 100 | 0 / 85 / 149 | 0 / 0 / 223 | 71 / 112 / 57 |
| sound: quiet | 163 / 0 / 77 | 0 / 96 / 140 | 0 / 0 / 224 | 82 / 123 / 35 |
| sound: room | 160 / 0 / 80 | 0 / 75 / 159 | 0 / 0 / 224 | 96 / 100 / 44 |

**Held out** (each cell: right / wrong / not sure)

| | All right | One key another one | One key missing | One key too many |
|---|---|---|---|---|
| all | 377 / 0 / 343 | 4 / 220 / 479 | 4 / 0 / 674 | 239 / 285 / 196 |
| keys: 2 | 212 / 0 / 114 | 1 / 118 / 207 | 1 / 0 / 323 | 128 / 157 / 41 |
| keys: 3 | 136 / 0 / 178 | 2 / 86 / 214 | 1 / 0 / 286 | 90 / 109 / 115 |
| keys: 4 | 29 / 0 / 51 | 1 / 16 / 58 | 2 / 0 / 65 | 21 / 19 / 40 |
| piano: kawai | 170 / 0 / 190 | 2 / 108 / 243 | 2 / 0 / 338 | 109 / 130 / 121 |
| piano: yamaha | 207 / 0 / 153 | 2 / 112 / 236 | 2 / 0 / 336 | 130 / 155 / 75 |
| sound: noisy | 115 / 0 / 125 | 0 / 70 / 165 | 1 / 0 / 223 | 73 / 91 / 76 |
| sound: quiet | 135 / 0 / 105 | 0 / 86 / 151 | 1 / 0 / 224 | 73 / 108 / 59 |
| sound: room | 127 / 0 / 113 | 4 / 64 / 163 | 2 / 0 / 227 | 93 / 86 / 61 |

**On the sounds for tuning** (each cell: right / wrong / not sure)

| | The verdict |
|---|---|
| A wrong key, then the right one | 21 / 99 / 0 |
| The neighbouring key touched, too | 39 / 78 / 3 |

**Held out** (each cell: right / wrong / not sure)

| | The verdict |
|---|---|
| A wrong key, then the right one | 27 / 91 / 2 |
| The neighbouring key touched, too | 56 / 58 / 6 |

*Distance* is how far the expected key lies from the played one, in semitones, up and down; there, each strike was used more than once. *Loudness* is the recorded layer, 1 the softest. *Gaps* are not in the totals: there, up to 0.2 s of sound is lost after every third strike, and mostly the answer with it, as the network needs what follows a strike.

**Nobody plays**, for each minute, on average over the 39 keys which may be expected:

| Sound | Part | Minutes | Right | Right, for the worst key | Wrong | Not sure |
|---|---|---|---|---|---|---|
| talking | tuning | 2.5 | 1.40 | 8.0 | 0.00 | 27.7 |
| singing | tuning | 1.0 | 0.41 | 4.0 | 0.00 | 44.8 |
| ticks and claps | tuning | 1.0 | 0.00 | 0.0 | 0.00 | 50.2 |
| noise | tuning | 1.0 | 0.00 | 0.0 | 0.00 | 1.0 |
| talking | held out | 2.5 | 1.31 | 6.4 | 0.35 | 27.1 |
| singing | held out | 1.0 | 0.46 | 5.0 | 2.70 | 42.0 |
| ticks and claps | held out | 1.0 | 0.64 | 25.1 | 0.00 | 57.6 |
| noise | held out | 1.0 | 0.00 | 0.0 | 0.00 | 0.0 |

* **Talking and singing** next to the open question give a false "right": 1.3 to 1.4 a minute for talking and 0.4 for singing, on average over the keys. For the worst key, in the range of the voice, it is up to 8 times. A wrong verdict came about every three minutes with the held-out speakers, and almost three times a minute with singing. The song or the game cannot tell that nobody played. So the design stays as it is: no other voices next to the piano, and the child should not sing the answer.
* The singing is computed (`test/sounds.ts`), the speech is read by adults (Panayotov et al., 2015). Children's voices are higher.
* **The tick** (600 Hz) sounds like D5. Told of the tick, the decision ignored it in the sounds for tuning, but not in the held-out ones: with D5 expected, it was "right" 25 times a minute. A tick at 960 Hz was taken only for A♯5 and B5, in a small trial with 30 ticks. **So the tick of the game lies there, above the highest key of the songs**; how it does over real tones: [BEAT.md](BEAT.md).

### The thresholds

On the sounds for tuning, one threshold changed at a time. The numbers are cases of 2560 single tones and about 700 with two hands; for talking and singing, "right" and "wrong" for each minute:

| expected | other | extra | echo | Right called wrong | not sure | Other accepted | not sure | Hands: right called wrong | not sure | other accepted | missing accepted | extra accepted | Talking: right, wrong a minute | singing |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 0.1 | 0.9 | 0.7 | 0.5 | 1 | 36 | 10 | 794 | 0 | 246 | 0 | 0 | 253 | 2.59, 0.00 | 0.46, 0.00 |
| 0.15 | 0.9 | 0.7 | 0.5 | 1 | 38 | 9 | 794 | 0 | 251 | 0 | 0 | 250 | 1.87, 0.00 | 0.41, 0.00 |
| 0.2 | 0.9 | 0.7 | 0.5 | 1 | 38 | 7 | 796 | 0 | 257 | 0 | 0 | 249 | 1.40, 0.00 | 0.41, 0.00 |
| 0.3 | 0.9 | 0.7 | 0.5 | 2 | 52 | 6 | 796 | 0 | 265 | 0 | 0 | 245 | 0.64, 0.00 | 0.39, 0.00 |
| 0.4 | 0.9 | 0.7 | 0.5 | 2 | 112 | 3 | 799 | 0 | 300 | 0 | 0 | 235 | 0.45, 0.00 | 0.26, 0.00 |
| 0.5 | 0.9 | 0.7 | 0.5 | 2 | 171 | 3 | 799 | 0 | 370 | 0 | 0 | 193 | 0.25, 0.00 | 0.18, 0.00 |
| 0.2 | 0.5 | 0.7 | 0.5 | 24 | 38 | 5 | 391 | 1 | 256 | 0 | 0 | 234 | 1.36, 8.85 | 0.41, 6.28 |
| 0.2 | 0.6 | 0.7 | 0.5 | 22 | 38 | 5 | 446 | 0 | 257 | 0 | 0 | 235 | 1.40, 3.55 | 0.41, 3.60 |
| 0.2 | 0.7 | 0.7 | 0.5 | 16 | 38 | 5 | 522 | 0 | 257 | 0 | 0 | 241 | 1.40, 0.72 | 0.41, 3.60 |
| 0.2 | 0.8 | 0.7 | 0.5 | 10 | 38 | 5 | 628 | 0 | 257 | 0 | 0 | 244 | 1.40, 0.72 | 0.41, 2.70 |
| 0.2 | 0.9 | 0.7 | 0.5 | 1 | 38 | 7 | 796 | 0 | 257 | 0 | 0 | 249 | 1.40, 0.00 | 0.41, 0.00 |
| 0.2 | 0.95 | 0.7 | 0.5 | 1 | 38 | 7 | 951 | 0 | 257 | 0 | 0 | 252 | 1.40, 0.00 | 0.41, 0.00 |
| 0.2 | 0.9 | 0.4 | 0.5 | 12 | 38 | 7 | 796 | 1 | 257 | 0 | 0 | 206 | 1.37, 0.03 | 0.41, 0.00 |
| 0.2 | 0.9 | 0.5 | 0.5 | 4 | 38 | 7 | 796 | 1 | 257 | 0 | 0 | 223 | 1.40, 0.00 | 0.41, 0.00 |
| 0.2 | 0.9 | 0.6 | 0.5 | 1 | 38 | 7 | 796 | 0 | 257 | 0 | 0 | 235 | 1.40, 0.00 | 0.41, 0.00 |
| 0.2 | 0.9 | 0.7 | 0.5 | 1 | 38 | 7 | 796 | 0 | 257 | 0 | 0 | 249 | 1.40, 0.00 | 0.41, 0.00 |
| 0.2 | 0.9 | 0.8 | 0.5 | 1 | 38 | 7 | 796 | 0 | 257 | 0 | 0 | 266 | 1.40, 0.00 | 0.41, 0.00 |
| 0.2 | 0.9 | 0.9 | 0.5 | 1 | 38 | 7 | 796 | 0 | 257 | 0 | 0 | 295 | 1.40, 0.00 | 0.41, 0.00 |
| 0.2 | 0.9 | 0.7 | 0.2 | 1 | 38 | 7 | 796 | 0 | 257 | 0 | 0 | 241 | 1.40, 0.00 | 0.41, 0.00 |
| 0.2 | 0.9 | 0.7 | 0.3 | 1 | 38 | 7 | 796 | 0 | 257 | 0 | 0 | 241 | 1.40, 0.00 | 0.41, 0.00 |
| 0.2 | 0.9 | 0.7 | 0.5 | 1 | 38 | 7 | 796 | 0 | 257 | 0 | 0 | 249 | 1.40, 0.00 | 0.41, 0.00 |
| 0.2 | 0.9 | 0.7 | 0.7 | 1 | 38 | 7 | 796 | 0 | 257 | 0 | 0 | 259 | 1.40, 0.00 | 0.41, 0.00 |

* **expected = 0.2**: from 0.3 on, more right tones get "not sure". Below, talking is accepted more often.
* **other = 0.9**: below, there are ten times as many false "wrong", as voices count. Above, nothing gets better, and more wrong tones get "not sure".
* **extra = 0.7**: from 0.6 to 0.9, no false "wrong" is added; we stay a step away from 0.5, where they begin.
* **echo = 0.5**: makes no difference here except for the extra keys; a precaution.

## Lost sound

When the device is too slow, sound is lost, in three ways:

* **Blocks are missing.** The worker is too far behind, or the audio thread left them out. The frame of the next block tells it, and the network begins anew.
* **Chrome puts in 10 ms of zeros**, as it got the sound too late, and tells nobody. **In a ringing tone, the network takes the end of the zeros for a new strike.** So the C which was right a moment ago "came again" while the game asked for F, and was called wrong. `SoundStream` now takes 64 or more zeros right after something audible for lost sound. Silence which comes gradually does not count.
* **Chrome cuts 10 or 20 ms out**, without any sign: the frames go on, and there are no zeros. We saw it by comparing what our worker got with the file which was played as microphone, on a laptop with a load of 12 to 19: in 3 of 6 trials, the sound suddenly was 441 or 882 samples further on (at 44100 Hz). **A tone which rings there is heard as struck again, with a certainty of up to 0.99.** We cannot notice it, so the rules allow for it: the key which was right just before, heard once more, is ignored once ([REPETITION.md](REPETITION.md#a-tone-which-we-missed)). Whether a real microphone loses sound in the same way, we do not know; the file is Chrome's own replacement for one.

And once the reverse: **Chrome sometimes tells the frame of a piece of 128 samples wrongly**, and the next one is right again. Nothing was lost, but we took it for a gap, and the tone which was struck just then was not heard, also on a quiet computer. `BlockWriter` now ignores it.

`node tools/decision/gaps.mjs 3` plays phrases of *Stepping stones* from the four pianos through the network, the decision and the rules in exact time, and loses a piece of sound at every second tone. The child plays on without looking, which is the worst case: the first lost tone is the second of the phrase, and the rules wait for it to the end. 96 tones in each row (2026-12-28):

| What is lost | Called wrong, before | now | The lost tone is heard, before | now |
|---|---|---|---|---|
| Nothing | 0 | 0 | yes | yes |
| 10 ms, just before the strike | 22 | 0 | no | no |
| 10 ms, just after it | 33 | 0 | no | no |
| 0.1 s long, 0.2 s before the strike | 0 | 0 | yes | yes |
| 0.2 s long, over the strike | 34 | 0 | no | no |
| 0.2 s long, 0.1 s after the strike | 36 | 0 | no | no |
| 1 s long, over the strike | 23 | 0 | no | no |
| 10 ms of zeros, just after the strike | 0 | 0 | yes | **no** |
| 10 ms of zeros, 0.5 s after it, as it rings | 17 | 0 | yes | yes |
| 10 ms of zeros, 0.9 s after it | 0 | 0 | yes | yes |

**The price** is in the row in bold: with 10 ms of zeros just at the strike, the network would have heard the tone, and now we are not sure. We prefer that.

## The low tones and the chords of worlds 4 and 5

Counted on 2026-12-30, on the same four pianos, in a quiet and dry sound and in tune: each chord of the songs, 6 times (world 4) or 3 times (world 5) on each piano, the same with one hand left out, and 160 single tones from E2 to D♯3.

* **Low single tones:** all 640 were right, 124 of them below G2. As a check, the same strikes were compared with a neighbouring key: never right, mostly wrong, and otherwise "not sure". The pianos were recorded from F2, F♯2 and G2 on, so the lowest ones are shifted by up to 3 semitones. **A real piano, whose low strings sound much less pure, may do worse.**
* **Chords:** no right one was called wrong. In world 4, 54 to 81 of 100 were right at once, in world 5, 54 to 75, depending on the piano; in the others, some key was not heard.
* **A key which is an octave, a twelfth or two octaves above another one is missed most**, in 21 to 45 of 100 cases; other keys below the top one in 4 to 13.
* **A key which was left out was hardly ever heard**: in at most 1 of 100 cases.

## What this cannot show

* **A real piano in a real room, over the microphone of a phone.** Our room is a few hundred random echoes, and the pianos are in tune and well recorded. An old piano has keys which are off by different amounts, buzzing strings, and pedal noise.
* **Real children:** how softly, how unevenly and how wrongly they play, their voices, and what they say while playing.
* **Other pianos:** two for tuning and two held out are few. Between them, the share of "not sure" differs by a factor of fifteen.
* **Tones between the recorded ones** were made by shifting the nearest one, for the Yamaha by up to 3 semitones. That alone may cost something.
* **A device which is too slow:** in the trial on a busy laptop, sound was lost, and many answers were "not sure".

So the goals have to be checked again with the recordings of the real piano (step 0 of [TODO.md](../TODO.md)), and the thresholds chosen anew if needed: `THRESHOLDS` in `src/hearing/decision.ts`.
