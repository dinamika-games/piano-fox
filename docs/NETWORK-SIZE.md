# The size of the network

The network which hears the piano had 55 MB. Can it be smaller without hearing worse, and does that make it faster?
Compared on 2026-12-27 with ONNX Runtime Web 1.31.1.

## In short

**We store the weights with 16 bits instead of 32: 28 MB, of which 25 MB go over the wire.** ONNX Runtime makes 32 bits of them when it loads the file, so from then on it computes as before: about as fast, and in our test it found exactly the same strikes.

**None of the versions is faster**, and computing with 8 bits is even slower on our laptop. Whether the Galaxy A15 needs less than 20 ms for a step is as open as it was. A measurement there with the file of 55 MB should hold for this one, too, as both compute the same.

## The versions

`tools/network/shrink.py` makes them. "Over the wire" is with gzip, as GitHub Pages sends such files.

| Version | What it does | File, MB | Over the wire, MB |
|---|---|---|---|
| `float32` | The weights as they are; until now | 54.8 | 49.8 |
| **`stored-16`** | 16-bit floats, expanded when loaded. **Chosen** | **27.9** | **24.8** |
| `stored-8` | Whole numbers of 8 bits with a scale for each output, expanded when loaded | 14.5 | 11.7 |
| `dense-8` | *Computes* the large dense layer with 8 bits | 32.4 | 27.8 |
| `lstm-8` | *Computes* the two LSTMs with 8 bits | 38.0 | 32.8 |
| `large-8` | Both, and the last layer | 14.9 | 10.1 |
| `large-8-channel` | The same, with a scale for each output | 15.0 | 12.1 |
| `large-8-unsigned` | As `large-8`, with unsigned weights. Only its size was looked at | 14.9 | 10.1 |
| `all-8` | As `large-8`, and two convolutions | 14.6 | 9.7 |

Computing with 16-bit floats is no way: the processor part of ONNX Runtime [has no such operations](https://onnxruntime.ai/docs/performance/model-optimizations/float16.html), and its documentation for the browser [advises against it](https://onnxruntime.ai/docs/tutorials/web/performance-diagnosis.html). For networks with LSTMs, it [recommends](https://onnxruntime.ai/docs/performance/model-optimizations/quantization.html) weights of 8 bits whose counterpart in the sound is scaled anew in each step; that is what the last five do (the scheme of Jacob et al., 2018, see [REFERENCES.md](REFERENCES.md)).

## Speed

In headless Chrome with one thread, as on GitHub Pages, on a laptop (Intel Xeon E-2276M, 12 threads) which other programs loaded more or less. In each round, each version computed 20 steps, one right after the other and in changing order. The ratio is that of the medians within a round: above 1 is slower than with 32 bits. In brackets is the middle half of the rounds.

| Version | Quietest: load 5 to 3, 30 rounds | Load 10 to 8, 40 rounds | Busiest: load 17 to 16, 40 rounds |
|---|---|---|---|
| `float32`, once more | 1.00 (0.96–1.04) | 1.00 (0.99–1.01) | 0.98 (0.94–1.06) |
| **`stored-16`** | **0.99 (0.97–1.01)** | **1.00 (0.99–1.00)** | **1.00 (0.90–1.05)** |
| `stored-8` | – | 1.00 (0.98–1.01) | 1.00 (0.88–1.12) |
| `dense-8` | 1.04 (0.99–1.09) | 1.15 (1.09–1.16) | 0.95 (0.85–1.13) |
| `lstm-8` | 1.08 (1.05–1.13) | 1.18 (1.13–1.19) | 1.05 (0.92–1.18) |
| `large-8` | 1.08 (1.02–1.13) | 1.34 (1.19–1.35) | 1.05 (0.95–1.16) |
| `large-8-channel` | 1.09 (1.04–1.17) | 1.34 (1.18–1.35) | 1.05 (0.96–1.12) |
| *A step with 32 bits, median* | *17 ms* | *28 ms* | *45 ms* |

**Alone on a quiet computer** (2026-12-28, the same laptop and Chrome 159, one thread, the chosen file `stored-16`; nothing else of ours ran):

| How | Load | A step, median | 95% of the steps below |
|---|---|---|---|
| One after the other, three runs of 2400 steps (`speed.mjs 60`) | 0.6 to 1.4 | 12.6, 12.6 and 13.2 ms | – |
| At the pace of live sound, on the test page, 3 minutes | 1.0 to 0.6 | 14.6 to 14.9 ms in each minute | 18.3 to 19.6 ms |

At the pace of live sound, nothing had to wait (at most 1 ms from the second minute on), and 1 to 2 steps of 100 took longer than 20 ms. So the network keeps up on this laptop when it is quiet, just within the goal of 20 ms. The 17 ms in the table above were measured at a load of 5 to 3.

Single rounds went from 0.6 to 1.9. A fourth run (load 14, 60 rounds) was as noisy as the busiest one and told nothing else.

* **Stored smaller is as fast as before**, since the computing is the same.
* **Computed with 8 bits is slower**, by some percent up to a third in the two quieter runs. When the computer was busiest, the difference drowned in the noise.
* The times are those of this laptop. **Do not take them for the time on the phone.**
* Expanding the weights makes loading longer, once, by 0.05 to 0.5 s here. The shorter download outweighs that on most connections.

The layers one by one, in Node.js, as time of the processor (the best of 60 runs each; rough, as they did not take turns):

| Layer | 32 bits, ms | 8 bits, ms |
|---|---|---|
| Large dense layer | 6.0 | 7.1 |
| Two LSTMs | 3.2 + 4.2 | 4.2 + 3.4 |
| Two convolutions | 4.3 + 4.6 | **22 + 20** |
| All others, each | below 1 | |

So the convolutions must stay as they are, and `all-8` was not looked at further.

**Why 8 bits may be slow here.** As far as we see from [its build](https://github.com/microsoft/onnxruntime/blob/v1.31.1/tools/ci_build/github/azure-pipelines/templates/linux-wasm-ci.yml), the runtime which comes from npm does not have the "relaxed" instructions of WebAssembly. ONNX Runtime has [faster code for 8 bits](https://github.com/microsoft/onnxruntime/blob/v1.31.1/cmake/onnxruntime_mlas.cmake#L445) which uses them, so one would have to build the runtime oneself. **If the phone turns out too slow, that is the next thing to try**, with `large-8` or `large-8-channel`. We have not tried it, so we do not know what it brings.

## What it hears

Recorded tones of a real upright piano (CC0, as in `tune.py`), put together by `tools/network/sounds.py`: 3180 strikes instead of the 46 of the tune.

* **Single keys**: each from C2 to C7, softly, normally and loudly; 183 strikes.
* **Two hands**: one to five random keys at once, of different loudness; 453 strikes.
* Both in five ways: loud; soft (20 dB less); very soft (40 dB less); soft with noise; and in a computed room.

A strike counts as found when the page would show it (a probability of 0.5) within 0.1 s. "Lost" and "gained" are strikes which only the version with 32 bits, or only the other one, found. It all ran in the WebAssembly runtime, as in the browser.

| Version | Found | Missed | Invented | Lost | Gained |
|---|---|---|---|---|---|
| `float32` | 1596 | 1584 | 120 | – | – |
| **`stored-16`** | **1596** | **1584** | **121** | **0** | **0** |
| `stored-8` | 1583 | 1597 | 116 | 80 | 67 |
| `large-8-channel` | 1600 | 1580 | 111 | 55 | 59 |

**16 bits:** no probability differs by more than about 0.003, on average by 0.000001. The only difference is one invented strike more, in the room. Against the original on the tune, the largest difference is 0.0008, and all 46 strikes are found.
**8 bits:** about as many strikes are found, but not the same ones, and single probabilities turn from 0 to 1. The feedback of the network adds to this, as it is told what it decided before. When the sound is loud, hardly anything changes (3 lost, 4 gained of 636 with `stored-8`); **the softer it is, the more** (45 lost, 29 gained when very soft). `dense-8` and `lstm-8` were not tried, as they win nothing over the others.

Found by each version, for each sound:

| Sound | Strikes | `float32` | `stored-16` | `stored-8` | `large-8-channel` |
|---|---|---|---|---|---|
| Single keys, loud | 183 | 175 | 175 | 176 | 176 |
| Single keys, soft | 183 | 141 | 141 | 140 | 142 |
| Single keys, very soft | 183 | 90 | 90 | 88 | 83 |
| Single keys, noise | 183 | 80 | 80 | 80 | 81 |
| Single keys, room | 183 | 154 | 154 | 149 | 152 |
| Two hands, loud | 453 | 260 | 260 | 260 | 260 |
| Two hands, soft | 453 | 224 | 224 | 223 | 221 |
| Two hands, very soft | 453 | 141 | 141 | 127 | 154 |
| Two hands, noise | 453 | 107 | 107 | 116 | 108 |
| Two hands, room | 453 | 224 | 224 | 224 | 223 |

**All versions hear much less when the sound is soft**, although nothing but the volume has changed: of the single keys, 175 of 183 when loud, 141 with 20 dB less, 90 with 40 dB less. So making a soft microphone louder before the network may help more than any of this. That is not done yet.

## What this does not show

* **No real piano, room, microphone or child.** All tones come from one upright piano, in tune, and the room is computed. They tell the versions apart, but not how well the network will hear at home.
* The pieces for two hands are random keys, much harder than any song of the game. So their share of missed strikes says nothing about the game either.
* Speed was compared only on a laptop with an Intel processor, busy with other programs. A phone has another processor and slower memory, so there 8 bits may do better, or worse.
* `stored-8` and the others with 8 bits may be good enough for the game, which knows the expected keys. Only recordings of the real piano can tell; `npm run evaluate` ([RECORDINGS.md](RECORDINGS.md#the-evaluation)) is the tool for that, once there are some.

## Doing it again, and the way back

With the tools set up as in [README.md](../README.md#the-network-which-hears-the-piano):

```
.venv/bin/python tools/network/export.py --all      # all versions, in tools/network/downloads/candidates/
.venv/bin/python tools/network/sounds.py            # the sounds (CC0; gets about 200 MB)
node tools/network/compare.mjs stored-16 stored-8   # what they hear; half an hour and more
node tools/network/speed.mjs 40 stored-16 large-8   # the speed, in Chrome

.venv/bin/python tools/network/export.py float32    # puts the version of 55 MB in place of the present one
```

`float32` comes out bit by bit as the file which was here before (SHA-256 `8cf7a7d7…`); the present one is `ae13e8a7…`. Every version which is committed stays in Git LFS for good, so commit another one only when it is needed. To change the version for good, change `CHOSEN` in `tools/network/shrink.py`, too.
