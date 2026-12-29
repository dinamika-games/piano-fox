# Recordings at the real piano

So far, all numbers come from sounds which other people recorded, or which we computed ([DECISION.md](DECISION.md), [ONSETS.md](ONSETS.md), [TUNING.md](TUNING.md), [CLAPS.md](CLAPS.md)). Whether the goals of [DESIGN.md](../DESIGN.md), section 9, are met at your piano, in your room and with your phone, only recordings from there can show.
The page `record.html` asks for them, one short task after the other. This page tells how to use it, what the tasks can and cannot show, and how the files look for `npm run evaluate`.
Works are cited in full in [REFERENCES.md](REFERENCES.md).

## How to record

1. Open the page as in the [README](../README.md#on-a-phone), scroll to *Record at your piano*, and tap *Open the page for recording*.
2. Read what is saved, tick the box, and turn on the microphone. The device stays where it will be when a child plays.
3. Start with part 1. For each task: read it, press *Record*, and play what turns orange. The striped key comes next. No notes have to be read. *Slower, please* gives more time for the keys.
4. Then say how it went. **An honest "no" is worth more than a wrong "yes"**: a recording with a wrong label would count as an error of the game.
   * *Yes, next* if you played what lit up. Early or late does not matter.
   * *No, delete it and do it again*.
   * *Keep it, but it was not as asked*, best with a note. It is left out of the numbers until somebody has looked at it.
   * If somebody can be heard, tick that, also in a part which is meant to be without voices.
5. At the end of each day, *Save them all as one file*, and look whether it has arrived in the downloads. Copy it to the computer, for example with a USB cable, into the folder `recordings/` of the project ([why there](#what-may-be-published)), and run `npm run evaluate` there: it reads the archive as it is, and says if it is damaged ([more](#the-evaluation)). Only then delete the recordings on the page.

**Do parts 1 to 3 on both devices**, the phone and the computer; each keeps its own recordings.

## What is asked, and how long it takes

By `node tools/recordings/plan.mjs`, from `src/recording/plan.ts`. *Your time* counts 12 s between two tasks, which is a guess; whoever repeats a task needs longer.

| Part | Tasks | Sound, min | Your time, min | Until then, min | What it tells |
|---|---|---|---|---|---|
| 1. Each key | 6 | 3.0 | 4.2 | 4.2 | The noise of the room; the tuning; each key from E2 to A5 once; the white ones softly and loudly |
| 2. Clapping and counting | 7 | 2.9 | 4.3 | 8.4 | Claps alone and with counting aloud, counting alone, knocking on the table |
| 3. Short tunes | 6 | 1.7 | 2.9 | 11.4 | Tones close to each other; mistakes: neighbours, a third, an octave, a tone left out, one too many |
| 4. With a child | 6 | 2.1 | 3.3 | 14.6 | How much louder a child claps than it counts, and how unevenly it claps and plays |
| 5. Talking and noise | 6 | 3.1 | 4.3 | 18.9 | Whether talking, singing and noise count as keys, with and without playing |
| 6. Two hands | 3 | 1.8 | 2.4 | 21.3 | Two and three keys, right and with one exchanged, missing or too many |
| 7. More tones | 10 | 6.4 | 8.4 | 29.7 | Enough tones for "1 in 200" |
| 8. More clapping | 5 | 3.4 | 4.4 | 34.0 | Enough claps for "1 in 50", and minutes for "1 a minute" |

**Parts 1 to 6 take 21 minutes, all together 34.** The most valuable comes first: after part 1, we know whether this piano is heard at all, after part 3, whether gate 0 is in reach.
Parts 7 and 8 only pay off if there were no errors or hardly any before. With many errors, we know enough already.

## What it can show

A few tones without an error prove little. As in DECISION.md, a goal counts as shown only when even the upper end of the 95% interval lies below it: of Wilson (1927) for shares, of Garwood (1936) for events in a minute (`src/recording/cases.ts`).

| Goal of section 9 | Needed with 0, 1, 2 errors | After parts 1 to 6 | After all | Can it be shown? |
|---|---|---|---|---|
| A right tone called wrong: below 1 in 200 | 765, 1130, 1455 tones | 207 | 767 | Only with part 7, and without a single error. Before that, 0 of 207 may still be 1 in 55 |
| A right tone "not sure": below 1 in 30 | 112, 166, 215 tones | 207 | 767 | Yes, with one error after part 6 |
| A wrong tone accepted: below 1 in 30 | 112, 166, 215 tones | 207 | 767 | Yes, by expecting another key than the one played, as in DECISION.md. Mistakes really played are only 19, and 3 tones left out, to see whether they behave the same |
| Two hands, a wrong tone accepted: below 1 in 10 | 35, 53, 69 chords | 32 right, 12 wrong | the same | Yes for a missing key and an exchanged one, by changing the expected keys: each chord gives several cases, but they are not independent. For "right, but not sure" (1 in 30), 32 are too few to show that it is met, and enough to see if it is as bad as in DECISION.md |
| Error of the onset: 95% below 30 ms | 73 strikes, marked by hand | 207, 180 claps | 767, 380 claps | Only after marking by hand, see below |
| A clap not heard: below 1 in 50 | 189, 280, 361 claps | 86 alone, 94 with counting | 190, 190 | With part 8, each of the two without an error; together with one or two |
| Not a clap, while counting: below 1 a minute | 3.7, 5.6, 7.2 minutes | 2.4 | 4.3 | With part 8 and no false clap. For counting *without* clapping (2.5 minutes) it cannot be shown; but a failure can, as 2.6 a minute were found before |

**What it cannot show:**

* **Each device needs its own numbers.** Those of the phone say nothing about the computer.
* **Independent cases.** All come from one piano, one room, and one or two people on a few days. The intervals take them for independent, so they are too optimistic. Other pianos and children may give other numbers.
* **Children, only a little:** one child in 3 minutes. Which mistakes children really make cannot be asked for; *Keep it, but it was not as asked* collects some.
* **Tones while somebody talks:** 32, enough to see a large problem, such as every tenth tone, but not 1 in 200.
* **The live page.** Nothing is recognized while recording, so nothing is said about how fast the device is. *What I hear* on the test page shows that.
* **The thresholds must not be chosen with the same recordings which then prove the goals.** Use some days or parts for choosing, and others for the proof.

## When was it struck?

Nobody writes down the exact moment. What is known: the page lit up each key at a known moment (`asked[].seconds`), measured on the clock of the sound. People strike some tenths of a second before or after it.

* **For right, wrong and not sure**, that is enough. The evaluation goes from one asked key to the next, as the game does, and looks for the strikes around it, between the light before and the light after. As the order and the keys are known, a strike can be assigned even if somebody was late. Where that is not clear, it says so, and does not count the case ([the rules](#the-rules)).
* **The lights are no measure of the exact time.** The screen shows them some hundredths of a second late, the microphone adds its delay, and nobody plays that exactly. An error of 30 ms cannot be seen from them.
* **For the error of the onset**, about 73 strikes have to be marked by hand: open the WAV file in [Audacity](https://www.audacityteam.org), zoom in to where a strike begins, press Ctrl+B, and write the key or `clap`; then *File, Export Other, Export Labels*. The file gets the name of the recording with `.strikes.txt` in the same folder. Each line needs only the time at its start; `key` is enough for a key, and a chord gets one mark. Not all have to be marked: only those which are count. *Four claps*, *Five keys*, *Clapping evenly*, *Each key, from the middle C upwards* and one of the tunes give 80. Best somebody marks them without having seen what the detector says.

## The archive

One ZIP file, not compressed (PKWARE, 2026), with one folder:

```
piano-fox-recordings-20261228-153012/
  README.txt
  no-voices/20261228-151104-keys-high.wav     the sound
  no-voices/20261228-151104-keys-high.json    what was asked
  voices/20261228-151740-counting.wav
  voices/20261228-151740-counting.json
```

The date and time are those of the device. **The folder `voices/` must never get into the public repository.** It has all recordings where the adult ticked that somebody can be heard, which is set beforehand for the tasks with counting, talking and singing. Those in `no-voices/` may have voices, too, if nobody noticed them: see [What may be published](#what-may-be-published).

### The sound

WAV, one channel, 32-bit floats (format 3), at the rate of the AudioContext, which is that of the microphone if the browser allows it. The header has 58 bytes.
These are the very samples which `SoundStream` gets in the game: the mean of all channels, after the same AudioWorklet (`src/hearing/capture.ts`), and before the resampling, the tuning and the gain. So `readWav` of `tools/tuning/network.mjs` reads it, and what it gives can be passed to `SoundStream` in blocks.

* `asked[].seconds` and all positions count from the start of the file.
* **Where sound was lost, the file has zeros**, so that all times stay right, and `sound.gaps` tells where. The evaluation leaves these pieces out, as they are a gap in the game, too, and does not feed the zeros. This only covers what is lost between the worklet and the file. What goes wrong in the browser or the device before that, nobody tells, see [below](#what-was-tried).

### The label

JSON in UTF-8, by `src/recording/label.ts`. A reader must refuse any other `format` or `version`.

| Field | What it is |
|---|---|
| `format`, `version` | `"piano-fox-recording"`, `1` |
| `id` | The name of the two files |
| `recordedAt` | In UTC, ISO 8601 |
| `app` | `version` of the page and `commit`; `+` at its end: with changes which were not committed |
| `task.id`, `task.part` | Which task of `src/recording/plan.ts`. The names never change their meaning |
| `task.mode` | `"piano"` or `"clapping"`: what the game would listen for |
| `task.touch` | `"usual"`, `"soft"` or `"loud"`, as asked |
| `task.voice` | `"none"`, `"counting"`, `"talking"` or `"singing"`, as asked |
| `task.noise` | Whether noise in the room was asked for |
| `task.title`, `task.text` | What the adult read |
| `task.beatSeconds` | The time for one beat, longer with *Slower, please* |
| `by` | `"adult"` or `"child"` |
| `asked[]` | What lit up: `seconds`; `play`: what to do; `expected`: what the game would expect there |
| `ending` | `"complete"`; `"stopped"`: by the button; `"broken off"`: by a closed page, a call, no more space or a lost microphone |
| `asAsked` | What the adult said: `true`, `false`, or `null` if nobody said anything |
| `voices` | Whether somebody can be heard |
| `note` | What the adult wrote, mostly empty |
| `sound` | `sampleRate`, `frames`, `startFrame` (on the clock of the AudioContext), `gaps[]` with `at` and `frames`, `level` in dB (`null`: only zeros), `clipped`: samples at the limit. `null` as a whole if the page was closed in the middle |
| `microphone.applied` | The filters as the browser says, `"off"`, `"on"` or `"unknown"`, and the name of the device |
| `microphone.settings` | All of `getSettings()`, but not `deviceId` and `groupId` |
| `microphone.fellBack` | The browser refused to switch off the filters |
| `audio` | `sampleRate` and `baseLatency` of the AudioContext |
| `device` | Browser, system and model |
| `piano` | The tuning and the level which the page knew then (`StoredPiano`), or `null`. **Not applied to the sound** |
| `clapLevel` | The same for the claps (`StoredClaps`) |

A key is a MIDI number (60 is the middle C); `"clap"` and `"knock"` are the other actions. Several in one `play` belong together. The rules for `asked`:

| `play` | `expected` | Meaning |
|---|---|---|
| `[64]` | `[64]` | Right |
| `[65]` | `[64]` | Another key was asked for, so "wrong" would be the good answer |
| `[]` | `[64]` | A tone left out on purpose |
| `[65]` | `[]` | One too many, between two tones of the tune |
| `[]` | `[]` | A rest, or a number to be counted |
| `["knock"]` | `["clap"]` | A knock on the table, which may count as a clap |

An example, shortened:

```json
{
  "format": "piano-fox-recording",
  "version": 1,
  "id": "20261228-152210-buns-mistakes",
  "task": { "id": "buns-mistakes", "part": "tunes", "mode": "piano", "touch": "usual", "voice": "none", "noise": false, "beatSeconds": 0.8 },
  "by": "adult",
  "asked": [
    { "seconds": 3.004, "play": [64], "expected": [64] },
    { "seconds": 3.805, "play": [64], "expected": [62] }
  ],
  "ending": "complete",
  "asAsked": true,
  "voices": false,
  "sound": { "startFrame": 1203311, "frames": 868800, "gaps": [], "level": -38.2, "clipped": 0, "sampleRate": 48000 }
}
```

### Which ones count

* Only those with `asAsked: true`. The others are for looking at by hand.
* If `ending` is not `"complete"`, leave out the last asked action: it may not have been played any more. With `sound: null`, `asked` has the planned times of the whole task: take only those before the end of the file.
* A task may have been recorded several times; all count.
* The tuning and the gain come from the recording `five-keys` of the same day and device, as in "Hello, piano!", the level of the claps from `four-claps`.

## The evaluation

```
npm run evaluate                                  # all in recordings/
npm run evaluate -- recordings/<archive or folder> # only these
```

**Unpacking is not needed**: it reads the ZIP archives as they are, also several, and counts a recording once if it is there more than once. To mark strikes, or to correct a label, unpack the archive: the unpacked copy then counts instead of the packed one.
The first time, it takes about as long as the recordings themselves, since the network has to listen to all of the piano; on a busy computer longer. The answers of the network are kept in `recordings/.heard/`, so the next time it takes a fraction of that, as long as the network stays the same. That folder can be deleted at any time.

The recordings go through the code of the game: "Hello, piano!" and "Hello, hands!" with `five-keys` and `four-claps`, then the tuning, the gain, the resampling, the network, the onsets, the decision and the finder of the claps, in the order of `src/hearing/worker.ts`. Only the speed of the device is not in it.

### How to read it

One table for all, and one for each device. **Gate 0 needs each device alone.**

| Column | Meaning |
|---|---|
| Errors, cases | What went wrong, of how many. "Unclear" ones could not be assigned to a light |
| 95% interval | Where the true share may lie: of Wilson (1927), and for "a minute" of Garwood (1936) |
| **met** | Even the bad end of the interval is below the goal |
| **not met** | Even the good end is above it |
| **too few cases to tell** | Anything else, and how many more are needed if no further error comes |

* DECISION.md is stricter with "no": there, it is enough that the share itself misses the goal. Here, one error in twenty tones says "too few cases", as chance alone could do that.
* **The rows below a goal** have only the recordings without voices, or with them: those of tasks with counting, talking or singing, and those where *somebody can be heard* was ticked. They are shown where somebody could be heard in some of the cases.
* **A wrong tone accepted**: for each right tone, another key is taken for the expected one, always the same for the same recording. The *mistakes really played* have a row of their own, with the tones left out and those too many, to see whether they behave the same.
* **Two hands** have the same rows for a key exchanged, missing or too many. Each chord gives several cases, so the interval is too narrow.
* **What went wrong** lists each error with the file, the second in it, and what was heard. Open the file in Audacity and listen there. If the label is wrong, not the game, set `asAsked` to `false` in the unpacked label.

### The rules

* **Which strike belongs to which light?** All which sounded is put in order with the lights, by the best way through both lists (after Needleman and Wunsch, 1970). A strike has to lie between the light before and the one after; how late the person usually is, is found out and taken into account. The right key counts more than another sound, but another sound at the right time is taken, too, or the errors would disappear.
* **A key heard outside of its time** makes its case unclear, and those of the neighbours whose time it lies in. So does a clap further from its light than half of the way to the next one. These cases count as errors at the upper end of the interval, and as none at the lower one: they never help to meet a goal.
* **If nothing at all is heard**, that is an error, not an unclear case: the adult said that it was played.
* **What is judged** is all from the strike before to the strike after, as in DECISION.md. No answer counts as "not sure".
* **Lost sound and holes of zeros** (3 ms and more): a case with one of them in its time, or up to 0.25 s around it, is left out, and so are these moments in the minutes of counting. Lost sound is not given to the game, the zeros are.
* **The tuning** comes from the five keys of the same day, device and microphone, if possible of the same person. If there are none: from another day, then from what the page knew, then none. **The level of the claps** comes only from four claps of the same day, device, microphone and person. The output says what was used.
* **The onset** is judged only where somebody marked the strikes. The closest onset within 50 ms counts; a strike without one is an error, too.
* **Left out, and listed**: what is not as asked, what nobody answered for, and all files which are damaged, cut off, or of an unknown version.

### In the tests

`npm test` tries the evaluation on made-up recordings with known errors. The [published](#what-may-be-published) ones, if there are any, are compared with `test/published-results.json`: errors, cases and unclear cases of each measure (for "a minute": tenths of a second instead of the cases). The test fails if one of them has more errors, more unclear cases or fewer cases than noted. It needs the network and the sound from Git LFS, so on GitHub only the job which fetches them does this.

```
npm run evaluate -- --published          # the table for test/recordings/, and what is worse than noted
npm run evaluate -- --published --note   # writes the new numbers
```

**Note new numbers** after publishing a recording (the test fails until then), and when they got better, so that they stay so. If they got worse, find out why first; note them only if that is worth it, and say so in the commit.

## What may be published

The repository is public, and what was public once cannot be taken back. So all recordings stay on the computer, except those which a person chose and listened to.

| Where | What | In git |
|---|---|---|
| `recordings/` in the project | All archives, packed and unpacked, also with voices | Never |
| `test/recordings/` | Chosen recordings without voices, in Git LFS | Yes |

`recordings/` is on this computer only, so keep a second copy of the archives elsewhere, but not in a public place. `git clean -x` would delete it, too.
The only other sound in git is the piano of the game, `public/sounds/piano.flac` ([SOUNDS.md](SOUNDS.md)). The check knows its SHA-256 (`GAME_SOUNDS` in `tools/recordings/rules.mjs`), so nothing else can lie at its place or beside it.
The voice of the fox, `public/voice/`, is not a recording, but was made by a program ([VOICE.md](VOICE.md)). The check accepts a file there only if it is in Git LFS, its SHA-256 is in the `index.json` beside it, and that names a computed voice of the list `COMPUTED_VOICES` in `rules.mjs`. **If a real person speaks one day**, somebody has to change this rule on purpose, and needs the written consent of that person.
Git ignores recordings, other sound, films and archives also in all other folders, in case somebody drops them there.

### Publishing a recording

```
npm run recordings:publish -- recordings/<archive>/no-voices/<name>.wav
```

It asks, for each recording, for a person who has **listened to all of it** and says that nobody can be heard. This is necessary, as the marks come from the task and from what the adult ticked, and somebody may have talked in a part without voices. No option answers in place of a person. It refuses what is marked with voices, and tasks which asked for counting, talking or singing, whatever was ticked.
Then it copies the sound and a shorter label to `test/recordings/`. It commits nothing: look at the label, note the numbers with `npm run evaluate -- --published --note`, then `git add test/recordings test/published-results.json` and commit. One minute takes 11.5 MB of the storage of Git LFS for good, so choose few.

**The published label tells less.** Only the fields named in `publicLabel` (`tools/recordings/rules.mjs`) are kept:

| Field | Published |
|---|---|
| `id`, and the names of the files | The task and the start of the SHA-256 of the sound, as in `buns-1f3a90c2`, without date and time |
| `recordedAt`, `piano.measuredAt`, `clapLevel.measuredAt` | Only the day, in UTC |
| `note` | Empty |
| `microphone.applied.device` | Removed: a headset may be named after its owner |
| `microphone.settings` | Empty; the filters, the rate and the channels are in `applied` |
| `device` | Only the system, such as `Android` |
| `published` | New: `listened: true`, and the `sha256` of the sound |

Everything else stays, also `by`, which tells whether a child played, but not which.

### The check

`npm run recordings:check` looks at all files which git has or is about to commit. It fails if a recording is marked with voices, has no label, lies in the wrong place, is not in Git LFS, is not the one which somebody listened to, or if its label tells more than the table above. It also recognizes sound and labels by their content, if they were renamed. It runs

* **before each commit**, by a git hook. `npm install` switches it on, as nobody should have to remember it; `node tools/recordings/hook.mjs` does the same. It leaves the hooks of Git LFS alone. If you already have a `pre-commit` hook, or `core.hooksPath` is set, it changes nothing and tells which line to add;
* **in `npm test`**, so also in CI. But CI runs only after the push, when it is too late.

**What it cannot do:** hear voices. And `git commit --no-verify` skips the hook, as do `git cherry-pick`, `git rebase` and merges without conflicts; a file which was committed and then removed is still in the history, and would be pushed. If that happens, do not push, and take the commit back.

## How the recordings are kept safe

* **On the device, not in memory.** Each block of sound goes at once to a file in the private storage of the page (the [origin private file system](https://fs.spec.whatwg.org/#origin-private-file-system)), at least once a second, with a right header. So a closed page or an empty battery costs at most the last second or so; next time, the page asks how that recording went.
* **A call, another app or a dark screen** ends the recording, and the page says so. It does not go on by itself, as nobody would know.
* **One minute takes 11.5 MB** at 48 kHz, all parts together about 280 MB. The page warns if there is less space. The archive refers to the files and does not copy them, but the download needs the same space once more.
* **The browser may clean up** what a page stores if space gets short; the page asks it not to, but it may refuse. Clearing the data of the browser deletes the recordings, too. Only the saved file is safe.
* **The address counts.** A page at another address, such as `https://192.168.1.23:4173/` instead of the published one, has its own recordings. If the address of the computer changes, the old ones cannot be reached until it is back. One more reason to save each day.

## What was tried

In headless Chrome 159 on a computer, with noise from a WAV file as the microphone, on the built page, in the size of the Galaxy A15:

* **The saved sound is the sound which was fed in.** Of four recordings of 64 s and four of 24 s, taken while other programs kept the computer very busy (load of about 38 on 12 threads), no sample was lost, and none differs by more than 0.000007, less than a quarter of the smallest step of the 16 bits in the file. `gaps` was empty each time.
* **The browser itself put 10 ms of zeros** into the sound now and then: in three of the four long recordings, once or twice each, and in none of the short ones. This happens before the worklet, when Chrome gets the sound late, so the game gets it, too. It is not in `gaps`. The evaluation finds it, as a real microphone hardly ever gives hundreds of zeros in a row.
* The browser was killed in the middle of a recording: 7.8 s were still there, as a complete file, and the page asked about it.
* The page was told that it is in the background: the recording ended, with a warning.
* The storage was made too small: the page said so, and kept what was written before.
* The archive was opened with Python, with all its checksums right; one was played by the browser. *Delete them all* left nothing behind.

**Not tried:** the Galaxy A15, a real call, a real microphone, 48 kHz (the microphone of this test has 44.1), and all parts in one go, thus an archive of about 280 MB.
