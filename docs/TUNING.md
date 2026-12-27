# How far is the piano out of tune, and how loud is it?

The network expects a tuned piano ([DESIGN.md](../DESIGN.md), section 9). So the child plays five keys, C D E F G from the middle C on, each when asked. From these we find how far the piano is off, and how loud it is, and change the sound for the network by that.
Works are cited in full in [REFERENCES.md](REFERENCES.md). A *cent* is a hundredth of a semitone; below zero is flat.

**In short**

* **It matters early.** At 10 cents, the network finds 163 of 183 single keys instead of 175; at 20 cents 141, at 35 cents 85. That the tuning is usually taken for "good enough" up to a quarter of a semitone does not hold here.
* **The correction brings back all of it**, also for a piano which is a whole semitone flat.
* **We find the tuning within 2 cents** on recorded tones, with noise and at low volume.
* **A soft piano is made louder, by one fixed amount** which the five keys tell. A gain which follows the sound is not used.

## What "out of tune" means here

* It is the **lowest partial** of a key against that of a tuned piano with A4 at 440 Hz.
* The strings of a piano are stiff, so the higher partials are sharper than multiples of the lowest one (Fletcher, 1964). At the middle C of our upright piano, the 8th partial is about 20 cents too sharp. Whoever just takes the strongest partial is off by some cents.
* Because of that, tuners stretch the octaves, mostly at both ends of the keyboard (Railsback, 1938; Rigaud, David and Daudet, 2013). In our recordings, the keys from F3 to A4 are within 4 cents of the ideal, but C♯2 is 13 cents flat and F6 13 cents sharp, as it should be. So we ask for keys in the middle, where the stretching does not matter, and do not correct for it. The network learned from stretched pianos, too.

## How it works

**One key** (`measureKey` in `src/hearing/tuning.ts`), once the onset detector tells of a strike:

1. A spectrum of 0.68 s (at 48 kHz) from 50 ms after the strike on, when the hammer is not heard any more. If the key was let go early, half of it.
2. Its peaks, each 13 dB or more above the noise around it, and read between the steps of the spectrum (Jacobsen and Kootsookos, 2007).
3. **Which pitch?** From 13 semitones below the asked key to 13 above, and with several inharmonicities, we add up the peaks which lie at the partials, like Hermes (1988). A pitch loses if it leaves peaks unexplained (as the octave above does) and if low partials are missing (as for the octave below). The lowest partial counts only half, since small microphones hardly hear it.
4. **How much exactly?** A least-squares fit of pitch and inharmonicity over all partials, similar to Rauhala, Lehtonen and Välimäki (2007). Peaks which do not fit count less.
5. If one string explains the sound badly, there is no answer: *soft* or *unclear*, and the key is asked for again.

The strings of one key may disagree. We take what fits all their peaks best, thus about their middle.

**Five keys** (`combineKeys`): the mean of the keys within 20 cents of the median, which one wrong key cannot move (Hampel, 1974). These have to be at least four, and three quarters of all; otherwise there is no answer. The certainty is lower when a key does not fit, when the keys are spread, and when their sound was not clear.

### A semitone and more

Without a correction, a piano a semitone flat is **silently taken for the neighbouring keys**: the network then hears 170 of 183 keys a semitone too low, and is sure of it. Around half a semitone, it hears almost nothing.

One key alone cannot tell a flat piano from a wrong key. Five can: they have to be off by the same amount.

| What was played | What happens |
|---|---|
| The piano is off by less than 50 cents | It is corrected |
| By 50 to 150 cents | The page says how much, and **an adult has to confirm it**. Playing each asked key exactly one too low sounds just the same, though a child would have to hit three black keys for that |
| One wrong key | It does not count; from 50 cents on, it is asked for once more |
| Several wrong keys | They are asked for once more, then there is no answer |
| The hand is one white key too high or too low | The distances differ (C–D is 2 semitones, E–F only 1), or are beyond 150 cents: no answer. On a flat piano, four of the five keys may still agree on less, so from 50 cents on, all five have to be there, and none more than 40 cents from the median |
| An octave too low or too high | Noticed as another key |

A piano more than 150 cents off gets no answer.

### What the correction touches

* The resampler plays the sound for the network faster or slower (`correctionOf`). Its times stay right, as each step knows its moment in the original sound.
* The onset detector, the claps and the measurement itself get the **original** sound.
* The value is kept in the browser for the device, not for the child (`src/hearing/pianostore.ts`), and can be forgotten on the page. Broken or missing data count as "tuned".
* `playbackRateFor` gives the speed for the game's own piano sound (section 8 of the design), which does not exist yet.

## What we measured

On 2026-12-27; README.md tells how to repeat it. The recorded tones are those of an upright piano (VSCO 2, CC0): every fourth key, and the others made from these. We shift them by known amounts; the computed tones (`test/sounds.ts`) are exact.

**The error of the recorded tones** is against the same tone, of middle loudness, unshifted and in quiet: nobody knows the true tuning of that piano. So the row *middle* only shows that shifting changes nothing.

**Single keys, the five which are asked for:**

| Sound | Keys | No answer | Wrong by a semitone or more | Error, median | 95% within | Largest | Certainty |
|---|---|---|---|---|---|---|---|
| Computed tones | 50 | 0 | 0 | 0.4 | 0.4 | 0.4 | 1.00 |
| Computed, 3 strings, 2 cents apart | 50 | 0 | 0 | 0.4 | 1.0 | 1.1 | 0.83 |
| Computed, 3 strings, off by -8, 0 and +5 | 50 | 0 | 0 | 0.9 | 2.9 | 3.2 | 0.66 |
| Computed, 3 strings, off by -20, 0 and +15 | 50 | 2 | 0 | 8.6 | 16.1 | 16.3 | 0.54 |
| Recorded, soft | 50 | 0 | 0 | 0.9 | 1.8 | 1.8 | 0.72 |
| Recorded, middle | 50 | 0 | 0 | 0.0 | 0.1 | 0.1 | 0.79 |
| Recorded, loud | 50 | 0 | 0 | 1.0 | 1.3 | 1.4 | 0.83 |
| Middle, 20 dB less | 50 | 0 | 0 | 0.0 | 0.1 | 0.1 | 0.79 |
| Middle, 40 dB less | 50 | 0 | 0 | 0.1 | 0.3 | 0.3 | 0.77 |
| Middle, 40 dB less, much noise | 50 | 1 | 0 | 0.2 | 0.6 | 0.7 | 0.62 |
| Middle, noise as loud as 20 dB below | 50 | 0 | 0 | 0.0 | 0.1 | 0.1 | 0.80 |
| Middle, noise as loud as 10 dB below | 50 | 0 | 0 | 0.1 | 0.3 | 0.3 | 0.78 |
| Middle, small microphone | 50 | 0 | 0 | 0.2 | 0.5 | 0.5 | 0.90 |
| Middle, in a room | 50 | 0 | 0 | 0.1 | 0.6 | 1.2 | 0.74 |
| Middle, held for 0.3 s | 50 | 0 | 0 | 0.3 | 0.8 | 0.9 | 0.78 |
| Middle, held for 0.15 s | 50 | 0 | 0 | 0.8 | 1.1 | 1.1 | 0.83 |
| Middle, somebody sings | 50 | 50 | 0 | – | – | – | – |
| Middle, at 44.1 kHz | 50 | 0 | 0 | 0.1 | 0.1 | 0.2 | 0.79 |
| Middle, at 16 kHz | 50 | 0 | 0 | 0.1 | 0.2 | 0.2 | 0.78 |
| Noise alone | 50 | 50 | 0 | – | – | – | – |
| Singing alone | 50 | 50 | 0 | – | – | – | – |

**Single keys from G2 to B3:**

| Sound | Keys | No answer | Wrong by a semitone or more | Error, median | 95% within | Largest | Certainty |
|---|---|---|---|---|---|---|---|
| Computed tones | 100 | 0 | 0 | 0.4 | 0.5 | 0.5 | 1.00 |
| Computed, 3 strings, 2 cents apart | 100 | 0 | 0 | 0.4 | 0.7 | 0.8 | 0.89 |
| Computed, 3 strings, off by -8, 0 and +5 | 100 | 0 | 0 | 0.5 | 2.0 | 2.7 | 0.79 |
| Computed, 3 strings, off by -20, 0 and +15 | 100 | 6 | 0 | 14.2 | 18.6 | 19.4 | 0.55 |
| Recorded, soft | 100 | 0 | 0 | 1.4 | 2.0 | 2.2 | 0.79 |
| Recorded, middle | 100 | 0 | 0 | 0.1 | 0.3 | 0.6 | 0.89 |
| Recorded, loud | 100 | 0 | 0 | 1.3 | 1.9 | 2.1 | 0.88 |
| Middle, 20 dB less | 100 | 0 | 0 | 0.1 | 0.3 | 0.6 | 0.89 |
| Middle, 40 dB less | 100 | 0 | 0 | 0.2 | 0.6 | 0.8 | 0.85 |
| Middle, 40 dB less, much noise | 100 | 0 | 0 | 0.6 | 1.2 | 1.5 | 0.80 |
| Middle, noise as loud as 20 dB below | 100 | 0 | 0 | 0.1 | 0.3 | 0.6 | 0.89 |
| Middle, noise as loud as 10 dB below | 100 | 0 | 0 | 0.1 | 0.5 | 0.8 | 0.86 |
| Middle, small microphone | 100 | 0 | 0 | 0.9 | 1.5 | 1.6 | 0.90 |
| Middle, in a room | 100 | 0 | 0 | 0.2 | 0.9 | 2.1 | 0.85 |
| Middle, held for 0.3 s | 100 | 0 | 0 | 0.7 | 3.7 | 3.9 | 0.93 |
| Middle, held for 0.15 s | 100 | 0 | 0 | 0.6 | 3.4 | 3.8 | 0.92 |
| Middle, somebody sings | 100 | 56 | 0 | 0.9 | 2.5 | 4.0 | 0.59 |
| Middle, at 44.1 kHz | 100 | 0 | 0 | 0.1 | 0.4 | 0.7 | 0.87 |
| Middle, at 16 kHz | 100 | 0 | 0 | 0.3 | 2.2 | 2.6 | 0.93 |
| Noise alone | 100 | 100 | 0 | – | – | – | – |
| Singing alone | 100 | 100 | 0 | – | – | – | – |

**Five keys together:**

| Sound | Pianos | No answer | Error, median | Largest | Spread | Certainty | To confirm, below and from 50 cents |
|---|---|---|---|---|---|---|---|
| Computed, 3 strings, off by -8, 0 and +5 | 10 | 0 | 1.2 | 1.9 | 0.6 | 0.65 | 0, 5 |
| Computed, 3 strings, off by -20, 0 and +15 | 10 | 3 disagree | 7.6 | 9.8 | 1.3 | 0.42 | 0, 2 |
| Recorded, soft | 10 | 0 | 1.9 | 2.0 | 0.1 | 0.71 | 0, 5 |
| Recorded, middle | 10 | 0 | 0.8 | 0.8 | 0.6 | 0.78 | 0, 5 |
| Recorded, loud | 10 | 0 | 1.9 | 1.9 | 0.5 | 0.82 | 0, 5 |
| Middle, 40 dB less, much noise | 10 | 0 | 0.5 | 0.6 | 0.6 | 0.61 | 0, 5 |
| Middle, small microphone | 10 | 0 | 0.7 | 0.7 | 0.5 | 0.88 | 0, 5 |
| Middle, in a room | 10 | 0 | 0.8 | 1.1 | 0.5 | 0.75 | 0, 5 |
| Middle, held for 0.15 s | 10 | 0 | 1.2 | 1.2 | 0.5 | 0.82 | 0, 5 |
| Middle, somebody sings | 10 | 10 too few | – | – | – | – | 0, 0 |
| Noise alone | 10 | 10 too few | – | – | – | – | 0, 0 |
| Singing alone | 10 | 10 too few | – | – | – | – | 0, 0 |
| Middle, keys uneven by ±10 cents | 10 | 0 | 1.2 | 7.2 | 2.8 | 0.73 | 0, 5 |
| Middle, keys uneven by ±20 cents | 10 | 0 | 4.6 | 13.7 | 5.4 | 0.65 | 0, 5 |
| Middle, keys uneven by ±40 cents | 10 | 5 disagree | 13.0 | 26.6 | 9.4 | 0.52 | 0, 2 |
| One key wrong by a semitone | 10 | 5 disagree | 0.6 | 0.7 | 0.7 | 0.64 | 0, 0 |
| Two keys wrong by a semitone | 10 | 10 disagree | – | – | – | – | 0, 0 |
| The hand one white key too high | 10 | 3 disagree, 7 other keys | – | – | – | – | 0, 0 |
| The hand one white key too low | 10 | 10 disagree | – | – | – | – | 0, 0 |
| All an octave too low | 10 | 1 too few, 9 other keys | – | – | – | – | 0, 0 |
| All an octave too high | 10 | 10 other keys | – | – | – | – | 0, 0 |
| Any key of the octave | 10 | 10 disagree | – | – | – | – | 0, 0 |

*Wrong by a semitone or more* counts apart, as no such error happened. For five keys, the error is against the ideal tuning, so it includes that this piano is itself about 1 cent sharp there. *Off by -8, 0 and +5* and *-20, 0 and +15* are the three strings of a key. In a well tuned piano, they are 1 to 2 cents apart (Kirk, 1959). Three strings as far apart as in the last case have no single pitch, so the "error" there is against the middle one.
In the last column of the table for five keys, the first number are pianos off by less than 50 cents which had to be confirmed, wrongly: none. The second are those further off, five of ten, and all of them which got an answer had to be confirmed.
With *uneven* keys, each is off by a random amount more. Then five keys are too few to know the middle of the whole piano, and the error against it grows to 14 cents for ±20.

### From when on does it matter to the network?

The sounds are those of `tools/network/sounds.py`: *scales* are 183 single keys, C2 to C7, each softly, normally and loudly; *hands* are up to five keys at once. *Loud* and *soft* differ by 20 dB.

| Sound | Off by | Found | A semitone too low | Too high | Invented | Measured | Found, corrected | Invented |
|---|---|---|---|---|---|---|---|---|
| scales-loud (183) | -100 | 0 | 170 | 0 | 185 | -99.0 | 176 | 11 |
| scales-loud (183) | -50 | 35 | 7 | 0 | 8 | -48.8 | 172 | 13 |
| scales-loud (183) | -35 | 85 | 0 | 0 | 3 | -33.8 | 175 | 14 |
| scales-loud (183) | -20 | 141 | 0 | 0 | 18 | -18.9 | 171 | 11 |
| scales-loud (183) | -10 | 163 | 0 | 0 | 17 | -8.8 | 176 | 14 |
| scales-loud (183) | 0 | 175 | 0 | 0 | 11 | 1.1 | 171 | 12 |
| scales-loud (183) | 10 | 155 | 0 | 0 | 13 | 11.2 | 176 | 13 |
| scales-loud (183) | 20 | 137 | 0 | 0 | 12 | 21.2 | 173 | 14 |
| scales-loud (183) | 35 | 68 | 0 | 1 | 14 | 36.2 | 173 | 14 |
| scales-loud (183) | 50 | 9 | 0 | 33 | 37 | 51.1 | 170 | 12 |
| scales-loud (183) | 100 | 0 | 0 | 171 | 186 | 101.1 | 169 | 16 |
| scales-soft (183) | -35 | 51 | 0 | 0 | 2 | -33.8 | 136 | 6 |
| scales-soft (183) | 20 | 92 | 0 | 0 | 7 | 21.2 | 137 | 7 |
| hands-loud (453) | -35 | 76 | 11 | 2 | 6 | -33.8 | 259 | 22 |
| hands-loud (453) | -20 | 165 | 14 | 8 | 34 | -18.9 | 260 | 24 |
| hands-loud (453) | 20 | 158 | 4 | 9 | 18 | 21.2 | 262 | 22 |
| hands-loud (453) | 35 | 110 | 2 | 13 | 15 | 36.2 | 258 | 21 |

*Measured* is what the five recorded keys of the same piano said. All numbers of strikes are right keys at the right time, except the invented ones. A semitone too low or too high are strikes which were taken for the neighbouring key; they are invented ones, too. In tune and without a correction, `hands-loud` gives 260 found and 27 invented.

Edwards et al. (2024) saw the same with other networks: they learn the tuning of the pianos they were trained on, and are helped by training with shifts of up to 10 cents.

### Does it help to make soft sound louder?

*Tones at -50 dB* means the median level of the keys over the 0.2 s after the strike, as `measureKey` takes it. The first rows change only the loudness:

| Sound | Strikes | Found | Invented |
|---|---|---|---|
| scales, tones at -60 dB | 183 | 120 | 6 |
| scales, tones at -50 dB | 183 | 147 | 13 |
| scales, tones at -40 dB | 183 | 174 | 7 |
| scales, tones at -35 dB | 183 | 175 | 9 |
| scales, tones at -30 dB | 183 | 175 | 15 |
| scales, tones at -25 dB | 183 | 173 | 36 |
| scales, tones at -20 dB | 183 | 172 | 77 |
| scales, tones at -15 dB | 183 | 172 | 115 |

So the best is at **-40 to -30 dB**, on the sounds with which we chose it. When it is softer, strikes are missed; when it is louder, more and more are invented.

With noise, which is amplified as well:

| Sound | Gain | Strikes | Found | Invented |
|---|---|---|---|---|
| scales, tones at -50 dB, noise 40 dB below | 0 dB | 183 | 142 | 7 |
| scales, tones at -50 dB, noise 40 dB below | 15 dB | 183 | 164 | 9 |
| scales, tones at -50 dB, noise 40 dB below | adapting, at most 40 dB | 183 | 163 | 9 |
| scales, tones at -50 dB, noise 20 dB below | 0 dB | 183 | 123 | 3 |
| scales, tones at -50 dB, noise 20 dB below | 15 dB | 183 | 135 | 7 |
| scales, tones at -50 dB, noise 20 dB below | adapting, at most 40 dB | 183 | 132 | 9 |
| scales, tones at -60 dB, noise 40 dB below | 0 dB | 183 | 132 | 12 |
| scales, tones at -60 dB, noise 40 dB below | 25 dB | 183 | 164 | 9 |
| scales, tones at -60 dB, noise 40 dB below | adapting, at most 40 dB | 183 | 164 | 8 |
| scales, tones at -60 dB, noise 20 dB below | 0 dB | 183 | 118 | 6 |
| scales, tones at -60 dB, noise 20 dB below | 25 dB | 183 | 135 | 7 |
| scales, tones at -60 dB, noise 20 dB below | adapting, at most 40 dB | 183 | 129 | 8 |
| hands, tones at -55 dB, noise 30 dB below | 0 dB | 453 | 159 | 7 |
| hands, tones at -55 dB, noise 30 dB below | 20 dB | 453 | 183 | 18 |
| hands, tones at -55 dB, noise 30 dB below | adapting, at most 40 dB | 453 | 189 | 19 |

With nobody playing:

| Sound, 30 s | Gain | Strikes | Found | Invented |
|---|---|---|---|---|
| Noise alone, at -70 dB | 0 dB | 0 | 0 | 0 |
| Noise alone, at -70 dB | 20 dB | 0 | 0 | 0 |
| Noise alone, at -70 dB | 35 dB | 0 | 0 | 0 |
| Noise alone, at -70 dB | adapting, at most 40 dB | 0 | 0 | 2 |
| Noise alone, at -40 dB | 0 dB | 0 | 0 | 1 |
| Noise alone, at -40 dB | 20 dB | 0 | 0 | 0 |
| Noise alone, at -40 dB | 35 dB | 0 | 0 | 71 |
| Noise alone, at -40 dB | adapting, at most 40 dB | 0 | 0 | 12 |
| Singing, peaks at -70 dB | 0 dB | 0 | 0 | 49 |
| Singing, peaks at -70 dB | 20 dB | 0 | 0 | 37 |
| Singing, peaks at -70 dB | 35 dB | 0 | 0 | 51 |
| Singing, peaks at -70 dB | adapting, at most 40 dB | 0 | 0 | 44 |
| Singing, peaks at -40 dB | 0 dB | 0 | 0 | 58 |
| Singing, peaks at -40 dB | 20 dB | 0 | 0 | 66 |
| Singing, peaks at -40 dB | 35 dB | 0 | 0 | 60 |
| Singing, peaks at -40 dB | adapting, at most 40 dB | 0 | 0 | 56 |
| Ticks and claps, peaks at -70 dB | 0 dB | 0 | 0 | 0 |
| Ticks and claps, peaks at -70 dB | 20 dB | 0 | 0 | 0 |
| Ticks and claps, peaks at -70 dB | 35 dB | 0 | 0 | 0 |
| Ticks and claps, peaks at -70 dB | adapting, at most 40 dB | 0 | 0 | 6 |
| Ticks and claps, peaks at -40 dB | 0 dB | 0 | 0 | 0 |
| Ticks and claps, peaks at -40 dB | 20 dB | 0 | 0 | 21 |
| Ticks and claps, peaks at -40 dB | 35 dB | 0 | 0 | 27 |
| Ticks and claps, peaks at -40 dB | adapting, at most 40 dB | 0 | 0 | 28 |

**So we take one fixed gain**, `gainFor`: when the five keys are softer than -35 dB, the sound for the network is made louder up to there, but by 30 dB at most; when they are louder than -30 dB, it is made softer.

* **It finds more.** With noise 40 dB below the tones, 164 single keys instead of 142 (at -50 dB) or 132 (at -60 dB). With noise only 20 dB below, it is 135 instead of 123 or 118: what the noise hides does not come back. With two hands, it finds 183 of 453 instead of 159.
* **It invents nothing in noise** up to 20 dB of gain. With 35 dB, noise at -40 dB gives 71 strikes, but such noise is as loud as the tones should be, and then the gain is small. Between, we did not measure. With single keys, it invents about as little as before. With two hands, there are 18 invented strikes instead of 7, which is the share of the loud recording (27 with 260 found).
* **What else sounds becomes louder, too.** A clap or a tick which was too soft for the network may then look like a key, as a louder one does without any gain. That a voice is taken for keys does not depend on the gain: 37 to 66 strikes in 30 s in all rows, even at -70 dB. Both are for the decision *right / wrong / not sure*, which knows the expected key.
* **The adapting gain is not better, and does harm in the pauses.** It follows the loudest moment of late, which fades by 1 dB each second. With tones, it finds about as much as the fixed one. But when nobody plays, it lifts the noise, and 2 to 12 strikes appear in 30 s where a fixed gain of 20 dB gives none. It would also hide the difference between playing and silence.
* **The onset detector stays without it.** It compares levels in dB, so a gain changes nothing there but its limit for silence. Its numbers in [ONSETS.md](ONSETS.md) do not show that it needs more. We did not try it.

## What this cannot show

* **A real old piano.** Ours was one in tune, shifted as a whole. A real one is out of tune unevenly: each key by another amount, and the strings of a key against each other, which also pull at each other over the bridge (Weinreich, 1977), so that their sound changes. One value for the whole piano corrects only what the keys have in common. As the network loses strikes from 10 cents on, **a key which is 20 cents away from the others will still be heard less**, even with the correction.
* **The keys far from the middle**, where an old piano may be off by more. We measure five keys next to each other.
* **Another piano at all**: all tones come from one upright. The bounds (four of five keys, 20 cents, 150 cents) are our choice, not derived from data.
* **A phone.** Its microphone is only imitated by a filter at 500 Hz. If the phone changes the volume by itself, the loudness from five keys means little.
* **Children.** They hold keys shorter or longer, touch two keys, talk. A key held for 0.15 s was still enough here; with somebody singing as loud as the piano, there is no answer.
* **Whether a child plays as loudly later** as when asked for the five keys. The gain is fixed until the piano is measured again.

So this has to be checked with the recordings of the real piano (step 0 of [TODO.md](../TODO.md)).
