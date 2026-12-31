# To do: from nothing to the full game

What has to be built for the full Piano Fox, in order. The *why* is in [DESIGN.md](DESIGN.md); the numbers in brackets, e.g., (§9), are its sections.

* Do the steps in order: each ends with a **gate**.
* **Decided by the user on 2026-12-30:** the first level works well, so all other worlds are built now, without waiting for the gates. What the gates ask of people (👤) stays open, and is not ticked by whoever builds.
* **One agent for each task**, so that no context gets too full. Those which run at the same time must not change the same files. The order is in [How the work is shared out](#how-the-work-is-shared-out).
* 👤 marks what a person has to do: play the piano, try with the children, decide.
* Within a step, the tasks are listed so that each needs only what stands above it.

| Step | Result | Status |
|---|---|---|
| [0. The ears](#step-0-the-ears) | We know that piano and claps are recognized on all devices | **Waiting for the user** 👤: all is built; missing are the speed on the Galaxy A15 and the recordings at the real piano |
| [1. One real level](#step-1-one-real-level) | *Hot Cross Buns*, complete, with four games | **Waiting for the user** 👤: all is built; missing are children, a real piano and the Galaxy A15 |
| [2. World 1](#step-2-world-1-the-meadow) | Ten songs, eight games, sessions, stars, the story | **Begun** on 2026-12-30: next |
| [3. Worlds 2 and 3](#step-3-worlds-2-and-3-the-burrow-and-the-river) | Left hand, then taking turns; five more games | To be built now, after step 2 |
| [4. Worlds 4 and 5](#step-4-worlds-4-and-5-the-village-and-the-mountain) | Both hands; the last two games | To be built now, after step 3 |
| [5. Release](#step-5-release) | Voices, help, public page | Not started |
| [Languages](#languages) | The player chooses among 14 languages | The choice: **begun** on 2026-12-30. The translations come when the texts of the games are there |

## How the work is shared out

Each line is one agent, or several which work side by side on different files. A line begins when the one above it is done and checked.

| | Tasks | Agents | Status |
|---|---|---|---|
| 1 | The choice of the language, in English only; the songs of each world | 1 for the choice, 5 for the songs | Done |
| 2 | The map of the worlds and the progress in all levels; notes, hands and judging for worlds 2 to 5 | 2 | Done; all tests pass together |
| 3 | The games of step 2, then of step 3, then of step 4 | 1 for each game | Done: the four games of step 2. The race against the hare, Climbing tree, Echo valley, the raft, Goose chase, Mother and cub, and detective cases 2 and 3, the badger's maze, the rapids, Snowed tracks, the sledge ride, detective case 4, the northern lights, the mill and detective case 5: **all games are written**, and the small faults in the common parts are mended as far as possible |
| 4 | Landscapes, bands and stories | 1 for each world | The landscapes: done on 2026-12-30, from the user's paintings. They are under CC BY 4.0, as the meadow (decided by the user). The stories: world 2 has them in English and German, [docs/STORIES.md](docs/STORIES.md) |
| 5 | The rest of steps 2 to 4: the morning round, the page for the parents, offline | 1 for each task | **Begun** early. Done: offline. Done, too: the morning round and the end of a session. Also done: the page for the parents |
| 6 | The robot plays all 50 levels in every game | 1 | Done |
| 7 | The translations, and the voices | For each language, 1 which translates and **another one** which reviews | The translations and their reviews are done, all 13 on 2026-12-30. 👤 A native speaker has still to read each. The voices: women in 8 more languages, done on 2026-12-30; 👤 listen. Chinese, Arabic, Albanian, Hindi and Korean stay without one |

## Decisions first

👤 The first two are decided; the others can wait until step 2 (§14).

- [x] Is the piano acoustic or digital (with USB)? **Acoustic**: the microphone is the main way, MIDI comes later
- [x] Which phone and tablet are there to test with? **Samsung Galaxy A15** (Android), and the computer. No Apple device: iPhone and iPad stay untested until one can be borrowed
- [ ] How old are the children, and can they read?
- [ ] Names of the notes: H, B, or do re mi?
- [ ] Is the detective the story of the whole game, or only one game?
- [ ] Are the 50 songs (§6) the ones the children know? Exchange those which are not.

## Step 0: The ears

A bare test page, no game (§9). It answers the biggest risk.

**All is built; what remains is for the user** 👤:

1. Measure the speed on the Galaxy A15, eleven minutes: [README.md](README.md#is-the-phone-fast-enough)
2. Record at the piano, on the phone and on the computer, parts 1 to 3 first: [docs/RECORDINGS.md](docs/RECORDINGS.md#how-to-record)
3. Copy the archives into `recordings/`, run `npm run evaluate`, and read the table: [README.md](README.md#recording-at-the-real-piano)
4. Mark about 73 strikes by hand, for the error of the onset: [docs/RECORDINGS.md](docs/RECORDINGS.md#when-was-it-struck)
5. Then decide gate 0

### Project

- [x] Set up TypeScript, Vite and Vitest as in `../learn-by-boxing`; `npm run dev`, `test`, `typecheck` and `build`
- [x] Continuous integration: tests, types and build on every push
- [x] HTTPS for testing on phones (the microphone needs it)

### Microphone

- [x] Ask for the microphone with echo cancellation, noise suppression and automatic gain off; fall back if the browser refuses
- [x] Read back and show what the browser really applied
- [x] AudioWorklet which passes the sound to a web worker; resampling to 16 kHz for the network
- [x] Clear messages: permission denied, no microphone, microphone in use

### Piano

- [x] Check the licenses of `online_amt`, its weights and the port `piano-listener` in their own LICENSE files
  - Decided: the weights are in the repository through Git LFS and served by our own page, apart from our MIT license, with [their own notice](public/network/NOTICE.md). No code comes from the port. See [docs/LICENSES.md](docs/LICENSES.md)
- [x] Run the network with ONNX Runtime Web in a worker, on live sound
  - Checked in Chrome with recorded piano tones as the microphone: it answers as the original on the same sound. Not yet seen: a real piano, and that it keeps up with live sound. On a busy laptop it did not (30 to 60 ms for each 32 ms), and sound was lost; on the same laptop when it was quiet, it did (15 ms)
- [ ] **Early:** measure the time for each 32 ms of sound on the Galaxy A15, for ten minutes, as phones slow down when warm. It must stay below 20 ms
  - The measurement is there: *Is this device fast enough?* on the page, see [README.md](README.md#is-the-phone-fast-enough). It asks that in each minute, 95 of 100 steps take less than 20 ms, with 1 thread as on GitHub Pages
  - It measures the network alone. Live, resampling and the onsets come on top: about 5 ms for each 32 ms on our busy laptop, 7 to 9 with the claps. So also look at *Computing* on the page while the piano plays, which counts everything
  - 👤 Missing: the numbers from the Galaxy A15. Paste the result here, then decide
- [x] Try to shrink the 55 MB without losing accuracy
  - Done: 28 MB (25 MB over the wire), as the weights are stored with 16 bits. It finds the same strikes, and is about as fast as before. Weights of 8 bits would halve it again, but change what is heard at low volume, and computing with them is slower on our laptop: see [docs/NETWORK-SIZE.md](docs/NETWORK-SIZE.md)
  - A measurement on the phone with either file counts; its result names the file by its size, and from now on by its SHA-256
- [x] Onset detector with the exact time of the strike
  - On recorded and computed strikes with known times, 95% of the errors are below 30 ms, mostly far below; see [docs/ONSETS.md](docs/ONSETS.md). Not yet seen: a real piano and real claps in a real room, over the microphone of a phone. That comes with the recordings below
- [x] Tuning: measure how far the piano is off, and correct it
  - *Is the piano in tune?* on the page asks for five keys. On recorded tones shifted by known amounts, it is right within 2 cents. It matters early: the network misses a fifth of the keys at 20 cents, and at 100 cents hears the neighbouring ones; corrected, it hears as many as before. See [docs/TUNING.md](docs/TUNING.md)
  - The same five keys set a fixed gain for a soft piano, before the network only
  - Not yet seen: a real old piano, whose keys are off by different amounts. That comes with the recordings below
- [x] Decision *right / wrong / not sure* from the expected tones, with a strict threshold for "wrong" and a relaxed one for "right"
  - *Right, wrong or not sure?* on the page: choose the expected keys, and see the verdict. All inputs give the events of `src/input/played.ts`
  - Measured on made-up answers from recorded tones, on two pianos which were held out ([docs/DECISION.md](docs/DECISION.md)). **Met there:** no right single tone called wrong in 2240 while nobody talks; wrong ones accepted in 1 of 116. **Not met:** 1 in 12 right tones gets "not sure" (mostly the softest); 1 in 40 is called wrong while somebody talks
  - **Two hands are not good enough:** right answers get "not sure" in almost every second case, and a key too many is accepted in every third, as the network does not hear all keys of a chord. For step 4, or plan B
  - Not yet seen: a real piano, a real room, children. That comes with the recordings below
- [x] The keys of the computer, with the same events
  - *Without a piano* on the page: the letters lie like a piano by their place, so the German and Croatian keyboards work too; the space bar is a clap; and there is a small piano for the fingers. No microphone and no network needed
  - Each event tells its `source`, as these keys do not count for the stars of reading and songs. All inputs share the clock of `src/input/clock.ts`
  - Checked in Chrome on the computer, with simulated keys and fingers. Not yet seen: real fingers on the Galaxy A15

### Clapping

- [x] Features of a clap (attack, decay, brightness, noise) in the 50 ms after an onset
  - Seven numbers for each onset, on the page in *Details for developers*. Compared on recordings of real claps from 46 people, talking in three languages, the piano, knocking and more, which are not in the repository: [docs/CLAPS.md](docs/CLAPS.md) tells how to get them, and which part is held out for the final check of the classifier
  - They separate the piano well, but talking not well enough yet: with a simple rule, 8 to 14 false claps in a minute of reading, or 3 to 5 with the strength of the onset, where the goal is below 1. Finger snaps, typing and doors stay close to claps
  - Not yet seen: claps of children, our room, and the microphone of the Galaxy A15. That comes with the recordings below
- [x] Classifier *clap / piano / something else*; pause of 90 ms after a clap
  - *What do you want to play?* on the page: the piano or clapping. Claps are the shared events, and *Right, wrong or not sure?* answers them. The formula is trained by `tools/claps/train.mjs`; see [docs/CLAPS.md](docs/CLAPS.md)
  - On recordings of held-out people. **Met there:** 5 of 480 claps missed while nobody talks, 8 of 480 while somebody counts 14 dB softer than the claps; 6 false claps in 18 minutes of clapping and counting
  - **Not met:** 31 of 480 missed if the voice is only 8 dB softer; 2.6 false claps in a minute of counting *without* clapping. The latter is 0.6 if the level of the claps is known (next task) and the voice is 12 dB softer
  - Tapping on the table counts only about 6 times in 10. Even within the goals, about every fifth phrase of eight claps has an error: the games have to forgive one
  - Not yet seen: claps of children, our room, the Galaxy A15, and how much softer the child's voice is. That comes with the recordings below. The held-out part is used up
- [x] "Hello, hands!": the level from four claps
  - *Hello, hands!* on the page asks for four claps and keeps their level for one sitting (two hours), for one child and one microphone. After three tries it goes on without; if the claps get softer later, the level follows
  - On the recordings for study, with claps as uneven as people really clap: the level from four claps is as good as the true one. It hides 1 clap of 832 while nobody talks, and brings the false claps while counting from 2.1 to 0.5 a minute, if the voice is 12 dB softer than the claps; at 6 dB softer only to 1.3. See [docs/CLAPS.md](docs/CLAPS.md#hello-hands)
  - Checked in Chrome with recorded claps as the microphone. Not yet seen: children, who may clap less evenly, our room, and the Galaxy A15. That comes with the recordings below

### Test page and recordings

- [x] Page which shows live: the tones heard, their certainty, claps, the level, the delay, the load of the processor
  - One page, `src/testpage.ts` with `src/live/`: the live view first, then the preparations, trying out, the measurement of the speed, and the details for developers folded away. It also notices a microphone which sends only zeros
  - No browser tells the load of the processor. The page shows the computing time for each 32 ms, the share of steps over 20 ms, and the sound which waits or was lost
  - Checked in Chrome on the computer, in the sizes of the Galaxy A15 (upright and sideways), a tablet and a computer, with recorded piano tones and computed claps as the microphone. Drawing the page made a step at most about 1 ms longer in the last runs, within the noise of a busy computer. Not yet seen: the page on the real phone, at a real piano
- [x] Recording tool: gives a task ("play C D E", "play a wrong tone", "clap and count aloud"), and saves the sound with what was asked. Only when an adult starts it
  - *Record at your piano* on the page, or `record.html`: 49 tasks in 8 parts, the most valuable first. The keys light up, also those of the mistakes. What the tasks can show, and the format of the files for `npm run evaluate`: [docs/RECORDINGS.md](docs/RECORDINGS.md)
  - Checked in Chrome on the computer, with a WAV file as the microphone. Not yet seen: the Galaxy A15, a real call in the middle, and a real microphone
- [ ] 👤 Record at your piano: each key once; short tunes, right and with mistakes; two hands; clapping, also with counting aloud, talking and noise in the room. If possible on each device
  - The page above leads through it, on any number of days: parts 1 to 3 (11 minutes) are the most valuable, 1 to 6 take 21 minutes, all 34. The steps are in [docs/RECORDINGS.md](docs/RECORDINGS.md#how-to-record)
- [x] Keep the recordings out of the public repository if voices can be heard
  - All recordings lie in `recordings/`, which git ignores. `npm run recordings:publish` copies chosen ones without voices to `test/recordings/`, after a person has listened to each, with a label that names no device and no time of the day. A check runs before each commit and in `npm test`: [docs/RECORDINGS.md](docs/RECORDINGS.md#what-may-be-published)
  - For `npm run evaluate`: on the computer, it reads `recordings/**/*.json` with the WAV files beside them, `voices/` too; in the tests, `test/recordings/`, which is still empty. Published labels have the same format with fewer details; `recordedAt` is only the day
- [x] `npm run evaluate`: prints the table of goals (§9) from the recordings; also runs in the tests
  - It reads `recordings/`, packed or unpacked, and lets the recognition of the game listen. For each goal: *met*, *not met* or *too few cases to tell*, for each device, with and without voices, and for two hands; then each error with the file and the second. See [docs/RECORDINGS.md](docs/RECORDINGS.md#the-evaluation)
  - Checked on made-up recordings only: 15 of recorded and computed tones and computed claps, with the network, where it found the errors which we had put in. **Real recordings are missing**, so it says nothing about the goals yet
  - The published recordings, once there are some, must not get worse than noted in `test/published-results.json`

### Gate 0

- [ ] The goals of §9 are met for **single notes and claps** on the computer and on the Galaxy A15, with the acoustic piano
- [ ] We know the numbers for **two hands**, even if the goals are not met yet
- [ ] The network keeps up with live sound on the Galaxy A15
- [ ] Otherwise: plan B (record each key of the piano once and compare), then test again. If only the phone is too slow: a smaller network, or plan B alone on phones

## Step 1: One real level

*Hot Cross Buns*, from the first tap to the concert.

### Music

- [x] Format of a song: ABC notation plus phrases, fingers, tempos, source and rights
  - How to write one: [songs/README.md](songs/README.md). Each line of music is one phrase; the world, the level and the slow tempo are in lines with `%%piano-fox:`, all else is plain ABC 2.1
  - `readSong` in `src/music/song.ts` gives what the child plays, with repeats written out and ties joined, and `written` for drawing. Incomplete bars, wrong ties and missing sources are errors with file, line and column. Range, playable fingers and the 70 years are left to the tests for each song
  - The parser is our own, not that of `abcjs`: it has to refuse what is unclear instead of skipping it, and leaves the choice for the drawing open. Each note knows its characters in the text, and `abcjs` tells the same (`startChar`, `endChar`), so its notes on the staff can be found
  - On three made-up songs, `abcjs` 6.7.3 read the same keys, times and repeats as we, and warned only of `%%piano-fox:`. Only its playback strikes a key again which is held within a changing chord (`[C-E] [CF]`), so do not take the times from there
- [x] Check `abcjs`: correct engraving, single notes can be found and animated. If not, use VexFlow
  - Decided: `abcjs`. It engraves all that the songs need, with small faults in chords, and needs much less code of ours than VexFlow. Reasons, faults and measurements: [docs/ENGRAVING.md](docs/ENGRAVING.md)
  - `Staff` in `src/music/staff.ts` draws phrases at a given width and size, and tells the place of each note, line and bar line. Colour, hiding and moving survive drawing again. To look at it: `notes.html`
  - Checked in Chrome on the computer, with the built page. Not yet seen: the Galaxy A15, Firefox and Safari
- [ ] Staff on the screen in the sizes for computer, tablet and phone (§7)
  - Built: `planScreen` and `planLayout` in `src/music/layout.ts` decide, `Sheet` in `src/music/sheet.ts` draws and turns over. Reasons and measurements: [docs/ENGRAVING.md](docs/ENGRAVING.md#on-each-screen). Checked in Chrome on the computer, in the sizes of all devices
  - The rhythm on one line for Hurdles is there: `rhythm` of `Sheet` and `Staff`. For clapping, it also fits on an upright phone, up to world 3
  - For the concert with both hands on a phone, the next line cannot be seen in time (`Layout.ahead`): decide in steps 3 and 4 whether the music waits there
  - 👤 Missing: put the Galaxy A15 on the music stand, open `notes.html`, *Show it as in the game*, and say whether the notes can be read from there, also by the children. The sizes are three numbers at the top of `layout.ts`
- [ ] Piano sound for the game (CC0), tuned to the child's piano (`playbackRateFor` in `src/hearing/tuning.ts`)
  - Built: `GamePiano` in `src/sound/piano.ts` plays keys, chords and phrases from E2 to A5 at exact times, stops at once, and tells when all is quiet. Ten recorded tones of a grand piano in one file of 602 kB; if it cannot be loaded, computed tones. How to use it, reasons and measurements: [docs/SOUNDS.md](docs/SOUNDS.md)
  - Measured on what Chrome computes: in tune within 1.2 cents, struck within 0.5 ms, all keys equally loud within 3 dB, on an imagined phone within 4 dB; chords never too loud. Our network heard 253 of the 263 strikes of the made-up music. The built page was also tried in Firefox
  - For the task about listening below: `playing.quiet` comes when the loudspeaker is silent, but knows nothing of the echo of the room
  - 👤 Missing: nobody has heard it yet. Open `sounds.html` on the Galaxy A15 (a link is at the bottom of the test page, in *Details for developers*), then with headphones, and listen:
    1. *Low and high in turn*, *All keys*: are the lowest keys loud enough on the phone, and are all equally loud? Does any key sound different from its neighbours, or false, above all between G♯2 and A2?
    2. *Chords* and *A phrase*: does anything rattle, crackle or sound distorted at full volume?
    3. *■ Stop* in the middle: is it silent at once, without a click? Do tones end naturally, neither cut off nor blurred?
    4. *As your piano was measured*, next to your piano (measure it first with *Is the piano in tune?*): does the same key sound equally high on both?
    5. *Computed tones*: good enough for when the file cannot be loaded?
- [x] Tests for each song: complete bars, range, fingers, source and rights
  - `npm run song -- songs/<name>.abc` tells what is wrong in one song, and what a person must still check; `npm test` checks all of them. The rules, and how to write an exception: [songs/README.md](songs/README.md#what-is-checked). The numbers: `tools/songs/worlds.ts` and `reach.ts`
  - How far a child reaches is an estimate from the table of Parncutt et al. (1997) and the hands measured by Boyle et al. (2015); the time to move the hand is our judgement. 👤 Try both with the hands of the children, and change the numbers
  - Our reading of §6, to be changed if it was meant otherwise: "two notes at a time" in world 2, level 1 means that two new notes are learned at a time, not that two are struck together. So chords begin in world 4
  - Not checked: what is new in each level, as the songs may still be exchanged; `npm run song` asks a person instead
- [x] Write out *Hot Cross Buns*
  - `songs/1-01-hot-cross-buns.abc`: the version of three tones, in four phrases of two bars, 80 beats a minute for the first star and 108 for the second. All 17 tones are those of two editions of 1922 and 1928, seen as scans and compared tone by tone
  - Changed: every note is twice as long, so there are no eighths. The long tone at the end of a line is a half note and a half rest, as whole notes come in level 2; so the half rest is now new in level 1 (§6). If a rest is too much for the first song, write `C4` instead of `C2 z2`
  - 👤 Decide on the rights: no older print of these three tones was found, though one of 1909 has the rhythm. The author of both books, S. N. Coleman, died only in 1961. The books call it "a well-known favorite" and count it among the folk songs, apart from the author's own ones; our use rests on that. In the USA, both prints are old enough
  - `src/music/songs.ts` finds the songs by the names of their files and loads each when it is asked for. `notes.html` and `sounds.html` show and play them
  - `node tools/sounds/check.mjs --songs` lets the game listen to its own piano playing them: at both tempos, also as through the loudspeaker of a phone, its decision says "right" to all 17 strikes. With the plain limit of 0.5, without knowing the expected key, the network alone misses one strike in three of the four, not always the same

### Rules (without any graphics)

- [x] The four kinds: waiting, in time, echo, free (§3)
  - `src/judge/`: `Judge` gets what was played and the time, and tells what happened and what is next. How to use it, and where the next tasks fit in: [docs/JUDGE.md](docs/JUDGE.md)
  - Our reading of §4: a song stops at the first note which is not right, also at "not sure", while a rhythm goes on to its end and tells all mistakes. `stopsAt` changes that
- [x] Judging the time: a quarter of a beat, never stricter than ±120 ms; take out the constant delay
  - `Timekeeper` in `src/judge/timekeeper.ts` learns the delay and the tolerance between two tries: [docs/JUDGE.md](docs/JUDGE.md#the-time). How fair it is to made-up children, and all that is assumed: [docs/TIMING.md](docs/TIMING.md)
  - For the next tasks: until the delay of a way to play is known, right phrases are told "off" in 4 to 5 of 10 cases. So the first phrase must not count as a mistake; or let the child clap along before it, as in *Listen*
  - For the sessions: keep `Timekeeper.state` for each child on each device. For the page for the parents: `setWider`
  - Not yet seen: real children and the Galaxy A15. The delays at the start (`DELAY_AT_START`) are guesses. Loudspeakers over Bluetooth may be later than the 200 ms which we believe
- [x] Repetition as a state machine (§4): stop, isolate the note, count in, repeat; slower, shorter, more help, and the help taken away again
  - `Repetition` in `src/judge/repetition.ts` for songs, phrase by phrase and in the concert; `Rounds` in `rounds.ts` for reading and ear games; `distanceOf` in `distance.ts` tells how far off a tone was. How to use them, and all choices which §4 leaves open: [docs/REPETITION.md](docs/REPETITION.md)
  - For the next task: "not sure" belongs into `onPlayed`, where there is a note
  - For the sessions: keep `state` after each change. For the page for the parents: `skip`
  - Not seen yet: real children. Whether three excused tries, six mistakes before the offer and the order of the help are right, only they can tell
- [x] Repetition for clapping, with "too early" and "too late"
  - `RhythmRepetition` in `src/judge/rhythm.ts`, with `echo` for Woodpecker; what it shares with songs is in `ladder.ts`. How to use it, all choices and the numbers: [docs/REPETITION.md](docs/REPETITION.md#clapping)
  - For the games: the fox stumbles only if `isForgiven(verdict)` is false. For the task about listening: nothing may reach `ClapFinder` and `ClapLevelFollower` while the woodpecker knocks or the game speaks. When the level is lowered: `setTooSoft`
  - Computed, not measured with children: of right phrases of eight, 10 to 12 in 100 still get a mistake counted, 6 or 7 of them for claps too early or too late; without forgiving, 25 to 28. If children count nearly as loudly as they clap, it is 30, and knowing when a clap is expected would help
  - Forgive one clap missing or too many in a phrase of eight: even within the goals of §9, the detector makes such an error in about one phrase of five (§4)
  - A phrase in which `ClapLevelFollower` lowered the level is asked for again without counting a mistake, as its first claps were not heard (§9)
- [x] Hesitating on the first tries; counting eighths below 80 beats a minute
  - On the first two tries of a phrase, the beat waits up to 4 seconds for a late tone and goes on from it. Such a try is neither won nor a mistake; after two, the tempo drops. All choices: [docs/JUDGE.md](docs/JUDGE.md#hesitating) and [docs/REPETITION.md](docs/REPETITION.md#hesitating)
  - `Count` in `src/judge/count.ts` has the ticks and what one says to them, also in 3/4, 6/8 and after an upbeat
  - For the tick and the visible beat: use `Pulse` in `src/judge/pulse.ts`. It never shows more than the note which was not answered yet. At the news "wait", take back the ticks which are already planned
  - For "not sure": the beat now waits 4 seconds, so more noise falls into it. Whoever leaves a tone out while somebody talks is "not sure" each time, without a limit
  - Not seen yet: real children. Whether 4 seconds and two tries are right, only they can tell
- [x] "Not sure" asks again and never counts as a mistake
  - The rules for songs, reading and ear games, and clapping, how each was chosen, and the numbers: [docs/REPETITION.md](docs/REPETITION.md#when-we-are-not-sure). **They change DESIGN.md §4, please object if you disagree:** the music goes on over a tone which was not clear, and in the next try only such tones have to be clear; and a tone of which nothing was heard is no mistake the first time
  - Why the second one: of the right tones which the microphone fails to recognize, most are not heard at all, and that counted as a mistake. Computed, almost every second right phrase of eight was hit; now it is every ninth, and 1 in 140 without the softest tones
  - For the games: ask `isExcused(verdict)` before the fox stumbles, and show `step.unclear` and `step.trouble` without any blame; the words are in `TROUBLE_TEXTS`. At the offer with `why: "not sure"`, suggest "Hello, piano!", the keys of the computer, or a break
  - If a child only waits in a reading game, the rules cannot tell whether it thinks or plays too softly: the game may ask after some time
  - Open until world 4: eight chords in a row still take about six tries, and whoever leaves out one hand each time at another chord may win. Not seen yet: real children, and how softly they play
- [x] Tests with made-up events, above all: **a missed tone never moves on**
  - What is promised for any input, and what does not hold today: [docs/REPETITION.md](docs/REPETITION.md#what-holds-for-any-input). In `test/promises.test.ts`, `chance.test.ts` and `events.test.ts`, for songs, the concert, clapping, reading and ear games
  - For the robot below: `test/game.ts` plays all rules as a game will, and tells from the events alone what was really played; `test/children.ts` has the children
- [ ] The game does not listen while it plays; low, soft tick, but above A5 (about 960 Hz, §8), told to `Evidence.addTick`; visible beat
  - Done and tested with recorded and computed sounds: [docs/BEAT.md](docs/BEAT.md). `Air` tells who has the turn, plans the ticks and learns from them how late the game hears itself; `createBeatView` shows the beat. A game has only to use them
  - 👤 Missing: try `beat.html` on the Galaxy A15 next to the piano, five minutes, [step by step](docs/BEAT.md#what-only-a-real-piano-can-tell). Is the tick loud enough, and softer than the piano and the claps?
  - `Timekeeper` starts from the delay which `Air` measured, for loudspeakers over Bluetooth which are more than 0.2 s late

### Fox and games

- [x] 👤 Choose the look of the fox from two or three sketches
  - Decided on 2026-12-28: `dev/fox.png`, in ink and watercolour. It is also the icon and the favicon. The 3D model `dev/piano-fox-rigged.blend` is a tool of development only: the game gets sprites, and renders nothing in 3D
- [x] The look of the fox as sprites: from the painting and the model to a picture in the game; the standing fox; the icons
  - [docs/FOX.md](docs/FOX.md): the parts of the painting itself are moved by the skeleton of the model, so the look is that of the painting, and the paint does not flicker. One command makes a movement: `tools/fox/make.py`. Format and playing: `src/game/sprite.ts`, `foxpictures.ts`; the colour of the fur: `coat.ts`; to look at it: `fox.html`
  - Tried on the action *Walk* of the model, which is not in the game. Checked in Chrome on the computer, with the built page in a sub-directory. Not yet seen: the Galaxy A15, Firefox and Safari
  - Limits: the fox is always seen from the side. Closed eyes and an open mouth are painted by `tools/fox/face.py`
- [x] The movements of the fox: run, jump, stumble, dig, cheer, yawn, and a quiet breathing while it stands
  - They follow motion capture or the literature, for foxes or else dogs, and cite it (§7). The actions in the model are of unknown origin, so do not ship them
  - Sprites in `public/fox/`. The run follows measured dogs, the jump and the breathing partly, the beginning of the stumble and the length of the yawn, too; digging and cheering are made up, as nothing was measured. The table is in [docs/FOX.md](docs/FOX.md#the-movements), with what a game has to do so that the fox lands on the beat and its paws do not slide
- [x] The frame for games: a game gets the notes and the verdicts, and only draws
  - How to write a game, with an example, and what we measured: [docs/GAMES.md](docs/GAMES.md). `games.html` tries it out with a very plain game and all kinds of rules; the computer can play by itself
  - The landscape of world 1 is there, 152 kB in five files, made from the painted layers by `tools/meadow/make.py`
  - Checked in Chrome on the computer, in the sizes of all devices. Not yet seen: the Galaxy A15 itself, a real piano, Firefox and Safari
  - With two staffs, the fox is small (31 to 39 pixels), so that it covers nothing. To be looked at again for world 3
- [x] The pictures of the user, for the game: things, animals and poses of the fox
  - How a game shows them, with sizes and anchors: [docs/PICTURES.md](docs/PICTURES.md); the poses `listen`, `detective` and `wobble`, and the new `cheer`, `yawn` and `stumble`: [docs/FOX.md](docs/FOX.md#the-painted-poses)
  - 👤 Look at `fox.html` and `games.html`: do the sizes of the animals beside the fox please, and the fox which wobbles at a wrong tone?
- [ ] **Stepping stones**
  - `src/games/steppingstones.ts`, to be tried on `games.html`. What one sees, and how to exchange the pictures: [docs/GAMES.md](docs/GAMES.md#stepping-stones); which notes come: [docs/REPETITION.md](docs/REPETITION.md#notes-drawn-by-lot)
  - Without a microphone, there are keys on the screen, in all games but the clapping ones. They never tell which key is right
  - Heard from three of four recorded pianos through the real network (`tools/game/listen.mjs`); the loud E4 of the fourth is hardly recognized, which is due to that recording: [docs/GAMES.md](docs/GAMES.md#what-we-measured)
  - Right tones were told as wrong after a missed tone and when the computer was busy. Now rather a mistake is told late than a right tone called wrong; the price is in [docs/REPETITION.md](docs/REPETITION.md#a-tone-which-we-missed). 👤 Watch with the children: do they leave out notes, or repeat the last key, without noticing it?
  - 👤 Missing before the box is ticked: a real piano, the Galaxy A15, children
  - The stone and the splash are the painted ones now
  - The river and the water lily are still painted by a program. **Decided:** they are under CC BY 4.0, as all other pictures
- [ ] **Hurdles**
  - `src/games/hurdles.ts`, to be tried on `games.html`, also on a phone held upright. Where things stand and why, and what we measured: [docs/GAMES.md](docs/GAMES.md#hurdles)
  - The fox leaps by itself when the note is due, as a clap is answered only about 0.24 s later. 👤 Watch with the children: do they read, or do they only follow the fox?
  - The song of level 1 has no eighths. For the small hurdles, choose *World 3* as the music
  - 👤 Missing before the box is ticked: children who clap in a room, and the Galaxy A15
- [ ] **Hide and seek**
  - `src/games/hideandseek.ts`, to be tried on `games.html`, also on a phone held upright. How it works and what we measured: [docs/GAMES.md](docs/GAMES.md#hide-and-seek); which tones call, and who wins: [docs/REPETITION.md](docs/REPETITION.md#calls-drawn-by-lot)
  - Made anew and much simpler on 2026-12-29, as the user found the first version too chaotic: eight burrows, one tone, a guess, four short phrases
  - 👤 Missing before the box is ticked: children, a real piano with a real loudspeaker and microphone, and the Galaxy A15. Watch whether they understand without reading that a burrow belongs to a key, whether they find the octave on a real piano by the arrow alone, whether guessing among eight is fun or too long, and whether a tone of 0.5 s is long enough
- [ ] **The run**
  - `src/games/therun.ts`, to be tried on `games.html`, also on a phone held upright. How it shows tone and time as two things, and what we measured: [docs/GAMES.md](docs/GAMES.md#the-run)
  - The song of level 1 has no eighths. For quick notes and two staffs, choose *World 3* as the music
  - 👤 Missing before the box is ticked: children at a real piano, and the Galaxy A15. Watch whether they understand without words that the flower means the key and the paw print the time, and whether they read, or only follow the fox
- [ ] Listen, and the concert
  - `src/games/listen.ts` and `concert.ts`, to be tried on `games.html`. What one sees and hears, why the band only plays after the song, and what we measured: [docs/GAMES.md](docs/GAMES.md#listen)
  - For the screen of the level: `openGame` gives out what was played with `onWon`, and `starsAfter` in `src/game/stars.ts` tells the stars; [how we read the rules](docs/GAMES.md#the-stars). Open the concert with `kept.time` of an earlier sublevel, so that the delay is known
  - 👤 Listen to the band: nobody has heard it yet
  - 👤 Missing before the box is ticked: children at a real piano, and the Galaxy A15. Watch whether three times is too long for *Listen*, and whether the friends distract from the notes
- [ ] The help: keyboard picture, hands with fingers, the tone heard last
  - It is in all games, to be tried on `games.html` with *As after five mistakes*. Which help in which game, how a new game gets it, and what we measured: [docs/GAMES.md](docs/GAMES.md#the-help)
  - 👤 Missing before the box is ticked: children at a real piano, and the Galaxy A15. Watch whether they find middle C on the piano by the picture, whether they understand the finger on the hand, and whether the corner distracts them
  - Missing, on a quiet computer: the corner and the picture of the keys with the real network. Only a stand-in which hears nothing was tried
  - Open: the fox was said to cover the finger number of the next line's first note while it waits. With *Hot Cross Buns*, on four sizes of screens, it did so only in passing, never while it stood. If you see it, note the song and the device
  - The hands are drawn in code, `src/game/hands.ts`. **Decided** on 2026-12-29: they stay as they are

### Around it

- [ ] "Hello, piano!" with five keys (what to ask next is in `src/hearing/hellopiano.ts`), and "Hello, hands!" (what to ask next, and when to give up, is in `src/hearing/hellohands.ts`; what to keep, in `clapstore.ts`)
  - Both are there, to be tried on `games.html` with *Hello, piano!* and *Hello, hands!*. What they show, how the screen of the level opens them, and what we measured: [docs/GAMES.md](docs/GAMES.md#hello-piano-and-hello-hands)
  - Not seen again: with a piano 30 dB softer, "Stepping stones" once called a right tone wrong. We still do not know why it happened
  - Open: in one of 26 more trials with that piano, one tone was not heard at all, though struck again and again; in the other 25, all were right. `tools/game/hello.mjs` now prints what was heard if either happens ([docs/GAMES.md](docs/GAMES.md#hello-piano-and-hello-hands))
  - 👤 Missing before the box is ticked: children, a real piano and a real microphone, and the Galaxy A15. Watch whether they find the key without reading, whether they wait until the fox has played, and whether they clap when the hands clap. Try it in Firefox and Safari as well, also with the microphone refused
- [ ] Screen of the level with its six sublevels, each repeatable; pause
  - It is what opens at `index.html`; the test page is now at `test.html`. What opens what, how the child plays, what is kept, and where the next two tasks begin: [docs/LEVEL.md](docs/LEVEL.md)
  - Played in Chrome from the first screen to the end of the concert, by `tools/game/level.mjs`: [what was tried](docs/LEVEL.md#what-was-tried)
  - 👤 Missing before the box is ticked: children, a real piano, and the Galaxy A15. Watch whether they find the next step without reading, whether they find the way back after a pause, and whether the button in the corner tempts them to press it. Try a real call in the middle of a game
  - Decided by the user on 2026-12-29: the sublevels open one after the other, and only the real piano earns stars, not the keys of the computer or the screen
- [ ] Keep the screen on; first tap to start the sound
  - `src/screen.ts` and `src/sound/start.ts`. When the screen may turn off, what counts as a tap in which browser, and what was tried in Chrome by `tools/game/awake.mjs`: [docs/LEVEL.md](docs/LEVEL.md#the-screen-and-the-sound)
  - 👤 Missing before the box is ticked: the Galaxy A15, a real call in the midst of a game, Safari on an iPhone or iPad, and Firefox. Watch whether the screen stays on, whether the first tap is enough for the sound, and whether a tap brings the sound back after the call
- [ ] Spoken instructions in one language, provisional voice
  - In English, by a program on our own computer, whose voice is in the public domain. 29 phrases of about two words (wish of the user, 2026-12-29), 0.13 MB. `npm run voice` makes them from `says` in `src/texts/en.ts`, and a test tells when they no longer fit: [docs/VOICE.md](docs/VOICE.md)
  - What the fox begins, it says to its end, and the game waits for it; the same phrase rests for a while; it can be heard again and switched off. In the browser, with the former long texts, the game took none of its own voice for a key or a clap of a silent child, and heard 7 of 12 keys which were struck while the fox spoke; none was called wrong
  - The user listened to a sample of 19 texts and finds the voice ok (2026-12-29). The 25 present files, nobody has heard yet
  - 👤 Missing before the box is ticked: children, a real loudspeaker and microphone in a room, and the Galaxy A15. Watch whether a child who cannot read finds the first tap, whether the fox is as loud as the piano, and whether it speaks too often
- [x] Robot which plays the level, with and without mistakes, as a test
  - `test/robot.test.ts` plays the whole level as eleven kinds of children and seven kinds of nonsense, with the real rules and what is stored, in `npm test`; `npm run robot` plays it in Chrome, by hand. What it promises, what it found, and why CI does not run Chrome: [docs/LEVEL.md](docs/LEVEL.md#the-robot)
  - For the next levels: `SONG` and `LEVEL` in `test/robot.ts` are those of level 1. After a change of the rules, let it play with more seeds: `ROBOT_SEEDS=40`

### Gate 1

- [ ] 👤 The children play the level on their own piano, and **want to play it again**
- [ ] 👤 Write down where they got stuck, were bored, or were told "wrong" unjustly
- [ ] Change DESIGN.md accordingly before going on

## Step 2: World 1, the meadow

### Sessions and progress

- [x] Sessions as in `../learn-by-boxing/src/storage.ts`: name, colours of the fox, last played, delete (§11). Then give the child to `src/hearing/clapstore.ts`, as each claps with another loudness
  - 25 foxes, told apart by fur, scarf and a sign; asked only from two children on; what was stored before is the first child's: [docs/SESSIONS.md](docs/SESSIONS.md). Not yet seen with children or on the phone
- [x] Save after each phrase; continue at the same phrase
  - Also when the browser is killed, or an old tab plays on; an adult is told if nothing can be stored: [docs/SESSIONS.md](docs/SESSIONS.md#nothing-which-was-won-gets-lost). Not yet tried on the phone, in Firefox and Safari
- [x] Back up to a file and restore, replacing or merging
  - Behind *For an adult* and a sum; merging loses nothing of either side, in whatever order: [docs/BACKUP.md](docs/BACKUP.md). Not yet tried on the phone, in Firefox and Safari
- [x] Ask the browser to keep the data; explain the home screen on iPhone and iPad
  - After a game, and without a word; an adult sees the answer at *Back up & restore*: [docs/KEEPING.md](docs/KEEPING.md). Tried only in Chrome, which played the others. No iPhone, iPad, Safari or Firefox was tried
- [x] MIDI input for digital pianos, with the same events
  - An adult connects it in "Hello, piano!"; then no microphone and no download, and rhythms are played on any key: [docs/MIDI.md](docs/MIDI.md). Tried in Chrome with a virtual piano. No real digital piano, no Firefox, Edge or Android was tried
- [x] Version number of the saved data, and reading of older versions: [docs/WORLDS.md](docs/WORLDS.md#what-is-kept). There is still only version 1, so the steps are tried with made-up ones
- [x] Three stars, the third only on another day (§5): `src/game/stars.ts`, shown on the map and in the level
- [x] The morning round: choose old phrases by age and shakiness: [docs/SESSIONS.md](docs/SESSIONS.md)
  - Tried in Chrome by the computer, with the clock moved. 👤 Not tried yet: a child, a real piano, and the microphone
  - 👤 Decide: a phrase rests 1, 2, 4, 8, 16 or 32 days, by how steady it was. This is our own choice
- [x] End of a session after about ten minutes: the fox yawns: [docs/SESSIONS.md](docs/SESSIONS.md)
  - 👤 Decide: shall an adult choose 10, 15, 20 minutes or never, on the page for the parents?
  - Decided on 2026-12-30: the fox also says "Good morning!", "Time for a break!", "Which one was it?" (*Woodpecker*) and "Shh!" (*Sleeping bear*). They are there. 👤 Not heard by anybody yet
- [ ] Shorten the wait for a game with the piano: load and start the network while the child is still on the screen of the level
  - Measured in Chrome on the computer (one thread, load about 11 to 17, `tools/game/waiting.mjs`), from the tap to the game: 5.4 s with nothing in the cache at 10 MB/s, 0.9 s from the cache, 0.7 s for a second game. Not measured on the phone
  - Tried, but not finished: start the worker beforehand on the screen of the level, without the microphone, only if the next game needs the piano and one was measured before; `startHearing` then takes it, and it is ended for claps and in the background. After 4 s on that screen, a game began in 0.2 s instead of 0.7 s
  - Open: with an empty cache, 8 s on that screen saved only 0.8 s, for an unknown reason (the program of 15 MB was still loading). Not tried: a lost connection meanwhile, hearing a real piano so, and the memory of the phone

### Games

- [x] **Woodpecker**: [docs/GAMES.md](docs/GAMES.md), "Woodpecker". In all songs from 1-02 on
  - Played by the robot in all songs, and in Chrome by the computer. 👤 Not tried yet: real claps through a microphone, how the knock sounds, and a child
  - In all clapping games, the game now sounds a wooden knock instead of a piano key, but not in "Hello, hands!"
  - 👤 Decide: a new phrase "Which one was it?" for the three boards
- [x] **Fox detective**, case 1: the false tone: [docs/GAMES.md](docs/GAMES.md), "Fox detective", also how the next cases use it. In all songs from 1-05 on but 2-02
  - Played by the robot, and in Chrome by the computer. 👤 Not tried yet: a real piano, and a child
  - 👤 Decide: a thief counts only at the first suspicion, so that trying all keys does not win. Too strict? (`wins` in `src/judge/cases.ts`)
- [x] **Sleeping bear**: [docs/GAMES.md](docs/GAMES.md), "Sleeping bear". In the 12 songs which have at least two phrases with a rest to clap around; none in world 4
  - Played by the robot, and in Chrome by the computer. 👤 Not tried yet: real claps through a microphone, and a child
  - 👤 Decide: also in 4-05, 4-09, 4-10 and 5-10, where the bear would come only once in the song?
- [x] **The fox's own song**, with writing down what was played, and keeping it: [docs/GAMES.md](docs/GAMES.md), "The fox's own song", and [docs/SESSIONS.md](docs/SESSIONS.md), "The own songs". From 1-08 on, beside the way
  - Played by the robot, and in Chrome by the computer. The microphone was tried only on two recorded melodies, not in the running game: 90% and 94% of the tones were written; of several keys at once in both hands only 65 to 73%
  - 👤 Try at the real piano: does the turn end too early (4 s of silence)? Is each tone written, and none too many?
  - 12 songs are kept, and the oldest goes first, but not one with a heart (at most 11)
- [x] Choice between two games in a sublevel: [docs/WORLDS.md](docs/WORLDS.md#which-game-comes-when). Tried with stand-ins, until a second game is written. How to put one in: [docs/GAMES.md](docs/GAMES.md#into-the-levels)
- [x] The big adventure: the race against the hare: [docs/GAMES.md](docs/GAMES.md), "The race against the hare", and how the next adventures use it, "The big adventures"
  - Played by the robot, and in Chrome by the computer. 👤 Not tried yet: a child, a real piano, a real phone
  - 👤 Decide: only the last phrase decides whether the fox is ahead of the hare, or both arrive together

### World and story

- [x] Map of the world with its ten levels, and of all five worlds: [docs/WORLDS.md](docs/WORLDS.md)
  - When a world is won, a line reminds an adult of the backup (§11)
  - 👤 Not tried yet: a child, and a real phone
  - Each world has its own landscape, on the map, in its levels and in the games
- [ ] Landscape of the meadow, its animals and its band
- [x] The detective's notebook: clues, songs to play freely, and a heart for own songs: [docs/NOTEBOOK.md](docs/NOTEBOOK.md)
  - Tried in Chrome by the computer. 👤 Not tried yet: a child, a real piano, and the microphone
  - Decided on 2026-12-30: new words "Notebook", "Play freely" and "Give a heart". They are there
  - In 5-09 on an upright tablet, the finger number of one high note is cut off at the top, also in *Listen*
- [ ] The story of the meadow: one sentence and one picture before and after each level
- [ ] Songs 2–10 of world 1 ([list](#the-songs))
- [x] Page for the parents, with printing the songs: [docs/PARENTS.md](docs/PARENTS.md)
  - Tried in Chrome by the computer. 👤 Not tried yet: a real adult, a real printer, and printing from the phone
  - 👤 Decide: the button *Open levels* on the card *For an adult* still has no sum. It is now also on this page, behind the sum, so it could go from the card
  - In *The Entertainer* on paper, a finger number touches an accent (bar 4)
- [ ] Layouts for computer, tablet and phone, upright and sideways
- [x] Works offline, and can be installed on the home screen: [docs/OFFLINE.md](docs/OFFLINE.md)
  - Tried in Chrome on the computer, with the server stopped. 👤 Not tried yet: the Galaxy A15, a real home screen, GitHub Pages, iPhone and iPad
  - 👤 Decide: the first visit loads about 34 MB in the background without asking, also over mobile data. Or shall an adult start it?
  - 👤 Decide: shall an adult be told when all is there? That needs a new phrase

### Gate 2

- [x] The robot plays the whole world in every game
- [ ] A session moves from a tablet to a computer through a file, without loss
  - It does in Chrome, between two browsers of which one has the size of a tablet (`node tools/game/backup.mjs move`). 👤 Missing: a real tablet or phone
- [ ] 👤 A child gets through the world **without the help of an adult**

## Step 3: Worlds 2 and 3, the burrow and the river

- [x] Bass clef, and moving the hand
- [x] Grand staff on all devices, also on a phone sideways
  - All songs were drawn in Chrome in four sizes, and a script looked for what leaves its place or the width; about 20 pictures were looked at. What does not fit well: [docs/ENGRAVING.md](docs/ENGRAVING.md#turning-over). Not yet seen: the Galaxy A15
- [x] Eighths, upbeats, dotted quarters, F♯ and B♭
  - The robot plays all songs in the six first games: [docs/LEVEL.md](docs/LEVEL.md#the-robot). How the games take songs with two hands: [docs/GAMES.md](docs/GAMES.md#songs-with-both-hands)
- [ ] Recordings and goals for the low notes, down to G2 👤
- [x] **Climbing tree**: [docs/GAMES.md](docs/GAMES.md), "Climbing tree". In all songs from 2-03 on
  - Played by the robot in all songs, and in Chrome by the computer. 👤 Not tried yet: a child, and a real piano
- [x] **Echo valley**: [docs/GAMES.md](docs/GAMES.md), "Echo valley". In all songs from 2-05 on
  - Played by the robot in all songs, and in Chrome by the computer, once also through the microphone with a recorded piano. 👤 Not tried yet: a child, and a real piano
- [x] **Raft**, with the beat falling silent: [docs/GAMES.md](docs/GAMES.md), "The raft". In all songs from 3-04 on
  - Played by the robot, and in Chrome by the computer. 👤 Not tried yet: real claps through a microphone, and a child
  - 👤 Decide: is the last ride, 12 beats of which 8 are alone, too hard for the youngest?
- [x] **Mother and cub**, taking turns: [docs/GAMES.md](docs/GAMES.md), "Mother and cub". In all songs from 3-05 on, in worlds 4 and 5 also with both hands at once
  - Played by the robot, and in Chrome by the computer. 👤 Not tried yet: a child, a real piano, and the microphone
- [x] Mend in the common parts, found on the way: the keys to tap over the finger numbers, a wrong key in a chord, the box with the words, the picture of *Echo valley*, and loud and soft in the game's own sound
  - Left: on a phone sideways, a few quick phrases with both hands have no finger numbers any more (10 of 149; 17 with the bars of the browser), and some notes are 1 to 2 pixels smaller. Before, the keys lay over the music
  - Left: in the race, the maze and the rapids, the guests stay about 20 pixels high on a phone. Larger ones would need smaller notes
  - 👤 Try once more on the phone: the timing in long phrases. An unsteady child is now called "too late" less often. To undo it: `CLEARER = 3` in `src/judge/timekeeper.ts`
  - 👤 Listen: `ff` and `p` were measured, but nobody has heard them yet
  - Some numbers for 80 beats a minute in [docs/TIMING.md](docs/TIMING.md) no longer match the simulation, for an unknown reason
- [x] **Goose chase**: [docs/GAMES.md](docs/GAMES.md), "Goose chase". From 3-07 on, where it is its turn
  - Played by the robot in all songs, and in Chrome by the computer. 👤 Not tried yet: a child, and a real piano
  - 👤 Decide: the pace of an earlier day is shown only at the end, as a second goose, so that no clock presses
- [x] Fox detective, case 2: the missing tone: [docs/GAMES.md](docs/GAMES.md), "Case 2". In all songs from 2-07 on but 5-04
  - Played by the robot in all songs, and in Chrome by the computer. 👤 Not tried yet: a child, a real piano, and whether the knock is as loud as the piano
- [x] Fox detective, case 3: the false rhythm, clapped: [docs/GAMES.md](docs/GAMES.md), "Case 3". In all songs from 3-09 on but 5-08, which is too quick
  - Played by the robot in all songs, and in Chrome by the computer. 👤 Not tried yet: real claps through a microphone, and a child
  - Open: who only claps still skips the sublevel *Ear*, though this game could be clapped (`canPlay` in `src/progress/sublevels.ts`)
- [x] The big adventure: the badger's maze: [docs/GAMES.md](docs/GAMES.md), "The badger's maze"
  - Played by the robot, and in Chrome by the computer on all six sizes. 👤 Not tried yet: a child, a real piano, and the microphone
- [x] The big adventure: the rapids: [docs/GAMES.md](docs/GAMES.md), "The rapids". The river flows between the two staffs, so there is room for it on a phone, too; the sledge ride and the northern lights can do the same
  - Played by the robot, and in Chrome by the computer. 👤 Not tried yet: a child, a real piano, and the microphone
  - 👤 Decide: at the end, feathers lead to the snowy mountain. The story tells it only in world 4: is that too early?
- [ ] Landscapes, bands and stories of the burrow and the river
  - [x] The stories of the burrow, in English and German: [docs/STORIES.md](docs/STORIES.md). 👤 Not tried yet: a child, and listening to them
  - [ ] Those of the other worlds, then in all languages
- [ ] The 20 songs of worlds 2 and 3
- [x] Page for the parents: notes read quickly, notes mixed up, hard phrases

### Gate 3

- [ ] The goals for single notes are met from G2 to D5
- [ ] 👤 The children play a song from both staffs, with the hands taking turns

## Step 4: Worlds 4 and 5, the village and the mountain

- [ ] Recordings with two hands, right and with mistakes 👤
- [ ] Recordings and goals for the lowest notes of world 5, from G2 down to E2 (§6) 👤. `LOWEST_PLAYED` in `src/input/played.ts` is E2 now. On recorded tones of four pianos, all of 124 strikes from E2 to F♯2 were heard rightly ([docs/DECISION.md](docs/DECISION.md#the-low-tones-and-the-chords-of-worlds-4-and-5)); missing is the real piano
- [x] Chords: notes within 150 ms count as together; extra tones only when clearly heard
- [ ] Meet the goals for two hands, with plan B if needed. **Do this before the songs and the games**
  - Not met. By the microphone, a phrase of world 4 needs about 2 to 4 tries of right playing until each chord was clear, one of world 5 about 4 to 10: [docs/REPETITION.md](docs/REPETITION.md#two-hands)
  - 👤 Decide: is world 5 only for a digital piano, or may a key count as played which we often miss, as its tone hides in a lower one?
- [x] 6/8, ties, accidentals, sixteenths, syncopes, dynamics (shown only)
- [x] **Snowed tracks**: [docs/GAMES.md](docs/GAMES.md), "Snowed tracks". In all songs from 4-02 on
  - Played by the robot in all songs, and in Chrome by the computer. 👤 Not tried yet: a child, a real piano, and the microphone
  - 👤 Decide: the notes stand there without beams, as a beam would stay when its note is gone. Is that well to read?
- [x] **The mill**, alone and for two: [docs/GAMES.md](docs/GAMES.md), "The mill". In worlds 4 and 5, but not in 4-08, 4-10, 5-02 and 5-08, which have too few places for a clap
  - Played by the robot, and in Chrome by the computer, with taps instead of claps. **Not proven: claps through the microphone while the page runs.** In Chrome, each such try failed, mostly as the computer was too busy; outside of it, 96 made-up claps were never taken for a clear tone
  - 👤 Try with real hands at the real piano
  - 👤 Decide: where a song has too few rests, the game makes some up: a long note loses its last beat. Is that fine?
- [x] Mother and cub, together: built with taking turns in step 3. Each phrase comes in turns first, then side by side
  - 👤 Decide: in world 5, are these two rounds enough, or should each hand also play the whole phrase alone, as in *The run*?
- [x] Practising each hand alone before both together
  - In *The run*, by `eachHandFirst`. Not yet tried with a child; long songs of world 5 get three times as many phrases
- [x] Fox detective, case 4: the swapped bars: [docs/GAMES.md](docs/GAMES.md), "Case 4". In all songs from 4-06 on but 5-06 and 5-10
  - Played by the robot in 11 songs, and in Chrome by the computer. 👤 Not tried yet: a child, a real piano, and the real listening network
  - 👤 Decide: at a real piano, the child must tap the screen once for each riddle, to choose a witness. Is that fine?
- [x] Fox detective, case 5: the unknown song: [docs/GAMES.md](docs/GAMES.md), "Case 5". From 5-03 on, where it is its turn
  - Played by the robot in all songs from 5-03 on, and in Chrome by the computer. 👤 Not tried yet: a child, a real piano, and the microphone
  - 👤 Try with a child: does it know the songs by our 17 small pictures? They follow the words of the songs, so some may say nothing in another language
  - A phone held upright has to be turned, as three of the tunes do not fit
- [x] The big adventure: the sledge ride: [docs/GAMES.md](docs/GAMES.md), "The sledge ride"
  - Played by the robot, and in Chrome by the computer. 👤 Not tried yet: a child, a real piano, and the microphone
- [x] The big adventure: the concert under the northern lights: [docs/GAMES.md](docs/GAMES.md), "The concert under the northern lights"
  - Played by the robot, and in Chrome by the computer. 👤 Not tried yet: a child, a real piano, and the microphone
  - The robot which is not heard at 1 tone in 10 never gets past phrase 1 of 5-10. The common rules do this in long phrases, not this game: [docs/LEVEL.md](docs/LEVEL.md)
  - Open: on a phone sideways, one or two bars take only about a third of the width
- [x] Accompaniment by the band, in the concert and the big adventures, where no microphone listens: by MIDI and on the keys of the screen or the computer: [docs/SOUNDS.md](docs/SOUNDS.md)
  - Not with the microphone, also not with headphones: in our test with a recorded piano, the game heard mistakes which were none, unless the band was 50 dB softer
  - 👤 Listen: are the chords good, and is the band loud enough? Nobody has heard it yet
- [ ] Landscapes, bands and stories of the village and the mountain, and the end of the story
- [ ] The 20 songs of worlds 4 and 5

### Gate 4

- [ ] The goals for two hands are met on all devices
- [x] The robot plays all 50 levels in every game: [docs/LEVEL.md](docs/LEVEL.md). Every game can be won, and nothing blocks the way
- [ ] Long phrases still take long for a child who makes mistakes. *Mother and cub*, which now comes first in world 5, takes about 9 minutes there with a slip now and then, and 1¼ hours with many wrong keys; *The run* about 13 minutes and 1¾ hours
  - One cause is gone: a mistake takes back only one step of the help, not all (decided by the user on 2026-12-30). Before, it was 16 minutes and almost 2½ hours: [docs/REPETITION.md](docs/REPETITION.md)
  - What remains: a long phrase is rarely played without any mistake. Shorter phrases would be the next thing to try
  - Watch with children: who can play a phrase slowly but not at full tempo now goes to and fro between the two, and sees neither the keys nor the fox playing first
- [ ] 👤 Somebody who plays the piano has played all 50 songs, and finds them playable in this order

## Step 5: Release

- [ ] All languages, see [Languages](#languages)
- [ ] Final voices, own or CC0
- [ ] Names of the notes as a setting, in the texts and in the voices
- [ ] Accessibility: without telling red from green, large text, reduced movement
- [ ] Print the songs
- [ ] Try at least two other pianos, one of them digital 👤
- [ ] Borrow an iPhone or iPad and repeat the test of step 0 👤. Until then, the README says that Apple devices are untested
- [ ] Try the current Chrome, Edge, Firefox and Safari
- [ ] README with a picture, how to play, the privacy ("the sound never leaves the device") and the licenses
- [ ] Notices for the third-party software, the network, sounds and pictures
- [ ] Check that [docs/REFERENCES.md](docs/REFERENCES.md) is complete: every paper, dataset and idea of others in the code and in DESIGN.md, with working links
- [ ] Licenses: code MIT, our arrangements CC0
- [ ] Publish on GitHub Pages from a tag `v*`, as *Learn by Boxing*

## Languages

Asked for by the user on 2026-12-30. English is the original. How it works, and how to translate: [docs/LANGUAGES.md](docs/LANGUAGES.md).

### The choice

- [x] The texts for each language in a file of its own, and only the chosen one is loaded; a test tells what is missing in a language
- [x] At the very beginning, before all else, the player chooses the language. Each has its own name in its own script, so that nobody has to read another one
- [x] Later, a button with a globe on the main screen, as on a smart TV, opens the same choice
  - Both come by themselves with the first translation; with English alone, there is nothing to choose. Tried with made-up texts
- [x] Right to left for Arabic, and letters for all scripts
- [ ] A voice for each language, as far as there is a free one; without one, the words are only shown, and never spoken in another language
  - Prepared: a language without a voice is only shown, and `npm run voice -- --language …` makes the files as soon as a voice is described ([docs/VOICE.md](docs/VOICE.md#another-language-or-another-voice)). Done: German, French, Italian, Spanish, Polish, Turkish, Japanese, and Bosnian/Croatian/Serbian: [docs/VOICE.md](docs/VOICE.md#which-voices-speak)
  - 👤 Listen to all of them, and native speakers, too. A speech recognizer understood 25 to 28 of 28 phrases in each, but only 22 in Turkish. The user decided to keep it (2026-12-30)
  - The credits are at the end of the page for the parents (wish of the user, 2026-12-30): `src/credits.ts`
  - No voice: Chinese (nobody says whether it is a woman), Arabic and Albanian (only men), Hindi (conditions behind a login), Korean (none is free)

### The translations

- [x] Found on the way: the corner with the last tone was too narrow for "sol♯4"; the title of the map touched the next line in Arabic; Hindi words got hyphens; Chinese sentences were joined with a space, and left single characters on a last line
- [ ] Chinese: the quotation marks “ ” come from the Latin letters and look narrow
- [x] Found on the way: on an upright phone, "The pictures are loading" lay over the fox's phrase on the map, and on a phone held sideways over the note for an adult. Now only the ring stands there, and the note beside it

What is translated is what children and parents see. The pages for developers stay in English.

For **each** language:

1. one agent translates,
2. **another agent**, which did not translate, reviews all of it against the English and corrects it: the meaning, the grammar, whether a child of five understands it, the usual words of music lessons, and whether it fits on the screen of a phone,
3. 👤 a native speaker reads it. Until then, it says in the file that nobody has.

A file is committed only when it is reviewed.

| Language | File | Translated | Reviewed by another agent | 👤 Native speaker |
|---|---|---|---|---|
| German | `de` | [x] | [x] | [ ] |
| French | `fr` | [x] | [x] | [ ] |
| Italian | `it` | [x] | [x] | [ ] |
| Spanish | `es` | [x] | [x] | [ ] |
| Arabic (written from right to left; the music and the keys are not mirrored) | `ar` | [x] | [x] | [ ] |
| Chinese (simplified characters) | `zh` | [x] | [x] | [ ] |
| Korean | `ko` | [x] | [x] | [ ] |
| Japanese (for the child in hiragana and katakana) | `ja` | [x] | [x] | [ ] |
| Polish | `pl` | [x] | [x] | [ ] |
| Bosnian/Croatian/Serbian (one text for all three, in Latin letters) | `bcs` | [x] | [x] | [ ] |
| Hindi | `hi` | [x] | [x] | [ ] |
| Turkish | `tr` | [x] | [x] | [ ] |
| Albanian | `sq` | [x] | [x] | [ ] |

## The songs

**Each** song is done when:

1. its melody was compared with an old edition, and the source is written in its file,
2. its rights were checked: the authors died over 70 years ago, or it is traditional (§12),
3. our own arrangement is written, within the range of its world, with phrases, fingers and tempos,
4. its tests pass, and the robot plays it,
5. 👤 somebody played it on a real piano.

⚠ marks the songs whose rights need special care: their files need a line `%%piano-fox:rights` which says what was looked at.

**World 1** Songs 2 to 10 are written, each compared with a scan of an old print. Conditions 1 to 3 are met, and the tests of the songs pass; for all worlds, the robot and 👤 a real piano are missing. Nobody has listened to them yet. What is open stands at the song.

- [ ] 1 Hot Cross Buns (in step 1)
  - Conditions 1 to 3 are met, and its tests pass. Missing: the robot of step 1, and 👤 somebody at a real piano; 👤 the rights, see step 1
- [ ] 2 Au clair de la lune
- [ ] 3 Mary Had a Little Lamb
- [ ] 4 Kuckuck, Kuckuck, ruft's aus dem Wald
- [ ] 5 Go Tell Aunt Rhody
- [ ] 6 Hänschen klein
  - 👤 To decide: lines 2 and 4 end on E, as in the two old prints (*Lightly Row*, *Alles neu macht der Mai*). Many Germans sing C there: then write `C3 z` in bars 8 and 16
- [ ] 7 When the Saints Go Marching In ⚠
  - 👤 To decide: bars 3, 9 and 10 follow the print of 1929 and differ from what is sung today, for which no print before 1931 was found
- [ ] 8 Jingle Bells
  - The chorus of 1857 was another tune. Today's is from a print of 1916, and who changed it is not known
- [ ] 9 Largo from the New World
- [ ] 10 Ode to Joy

**World 2** All ten are written, as in world 1.

- [ ] 1 Summ, summ, summ
- [ ] 2 Alle meine Entchen
- [ ] 3 Twinkle, Twinkle, Little Star
- [ ] 4 London Bridge
- [ ] 5 This Old Man
  - 👤 To listen to: line 3 ("Nick nack paddy whack") keeps all tones of the print, but runs at half the speed of the others. Or leave some tones out?
- [ ] 6 Old MacDonald
- [ ] 7 Long, Long Ago
- [ ] 8 Jolly Old Saint Nicholas
- [ ] 9 Frère Jacques
- [ ] 10 The Surprise Symphony
  - 👤 To listen to: bars 7 and 15 have A and F instead of Haydn's C and F♯, which do not fit the range of world 2

**World 3** All ten are written, as in world 1.

- [ ] 1 Row, Row, Row Your Boat
- [ ] 2 Alouette
- [ ] 3 Sur le pont d'Avignon
- [ ] 4 Yankee Doodle
- [ ] 5 Skip to My Lou
- [ ] 6 Lullaby (Brahms)
- [ ] 7 Drunken Sailor
- [ ] 8 O Tannenbaum
- [ ] 9 Happy Birthday ⚠
- [ ] 10 Fuchs, du hast die Gans gestohlen

**World 4** Nine are written, as in world 1.

- [ ] 1 Lavender's Blue
- [ ] 2 Good King Wenceslas
- [ ] 3 Amazing Grace
- [ ] 4 Silent Night
- [ ] 5 Scarborough Fair ⚠
  - 👤 To decide: the file has the melody which Cecil Sharp printed in 1916. The one which most people know was in none of the five old editions we looked at, so we may not use it. Keep the old one, or take another song?
- [ ] 6 Auld Lang Syne
- [x] 7 Deck the Halls, after a print of 1919
  - Decided on 2026-12-30: in place of *We Wish You a Merry Christmas*, of which we found no print before 1935, and need one of 1930 or older
  - 👤 Try the fingers at the piano, above all the thumb in "Don we now … fa la la"
  - 👤 It is the only song of this world with *p* and *f*, which are new only in world 5. They are not judged. Keep them?
- [ ] 8 Greensleeves
- [ ] 9 Swan Lake
- [ ] 10 The Can-Can

**World 5** All ten are written, as in world 1. 👤 Try the leaps in the Musette, William Tell and The Entertainer first; and Morning Mood has lost its short sixteenths, as they come only in level 5.

- [ ] 1 Spring (Vivaldi)
- [ ] 2 Canon in D
- [ ] 3 Eine kleine Nachtmusik
- [ ] 4 Morning Mood
- [ ] 5 Für Elise
- [ ] 6 In the Hall of the Mountain King
- [ ] 7 Musette in D
- [ ] 8 William Tell
- [ ] 9 Minuet in G
- [ ] 10 The Entertainer

## Not planned

Accounts, a server, synchronization between devices, leaderboards, a shop, a level editor, judging how long keys are held or which finger plays.
