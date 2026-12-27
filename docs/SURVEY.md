# Survey: what others did

This is the background for [DESIGN.md](../DESIGN.md): which games teach the piano and note reading, what the studies say, and how a computer can hear a piano.
Researched on 2026-12-27. The works on which the design rests are listed in full in [REFERENCES.md](REFERENCES.md).

**How far to trust each source.**
Not every paper could be opened, so each one is marked:

* **[read]**: we read the relevant parts of the paper or page ("in parts": only the abstract and some of the results).
* **[abstract]**: we read only the abstract or the catalogue record.
* **[extract]**: we know it only from a search engine's summary. Check it before relying on it.

## 1. In short

1. **Many games do parts of what we want; we found none that does all of it.** The usual gap is the one we care about: the song plays on after a mistake, or the notes fall from the sky and nobody learns the staff.
2. **Falling notes teach a song, not reading.** Teachers say so, and a review of 56 prototypes agrees. We found no controlled study that measured it.
3. **Stopping at a mistake, isolating it, slowing down and repeating** is what set the best pianists apart in the best-known study of piano practice. Our rule of repeating the phrase follows it.
4. **Hearing the right note is easy; being sure about a wrong one is hard.** In the best evaluation we read, correct notes were found with an F-measure of 99%, missing notes 94.5%, and extra notes only 77%; a later version reached 85%. This shapes the whole recognition design.
5. **The evidence for games in general is thin:** small groups, short studies, mostly positive. Our own children are the real test.

## 2. Games and apps

### Commercial

| Game | Hears by | What it does | What we take, what we avoid |
|---|---|---|---|
| **Mario Teaches Typing** (Interplay, about 1992) | Computer keyboard | Three lessons: letters outdoors, words under water, sentences in a castle. A pair of hands at the bottom highlights the finger to use. [[read]](https://en.wikipedia.org/wiki/Mario_Teaches_Typing) | **Take:** the skill *is* the controller; each world has its own look and unit of skill; the hands as a teaching aid |
| **Miracle Piano Teaching System** (Software Toolworks, 1990, also for the NES) | Its own MIDI keyboard | Lessons and games with a real keyboard; discontinued by 1997. [[extract]](https://en.wikipedia.org/wiki/Miracle_Piano_Teaching_System) | **Avoid:** special hardware. Use the piano at home |
| **Note Rush** | Microphone, MIDI | One note at a time on the staff; play it on your own instrument. Themes, stars, best times; landmark notes first, then intervals. [[extract]](https://apps.apple.com/app/id1083801827) | **Take:** the closest to our reading mode; proof that a microphone and an acoustic piano work for single notes. **Missing:** songs and rhythm. A reviewer reports correct notes being accepted late |
| **Piano Maestro** (JoyTunes, now Simply) | Microphone | Songs on a moving staff, graded for notes and rhythm; meant for teachers. [[extract]](https://apps.apple.com/us/app/piano-maestro/id604699751) | **Avoid:** a teacher's review says it makes the student keep going through the mistakes |
| **Simply Piano** | Microphone, MIDI | A guided course with songs. Reviews mention trouble hearing high notes and acoustic pianos. [[extract]](https://www.pianodreamers.com/simply-piano-review/) | **Take:** very small steps. **Avoid:** cues which let the child ignore the staff, as [one critic (who sells a reading app)](https://blog.staffreader.app/simply-piano-doesnt-teach-reading/) puts it |
| **Synthesia** | MIDI | Falling notes, staff optional. *Melody practice* waits for the right key; *rhythm practice* slows down; *recital* judges everything at full speed. [[extract]](https://hub.yamaha.com/?p=44644) | **Take:** this split of waiting, slow and full speed. **Avoid:** falling notes |
| **Rocksmith** (guitar) | Cable | *Riff Repeater* loops a section, slower, and raises speed or difficulty when it is played cleanly. [[extract]](https://www.wikipedia.com/wiki/Rocksmith) | **Take:** exactly this, but automatic: a child will not open a practice menu |

### Open source

All of these are aimed at MIDI keyboards, as far as their descriptions say [extract].

| Project | What it is | License |
|---|---|---|
| [Sightread](https://github.com/huytd/sightread) | Web app: play songs with falling notes | GPL-3.0 |
| [PianoBooster](https://github.com/pianobooster/PianoBooster) | Desktop: plays any MIDI file and follows you | GPL |
| [sightreading](https://github.com/ftrain/sightreading) | Web trainer with generated exercises, from whole notes to complex rhythms | LGPL-3.0 |
| [PianoMan](https://github.com/zjs81/pianoman) | Browser game with reading, rhythm, ear training and songs. The closest in scope to ours | Not checked |
| [Lightspeed](https://github.com/buzzcola/lightspeed-music), [Notewhacker](https://github.com/priyadarshan/notewhacker), [Blattspiel](https://codeberg.org/ksolovev/blattspiel) | Note-reading games and trainers | Not checked |

We copy no code from them: our games are MIT, and the GPL would not fit.

### The gap

| | Acoustic piano | Staff is the main cue | Rhythm | Ear | Songs | Repeats the phrase after a mistake |
|---|---|---|---|---|---|---|
| Note Rush | ✓ | ✓ | – | – | – | waits (single notes) |
| Piano Maestro | ✓ | ✓ | ✓ | ? | ✓ | – |
| Synthesia | – | optional | ✓ | – | ✓ | waits; loops set by hand |
| PianoMan | – | ✓ | ✓ | ✓ | ✓ | ? |
| **Piano Fox** | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |

"?" means that we did not find out.

## 3. Studies on learning

### Reading

* **Prototypes of augmented pianos.** Deja et al. (2022) reviewed 56 papers and interviewed 10 piano teachers. [[read, in parts]](https://arxiv.org/abs/2208.09929) Prototypes with only a piano roll "may teach users to play a piece or a song but not necessarily to play the piano – with sight-reading as a skill". They recommend tying such pictures to the staff, and note the lack of long studies.
  → *No falling notes. A picture of the keyboard appears only as help, and always next to the staff.*
* **Middle C or intervals first?** DiCienzo (2019, master's thesis, Ottawa). [[read, in parts]](https://doi.org/10.20381/ruor-24183) Twenty children aged 7–11; the statistics compare only 13 of them, and **no difference was significant**. The medians of the middle C group were higher in most tests, which surprised the author.
  → *No reason to avoid middle C, and no proof for it. We start at middle C, and train steps and skips as well.*
* **What improves sight-reading?** Mishra (2014), a meta-analysis of 92 studies. [[read, in parts]](https://doi.org/10.1177/0305735612463770) The effect of the treatments is small overall (0.18), and differs by kind:

  | Helped | No significant effect |
  |---|---|
  | Aural training (0.28), controlled reading, i.e., guiding the eyes (0.26), creative activities such as composing (0.24), singing (0.20) | Rhythm drill (−0.03), interval drill (0.01), changed notation (0.03), movement, collaboration |

  (positive means better here; the paper uses the opposite sign)
  Creative activities tended to work better with young children. In one study it reports, children who first played familiar songs by ear later read better than those who had read more.
  → *The ear comes before the eye in each level (Echo valley); a game for looking ahead (Snowed tracks); a game for inventing (The fox's own song); the normal notation from the first day.*
* **Rhythm.** Mishra (2016) looked at rhythm and melody apart: counting systems, movement and rhythm drill did help reading *rhythms*. For melodies, working together and lessons on an instrument helped, but there were few studies. [[abstract]](https://doi.org/10.1177/0305735615610925)
  → *Clapping trains the rhythm, not the reading of tones, so it does not replace the reading games. The written rhythm is always visible, and children count aloud.*

### Practice

* **Duke, Simmons and Cash (2009), "It's Not How Much; It's How".** [[read]](https://doi.org/10.1177/0022429408328851) 17 advanced pianists learned three bars and were tested a day later. Neither the time (r = 0.18) nor the number of tries (0.12) was related to the result, but the *share of correct tries* was (0.71 for complete ones). The three best had made as many mistakes at the beginning; but they found the exact place, varied the tempo sensibly, and repeated until the mistake was gone. Two of them slowed down *before* the hard spot, without stopping. They were adults and experts, and the study shows a relation, not a cause.
  → *A mistake stops the music, the game isolates the spot, slows down, and puts it back in its context. Hesitating is allowed on the first tries. The aim is many correct tries, not many tries.*
* **Mixing the exercises.** In Stambaugh (2011), with 41 beginning clarinetists, those who practised in mixed order played faster at the later test than those who repeated in blocks, but not more accurately. [[abstract]](https://doi.org/10.1177/0022429410385945) Other studies found no or mixed effects. [[extract]](https://pmc.ncbi.nlm.nih.gov/articles/PMC4989027)
  → *Repeat a phrase only until it is clean, then move on, and bring old phrases back on later days.*

### Rhythm in children

* **Kertész and Honbolygó (2023)**, 37 Hungarian children in the first and the third grade, tapping to a metronome. [[read, in parts]](https://doi.org/10.1038/s41598-023-29367-5) First graders were off by 13% of a beat at 80 beats a minute, 16% at 120 and 15% at 150; third graders by 17%, 9% and 7%. They were less *steady* at 150. Going on alone after the metronome stopped succeeded less often at 80 than at the faster tempos. Their own natural tempo was about 115.
  Earlier studies, quoted there: children under six do best at 150–200, and later the natural tempo slows to about 120.
  → *A tolerance of a quarter of a beat. Songs at 80–120. A very slow beat is not easier, so the game then counts the eighths. The Raft trains going on alone.*

### Games and motivation

* **Piano practice with points and badges.** Birch and Woodruff (2017), two groups of ten students: more technical elements mastered, a modest effect on attitude. [[extract]](https://www.tyndale.ca/publications/technical-exercise-practice-can-piano-students-be-motivated-by-gamification)
* **Graveyard Symphony.** Brett et al. (2025), a game for adult beginners, matching staff positions to keys: "equally or potentially more effective than the practice tool", though not more engaging. [[abstract]](https://dl.acm.org/doi/10.1145/3703410)
* **Clapping as a controller.** *Donkey Konga* and *Donkey Kong Jungle Beat* (Nintendo) heard claps through a microphone, in a rhythm game and in a jump-and-run. Reviewers praised it as sociable, but the clap of one player also counted for the other, and other sounds passed as claps. [[extract]](https://www.nintendoworldreport.com/review/4268/donkey-konga-gamecube)
  → *Clapping is fun and works. Two players take turns, and we tell claps from other sounds.*
* **A story game for beginners aged three to six** (Wits University): a positive influence on sight-reading; an exploratory case study. [[extract]](https://wiredspace.wits.ac.za/items/e33d7ffe-b1b0-477b-9ad5-ea7228e0c99c)
  → *A game can teach this. A game around a drill is not fun by itself, so the music has to be the reward.*

## 4. How a computer hears a piano

### Why "take the FFT and find the peak" is not enough

* **The strongest peak is often not the note.** A piano string sounds with many partials, and for low notes the fundamental may be weak, above all through the small microphone of a laptop.
* **Low notes need time.** An FFT over *T* seconds separates two frequencies about 2/*T* apart (Hann window), and semitones are close together at the bottom:

  | Note | To the next semitone | Window to separate them by the fundamentals | By the 4th partials |
  |---|---|---|---|
  | G2 (98 Hz) | 5.8 Hz | 340 ms | 86 ms |
  | C3 (131 Hz) | 7.8 Hz | 260 ms | 64 ms |
  | C4 (262 Hz) | 15.6 Hz | 130 ms | 32 ms |
  | C5 (523 Hz) | 31.1 Hz | 64 ms | 16 ms |

  (our calculation)
  So the partials have to be used, not only the fundamental.
* **Notes share partials.** All the partials of C5 are also partials of C4, so octaves are the classic confusion.
* **Notes ring on.** A new note has to be told from the one still sounding.

The Fourier transform is still the right first step; what matters is what follows it.

### Approaches

| Approach | Findings | For us |
|---|---|---|
| **Single-pitch methods** (YIN, autocorrelation) | Simple and quick, but hear one note at a time (general knowledge, not looked up) | Not enough from world 4 on |
| **Templates of the piano's own notes** (NMF). Cheng, Hu and Saul (2008) | Learned 60 single notes, then checked whether the *desired* note or chord was played, on a console piano with a laptop microphone. Notes played an octave too high were rejected 98.2% of the time. [[read: the poster]](https://cseweb.ucsd.edu/~dhu/docs/icassp08_poster.pdf) | The closest to our set-up, but each key must be recorded first: our plan B |
| **Score-informed transcription.** Ewert et al. (2016) | Seven pieces of ABRSM grades 1–2, on an acoustic upright: F-measure 99.3% for correct, 94.5% for missing and 77.2% for extra notes, with a tolerance of ±250 ms. It works on whole recordings. [[read]](https://archives.ismir.net/ismir2016/paper/000123.pdf) | Knowing the score helps enormously. See the lesson below |
| **Benetos, Klapuri and Dixon (2012)** | The same task with the sounds of that very piano: accuracy of 93.2% (correct), 60.5% (extra) and 49.2% (missing) with automatic alignment. With the sounds of *other* pianos, the F-measure of the plain transcription fell from 91% to 80%. A second, stricter threshold checks extra notes, and a more relaxed one missing notes. [[read]](https://openaccess.city.ac.uk/id/eprint/2094/) | We take the two thresholds: strict for "wrong", relaxed for "right". Knowing the own piano helps, hence plan B |
| **Wang, Ewert and Dixon (2017)** | An improved Ewert et al.: extra notes 84.9% instead of 77.0%, missing 92.6%, correct 99.2%. [[read, in parts]](https://doi.org/10.1109/TASLP.2017.2724203) | Extra notes stay the hardest |
| **Neural networks, streaming** | Published online systems have delays of 128–320 ms; pushing the delay towards 10 ms costs much accuracy. [[read, in parts]](https://arxiv.org/html/2509.07586v1) | 0.2 s is fine for us, since the game waits. **Chosen**, see below |
| **Onsets and Frames, Basic Pitch** | The first [runs in the browser](https://magenta.tensorflow.org/onsets-frames). The authors of NeuralNote found the second unfit for real time, as it needs chunks of over 1 s for low notes [extract] | Not for live play |

**The lesson of piece 6.**
In one piece of Ewert et al., F♯ was always played as F.
The extra F was often missed, because the system had never heard that key of that piano and had guessed its sound from the neighbours.
A neighbouring key is *the* typical mistake of a child.
This is the weakness of methods which learn from the piece at hand. A network trained on many pianos has heard every key before; if it still confuses neighbours, the child can play every key once, and the game learns the sound of that very piano (plan B of the design).

### Networks which could run live in the browser

| Network | Size | Delay | License | Verdict |
|---|---|---|---|---|
| **online_amt**, in the port [piano-listener](https://github.com/claudeberg/piano-listener) [read: README] | 53.7 MB | 160 ms, plus up to 32 ms, plus 6–8 ms of computing (2-core machine). The [paper of the model](https://arxiv.org/abs/2010.01104) says 176 ms; [its author](https://program.ismir2020.net/static/lbd/ISMIR2020-LBD-444-abstract.pdf) measured under 12 ms of computing on a laptop of 2018 | Code of `online_amt`: MIT. Weights: MIT, but trained on non-commercial recordings. Port: "MIT" by its README, without a LICENSE file. See [LICENSES.md](LICENSES.md) | **Chosen.** Live microphone input exists already. The author measured an onset F1 of 0.991 on synthetic Bach, and 0.77–0.80 on dense chords of 6–10 notes, which our songs do not have |
| **[Onsets and Velocities](https://arxiv.org/abs/2303.04485)** [read] | 12.1 MB, 3.1M parameters | About 5.5 s in its demo | GPL-3.0 | More accurate offline (F1 96.8% on MAESTRO), but too late and the wrong license |
| **[Mobile-AMT](https://eurasip.org/Proceedings/Eusipco/Eusipco2024/pdfs/0000036.pdf)** [extract] | Not found | 174 ms as reported; 10 s according to [a later paper](https://arxiv.org/html/2509.07586v1) | No public weights found | Made for phones and noisy rooms, but we cannot get it |

All the figures come from the authors, on other pianos and machines. None has been measured by us, and none on a phone.

### Clapping

* Jylhä and Erkut (2008) describe a clap as a short burst of noise, coloured by the hollow between the hands. [[extract]](https://www.dafx.de/paper-archive/2008/papers/dafx08_52.pdf) That it is bright, and that the onset detection for music finds it, is our assumption. We found no paper which says how well claps are told from other sounds.
* A hobby project recognizes claps on a tiny processor from eight simple features: sudden, bright, not boomy and quickly gone. [[read]](https://huggingface.co/MartynU/esp32-clap-detection)
  → *Cheap enough for every phone. How well it works in a living room, with a child counting aloud, we have to measure.*

### In the browser

* **The microphone is tuned for speech.** Echo cancellation, noise suppression and automatic gain are on by default and distort music. They have to be switched off, and Safari has not always obeyed. [[extract]](https://bugs.webkit.org/show_bug.cgi?id=179411)
* **MIDI** works in Chrome, Edge and desktop Firefox, and in Chrome on Android, but not in Safari, so not on an iPhone or iPad. [[read]](https://caniuse.com/midi)
* **The iPhone may process the microphone in any case.** A [bug report of December 2026](https://github.com/musetric/musetric/issues/1873) for iOS 27 found recordings treated as in a video call although all processing was refused; the cause is open. [read]
* **Safari deletes the stored data** of a page after seven days of use without a visit. Pages on the home screen count their own days, and are not expected to lose their data. [[read]](https://webkit.org/blog/10218/full-third-party-cookie-blocking-and-more/), from 2020

## 5. Songs and rights

* In Switzerland, the copyright ends 70 years after the author's death. [[read]](https://commons.wikimedia.org/wiki/Commons:Copyright_rules_by_territory/Switzerland)
* **An arrangement has its own copyright**, even of a free melody. [[extract]](https://blog.suisa.ch/en/bearbeitung-von-freien-werken/) So we never copy from a method book or a website; we write our own simple arrangements from the melody and publish them as CC0.
* [Mutopia](https://www.ibiblio.org/mutopia/legal.html) has old pieces to compare with, each under its own license (public domain, CC BY or CC BY-SA) [extract].
