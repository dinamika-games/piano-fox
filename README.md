# Piano Fox

Small fox games for children who start to play the piano: the child reads the notes and plays them on the real piano, or claps the rhythm, and the browser listens through the microphone.

**Status:** the first level can be played from beginning to end, *Hot Cross Buns* with its six parts ([docs/LEVEL.md](docs/LEVEL.md)). No child has tried it yet.
[DESIGN.md](DESIGN.md) describes the game, [TODO.md](TODO.md) the steps to it, [docs/SURVEY.md](docs/SURVEY.md) what others did, and [docs/REFERENCES.md](docs/REFERENCES.md) the papers and ideas we build on.

## Running

You need [Node.js](https://nodejs.org) 22.12 or newer, and [Git LFS](https://git-lfs.com) for the large files.

```
npm install
npm run dev        # http://localhost:5173
```

The game is at `/`; the page which tries out how well the piano and claps are heard is at `/test.html`, with links to all other pages for developers. From the game, the button in the upper right corner leads there, too, under *For an adult*.

`npm run build` puts the page in `dist/`; `npm run preview` serves it.

Once published, the game keeps itself on the device and runs without a connection. On this computer it does so only with `?offline` in the address, or you would see an old build after each change. [docs/OFFLINE.md](docs/OFFLINE.md) tells how it works, and **how to switch it off** if it is broken. To check it in Chrome: `node tools/game/offline.mjs`.

### On a phone

Browsers allow the microphone only on a secure page, so a phone needs HTTPS. With the phone and the computer in the same home network:

```
npm run phone      # builds the page and serves it, as it will be published
npm run phone:dev  # the development server instead: changes show at once
```

1. Type the address after `Network:` into Chrome on the phone, with `https://`, e.g., `https://192.168.1.23:4173/`.
2. Chrome warns that the connection is not private, as the certificate is made by your computer and not by a known authority. Tap *Advanced*, then *Proceed to … (unsafe)*. Do this only for your own computer at home. *Not secure* stays in the address bar; that is fine.
3. This is the game. For the test page, add `test.html` to the address. There, open *Details for developers*, at the bottom of the page. All four lines under *What this browser offers* should have a ✅.
4. When you are done, stop the server with Ctrl+C.

* If the page does not load, a firewall on the computer may block the port (4173, or 5173 for `phone:dev`), or the Wi-Fi keeps its devices apart, as guest networks often do.
* While it runs, everybody in the network can open the page, so use it at home, not in a public Wi-Fi. `npm run dev` and `npm run preview` can be reached only from the computer itself.
* The certificate and its private key are made on your computer, in `node_modules/.vite/basic-ssl/`, and are valid for a year. Never commit them, and do not install them on the phone. Chrome asks again after some days, or when the certificate is new.
* It works with Chrome on the computer, over its address in the network, and on the Galaxy A15. The words of the warning may differ on other phones.

#### Is the phone fast enough?

The network has to handle each 32 ms of sound in less than 20 ms, also when the phone is warm. The page measures it, without a microphone or a piano. It takes about eleven minutes:

1. Take the phone off the charger, turn off its power saving, and close the other apps.
2. Run `npm run phone` and open the test page as above. Scroll down to *Is this device fast enough?*
3. Tap *Measure with 1 thread (this one decides)*. Leave the phone alone until it says *Measured to the end*. The page keeps the screen on; if it cannot, it says so, and you have to touch the screen now and then. If you switch to another app or the screen turns off, the measurement ends and is not valid.
4. Tap *Copy the result*, and paste it into a message or a note. The page itself sends nothing.

To see first whether all works, tick *Only 1 minute, to try it out*. If you like, let the phone cool down and repeat it with *Measure with several threads*; GitHub Pages allows only one, so this is only to compare.

**The verdict uses the 95th percentile of the slowest full minute**: in each minute, 95 of 100 steps have to take less than 20 ms. It says separately if so much sound waited that some would have been lost live (more than 2.7 s).

### What the test page shows

Turn on the microphone, and choose the piano or clapping. The top of the page is made to be read from the music stand:

* the last key heard, or the last clap, with its certainty, and those before it
* the loudness, with a warning if it is too loud for the microphone or if no sound comes at all
* how long after the strike the answer came
* whether the device keeps up: the computing time for each 32 ms of sound, how many steps take more than 20 ms, and how much sound waits or was lost. No browser tells a page how busy the processor is, so this is what we can measure

Below it are the preparations (*Is the piano in tune?* and *Hello, hands!*), parts to try the recognition out, and the measurement of the speed. All exact numbers are at the bottom, in *Details for developers*.

### Recording at the real piano

*Record at your piano* on the test page leads to `record.html`. It asks an adult to play and clap, one short task after the other, and saves the sound with what was asked, on this device only. No notes have to be read: the keys light up. Parts 1 to 6 take about 21 minutes, on as many days as you like.
[docs/RECORDINGS.md](docs/RECORDINGS.md) tells how to do it, what it can show, and how the files look. 
After recording:

1. **Copy** the archive (`piano-fox-recordings-….zip`) from the downloads of the device into the folder `recordings/` here. Git ignores it. No need to unpack it, only if you want to mark strikes or listen to single files.
2. **Run** `npm run evaluate`. The first time, it takes about as long as the recordings, on a busy computer longer; later a fraction of it.
3. **Read** the table: for each goal of [DESIGN.md, section 9](DESIGN.md#9-recognition), *met*, *not met* or *too few cases to tell*, for each device. Below it are all errors, with the file and the second, to listen to them. [docs/RECORDINGS.md](docs/RECORDINGS.md#the-evaluation) explains the rest.
4. If the archive could be read, delete the recordings on the page. Keep a second copy of the archive.

The tasks are in `src/recording/plan.ts`, and `node tools/recordings/plan.mjs` prints how long they take and how many cases they give.

### The network which hears the piano

It is one file of 28 MB, `public/network/piano.onnx`, and comes with Git LFS. If the page says that the file is missing, install [Git LFS](https://git-lfs.com) and run `git lfs pull`. Without it, all but the recognition of the piano works.
**The file is not under our MIT license**, see its [notice](public/network/NOTICE.md). The voice of the fox in `public/voice/` was made by programs. In most languages, somebody has to be named for it, see its [notice](public/voice/NOTICE.md).

**The fox, the landscapes, the things and the animals** are under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), credit "Dinamika Games": the paintings and the model in `dev/`, and the pictures made from them in `public/fox/`, `public/icons/`, `public/things/`, `public/meadow/`, `public/burrow/`, `public/river/`, `public/village/` and `public/mountain/`. See their [notice](dev/NOTICE.md). So are the river and the water lily in `public/stones/`, painted by our program.

You need the following only to make the file anew from the original weights, or to check it. It takes [Python](https://www.python.org) 3.14 with pip and 2 GB of space. On Windows, write `.venv\Scripts\python` instead of `.venv/bin/python`.

```
python3 -m venv .venv
.venv/bin/python -m pip install -r tools/network/requirements.txt
.venv/bin/python tools/network/fetch.py     # the original weights (179 MB), with their SHA-256 checked
.venv/bin/python tools/network/tune.py      # a tune from recorded piano tones (CC0; gets about 50 MB)
.venv/bin/python tools/network/check.py     # our file against the original
.venv/bin/python tools/network/export.py    # makes the file anew
```

The file stores its weights with 16 bits. [docs/NETWORK-SIZE.md](docs/NETWORK-SIZE.md) tells why, how it compares with other versions, and how to go back to the one of 55 MB.

`npm test` compares the file in ONNX Runtime Web with the original, too.
To play the tune to the page without a piano, start Chrome with `--use-fake-device-for-media-stream --use-file-for-fake-audio-capture=<full path>/tools/network/downloads/tune.wav`.

### The time of a strike

The onset detector tells when a key was struck or hands were clapped; it works without the network. [docs/ONSETS.md](docs/ONSETS.md) tells how, and how exact it is. To measure it again, install the tools for Python as above, then:

```
.venv/bin/python tools/onsets/fetch.py      # recorded strikes with known times (about 190 MB)
node tools/onsets/measure.mjs               # takes some minutes; --network also runs the network
```

### What tells a clap

Choose *Clapping* on the test page, and it tells for each sudden, bright sound whether it was a clap, with the numbers behind it in *Details for developers*. This needs no network. [docs/CLAPS.md](docs/CLAPS.md) tells what the numbers mean, and how well claps are told from other sounds. To measure that and train the classifier again, with Python 3 and no further packages:

```
python3 tools/claps/fetch.py                # recorded claps, voices and other sounds (about 400 MB)
node tools/decision/fetch.mjs               # recorded tones of pianos (about 250 MB)
node tools/claps/listen.mjs                 # takes some minutes
node tools/claps/measure.mjs                # the tables about the numbers
node tools/claps/scenes.mjs                 # claps with somebody counting aloud, and more (10 to 20 minutes)
node tools/claps/train.mjs                  # writes src/hearing/clapweights.ts, and tells how well it works
```

*Hello, hands!* on the test page asks for four claps, so that softer sounds, such as talking, count less. It is kept for two hours, or until you press *Forget it*. To measure what that is worth, after the above:

```
node tools/claps/scenes.mjs --hands         # four claps and then a phrase, as uneven as people clap (20 minutes)
node tools/claps/hands.mjs                  # the tables
```

### The tuning of the piano

*Is the piano in tune?* on the test page asks for five keys, tells how far the piano is off, and corrects the sound for the network. It keeps the result on the device, until you press *Forget it*. [docs/TUNING.md](docs/TUNING.md) tells how it works, and how exact it is. To measure that again, install the tools for Python as above, then:

```
.venv/bin/python tools/onsets/fetch.py      # recorded piano tones, and more (about 190 MB)
.venv/bin/python tools/network/sounds.py    # longer pieces with known strikes
node tools/tuning/keys.mjs                  # how exact the tuning is found
node tools/tuning/shift.mjs                 # what the network hears of a piano out of tune
node tools/tuning/gain.mjs                  # what it hears when the sound is soft
```

The last two run the network for many minutes; they take part of the work as an argument.

### Right, wrong or not sure

*Right, wrong or not sure?* on the test page lets you choose one or several expected keys, and gives the verdict on what you play. [docs/DECISION.md](docs/DECISION.md) tells how it decides, and how often it errs. To measure that again, you need [FFmpeg](https://ffmpeg.org), then:

```
node tools/decision/fetch.mjs --speech      # recorded tones of four pianos, and speech (about 380 MB)
node tools/decision/listen.mjs              # runs the network on 80 minutes of sound, which takes long
node tools/decision/measure.mjs             # the tables; --sweep compares thresholds
node tools/decision/doubts.mjs              # what was heard when we are not sure
```

`node tools/decision/listen.mjs 0 4` does only the first of four parts, so that several processes can share the work. What the game does when it is not sure, and how fair that is, is computed without any download: `node tools/decision/again.mjs` ([docs/REPETITION.md](docs/REPETITION.md#when-we-are-not-sure)). So is how long a phrase takes for a child who errs often: `node tools/decision/help.mjs` ([docs/REPETITION.md](docs/REPETITION.md#a-mistake-while-the-help-is-taken-away)).

### Whether a strike came in time

[docs/TIMING.md](docs/TIMING.md) tells how the game judges whether a strike came in time, and how fair that is. To measure it again with made-up children: `node tools/timing/simulate.mjs`.

### How the notes are drawn

`notes.html` shows the songs, and made-up music, as the game will draw them, in different sizes; touch a note to see it change. *Show it as in the game* fills the screen: see on each device whether the notes are large enough on the music stand, and how the lines turn over. It is for developers; on the test page, a link to it is at the bottom, in *Details for developers*. [docs/ENGRAVING.md](docs/ENGRAVING.md) tells how it works, and why we chose abcjs.

### The piano of the game

`sounds.html` plays the piano of the game: all keys, chords, made-up phrases, in tune or as flat as your piano. It is for developers; on the test page, a link to it is at the bottom, in *Details for developers*. [docs/SOUNDS.md](docs/SOUNDS.md) tells how it is made, and what we measured. To repeat that, you need [FFmpeg](https://ffmpeg.org) and Chrome:

```
node tools/sounds/make.mjs                  # makes public/sounds/piano.flac again from the originals (45 MB)
node tools/sounds/band.mjs                  # the band beside the child: how loud, whether in time and without clipping; --keep FOLDER writes it as files to listen to
node tools/sounds/check.mjs                 # pitch, time, loudness, peaks, and what our network hears
```

### The beat, and who has the turn

`beat.html` lets one hear the tick, see the beat, and try out with the microphone whether the game hears itself. It is for developers; on the test page, a link to it is at the bottom, in *Details for developers*. [docs/BEAT.md](docs/BEAT.md) tells how it works, and what we measured. To repeat that:

```
node tools/decision/fetch.mjs               # recorded pianos, about 250 MB
python3 tools/claps/fetch.py                # recorded claps, about 400 MB
node tools/sounds/ticks.mjs                 # the tick over the piano, about an hour on a busy computer; `0 4`, `1 4`, … share the work
node tools/sounds/ticks.mjs --claps         # the tick between claps
node tools/sounds/turns.mjs                 # what is still heard after the piano of the game
node tools/sounds/turns.mjs --others        # the same after spoken numbers and knocking
node tools/sounds/round.mjs                 # whole rounds: the fox, the count-in, the child
```

### The fox

`fox.html` shows the fox in the sizes of the game. It is a sprite: pictures painted beforehand from `dev/fox.png` and the poses in `dev/pictures/`, moved as measured in dogs where measurements exist. Nothing is rendered in 3D. How they are made, what is measured and what is made up is in [docs/FOX.md](docs/FOX.md).

### The level

To play the whole level by a program, in Chrome, on the keys, with a finger, or with a recorded piano, and to check the pause and what covers what ([docs/LEVEL.md](docs/LEVEL.md)):

```
npm run robot                               # the whole level in Chrome, without and with mistakes, about 12 minutes
node tools/game/level.mjs pause look        # about five minutes
node tools/game/level.mjs killed saving     # tries to lose what was won, about eight minutes
node tools/game/level.mjs silent over       # does the game take its own voice for a key or a clap? (needs the recordings, as piano)
node tools/game/level.mjs keys              # the whole level, about eight minutes; also touch, piano and claps, each with another --port
```

### The map

To look at the map, the levels behind it and the choice between two games in Chrome ([docs/WORLDS.md](docs/WORLDS.md)); a single level opens with `index.html?level=2-03`:

```
node tools/game/map.mjs                     # about five minutes; or only: way, levels, choice, look
node tools/game/morning.mjs                 # the morning round, and the yawn after ten minutes, with a moved clock, about six minutes; or only: round, break, look
node tools/game/notebook.mjs                # the notebook of the detective, docs/NOTEBOOK.md; or only: way, keys, play, look, quick
```

With `PIANO_FOX_ROOT`, the tools look at another build than `dist/`.

### A digital piano

With a digital piano on a USB cable, the browser needs no microphone: choose it in the box for adults of "Hello, piano!". Not in Safari, thus not on an iPhone or iPad. [docs/MIDI.md](docs/MIDI.md) tells how it works, and what was tried; a real one was not. To repeat that:

```
npm run build
node tools/game/midi.mjs                    # a virtual piano plays through the real Web MIDI of Chrome; Linux only, two minutes
node tools/game/level.mjs midi midi-mistakes  # the whole level with a made-up one, about twenty minutes
```

### The voice

Everything the fox says is spoken beforehand by a program on this computer; nothing is sent anywhere. After changing a text which it says, run `npm run voice`, or `npm test` fails. What has to be installed for it, when the fox speaks, and what the microphone makes of it: [docs/VOICE.md](docs/VOICE.md).

### The games

`games.html` has the first real games. Begin with **Hello, piano!** or **Hello, hands!**: the fox asks for the microphone, and for five keys or four claps, and the games then hear your piano and your claps better. **Stepping stones**: play the note on the next stone, and the fox jumps there. With *Microphone*, it listens to the piano; without, play on the keys of the computer (A S D F G are C D E F G) or on those on the screen. **Hurdles** is the second one: clap each note when it is due; without a microphone, the space bar or a tap anywhere is a clap. **Hide and seek** is the third one: one tone sounds, guess its key among the eight from C to C (A S D F G H J K); the fox runs to its burrow. The round button or the space bar sounds it again. **The run** is the fourth one: play a phrase in time, on the piano, the keys of the computer or those on the screen; it also works on a phone held upright. **Listen** and **The concert** are the first and the last sublevel of a level: in one, the game plays the whole song, and there is nothing to do but to listen, clap or sing; in the other, the child plays the whole song, a friend comes for each phrase, and at the end they play it once more as a band.

Below is a very plain game, to try out what all games have in common: the notes in the landscape with the fox on them, the rules, the beat, the pause. The computer can play by itself, with and without mistakes. [docs/GAMES.md](docs/GAMES.md) tells how to write a game. To check it by numbers, in Chrome:

```
npm run build
node tools/game/check.mjs                   # contrast, what the fox covers, the pause, the time for drawing; about three minutes
node tools/game/listen.mjs                  # from the sound to the picture: a recorded piano plays "Stepping stones"
node tools/game/hideandseek.mjs            # "Hide and seek": who knows, who guesses, wrong keys, a finger, and a recorded piano while the game hears itself; about ten minutes
node tools/game/hurdles.mjs                 # "Hurdles": played by the computer, what covers what, and recorded claps as the microphone
node tools/game/run.mjs                     # "The run": played by the computer, what covers what, and recorded pianos as the microphone; about half an hour
node tools/game/band.mjs                    # The band which plays along in the concert, without the microphone: by the keys, the screen and MIDI
node tools/game/concert.mjs                 # "Listen" and "The concert": the same as for "The run"
node tools/game/wholesong.mjs               # recorded pianos play the whole song in exact time, without a browser; about ten minutes for all four
node tools/decision/gaps.mjs                # the same without a browser, with pieces of the sound lost
node tools/decision/missed.mjs              # how often a missed tone makes a right one wrong, with made-up children
python tools/stones/make.py                 # makes public/stones/ again
python tools/things/make.py                 # makes public/things/ again from dev/pictures/, see docs/PICTURES.md
python tools/meadow/make.py                 # makes the landscapes of the five worlds again, public/meadow/ and so on; with the name of a world, only that one
```

### Without a piano

The page can be tried out without a piano, a microphone and the network, under *Without a piano*:

```
  W E   T Y U   O P        black keys
 A S D F G H J K L ; '     white keys, from C to F
 ← →                       an octave lower or higher, from G2 to A5
 space bar                 a clap
```

The place of a key counts, not its letter: on a German keyboard, Z is where the drawing has Y. Many keyboards cannot tell some combinations of three or more keys. On a phone or tablet, tap on the small piano, also with several fingers.

## Development

* `npm test` runs the tests in `test/`; `npx vitest` runs them again on every change.
* `npm run song -- songs/<name>.abc` checks a song, for those who write one; see [songs/README.md](songs/README.md#what-is-checked). Without a name, it checks all.
* `npm run typecheck` checks the types.
* **Recordings with voices must never get into this public repository.** They belong in `recordings/`, which git ignores. `npm install` adds a git hook which checks that before each commit; see [docs/RECORDINGS.md](docs/RECORDINGS.md#what-may-be-published).
* GitHub runs the tests, the type check and the build on every push (see `.github/workflows/ci.yml`). Only one of its jobs fetches the network, and keeps it in a cache, as downloads from Git LFS are limited.
* The code is in `src/`, and its parts are listed in [DESIGN.md, section 10](DESIGN.md#10-technical-outline). Keep the logic apart from the browser, so that it can be tested without one.
* The built page has a Content Security Policy (see `vite.config.ts`): it runs only its own scripts and talks to no other site.
* The development server sends the headers for cross-origin isolation, so that WebAssembly can use several threads.

## License

MIT, see [LICENSE](LICENSE). The notices for the work of others are in [docs/NOTICES.md](docs/NOTICES.md). The network in `public/network/` is not ours and **not covered by this license**: it was trained on recordings for non-commercial use, see its [notice](public/network/NOTICE.md).
