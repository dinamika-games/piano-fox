# When was it struck?

The rhythm needs the exact time of each strike, of a key or of two hands: the error has to be below 30 ms for 95% ([DESIGN.md](../DESIGN.md), section 9). The network knows which key it was, but only on a grid of 32 ms. The onset detector knows when, but not what, and needs no network.
Works are cited in full in [REFERENCES.md](REFERENCES.md).

## What "the time of the strike" means

**The moment when the sound of the strike arrives at the microphone**: what was heard before ends, and the attack begins.

* For a piano, this is about when the hammer meets the string. The finger meets the key earlier, and longer before when playing softly (Goebl, Bresin and Galembo, 2005), but that is hardly heard.
* It is the start of the attack, not its loudest moment, which for low tones comes up to 66 ms later in our samples.
* The way through the air (3 ms for each meter) and the delay of the device are not taken out. They are constant, and section 9 takes the constant delay out later.

## How it works

`src/hearing/onsets.ts` looks twice, as the spectrum needs a long piece of sound to be sure, but only a short one tells the time.

1. **Was there a strike?** A spectrum of about 43 ms, every 5 ms, in bands of a twelfth of an octave. How many dB did they rise within 20 ms, on average, where falling counts as zero? A strike is a peak which is clearly above the mean of the last 0.1 s.
2. **When?** The 32 ms around the peak are split where the parts before and after differ the most in level, by Akaike's information criterion.

It does this twice at the same time: in **all frequencies** for keys, and **from 2 to 7.6 kHz** for claps, so that a tick or a voice below neither shifts a clap nor hides it. Two onsets are at least 50 ms apart for keys, and 30 ms for claps, or the "t" of a counted number would hide the clap right after it. A strike is told about 60 ms after it happened.

### Why so

| Method | Verdict |
|---|---|
| Loudness alone | Misses a soft key while others ring on; a voice swells, too (see Bello et al., 2005) |
| **Spectral flux in bands, in dB** (Böck, Krebs and Schedl, 2012) | Taken. Made for live sound, needs no training, and a soft piano gives the same numbers as a loud one |
| Phase and complex domain (in Bello et al., 2005) | Not tried. More computing, and Böck et al. did not find them better |
| Neural networks for onsets | Not tried. The network which we have computes enough already |
| Exact time: where the level crosses a part of its peak | Tried: later by 2 to 4 ms in played music (at a tenth of the peak), and needs a threshold |
| Exact time: **the split by Akaike's criterion** (Maeda, 1985, for earthquakes) | Taken. No threshold, also with a loud background |

A window of 21 ms was tried as well: with it, there were clearly more invented strikes in played music, for as many found.

What is 50 dB below the loudest frequency of the last seconds counts as silence, after the adaptive whitening of Stowell and Plumbley (2007). Otherwise a voice in a very quiet room rises "from nothing" and looks like a strike.

## Together with the network

`matchStrikes` in `src/hearing/matching.ts` gives each strike of the network the closest onset within 50 ms.

* Two keys struck together may share one onset, as it is heard only once.
* The same key may not, as it has to be struck again: each strike of a fast repetition gets its own.
* A strike without an onset keeps the time of the network. An onset without a strike is reported apart: noise, a clap, or a key which the network missed.

## What we measured

By `tools/onsets/measure.mjs` on 2026-12-27; README.md tells how to repeat it. Errors are in ms; below zero is too early. "Missed" means no onset within 50 ms, so no error can be larger than that, and strikes within 50 ms of each other count as one, at the first.

**How do we know the true times?**

* *Recorded tones*: 33 single tones of an upright piano (VSCO 2, CC0), and the keys between them made from these, G2 to A5. Each recording begins with some ms of silence or key noise, so the strike is where the level over 1 ms comes within 20 dB of the peak of the attack. That is not exact by nature: from -40 to -10 dB, the tones take 4 ms (median), at most 8.5 ms. So **differences below about 5 ms mean nothing**.
* *Computed* tones, claps, ticks and voices (`test/sounds.ts`): exact.
* *Played music*: six pieces from MAESTRO (Hawthorne et al., 2019), where the grand piano wrote down each strike, to about 3 ms. Constant delays between the keys and the microphones are in the errors.

The rows about claps were measured again on 2026-12-28, after the gap and the range for claps had been changed for the classifier.

**Each cell: missed / invented / 95% of the errors within.** The noise is at -80 dB in the first column, and at -70 dB in the others.

| Sound (strikes) | 48 kHz, loud | 48 kHz, −20 dB | 48 kHz, −30 dB | 44.1 kHz, −10 dB | 16 kHz, −10 dB |
|---|---|---|---|---|---|
| Single keys, soft (39) | 0 / 1 / 3.8 | 0 / 0 / 4.1 | 6 / 0 / 10.9 | 0 / 0 / 1.2 | 0 / 2 / 1.0 |
| Single keys, middle (39) | 0 / 2 / 5.5 | 0 / 0 / 1.3 | 0 / 0 / 1.5 | 0 / 1 / 1.9 | 0 / 1 / 1.9 |
| Single keys, loud (39) | 0 / 4 / 7.3 | 0 / 0 / 1.1 | 0 / 0 / 1.9 | 0 / 2 / 4.9 | 0 / 0 / 4.6 |
| Computed tones (39) | 0 / 0 / 0.2 | 0 / 0 / 8.5 | 0 / 0 / 9.0 | 0 / 0 / 1.4 | 0 / 0 / 1.3 |
| Melody (120) | 4 / 1 / 13.9 | 5 / 0 / 13.8 | 14 / 0 / 12.1 | 5 / 0 / 11.9 | 9 / 1 / 13.8 |
| Melody, some ring on (120) | 5 / 2 / 13.7 | 7 / 0 / 13.9 | 20 / 0 / 12.1 | 6 / 2 / 12.3 | 13 / 5 / 14.3 |
| Melody in a room (120) | 6 / 2 / 13.6 | 9 / 1 / 13.9 | 17 / 0 / 13.3 | 7 / 1 / 12.1 | 11 / 3 / 13.5 |
| Same key, 125 to 225 ms (160) | 0 / 0 / 3.9 | 0 / 0 / 2.1 | 0 / 0 / 2.6 | 0 / 0 / 2.2 | 0 / 0 / 1.9 |
| 2 to 4 keys within 30 ms (60) | 0 / 0 / 26.7 | 0 / 0 / 26.8 | 2 / 0 / 29.9 | 0 / 0 / 26.8 | 0 / 2 / 26.7 |
| Claps (60) | 0 / 0 / 0.2 | 0 / 0 / 0.6 | 26 / 0 / 0.6 | 0 / 0 / 0.4 | 0 / 0 / 0.5 |
| Claps, each 125 ms (80) | 0 / 0 / 0.2 | 2 / 0 / 0.6 | 33 / 0 / 0.7 | 0 / 0 / 0.4 | 0 / 0 / 0.5 |
| Claps in a room (60) | 0 / 0 / 0.3 | 0 / 0 / 0.6 | 24 / 0 / 0.7 | 0 / 0 / 0.4 | 0 / 0 / 0.4 |
| Claps, tick within 40 ms (60) | 0 / 0 / 12.7 | 0 / 0 / 0.6 | 27 / 0 / 0.8 | 0 / 0 / 0.6 | 0 / 0 / 0.7 |
| Claps while singing (60) | 1 / 1 / 15.8 | 5 / 0 / 15.3 | 33 / 0 / 1.3 | 2 / 0 / 18.0 | 3 / 0 / 14.7 |
| Tick alone, 20 times, as keys | 0 / 20 | 0 / 20 | 0 / 20 | 0 / 20 | 0 / 20 |
| Tick alone, 20 times, as claps | 0 / 1 | 0 / 0 | 0 / 0 | 0 / 0 | 0 / 0 |
| Singing alone, 20 times, as keys | 0 / 31 | 0 / 25 | 0 / 9 | 0 / 24 | 0 / 46 |
| Singing alone, 20 times, as claps | 0 / 4 | 0 / 0 | 0 / 0 | 0 / 0 | 0 / 0 |
| Noise alone, 30 s, as keys | 0 / 0 | 0 / 0 | 0 / 0 | 0 / 0 | 0 / 1 |
| Noise alone, 30 s, as claps | 0 / 0 | 0 / 0 | 0 / 0 | 0 / 0 | 0 / 0 |

**Played music (MAESTRO):**

| Sound | Strikes | Missed | Invented | Error, median | 95% within | Largest |
|---|---|---|---|---|---|---|
| MAESTRO 2008 | 718 | 84 | 14 | 6.1 | 23.4 | 48.7 |
| MAESTRO 2009 | 755 | 131 | 7 | 5.7 | 21.1 | 46.6 |
| MAESTRO 2014 | 392 | 33 | 6 | 5.2 | 18.5 | 38.3 |
| MAESTRO 2017 | 856 | 94 | 5 | 8.6 | 20.7 | 46.4 |
| MAESTRO 2004 | 1308 | 174 | 31 | 6.1 | 21.9 | 49.2 |
| MAESTRO 2011 | 1030 | 219 | 12 | 7.4 | 21.6 | 49.5 |

**With the network**, in the version of the first column; the error is to the closest true strike, and the key is not looked at:

| Sound | Strikes heard | Without an onset | Network alone: median | 95% within | Largest | With onset: median | 95% within | Largest |
|---|---|---|---|---|---|---|---|---|
| Single keys, soft | 39 | 0 | -7.1 | 19.3 | 22.1 | -1.0 | 3.8 | 3.9 |
| Single keys, middle | 41 | 0 | -9.0 | 19.3 | 22.1 | -1.7 | 5.4 | 5.7 |
| Single keys, loud | 38 | 0 | -10.7 | 20.0 | 22.1 | -2.2 | 7.3 | 7.7 |
| Computed tones | 39 | 0 | -9.0 | 19.3 | 22.1 | 0.1 | 0.2 | 0.2 |
| Melody | 110 | 0 | -7.6 | 22.7 | 25.3 | 0.1 | 13.9 | 45.5 |
| Melody, some ring on | 110 | 1 | -6.7 | 21.4 | 23.8 | 0.5 | 13.7 | 45.1 |
| Melody in a room | 111 | 0 | -6.6 | 21.4 | 25.3 | 0.6 | 13.6 | 20.6 |
| Same key, 125 to 225 ms | 156 | 0 | -6.6 | 23.0 | 27.0 | -0.3 | 4.6 | 12.9 |
| 2 to 4 keys within 30 ms | 112 | 0 | -1.0 | 24.0 | 24.0 | 0.3 | 4.3 | 7.0 |

### What this says

* **The goal is met on these sounds.** Of the strikes which were found, 95% are within 29.9 ms in every row. The largest values are those of keys struck up to 30 ms apart, where the first may be soft and a later one loud, and of played music. For single keys, it is below 11 ms, for claps alone below 1 ms. If a missed strike counts as an error, too, the goal is met for single keys and claps alone down to 20 dB less, and for the melodies only when they are loud or nearly so: with 30 dB less, more than a tenth of their strikes is missed.
* **What it misses:** in the melodies, all keys missed in the loud version were the softest of the three recorded volumes, right after the loudest one. In MAESTRO, 8 to 21% are missed. That is concert music with pedal, trills and dense chords, not a child's song.
* **What it invents:** for keys, it also hears ticks and voices. That is meant to be so: the network has to hear a key, too. For claps, only one of the ticks counted, the very first one, after complete silence, and four times a loud voice (the classifier refuses these).
* **Soft claps are lost before soft keys.** At 30 dB less, with noise, about four in ten claps are missed, those whose peak is about 1/300 of the full scale or less. "Hello, hands!" asks for louder ones if they hardly stand out from the noise.
* **A clap during singing** may be placed up to 20 ms wrong, and soft claps under a louder voice get lost.
* **With the network**, 95% of the strikes are within 14 ms instead of 24 ms, and for single keys and repeated ones within 8 ms.
* **It is light:** it computes 35 ms for each second of sound, about a fourteenth of what the network took on the same busy computer with one thread (486 ms). A phone was not measured.

### What this cannot show

* **A real room with a real microphone.** The room here is a few hundred random echoes, the noise is even, and no phone filters the sound. A phone's own processing, a creaking chair, or a sibling talking are not in it.
* **Real claps.** Ours are computed bursts of noise with a sudden start. Real ones differ from hand to hand, and some start less suddenly.
* **Speech.** Our voice is a sung vowel. Consonants such as "t" and "k" in counted numbers *are* sudden and bright, so they will count as onsets for claps. To tell them apart is the task of the classifier; [CLAPS.md](CLAPS.md) tells how well it does, on recorded claps and speech.
* **Unseen sounds, only in part.** The thresholds were chosen by looking at most of these very sounds, with other random numbers. Only the pieces of 2004 and 2011 were left out until all was fixed; they came out like the others.
* **The delay of the device**, which is constant and has to be measured there.

So the numbers have to be checked with the recordings of the real piano (step 0 of [TODO.md](../TODO.md)).
