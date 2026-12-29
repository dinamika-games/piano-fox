# To do: from nothing to the full game

What has to be built for the full Piano Fox, in order. The *why* is in [DESIGN.md](DESIGN.md); the numbers in brackets, e.g., (§9), are its sections.

* Do the steps in order: each ends with a **gate**, and the next one starts only when the gate is passed.
* 👤 marks what a person has to do: play the piano, try with the children, decide.
* Within a step, the tasks are listed so that each needs only what stands above it.

| Step | Result | Status |
|---|---|---|
| [0. The ears](#step-0-the-ears) | We know that piano and claps are recognized on all devices | **Waiting for the user** 👤: all is built; missing are the speed on the Galaxy A15 and the recordings at the real piano |
| [1. One real level](#step-1-one-real-level) | *Hot Cross Buns*, complete, with four games | **Waiting for the user** 👤: all is built; missing are children, a real piano and the Galaxy A15 |
| [2. World 1](#step-2-world-1-the-meadow) | Ten songs, eight games, sessions, stars, the story | Not started |
| [3. Worlds 2 and 3](#step-3-worlds-2-and-3-the-burrow-and-the-river) | Left hand, then taking turns; five more games | Not started |
| [4. Worlds 4 and 5](#step-4-worlds-4-and-5-the-village-and-the-mountain) | Both hands; the last two games | Not started |
| [5. Release](#step-5-release) | Languages, voices, help, public page | Not started |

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
  - In English, by a program on our own computer, whose voice is in the public domain. 25 phrases of about two words (wish of the user, 2026-12-29), 0.13 MB. `npm run voice` makes them from `SAYS` in `src/texts.ts`, and a test tells when they no longer fit: [docs/VOICE.md](docs/VOICE.md)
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
- [ ] Version number of the saved data, and reading of older versions
- [ ] Three stars, the third only on another day (§5)
- [ ] The morning round: choose old phrases by age and shakiness
- [ ] End of a session after about ten minutes: the fox yawns
- [ ] Shorten the wait for a game with the piano: load and start the network while the child is still on the screen of the level
  - Measured in Chrome on the computer (one thread, load about 11 to 17, `tools/game/waiting.mjs`), from the tap to the game: 5.4 s with nothing in the cache at 10 MB/s, 0.9 s from the cache, 0.7 s for a second game. Not measured on the phone
  - Tried, but not finished: start the worker beforehand on the screen of the level, without the microphone, only if the next game needs the piano and one was measured before; `startHearing` then takes it, and it is ended for claps and in the background. After 4 s on that screen, a game began in 0.2 s instead of 0.7 s
  - Open: with an empty cache, 8 s on that screen saved only 0.8 s, for an unknown reason (the program of 15 MB was still loading). Not tried: a lost connection meanwhile, hearing a real piano so, and the memory of the phone

### Games

- [ ] **Woodpecker**
- [ ] **Fox detective**, case 1: the false tone
- [ ] **Sleeping bear**
- [ ] **The fox's own song**, with writing down what was played, and keeping it
- [ ] Choice between two games in a sublevel
- [ ] The big adventure: the race against the hare

### World and story

- [ ] Map of the world with its ten levels
  - When a world is won, remind an adult of the backup (§11), such as with a line like `.level-home` in `src/level/levelpage.ts`. With one level, there is nothing to remind of yet
- [ ] Landscape of the meadow, its animals and its band
- [ ] The detective's notebook: clues, and songs to play freely
- [ ] The story of the meadow: one sentence and one picture before and after each level
- [ ] Songs 2–10 of world 1 ([list](#the-songs))
- [ ] Page for the parents, first version: skip a level, tolerance, repeat "Hello, piano!", backup
- [ ] Layouts for computer, tablet and phone, upright and sideways
- [ ] Works offline: service worker, home screen icon, progress bar for the network
  - A manifest is still missing; for iPhone and iPad there are only the icon and one line in `index.html`. Until then, the game on the home screen needs a connection ([docs/KEEPING.md](docs/KEEPING.md#what-is-still-missing))

### Gate 2

- [ ] The robot plays the whole world in every game
- [ ] A session moves from a tablet to a computer through a file, without loss
  - It does in Chrome, between two browsers of which one has the size of a tablet (`node tools/game/backup.mjs move`). 👤 Missing: a real tablet or phone
- [ ] 👤 A child gets through the world **without the help of an adult**

## Step 3: Worlds 2 and 3, the burrow and the river

- [ ] Bass clef, and moving the hand
- [ ] Grand staff on all devices, also on a phone sideways
- [ ] Eighths, upbeats, dotted quarters, F♯ and B♭
- [ ] Recordings and goals for the low notes, down to G2 👤
- [ ] **Climbing tree**
- [ ] **Echo valley**
- [ ] **Raft**, with the beat falling silent
- [ ] **Mother and cub**, taking turns
- [ ] **Goose chase**
- [ ] Fox detective, cases 2 (the missing tone) and 3 (the false rhythm, clapped)
- [ ] The big adventures: the badger's maze, the rapids
- [ ] Landscapes, bands and stories of the burrow and the river
- [ ] The 20 songs of worlds 2 and 3
- [ ] Page for the parents: notes read quickly, notes mixed up, hard phrases

### Gate 3

- [ ] The goals for single notes are met from G2 to D5
- [ ] 👤 The children play a song from both staffs, with the hands taking turns

## Step 4: Worlds 4 and 5, the village and the mountain

- [ ] Recordings with two hands, right and with mistakes 👤
- [ ] Recordings and goals for the lowest notes of world 5, from G2 down to E2 (§6) 👤. So far `LOWEST_PLAYED` in `src/input/played.ts` is G2: lower it to E2, and check the hearing there
- [ ] Chords: notes within 150 ms count as together; extra tones only when clearly heard
- [ ] Meet the goals for two hands, with plan B if needed. **Do this before the songs and the games**
- [ ] 6/8, ties, accidentals, sixteenths, syncopes, dynamics (shown only)
- [ ] **Snowed tracks**
- [ ] **The mill**, alone and for two
- [ ] Mother and cub, together
- [ ] Practising each hand alone before both together
- [ ] Fox detective, cases 4 (the swapped bars) and 5 (the unknown song)
- [ ] The big adventures: the sledge ride, the concert under the northern lights
- [ ] Accompaniment by the band, with headphones or MIDI only
- [ ] Landscapes, bands and stories of the village and the mountain, and the end of the story
- [ ] The 20 songs of worlds 4 and 5

### Gate 4

- [ ] The goals for two hands are met on all devices
- [ ] The robot plays all 50 levels in every game
- [ ] 👤 Somebody who plays the piano has played all 50 songs, and finds them playable in this order

## Step 5: Release

- [ ] All texts in English, German and Croatian/Bosnian/Serbian 👤 (checked by native speakers)
- [ ] Final voices in the three languages, own or CC0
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

## The songs

**Each** song is done when:

1. its melody was compared with an old edition, and the source is written in its file,
2. its rights were checked: the authors died over 70 years ago, or it is traditional (§12),
3. our own arrangement is written, within the range of its world, with phrases, fingers and tempos,
4. its tests pass, and the robot plays it,
5. 👤 somebody played it on a real piano.

⚠ marks the songs whose rights need special care: their files need a line `%%piano-fox:rights` which says what was looked at.

**World 1**

- [ ] 1 Hot Cross Buns (in step 1)
  - Conditions 1 to 3 are met, and its tests pass. Missing: the robot of step 1, and 👤 somebody at a real piano; 👤 the rights, see step 1
- [ ] 2 Au clair de la lune
- [ ] 3 Mary Had a Little Lamb
- [ ] 4 Kuckuck, Kuckuck, ruft's aus dem Wald
- [ ] 5 Go Tell Aunt Rhody
- [ ] 6 Hänschen klein
- [ ] 7 When the Saints Go Marching In ⚠
- [ ] 8 Jingle Bells
- [ ] 9 Largo from the New World
- [ ] 10 Ode to Joy

**World 2**

- [ ] 1 Summ, summ, summ
- [ ] 2 Alle meine Entchen
- [ ] 3 Twinkle, Twinkle, Little Star
- [ ] 4 London Bridge
- [ ] 5 This Old Man
- [ ] 6 Old MacDonald
- [ ] 7 Long, Long Ago
- [ ] 8 Jolly Old Saint Nicholas
- [ ] 9 Frère Jacques
- [ ] 10 The Surprise Symphony

**World 3**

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

**World 4**

- [ ] 1 Lavender's Blue
- [ ] 2 Good King Wenceslas
- [ ] 3 Amazing Grace
- [ ] 4 Silent Night
- [ ] 5 Scarborough Fair ⚠
- [ ] 6 Auld Lang Syne
- [ ] 7 We Wish You a Merry Christmas ⚠
- [ ] 8 Greensleeves
- [ ] 9 Swan Lake
- [ ] 10 The Can-Can

**World 5**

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
