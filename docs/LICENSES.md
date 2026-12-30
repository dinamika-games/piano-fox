# Licenses of the network which hears the piano

May we publish [online_amt](https://github.com/jdasam/online_amt), its weights and code from the port [piano-listener](https://github.com/claudeberg/piano-listener) in a free game under MIT, on GitHub Pages?
Checked on 2026-12-27, in the repositories themselves. We are not lawyers: *Facts* can be checked by the links, *Our reading* is only our opinion.

The painting and the model of the fox are [at the end](#the-fox), and so are [the things and animals](#the-things-the-animals-and-the-poses), [the stones](#the-stones), [the landscapes](#the-landscapes), [the hands and the keys](#the-hands-and-the-keys), and [the voice](#the-voice).

## In short

| Part | License found | Fits? |
|---|---|---|
| Code of `online_amt` | MIT, in a LICENSE file | **Yes**, with its notice |
| Weights of `online_amt` | No license of their own; they lie in the repository under the same MIT license. **Trained on MAESTRO, which is CC BY-NC-SA 4.0 (non-commercial)** | **With a notice of their own.** Probably fine for a free game, but we should not promise others that the weights are free for commercial use |
| Port `piano-listener` | **No LICENSE file.** The README and `package.json` only say "MIT" | **No.** We do without it |

**Decided on 2026-12-27 by the owner of Piano Fox:** the weights are in this repository, through Git LFS, and are served from our own page (way 1 [below](#ways-out)). Only our ONNX export is here, in `public/network/`, with a [notice of its own](../public/network/NOTICE.md) which says that our MIT license does not cover it. We copy no code from the port.

## Facts

### online_amt

Commit [`ad12550`](https://github.com/jdasam/online_amt/tree/ad12550909a1d86f699097d11885f427054a5ac2) (2025-11-03), the newest one.

* [LICENSE](https://github.com/jdasam/online_amt/blob/ad12550909a1d86f699097d11885f427054a5ac2/LICENSE) is the usual MIT text, "Copyright (c) 2025 Dasaem Jeong". This very commit added it; before, there was no license.
* All commits are by Dasaem Jeong. The [paper](https://arxiv.org/abs/2010.01104) of the model has two more authors, Taegyun Kwon and Juhan Nam. The LICENSE does not name them.
* `models.py` and `mel.py` say "Initial code was from" [onsets-and-frames](https://github.com/jongwook/onsets-and-frames) by Jong Wook Kim, and `mel.py` also "adapted from" [pytorch-stft](https://github.com/pseeth/pytorch-stft) by Prem Seetharaman. Their notices are not included:

| Source | License, read at | Notice |
|---|---|---|
| onsets-and-frames | MIT, [`783ca08`](https://github.com/jongwook/onsets-and-frames/blob/783ca08498bb8ada41516c9ed492868b4e947abf/LICENSE) | Copyright 2019 Jong Wook Kim |
| pytorch-stft, now torch-stft | BSD 3-Clause, [`193ad6a`](https://github.com/pseeth/torch-stft/blob/193ad6a20422ba57787c4dc2364c30f07cf3f46e/LICENSE) | Copyright (c) 2017, Prem Seetharaman |
| Magenta, of which onsets-and-frames calls itself "a rough translation" | Apache 2.0, [`c15687e`](https://github.com/magenta/magenta/blob/c15687ebd1c1cc12658cd468c737d3c24c02b918/LICENSE) | The Magenta Authors |

### The weights

* `model-180000.pt` (178.8 MB, SHA-256 `54ab4907…`) is in the repository of `online_amt` since 2020-09-23. Neither the LICENSE nor the README says anything about a license for the weights in particular.
* The [README](https://github.com/jdasam/online_amt/blob/ad12550909a1d86f699097d11885f427054a5ac2/README.md) says they were trained with **MAESTRO v2.0.0**. (The paper used v1.0.0, so it describes another training run.)
* [MAESTRO](https://magenta.tensorflow.org/datasets/maestro#license) is "made available by Google LLC under a Creative Commons Attribution Non-Commercial Share-Alike 4.0 (CC BY-NC-SA 4.0) license".
* The training code is not public. The author [wrote in 2021](https://github.com/jdasam/online_amt/issues/2) that it is based on colleagues' changes, "so I think I don't have enough rights to open the training code". This was about the code, not the weights.

### piano-listener

Commit [`6db8f27`](https://github.com/claudeberg/piano-listener/tree/6db8f270e7c9d583da3e4db7c270235e54365849) (2026-12-01), the newest one.

* There is **no LICENSE file**, neither now nor in any earlier commit or branch, and GitHub shows no license.
* The end of its [README](https://github.com/claudeberg/piano-listener/blob/6db8f270e7c9d583da3e4db7c270235e54365849/README.md#licenses) says: "online_amt code and weights: MIT © 2025 Dasaem Jeong. onnxruntime-web: MIT. This port: MIT." `package.json` has `"license": "MIT"`. The text of the license and a copyright line for the port are missing.
* Its README does not mention that the weights of `online_amt` were trained on MAESTRO, nor what follows from that.
* **The ONNX file is made from the weights above.** `models/amt-step.onnx` (53.7 MB, SHA-256 `592a1a1d…`) is exported by [`tools/online_amt_ref.py`](https://github.com/claudeberg/piano-listener/blob/6db8f270e7c9d583da3e4db7c270235e54365849/tools/online_amt_ref.py). We compared the two files: over 99% of the ONNX file is found bit by bit in `model-180000.pt`, apart from the order. Only the three small convolutions differ, as expected if the export merged the batch normalization into them.
* The repository also has the weights of another network, Transkun. We do not need them.

[ONNX Runtime Web](https://www.npmjs.com/package/onnxruntime-web) is MIT, by the npm registry.

## Our reading

**The code of online_amt fits.** We must ship its notice. If our code follows `models.py` or `mel.py`, we add the notices of Kim and Seetharaman, too; it costs three lines.

**The port means to be MIT**, and says so twice. But MIT asks us to pass on the copyright line and the text, and there is none to pass on. The owner can mend this in a minute.
The ONNX file is a mere conversion of the weights of `online_amt`, so we see nothing in it that needs the permission of the port.

**The weights are the difficult part.** Whether a license of recordings reaches the network trained on them is unsettled, and may differ between countries.

* *If it does not*, MIT holds and all is well.
* *If it does*, the weights could be shared only non-commercially, with attribution and under the same CC license, and the MIT license of `online_amt` promised more than its author could give. Creative Commons gives this as its [cautious guidance](https://creativecommons.org/using-cc-licensed-works-for-ai-training-2/): all stages, "from copying the data during training to sharing the trained model, must not be for commercial gain". It adds that following it likely does more than the law and the licenses demand.

A game without price, advertising and sales looks non-commercial to us, so **we** would probably be fine in both cases. The trouble is with **others**: our MIT license would tell them that they may sell all of it.

Another network does not simply solve this: MAESTRO is the usual training set. ByteDance's [piano_transcription](https://github.com/bytedance/piano_transcription) and [Transkun](https://github.com/Yujia-Yan/Transkun) are trained on it as well, and also published under free licenses ([CC BY 4.0](https://zenodo.org/records/4034264) and MIT). This shows what is customary, not that it is allowed.

## Ways out

### For the weights

1. **Publish them apart from our MIT license (our recommendation).** They get a directory of their own with a notice: the MIT text of `online_amt`, "trained on MAESTRO v2.0.0 (CC BY-NC-SA 4.0)", credit to MAESTRO, and "not covered by the MIT license of Piano Fox; use them non-commercially unless you have cleared it yourself". README and the page say the same. The game stays free of charge, without advertising. A small risk remains. **Chosen.**
2. **Ask Dasaem Jeong** whether MIT is meant for the weights too, and whether the co-authors agree. Worth doing along with 1, but the author cannot change the license of MAESTRO.
3. **Do without these weights:** plan B (§9 of [DESIGN.md](../DESIGN.md)), the recorded keys of the child's own piano. No question of rights at all, but each key must be played first.
4. **Train a network of our own** on recordings with a free license. Clean, but much work, and the accuracy is unknown.

### For the port

1. **Do without its code (our recommendation).** Write our own streaming code after `transcribe.py` of `online_amt`, which is MIT, and export the ONNX file ourselves from `model-180000.pt`. Nothing then depends on the port. **Done:** see `tools/network/`; the notices are in [NOTICES.md](NOTICES.md).
2. **Ask claudeberg to add a LICENSE file** with a copyright line. After that, its code can be copied with the notice.

## What stays uncertain

* Whether the license of MAESTRO reaches the weights. No source we found settles it.
* Whether Jeong could give the weights away alone, without the co-authors or the university.
* Whether the word of the README is enough for the port. Probably, but we need not rely on it.
* We have asked none of the authors.

## The fox

Added on 2026-12-28.

* `dev/fox.png` (the painting) and `dev/piano-fox-rigged.blend` (the 3D model with its skeleton) were given by the owner of Piano Fox, who allowed us to publish them in this repository. The painting says in its own metadata that it was made with ChatGPT; where the model and the movements in it come from is not written down in it.
* The pictures in `public/fox/` and `public/icons/` are made from the painting by `tools/fox/`.
* **Decided on 2026-12-28 by the owner of Piano Fox:** the painting, the model, and the sprites and icons made from them are under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Whoever uses them names "Dinamika Games", links to the license, and says what was changed. The code stays under MIT, `tools/fox/` included. Notices lie beside the files: [dev/NOTICE.md](../dev/NOTICE.md), and [public/fox/NOTICE.md](../public/fox/NOTICE.md), which is served with the game.
* A license can only cover the rights which we have. How far a picture made with ChatGPT is protected by copyright at all differs from country to country.
* **The movements** follow papers. We took single numbers from most, which is free. Only the run uses whole curves, from Catavitello et al. (2015) under CC BY 4.0, which goes with the license of the fox if they are [named](NOTICES.md#the-gallop-of-the-fox). No motion capture data is used, and no movement of the 3D model.
* The tools use Python with [NumPy](https://github.com/numpy/numpy/blob/main/LICENSE.txt) and [SciPy](https://github.com/scipy/scipy/blob/main/LICENSE.txt) (BSD) and [Pillow](https://github.com/python-pillow/Pillow/blob/main/LICENSE) (MIT-CMU), and [Blender](https://www.blender.org/about/license/) (GPL). None of them is in this repository or in the game; what one makes with Blender is one's own.

## The things, the animals and the poses

Added on 2026-12-29.

* The pictures in `dev/pictures/` were given by the owner of Piano Fox. The metadata of the poses and of the sheet (Content Credentials) say that they were made with ChatGPT; the things and animals have no such metadata. How far such a picture is protected at all differs from country to country, as for the fox.
* The pictures in `public/things/` are made from them by `tools/things/make.py`, and some of those in `public/fox/` by `tools/fox/stills.py`.
* **Decided on 2026-12-28 by the owner of Piano Fox:** all of them are under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), as the fox: name "Dinamika Games", link to the license, and say what was changed. Notices: [dev/NOTICE.md](../dev/NOTICE.md), [public/things/NOTICE.md](../public/things/NOTICE.md) and [public/fox/NOTICE.md](../public/fox/NOTICE.md); the last two are served with the game.

## The stones

The river, with a bank of grass or of snow, and the water lily of *Stepping stones*, in `public/stones/`, are painted by a program of ours, `tools/stones/make.py`, and are made from none of the given pictures. **Decided on 2026-12-29 by the owner of Piano Fox:** they are under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) as well, credit "Dinamika Games"; the program stays under MIT. Notice: [public/stones/NOTICE.md](../public/stones/NOTICE.md).

## The landscapes

The meadow was added on 2026-12-28, the other four on 2026-12-30.

* The painting of the landscape of world 1 and its three layers, in `dev/meadow/`, were given by the owner of Piano Fox. The metadata of the whole painting (Content Credentials) says that it was made with ChatGPT; the layers have no such metadata. How far such a picture is protected at all differs from country to country, as for the fox.
* The paintings of worlds 2 to 5, each a whole and three layers, in `dev/burrow/`, `dev/river/`, `dev/village/` and `dev/mountain/`, were given by the owner of Piano Fox as well. The metadata of all 16 (Content Credentials) say that they were made with ChatGPT.
* The pictures in `public/meadow/`, `public/burrow/`, `public/river/`, `public/village/` and `public/mountain/` are made from them by `tools/meadow/make.py`.
* **Decided on 2026-12-28 by the owner of Piano Fox:** all of them are under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), as the fox: name "Dinamika Games", link to the license, and say what was changed. Notices: [dev/NOTICE.md](../dev/NOTICE.md), and [public/meadow/NOTICE.md](../public/meadow/NOTICE.md), which is served with the game.
* The other four have the same notices, each in its folder in `public/`. The owner decided on 2026-12-30 that they have the license of the meadow, too: CC BY 4.0.

## The hands and the keys

Added on 2026-12-29. The two hands and the picture of the piano in the help are drawn by our own code (`src/game/hands.ts`, `pianopicture.ts`), from no other picture. They are part of the code, so under MIT.

## The voice

English was checked on 2026-12-29, the others on 2026-12-30, by a program which read the sources; **this is no legal advice**. The fox speaks nine languages, all with voices of programs: [VOICE.md](VOICE.md#which-voices-speak). Only the finished sound files are in the repository, neither the programs nor their voices.

### English

| Part | License found | Fits? |
|---|---|---|
| The program, `piper-tts` 1.9.3 | GPL-3.0-or-later | **Only as a tool on the computer of the developer.** Nothing of it may get into the game, nor become a dependency of it |
| The voice, `en_GB-cori-high` | "public domain", in its [MODEL_CARD](https://huggingface.co/rhasspy/piper-voices/blob/main/en/en_GB/cori/high/MODEL_CARD) and on the [page of its maker](https://brycebeattie.com/files/tts/), Bryce Beattie: "Feel free to use these for any legal and ethical purpose" | **Yes** |
| What it was trained on | Recordings of [LibriVox](https://librivox.org/pages/public-domain/), given to the public domain by the volunteers who read: "you may do whatever you like with our recordings". By its card, it was trained from scratch, so not on top of another voice | **Yes** |

* **Our reading:** nobody's permission is needed for the files. LibriVox says that its recordings are in the public domain in the USA, but not necessarily in other countries, as old books may still be protected there. That concerns the texts of the books, of which nothing is in our sentences.
* **It resembles a real person**, the volunteer who read these books. They gave their recordings to the public domain, for any use, before such programs were common, and nobody has asked them about this one. It is a provisional voice. We do not name them in the game, nor say that they speak.
* **Our files** in `public/voice/en/` are [CC0](../public/voice/NOTICE.md).

### The other languages

| Language | Voice | Its recordings | What it was trained on top of |
|---|---|---|---|
| German | Piper `de_DE-kerstin-medium` | [CC0](https://github.com/OHF-Voice/voice-datasets) | Hi-Fi TTS |
| French | Piper `fr_FR-siwis-medium` | SIWIS, [CC BY 4.0](https://doi.org/10.7488/ds/1705) | Hi-Fi TTS |
| Italian | Piper `it_IT-paola-medium` | [CC0](https://github.com/OHF-Voice/voice-datasets) | Hi-Fi TTS |
| Spanish | Piper `es_ES-sharvard-medium`, speaker 1 | Sharvard, [CC BY 3.0](https://doi.org/10.7488/ds/75) | Hi-Fi TTS |
| Polish | Piper `pl_PL-gosia-medium` | [CC0](https://github.com/OHF-Voice/voice-datasets) | Hi-Fi TTS |
| Turkish | [`tr_TR-antalia-medium`](https://huggingface.co/ozgurguler/piper-tr-antalia-medium) for Piper, itself CC BY 4.0 | Antalia, [CC BY 4.0](https://huggingface.co/datasets/cloud0day3/antalia-voice-corpus) | LJ Speech, public domain |
| Japanese | Open JTalk with [`tohoku-f01-neutral`](https://github.com/icn-lab/htsvoice-tohoku-f01), CC BY 4.0 | Not told apart from the voice | Nothing is said of another voice |
| Bosnian/Croatian/Serbian | RHVoice [`Karmela`](https://github.com/RHVoice/karmela-hrv), CC0 | By the same team, which names the speaker | Nothing is said of another voice |

* **Hi-Fi TTS** ([CC BY 4.0](https://www.openslr.org/109/)): the MODEL_CARD of each of the five voices says "Finetuned from the U.S. English hifi_tts_92 base model". Piper's own list, [COMMERCIAL_USE.md](https://github.com/OHF-Voice/piper1-gpl/blob/main/docs/COMMERCIAL_USE.md), says that all of them carry "an attribution requirement for Hi-Fi TTS, in addition to whatever its own dataset asks for", and counts them among those whose whole chain permits commercial use. It also says that the project grants no licence over the voices, and that it is unsettled whether a voice, or what it says, is a derivative work of the recordings. **We name all of them, as if it were.**
* **Only the files of a certain commit count.** Piper trained these voices anew in late 2026, under the same names; before, they were trained on top of `lessac`, whose recordings have a restrictive license of their own. `make.py` takes the voices from the commit `b35e8d7`, and checks their hashes. The German `thorsten`, of which this page once said that it does not fit, was trained anew as well: in the quality `medium` it now stands on `rdh`, which is CC0; `thorsten-high` still descends from `lessac`. We do not use it.
* **Turkish:** the speaker is a professional, who is not named at her wish, and has agreed in writing that her recordings may be passed on. Her side asks, beyond the license: never imitate her, do not pass the speech off as a recording of a person, no fraud, no political calls. So the notice says that programs speak.
* **Spanish:** the page of the recordings also asks for a citation "if used in any publication".
* **The rules for the pronunciation** in RHVoice's Croatian files are AGPL-3.0, and Open JTalk is BSD and MIT. As Piper, both are only tools on the computer of the developer.
* **Real people** recorded all these voices. The Turkish speaker agreed to a voice of a program, by the page of the recordings; Karmela belongs to the team of her voice; the recordings for German, Italian and Polish were collected for voices of programs, by the page of the collection. For French, Spanish and Japanese, they were made for research on such programs or on hearing; we found nothing about what the speakers were asked.
* **Not used:** the Serbian `Dragana`, which RHVoice calls CC0, as the [page of the recordings](https://huggingface.co/datasets/daremc86/serbian_common_voice) says since 2026-12-27 that the speaker does not consent to commercial use. In English, `en_GB-cori-medium` has another card and other terms than `high`.
* **Our files:** we give up our own rights in them ([CC0](https://creativecommons.org/publicdomain/zero/1.0/)). But only those in `en/` and `bcs/` are free of any credit; the others are not CC0 as a whole.
* **The credits** are in [public/voice/NOTICE.md](../public/voice/NOTICE.md). It is served with the page, as `voice/NOTICE.md`, but no screen of the game leads there, as with the notices of the pictures. **Open:** whether that is enough, or whether the page for the parents should have a line for it.
