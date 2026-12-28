# What tells a clap from the rest?

After each onset of the range "claps", `src/hearing/clapfeatures.ts` measures some numbers, and `src/hearing/clapclassifier.ts` decides from them: *clap / piano / something else*. This page tells how well that works and on which sounds we measured it, then what the numbers mean and how well each separates.
How the onsets are found is in [ONSETS.md](ONSETS.md). Works are cited in full in [REFERENCES.md](REFERENCES.md).

## In short

* **Claps are found, as long as the voice is clearly softer.** On people who were held out, 5 of 480 claps were missed while nobody talked, and 8 of 480 while somebody counted with a peak 14 dB below that of the claps. The goal, below 1 in 50, is met there. At 8 dB below, it is not: 31 of 480.
* **Counting without clapping makes too many claps**: 2.6 a minute, where the goal is below 1. The goal is met only if the page knows how loud the child claps ("Hello, hands!"), and the voice stays 12 dB or more below that: 0.6 a minute.
* **No single number is enough.** Together they separate claps well from the piano, less well from talking, and hardly from a finger snap, typing, a slammed door or a tap on the table.
* **"Claps are bright" is only half true.** The part above 2 kHz hardly tells a clap from an "s". What tells it is that much lies *between* 1 and 4 kHz, and that no single frequency stands out. And it depends on the hands: in two of the ten ways of clapping, most of the sound lies below 1 kHz.
* **Counting aloud was the problem from the start.** With the seven numbers of the first 50 ms alone, a simple rule which keeps 95% of the recorded claps takes 8 to 14 sounds in each minute of reading for claps, and more when numbers are called out one after the other. With the strength of the onset, it is 3 to 5. So the classifier also looks at what comes before and after.
* **Nothing here was recorded with our phone, in our room, or by our children.** We could not listen to the recordings either: we trust their labels.

## The classifier

Two logistic regressions (Cox, 1958): one for *clap or not*, and if not, one for *piano or something else*. Each adds up some numbers and their squares, each times a weight. `tools/claps/train.mjs` finds the weights and writes them to `src/hearing/clapweights.ts`; run again, it gives the same file.

* **For the clap, seven numbers:** `early`, `brightness`, `peak`, `before`, `after`, `brightBefore`, and the `strength` of the onset. Without `jump`, `fade`, `middle` and `pitch`, it was as good or a little better. `pitch` is also the one which a voice disturbs most.
* **The squares** are for "neither little nor much". They cut the false claps while counting to less than half (7.5 to 2.9 a minute, with all numbers). Products of two different numbers helped hardly more. Boosted trees, which one cannot read any more, came to 1.8, but missed more claps of the clips.
* **Then `clapfinder.ts`:** a certainty from 0.5 on is a clap. After one, nothing is accepted for 90 ms.
* **The level of the child** is optional. If "Hello, hands!" gave one (`setClapLevel`: the median of `level` of four claps), then each dB which a sound is more than 12 dB softer makes a clap less likely. Without it, the loudness does not count.
* **What the game expects** is optional, too, and apart: `withExpectation` in `clapexpectation.ts` asks for a little less near an expected clap, and a little more elsewhere. A clear clap at a wrong moment still counts. No game uses it, as it hides too many claps in the rests: [REPETITION.md](REPETITION.md#does-it-help-to-know-when-a-clap-is-expected).
* **A clap is told about 0.12 to 0.15 s after it**, if the worker keeps up. More than 110 ms of sound we cannot wait for: the next clap may come after 125 ms.
* **The page listens either for the piano or for claps**, and says for which. For claps, the network neither runs nor is loaded.

### How we tried it

`tools/claps/scenes.mjs` puts the recordings below together: phrases of eight claps of one person, in three rhythms down to sixteenths at 120, in a computed room, with noise, alone and while somebody counts aloud, a number near each beat. "14 dB softer" means that the loudest sample of the voice is 14 dB below that of the claps. **We do not know how much softer the voice of a child is**; that decides which row counts.

For choosing, all people were in five parts, and each part was judged by weights trained on the other four; who clapped and who counted in a scene were both new. For FLEURS that holds only for the sentences, as its data does not name the speakers.

### The final check

Once, on 2026-12-28, on the held-out part, with nothing changed afterwards. In brackets: on the part for study, always on people who were left out of the training.

| Eight claps in a phrase | People | Claps | Missed | False claps a minute | Phrases with no error |
|---|---|---|---|---|---|
| Nobody talks | 6 (11) | 480 (872) | **5, 1.0%** (0.1%) | 0 (0) | 56 of 60 (108 of 109) |
| Counting, 20 dB softer | 6 (11) | 480 (872) | **3, 0.6%** (0.2%) | 0 (0) | 58 of 60 (107 of 109) |
| Counting, 14 dB softer | 6 (11) | 480 (872) | **8, 1.7%** (1.1%) | 0.7 (0) | 49 of 60 (99 of 109) |
| Counting, 8 dB softer | 6 (11) | 480 (872) | **31, 6.5%** (3.7%) | 0.2 (0.4) | 36 of 60 (82 of 109) |
| Counting, 2 dB softer | 6 (11) | 480 (872) | **93, 19.4%** (16.6%) | 0.4 (1.0) | 15 of 60 (29 of 109) |
| Clips of FSD50K, their loud onsets | 19 (35) | 81 (121) | **2, 2.5%** (4.1%) | – | – |

Each row has only 4.5 minutes, so 0.7 a minute are 3 cases, 0.4 are 2, and 0.2 is one. The numbers were spoken *with* the claps, where the pause hides some of their consonants; so counting without clapping is harder:

| Nobody claps | People | Minutes | False claps a minute | Level known, voice as loud as the claps | 6 dB softer | 12 dB softer | 18 dB softer |
|---|---|---|---|---|---|---|---|
| **Counting aloud, 100 numbers a minute** | 30 (30) | 15.9 | **2.6**, 41 cases (2.1) | 2.0 | 1.5 | **0.6**, 9 cases | 0.1 |
| Numbers one by one, no room | 30 (30) | 6.8 | 7.1, 48 cases (6.7) | 3.1 | 1.5 | 0.6 | 0 |
| Reading German | 60 sentences (60) | 14.9 | 3.2, 47 cases (3.1) | 1.0 | 0.5 | 0.3 | 0 |
| Reading English | 60 sentences (60) | 10.2 | 3.2, 33 cases (5.3) | 1.7 | 1.1 | 0.4 | 0 |
| Reading Croatian | 60 sentences (60) | 11.0 | 4.0, 44 cases (4.1) | 1.0 | 0.8 | 0.5 | 0 |
| Reading in a room, the three | 180 sentences (180) | 36.1 | 1.9 to 2.9, 87 cases (2.5 to 4.4) | 0.3 to 1.0 | 0.2 to 0.7 | 0.1 to 0.2 | 0 |
| Children talking | 15 (7) | 0.9 | 5.5, 5 cases (5.5) | 5.5 | 4.4 | 3.3 | 1.1 |

The level missed no clap more in these phrases, but there, all claps of a person were within 4 dB up and down. With claps as uneven as people really clap, see ["Hello, hands!"](#hello-hands).

**The two goals** (section 9 of [DESIGN.md](../DESIGN.md)):

| Goal | Met on the held-out sounds? |
|---|---|
| A clap not heard: below 1 in 50 | **Yes** while nobody talks, and while somebody counts 14 dB softer or less loud. **No** at 8 dB softer and above: 1 in 15, and 1 in 5. In the clips from many homes, 2 of 81, too few to tell |
| Something else taken for a clap, while counting aloud: below 1 a minute | **Yes** while the child claps and counts: 6 cases in 18 minutes over the four rows. **No** while it only counts, as in the rests: 2.6 a minute; only with the level known, and the voice 12 dB softer or more, 0.6. Reading is alike |

**If the game tells what it expects**, and is right: 1 instead of 5 claps of 480 missed while nobody talks, 3 instead of 8 at 14 dB, 20 instead of 31 at 8 dB; and 0.9 instead of 2.6 false claps a minute of counting while no clap is expected (14 cases in 15.9 minutes). Mind what this is not: a child who claps too much is a little less often noticed.

### Other sounds

How many onsets were taken for a clap, held-out part, level not known:

| Sound | Claps of all onsets |
|---|---|
| Tapping on things, knocking | 73 of 118, 41 of 68 |
| Finger snap, typing | 65 of 75, 230 of 314 |
| Slammed door, thump, drawer, dishes | 33 of 67, 21 of 33, 39 of 83, 24 of 55 |
| Steps, jingling keys, paper | 68 of 157, 48 of 260, 68 of 247 |
| Cough | 6 of 68 |
| Piano | 4 of 89 |

* **Tapping on the table counts, but not each time**: about 6 of 10 onsets here, among them soft ones, and not all on tables. Clapping is safer.
* **The classifier cannot refuse most other short noises.** Typing or a door next to the child will count as claps.
* **"Piano" is only a hint**: 66 of 89 onsets of the piano get it, but also about a sixth of those in speech.

### What it means for a phrase of eight claps

At 100 beats a minute, eight quarters take 4.8 s.

| If ... | ... then of the phrases of eight claps |
|---|---|
| 1 in 50 claps is missed (the goal) | 15 in 100 have a clap missing, if the misses come by chance |
| 1 in 100 (nobody talks, held out) | 4 of 60 had an error |
| 1 in 60 (counting 14 dB softer) | 11 of 60 had an error |
| 1 in 15 (counting 8 dB softer) | 24 of 60 had an error |
| 1 false clap a minute (the goal) | 8 in 100 get one too many |
| 2.6 a minute (only counting, level not known) | 19 in 100 would |

**So even the goals leave errors in about one phrase of five.** A game must not punish a single missing or extra clap: it should ask again kindly, or pass a phrase with 7 of 8. We ask again; why, and how well it works: [REPETITION.md](REPETITION.md#forgiving-one-clap).

### What only our own recordings with the children can show

* **How much softer the voice is than the claps**, which decides between "met" and "not met" above.
* **Children's claps.** Small hands sound different, and only one clip here has a child who claps. Children counting aloud in German or Croatian are not here at all.
* **Our room and the microphone of the Galaxy A15**, above all if the phone suppresses noise by itself.
* **Tapping on our table.**
* **Whether 12 dB is right** for how unevenly a child claps. For adults it is, see below.

The held-out part is used up. Whoever changes the classifier needs new sounds for an honest check, best our own.

## Hello, hands!

`src/hearing/hellohands.ts` takes the level of the child from four claps, as their median (Hampel, 1974, tells why not the mean). Measured on 2026-12-28 with `tools/claps/hands.mjs`, **only on the part for study**, each person judged by weights which have not seen them.

**The level from four claps is as good as the true one**, and hides hardly any clap:

| Nobody claps: false claps a minute | Level not known | Voice 6 dB softer: true level, from four claps | 12 dB softer | 18 dB softer |
|---|---|---|---|---|
| Counting aloud | 2.1 | 1.3, 1.3 | 0.5, 0.5 | 0, 0 |
| Numbers one by one | 6.7 | 1.8, 1.9 | 0.8, 0.7 | 0, 0.1 |
| Reading German | 3.1 | 0.8, 0.9 | 0.5, 0.5 | 0, 0 |
| Reading English | 5.3 | 2.0, 2.0 | 0.7, 0.8 | 0, 0 |
| Reading Croatian | 4.1 | 0.9, 0.9 | 0.4, 0.4 | 0, 0 |

| A phrase of eight, right after the four claps | Claps | Missed: level not known | True level | From four claps |
|---|---|---|---|---|
| Nobody talks | 832 | 5 | 6 | 6 |
| Counting, 14 dB softer | 840 | 24 | 26 | 25 |
| Counting, 8 dB softer | 688 | 50 | 50 | 50 |

**How evenly do people clap?** The 15 claps in each row of the handclaps (11 people, 109 rows) were recorded one after the other, so their loudness is real. In a row, the standard deviation is 3.0 dB (median; 1.3 to 8.4), about as Repp (1987) found. The median of four claps is off by 1.3 dB, and by less than 4.9 in 95%. Of the next eight claps, 33 of 3544 (0.9%) are more than 12 dB softer than that; if the person then holds the hands in another way, 3.7%. Only some of these are lost, as each dB counts only a little. **These are adults who were told to clap alike**; children may differ more.

### When it asks again

| Scene | Level at the first try | Otherwise |
|---|---|---|
| Nobody talks | 104 of 109 | too uneven 4, something else 1 |
| Somebody counts, 14 dB softer | 105 of 109 | something else 2, uneven 1, too few 1 |
| Counts, 8 dB softer | 86 of 109 | mostly something else |
| Counts, 2 dB softer | 44 of 109 | mostly something else |
| Noise 20 dB below the usual clap | 87 of 109 | too few or none 14, too soft 7, uneven 1 |
| Noise 8 dB below it | 0 of 109 | no clap 86, too soft 23 |
| Usual peak about 4 dB below the limit of the microphone | 77 of 109 | too loud 31, uneven 1 |
| About 8 dB above the limit | 0 of 109 | too loud 108, no clap 1 |

* **Somebody who talks is hardly taken for the child**: 1 of 130 times, though talking alone makes false claps. A voice also makes other sounds, as loud as those, so we ask again if anything between the claps comes within 10 dB of them. An adult who claps cannot be told from the child.
* **Claps have to stand out by 18 dB from the noise**, or we ask for louder ones: 21 to 24 dB above it, 6 of 428 claps were missed, at 18 to 21 dB 40 of 572, at 15 to 18 dB 43 of 257.
* **Three claps are enough** if it is quiet afterwards, as the detector may miss one.
* **After three tries, claps which are too loud or too soft are taken anyway**, and the page says so. Too loud ones are only louder than measured, so nothing gets hidden. Otherwise, the game goes on without a level. A try takes about 10 s at most.
* The limits of 10 and 15 dB (for "uneven") are our choice; we did not search for the best ones.

### When the claps get softer

Four sounds within 20 s which would be claps but are too soft lower the level to theirs, if they are at least a quarter of all which was about as loud meanwhile. On 209 phrases, each coming four times, alone or with somebody counting:

| All claps softer by | Missed if the level stayed | Missed in the first phrase | In the second | In the fourth |
|---|---|---|---|---|
| 0 dB | 1.9% | 1.9% | 1.9% | 1.9% |
| 9 dB | 6.2% | 6.2% | 5.2% | 3.8% |
| 12 dB | 13.5% | 13.1% | 9.0% | 3.9% |
| 15 dB | 30.0% | 26.3% | 9.6% | 4.2% |
| 18 dB | 54.2% | 41.0% | 8.4% | 2.8% |
| 24 dB | 93.0% | 51.2% | 2.5% | 2.0% |

* **So the first phrase is lost**, and the game must not count it as a mistake. Here the noise did not grow with the softer claps; really soft ones are lost in it, whatever the level.
* **In none of these phrases did the level fall without need**, also not with a voice only 2 dB softer.
* **While somebody only talks, it falls now and then**: with a voice 18 dB softer, 4 times in 16 minutes of counting and 6 times in 10 minutes of reading English, but never in 13 minutes of German. Then the voice counts as if no level were known, until the next "Hello, hands!".

### How to do it again

After getting the sounds as below:

```
node tools/claps/scenes.mjs              # 10 to 20 minutes on our busy computer
node tools/claps/train.mjs               # writes src/hearing/clapweights.ts, and prints how well it works
node tools/claps/scenes.mjs --held       # the final check, already done
node tools/claps/check.mjs --held
node tools/claps/scenes.mjs --hands      # about 20 minutes
node tools/claps/hands.mjs               # "Hello, hands!"
```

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
| `before` | The level from 150 to 10 ms before the onset, against the first 10 ms of the attack, in dB; -40 to 20 | little |
| `brightBefore` | The same above 2 kHz | little |
| `after` | The level from 60 to 110 ms after the onset, against the same; a word goes on, a clap does not | little |
| `level` | How loud the first 10 ms of the attack are, in dB. Only for the level of the child | – |
| `highest` | The highest sample, as the microphone gave it; at 1, it was at its limit. Only for "Hello, hands!" | – |

`before`, `brightBefore`, `after`, `level` and `highest` came later, so the tables from "What we measured" on do not have them.


* **`strength` of the onset** is not among them, but comes with the onset, and the classifier uses it. It separates talking better than any of them. But it depends on how far the sound stands out from the noise of the room, and our claps were recorded alone and in quiet places. So the classifier was trained with noise of -80, -66 and -54 dB.
* **What was there before is taken out**: the energy and the spectrum of the 40 ms before are subtracted (Boll, 1979).
* **The attack is not always the onset.** In many recordings a faint sound comes some ms before the clap, and whether it is the onset depends only on the noise around it. So `early` and `fade` count from where the level first comes within 10 dB of its peak. Counted from the onset instead, `early` separated nothing (0.4 to 0.6 for talking, now above 0.8), and changed with the loudness.
* **All is computed at 16 kHz**, whatever the microphone gives. That is also fair to the comparison: the recorded speech has no more than that.
* `jump` ends at 20 dB, so that it does not depend on the noise of the room as long as the clap is 20 dB above it.
* They come 110 ms after the onset, and some ms for the blocks. An onset less than 160 ms after the start, or after lost sound, has none.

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

`listen.mjs` writes one line of JSON for each onset, with all features, to `tools/claps/downloads/onsets-study.jsonl`. `scenes.mjs` does the same for the scenes with which the classifier was trained.

### Held out for the final check

**These sounds were used once, for the final check above**, when all was chosen. No person and no piano is in both parts, except perhaps for FLEURS, whose data does not name the speakers; there, the sentences differ.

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

On 2026-12-28, on the part for study only, before the classifier. Since then, two onsets for claps may be 30 instead of 50 ms apart, so a new run finds a few more. Each recording has its loudest sample at 0.3 and even noise at -80 dB. We counted the onsets within 12 dB of the loudest one of a recording, six at most; for voices and the piano within 25 dB, and all of them.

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

The six onsets in 30 s of even noise are where it starts; while it goes on, there were none. The tick makes an onset for claps only when it is loud: each time at a peak of 0.3, hardly ever at 0.05 or less. This table has the first tick, of 600 Hz. The one of the game now has 960 Hz, and is taken out before we measure, so that no clap is hidden by it: [BEAT.md](BEAT.md#claps).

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

## What we took from this for the classifier

* **The errors which matter are not equal.** Tapping on the table is accepted anyway (section 9), and in a clapping game nobody plays the piano. Talking matters most.
* **The level of the child helps more than any further number**, if its voice is softer than its claps. In the tables above, each voice was made as loud as the claps.
* **The numbers will shift with the microphone.** The project from which we took the idea (MartynU, 2026) tells that training on public recordings gave many false alarms on its own microphone. So we used the sounds here to choose the method, and it has to be checked, and perhaps trained again, with the recordings of step 0.
