# A digital piano on a cable

A digital piano can tell the computer over a USB cable which key was struck and when (MIDI). Then nothing has to be heard: no microphone, no network to download, no tuning, and no own sound of the game to keep apart. **For a child at an acoustic piano nothing changes**: all there is to see is one small button in the box for adults of "Hello, piano!".

**No real digital piano was tried**, only a made-up one and a virtual one of Linux, in Chrome: [below](#what-was-tried).

## For the family

1. Connect the socket "USB to host" of the piano with the computer, or with an Android phone or tablet by an adapter. Switch the piano on.
2. In "Hello, piano!", an adult chooses *A digital piano with a USB cable? Connect it here*, and allows it when the browser asks.
3. The child plays the five keys which the fox asks for. That is all; from then on, the games know the piano, also the next day.

* **The clapping games are played on any key** of the piano, as there is no microphone to hear claps. We chose this so that a family with a cable never needs the microphone; who wants to clap, chooses "Yes, listen!" in "Hello, piano!", which brings the microphone back.
* **The game does not sound the keys**: the piano does it itself. A keyboard which has no sound of its own, or whose *Local Control* is off, stays silent.
* **The band plays along** in the concert, as nobody has to hear anything: [GAMES.md](GAMES.md#the-band-plays-along). How loud the digital piano is, the page does not know; if the band is too loud or too soft beside it, turn the computer down or up.
* **It earns the stars** as a piano heard by the microphone.

## What happens

* **The same events** (`src/input/midi.ts`): `{ what, seconds, certainty: 1, source: "midi" }`, with the time stamp of the message on the clock of all inputs (`PageClock`). How hard a key was struck and how long it was held is not passed on, as no rule uses it.
* **It has a delay of its own** (`src/judge/timekeeper.ts`). What was learnt about the microphone is not applied to it, nor the other way round. At the start we assume 30 ms, as for the keys of the computer; **this is a guess**.
* **A key is no echo.** While the game sounds, it counts where a key of the computer does: [BEAT.md](BEAT.md#keys-the-screen-and-midi).
* **Switched off or unplugged:** the game stops at once, the fox asks "Is it switched on?", and as soon as the piano is there again, it goes on by itself. The try which was broken off counts neither as a mistake nor as a try, and nothing won is lost. A piano which is switched on only after the game was opened is found in the same way.
* **An octave too high or too low:** many pianos can be set so, with *Octave* or *Transpose*. The page cannot tell this surely from a child who takes the wrong key. So when three keys in a row are off by the same distance, "Hello, piano!" asks an adult, and only their yes is kept. If the setting is changed later, the games take the keys for wrong ones: repeat "Hello, piano!".
* **What is kept**, for the device: the name of the piano and this distance (`piano-fox-midi`, `src/input/midistore.ts`), until somebody chooses the microphone in "Hello, piano!".

## What the browsers ask

Looked up on 2026-12-29.

| Browser | |
|---|---|
| Chrome, on computers and Android | Since version 124, it asks for every use of MIDI, not only for the special messages (SysEx), which we never ask for. [[Chrome for Developers]](https://developer.chrome.com/blog/web-midi-permission-prompt) |
| Edge, from 79 | Built on the same Chromium, so we expect the same; we found no page of Microsoft about it. [[caniuse]](https://caniuse.com/midi) |
| Firefox on computers, from 108 | It installs a small "site permission add-on" after asking. If no MIDI device is connected, it refuses without asking. So connect the piano first; Firefox may have to be restarted. [[Mozilla]](https://groups.google.com/a/mozilla.org/g/dev-platform/c/15O04X2jE28) [[bug 1752906]](https://bugzilla.mozilla.org/show_bug.cgi?id=1752906) |
| Firefox on Android; Safari, thus every iPhone and iPad | Cannot do it. Then the page says nothing about it |

* **We ask only when an adult has tapped the button.** Later, a game looks first whether it is still allowed (`permissions.query`), and never makes the browser ask.
* **The page itself allows it.** The policy `midi` is open to the page itself by default, and only on a secure page ([W3C, Web MIDI API](https://www.w3.org/TR/webmidi/)); neither our page nor GitHub Pages sends another one. The Content Security Policy has no rule for MIDI. Both were checked in Chrome.

## What real pianos send

| | What we do |
|---|---|
| "Note on" with velocity 0 | It is the end of the tone |
| Clock, active sensing, pedals, all else | Ignored |
| Running status (the first byte left out) | The browser puts it back: each message comes whole |
| Several devices at once | We listen to all, as nobody knows which one is the piano |
| Two voices on two channels, or two connections | The same key within 50 ms is one strike |
| Drums of an accompaniment, on channel 10 | Ignored |
| "Midi Through" of Linux | Not a piano |
| Another program has the piano for itself, on Windows | We cannot know it; the adult is told to close it |

## What was tried

On 2026-12-29, in Chrome 159 without a window, on Linux, on the built page, at a load of 3 to 43 on 12 cores.

* **The real Web MIDI of Chrome with a virtual piano** (`tools/game/midi.mjs`): the policies allow MIDI; refused by the browser, the page tells an adult what to do; switched on after that, the piano is found by itself; set an octave too high, "Hello, piano!" asked for it and kept it. "Stepping stones" was then won with 45 of 45 keys right, though the piano was switched off and on in the midst of it. In two trials, the time stamps came 0.2 to 5.9 ms after the strike, mostly 0.2 to 0.3. Permission was given by the program, not by a tap on the question of the browser.
* **The whole level with a made-up Web MIDI** (`level.mjs`), loaded anew in the midst of each sublevel but the first:
  * Without mistakes, on a computer: 8.3 minutes, ★★. The cable was pulled out again and again, and no key was called a mistake or *not sure*.
  * With 49 mistakes on purpose, on the screen of a phone lying: 13.6 minutes, ★★. No right key was called a mistake; one, in the concert, was *not sure*, at a load of 41.
  * The microphone was never asked for, and nothing of the network was loaded.
* **Without a browser:** `test/midi.test.ts`, `test/hello.test.ts`, and two children of the [robot](LEVEL.md#the-robot).

**Not tried: a real digital piano**, a real cable, Bluetooth, Firefox, Edge, Android, Windows, the Mac, the real question of the browser (a browser without a window shows none), and a child.

```sh
npm run build
node tools/game/midi.mjs                        # the real Web MIDI of Chrome, with a virtual piano of ALSA; Linux only, two minutes
node tools/game/level.mjs midi midi-mistakes    # the whole level with a made-up one, about twenty minutes
```
