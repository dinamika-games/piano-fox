# What tells a clap from the rest?

After each onset of the range "claps", `src/hearing/clapfeatures.ts` measures seven numbers in the next 50 ms. This page is for whoever builds the classifier *clap / piano / something else*: what the numbers mean, how well each separates, on which sounds, and which sounds are left for the final check.
How the onsets are found is in [ONSETS.md](ONSETS.md). Works are cited in full in [REFERENCES.md](REFERENCES.md).

## In short

* **No single number is enough.** Together they separate claps well from the piano, less well from talking, and hardly from a finger snap, typing, a slammed door or a tap on the table.
* **"Claps are bright" is only half true.** The part above 2 kHz hardly tells a clap from an "s". What tells it is that much lies *between* 1 and 4 kHz, and that no single frequency stands out. And it depends on the hands: in two of the ten ways of clapping, most of the sound lies below 1 kHz.
* **Counting aloud is still the problem.** A simple rule which keeps 95% of the recorded claps takes 8 to 14 sounds in each minute of reading for claps, and more when numbers are called out one after the other. With the strength of the onset, it is 3 to 5. The goal is below 1 (section 9 of [DESIGN.md](../DESIGN.md)).
* **Nothing here was recorded with our phone, in our room, or by our children.** We could not listen to the recordings either: we trust their labels.

## The numbers

| Name | What it is | A clap has |
|---|---|---|
| `jump` | By how many dB the level from 2 kHz on rises from just before the onset to the 4 ms after it; 0 to 20 | much |
| `early` | Which part of the sound comes in the first 3 ms of the attack; 0 to 1 | much |
| `fade` | The level after the first 10 ms of the attack, against that in them, in dB; -30 to 20 | little |
| `middle` | Which part of the energy from 200 Hz to 7 kHz lies between 1 and 4 kHz; 0 to 1 | much |
| `brightness` | The centre of the spectrum, in octaves above 1 kHz | neither little nor much |
| `peak` | How far the strongest frequency between 300 Hz and 3 kHz stands out from their mean, in dB | little |
| `pitch` | The highest peak of the autocorrelation (Rabiner, 1977) from 18 to 50 ms after the onset; 0 to 1 | little |

* **`strength` of the onset** is not among them, but comes with the onset. It separates talking better than any of them. But it depends on how far the sound stands out from the noise of the room, and our claps were recorded alone and in quiet places. Do not trust it before we have our own recordings.
* **What was there before is taken out**: the energy and the spectrum of the 40 ms before are subtracted (Boll, 1979).
* **The attack is not always the onset.** In many recordings a faint sound comes some ms before the clap, and whether it is the onset depends only on the noise around it. So `early` and `fade` count from where the level first comes within 10 dB of its peak. Counted from the onset instead, `early` separated nothing (0.4 to 0.6 for talking, now above 0.8), and changed with the loudness.
* **All is computed at 16 kHz**, whatever the microphone gives. That is also fair to the comparison: the recorded speech has no more than that.
* `jump` ends at 20 dB, so that it does not depend on the noise of the room as long as the clap is 20 dB above it.
* They come together with the onset, or some ms later: within 0.1 s of the clap, unless the network keeps the worker busy. An onset less than 50 ms after the start, or after lost sound, has none.

**Tried and left out:** the part above 2 kHz (0.59 to 0.73 for talking); the part above 4 kHz; the time to the peak; the time until 90% has passed, and the centre in time (as `fade`, not better together with the rest); how flat the spectrum is (Gray and Markel, 1974; alone as good as `peak`, together a little worse); crossings of zero.

## The sounds

Computed claps cannot tell what claps are like, so all but the tick and the even noise are recordings.

| Set | What we took | License |
|---|---|---|
| [Anechoic Handclaps](https://doi.org/10.5281/zenodo.22892926) (Lee et al., 2026) | 17 people clapping in 10 ways, three claps of each, in a room without echo. We also gave them the computed echo of a room | CC BY 4.0 |
| [FSD50K](https://doi.org/10.5281/zenodo.4060432) (Fonseca et al., 2022) | 566 clips which many people uploaded to Freesound, listed in `tools/claps/sounds.tsv`: claps at home, in halls and outside, and the other sounds | Each clip its own: we took only CC0 and CC BY, by its metadata |
| [AudioMNIST](https://github.com/soerenab/AudioMNIST) (Becker et al., 2024) | The numbers 0 to 9 in English, each once from 60 people, many with a German accent | MIT |
| [FLEURS](https://huggingface.co/datasets/google/fleurs) (Conneau et al., 2023) | Read sentences in German, Croatian and English, 60 for study and 60 held out in each | CC BY 4.0 |
| VSCO 2 and VCSL (Versilian Studios) | Tones of four pianos, as in [DECISION.md](DECISION.md) | CC0 |

**Nothing of it is in our repository.** Voices do not belong there, and few clips are CC0. There are also ready sets of claps on Hugging Face; those which we found had no license.
From FSD50K, we chose the claps by their labels, titles and descriptions, leaving out drum machines, applause, crowds, and what was cut or changed by effects. For the other kinds, chance decided, with one clip from each person.

### How to get them again

```
python3 tools/claps/fetch.py             # about 400 MB, into tools/claps/downloads/
node tools/decision/fetch.mjs            # the piano, about 250 MB
node tools/claps/listen.mjs              # finds the onsets and their features: some minutes
node tools/claps/measure.mjs             # prints the tables below
```

`listen.mjs` writes one line of JSON for each onset, with all features, to `tools/claps/downloads/onsets-study.jsonl`. That is what a classifier can be trained on.

### Held out for the final check

**`node tools/claps/listen.mjs --held` gives the sounds which nobody has used or measured yet.** Use them once, when the classifier is finished, and change nothing afterwards. No person and no piano is in both parts, except perhaps for FLEURS, whose data does not name the speakers; there, the sentences differ.

| Sounds | For study | Held out |
|---|---|---|
| Handclaps without a room | people 01 to 11: 324 claps | people 12 to 17: 178 claps |
| `clap` in FSD50K | 55 clips from 35 people | 28 clips from 19 people, one of children |
| The other kinds in FSD50K | 24 clips each (snap 5, child 7) | 16 clips each (child 15) |
| Numbers | speakers 1 to 30 | speakers 31 to 60 |
| Speech, for each language | 60 sentences of `dev` | 60 sentences of `test` |
| Piano | Knight, Steinway | Yamaha, Kawai |

`sounds.tsv` says for each clip to which part it belongs. We saw the titles of the held-out claps when choosing them, nothing else.

## What we measured

On 2026-12-28, on the part for study only. Each recording has its loudest sample at 0.3 and even noise at -80 dB. We counted the onsets within 12 dB of the loudest one of a recording, six at most; for voices and the piano within 25 dB, and all of them.

**Separation** is how often a clap has a higher value than the other sound, if one takes one of each by chance (the area under the ROC curve; Hanley and McNeil, 1982). 0.5 says nothing; 0 and 1 separate completely. The claps are the 122 of the 35 people in FSD50K. Each person counts the same, so with 35, or in some rows fewer, **a difference below about 0.1 means little**.

| Sound | People or things | Onsets | jump | early | fade | middle | brightness | peak | pitch | *strength* |
|---|---|---|---|---|---|---|---|---|---|---|
| Numbers in English | 30 | 614 | 0.85 | 0.81 | 0.13 | 0.83 | 0.65 | 0.13 | 0.30 | *0.98* |
| Speech, English | 60 sentences | 1368 | 0.90 | 0.81 | 0.16 | 0.88 | 0.59 | 0.08 | 0.33 | *1.00* |
| Speech, German | 60 sentences | 1326 | 0.86 | 0.83 | 0.16 | 0.88 | 0.73 | 0.06 | 0.30 | *1.00* |
| Speech, Croatian | 60 sentences | 1455 | 0.90 | 0.86 | 0.13 | 0.94 | 0.64 | 0.04 | 0.25 | *1.00* |
| Children talking | 7 | 34 | 0.70 | 0.92 | 0.10 | 0.79 | 0.80 | 0.09 | 0.15 | *0.98* |
| Cough | 24 | 109 | 0.70 | 0.91 | 0.12 | 0.73 | 0.74 | 0.11 | 0.20 | *0.87* |
| Piano | 2 pianos, 45 keys | 122 | 0.49 | 0.94 | 0.06 | 0.94 | 0.98 | 0.02 | 0.00 | *0.90* |
| Knocking | 24 | 89 | 0.54 | 0.67 | 0.35 | 0.89 | 0.90 | 0.08 | 0.22 | *0.91* |
| Tapping on things | 24 | 87 | 0.54 | 0.45 | 0.53 | 0.70 | 0.64 | 0.19 | 0.20 | *0.74* |
| Slammed door | 24 | 44 | 0.67 | 0.77 | 0.29 | 0.60 | 0.54 | 0.31 | 0.40 | *0.75* |
| Thump, something falls | 24 | 50 | 0.57 | 0.79 | 0.22 | 0.78 | 0.82 | 0.10 | 0.20 | *0.78* |
| Dishes | 24 | 60 | 0.63 | 0.84 | 0.20 | 0.60 | 0.51 | 0.13 | 0.08 | *0.63* |
| Jingling keys | 24 | 111 | 0.80 | 0.70 | 0.30 | 0.75 | 0.12 | 0.21 | 0.31 | *0.94* |
| Drawer | 24 | 67 | 0.73 | 0.76 | 0.27 | 0.80 | 0.84 | 0.13 | 0.35 | *0.89* |
| Steps | 24 | 108 | 0.79 | 0.71 | 0.29 | 0.81 | 0.76 | 0.18 | 0.43 | *0.98* |
| Crumpled paper | 24 | 136 | 0.85 | 0.62 | 0.35 | 0.61 | 0.28 | 0.32 | 0.59 | *0.96* |
| Typing | 24 | 106 | 0.58 | 0.54 | 0.53 | 0.56 | 0.36 | 0.28 | 0.37 | *0.75* |
| Finger snap | 5 | 10 | 0.48 | 0.25 | 0.54 | 0.32 | 0.12 | 0.17 | 0.42 | *0.53* |
| The game's tick (computed) | – | 20 | 0.48 | 0.93 | 0.13 | 0.08 | 0.81 | 0.00 | 0.00 | *0.92* |

The six onsets in 30 s of even noise are where it starts; while it goes on, there were none. The tick makes an onset for claps only when it is loud: each time at a peak of 0.3, hardly ever at 0.05 or less.

**The values**, as median (5% to 95%):

| Sound | jump | early | fade | middle | brightness | peak | pitch |
|---|---|---|---|---|---|---|---|
| Claps, FSD50K | 20 (20 to 20) | 0.44 (0.05 to 0.93) | -13 (-29 to 2) | 0.66 (0.20 to 0.89) | 0.7 (-0.2 to 1.7) | 6.7 (4.6 to 9.9) | 0.22 (0.13 to 0.40) |
| Claps, no room | 20 (20 to 20) | 0.94 (0.51 to 0.99) | -28 (-30 to -23) | 0.60 (0.10 to 0.92) | 0.5 (-0.5 to 1.4) | 6.4 (4.0 to 9.1) | 0.28 (0.18 to 0.45) |
| The same, computed room | 20 (20 to 20) | 0.67 (0.35 to 0.74) | -11 (-12 to -10) | 0.60 (0.10 to 0.92) | 0.5 (-0.5 to 1.4) | 7.1 (4.8 to 9.7) | 0.29 (0.19 to 0.47) |
| Numbers | 15 (5 to 20) | 0.08 (0.01 to 0.75) | 0 (-12 to 8) | 0.21 (0.00 to 0.75) | -0.1 (-1.7 to 2.2) | 10.2 (6.6 to 14.2) | 0.32 (0.00 to 1.00) |
| Speech, German | 13 (5 to 20) | 0.07 (0.01 to 0.79) | 0 (-22 to 10) | 0.07 (0.00 to 0.74) | -0.8 (-1.6 to 2.3) | 11.8 (7.9 to 14.7) | 0.67 (0.00 to 1.00) |
| Piano | 20 (20 to 20) | 0.04 (0.01 to 0.14) | 1 (-2 to 5) | 0.03 (0.00 to 0.45) | -1.1 (-1.8 to -0.2) | 12.7 (9.5 to 14.7) | 0.96 (0.75 to 1.00) |

**Claps differ with the hands** (Repp, 1987, found the same with other means). Of the ten ways in the handclaps, `middle` has its lowest median, 0.25 and 0.32, in "A1+" and "A1", and 0.73 in "normal". Children's hands are small; we have a single clip of them, and that one is held out.

### All together

A logistic regression (Cox, 1958) on the seven numbers, always tried on people which it had not seen. **It only shows how much is in the numbers**; its weights are not kept. The limit is set so that 95% of the claps in FSD50K pass; then all of the claps without a room pass, too. In brackets: together with `strength`.

| Sound | Separation | Taken for a clap |
|---|---|---|
| Speech: English, German, Croatian | 0.97, 0.97, 0.98 (0.99 each) | 9%, 11%, 6% (3%, 3%, 2%) |
| Numbers | 0.95 (0.99) | 22% (6%) |
| Children talking | 0.96 (0.99) | 13% (8%) |
| Cough | 0.94 (0.95) | 28% (18%) |
| Piano | 0.99 (0.99) | 7% (3%) |
| Jingling keys, paper | 0.93, 0.88 (0.98, 0.95) | 28%, 33% (7%, 22%) |
| Steps, drawer, dishes, thump | 0.89, 0.89, 0.93, 0.88 (0.97, 0.91, 0.93, 0.88) | 43%, 42%, 44%, 53% (17%, 28%, 36%, 39%) |
| Knocking, tapping | 0.83, 0.73 (0.90, 0.77) | 77%, 72% (36%, 69%) |
| Door, typing, snap | 0.79, 0.74, 0.64 (0.83, 0.81, 0.71) | 78%, 76%, 80% (66%, 56%, 80%) |
| The game's tick | 1.00 (1.00) | 0% (0%) |

While talking, counted in each minute:

| Sound | Onsets | Taken for a clap | With `strength` |
|---|---|---|---|
| Reading English | 150 | 13.5 | 4.6 |
| Reading German | 107 | 12.6 | 3.0 |
| Reading Croatian | 142 | 8.0 | 3.5 |
| Numbers, one right after the other | 197 | 43.9 | 10.9 |

Of the numbers, those with a "t" are the worst: 28 of 60 onsets in "two", 23 of 78 in "eight". Then come "four" (14 of 49), "three" (12 of 62), "five" (12 of 57) and "six" (17 of 87). "Zero" and "seven", with their "z" and "s", are the best (6 of 49, 6 of 72). For single consonants in German and Croatian, such as "ch", we have no numbers: the sentences do not say what was spoken when.

**Which number matters?** Without `jump`, about twice as much talking is taken for claps. Without `pitch`, twice as many piano tones and children. Without `fade`, more children are, too, though we have only seven of them. Otherwise little changes without a single one, since they come in pairs. For a rule with straight lines, `middle` and `early` add nothing to the others; a classifier which can ask for "neither little nor much" may use them better. Try it without them.

### Do they stay the same?

The same onsets under other conditions: median change, and in brackets how large 95% of the changes are at most.

| Change | Onsets found again | jump | early | fade | middle | brightness | peak | pitch |
|---|---|---|---|---|---|---|---|---|
| Claps at 48 instead of 16 kHz | 105 of 107 | 0 (0) | 0.00 (0.19) | 0.0 (2.0) | 0.00 (0.04) | 0.00 (0.06) | 0.0 (2.1) | -0.01 (0.12) |
| Claps, 20 dB softer in the same noise | 107 of 107 | 0 (0) | 0.00 (0.18) | 0.0 (0.5) | 0.00 (0.04) | 0.00 (0.11) | 0.2 (0.8) | 0.00 (0.24) |
| A key rings on, 15 dB softer than the clap | 320 of 324 | 0 (0) | 0.02 (0.16) | -0.5 (2.3) | 0.00 (0.07) | 0.00 (0.17) | 0.3 (2.0) | 0.07 (0.37) |
| A voice sings, 15 dB softer than the clap | 305 of 324 | -0.9 (6.5) | 0.00 (0.22) | 0.0 (3.1) | -0.01 (0.17) | -0.04 (0.41) | 1.1 (3.6) | **0.57 (0.79)** |

* The rate and the loudness do not matter. The larger changes at another rate come from claps whose onset is found some ms elsewhere.
* **While somebody sings, `pitch` is not reliable**: the voice swings, so subtracting what was before leaves some of it. Do not refuse a clap for its pitch alone, as the child is meant to count aloud. Louder keys and voices were not measured; they will disturb more.

### Is it light enough?

One onset takes about 16 ms on our busy computer (load 27 on 12 threads), nearly all for the change to 16 kHz. With two onsets a second, that is a fifteenth of what the network takes there. A phone was not measured.

## For the classifier

* **The errors which matter are not equal.** Tapping on the table is accepted anyway (section 9), and in a clapping game nobody plays the piano. Talking matters most.
* **The level is not used yet.** Here each voice was made as loud as the claps. A real clap is mostly louder than the voice of the child, and "Hello, hands!" will know by how much; that may help more than any further number.
* **The numbers will shift with the microphone.** The project from which we took the idea (MartynU, 2026) tells that training on public recordings gave many false alarms on its own microphone. So use the sounds here to choose the method, and check it with the recordings of step 0.
