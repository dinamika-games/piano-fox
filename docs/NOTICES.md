# Notices for the work of others

The code of Piano Fox is under the [MIT license](../LICENSE), and its fox under [CC BY 4.0](../dev/NOTICE.md). It uses or follows the works below, whose licenses ask us to pass on these notices.
What we take from the literature is in [REFERENCES.md](REFERENCES.md), and what we found out about the licenses of the network in [LICENSES.md](LICENSES.md).

## The network which hears the piano

`tools/network/streaming.py` follows the code of [online_amt](https://github.com/jdasam/online_amt), which itself started from [onsets-and-frames](https://github.com/jongwook/onsets-and-frames) and, for the spectrum, from [pytorch-stft](https://github.com/pseeth/torch-stft).

**The network itself, `public/network/piano.onnx`, is not covered by our MIT license.** It has [its own notice](../public/network/NOTICE.md), which is served next to it.

### online_amt (MIT)

Copyright (c) 2025 Dasaem Jeong

The [text of the MIT license](#the-mit-license) follows below.

### onsets-and-frames (MIT)

Copyright 2019 Jong Wook Kim

The [text of the MIT license](#the-mit-license) follows below.

### pytorch-stft (BSD 3-Clause)

> Copyright (c) 2017, Prem Seetharaman
> All rights reserved.
>
> Redistribution and use in source and binary forms, with or without
> modification, are permitted provided that the following conditions are met:
>
> * Redistributions of source code must retain the above copyright notice, this
>   list of conditions and the following disclaimer.
>
> * Redistributions in binary form must reproduce the above copyright notice,
>   this list of conditions and the following disclaimer in the documentation
>   and/or other materials provided with the distribution.
>
> * Neither the name of the copyright holder nor the names of its
>   contributors may be used to endorse or promote products derived from
>   this software without specific prior written permission.
>
> THIS SOFTWARE IS PROVIDED BY THE COPYRIGHT HOLDERS AND CONTRIBUTORS "AS IS"
> AND ANY EXPRESS OR IMPLIED WARRANTIES, INCLUDING, BUT NOT LIMITED TO, THE
> IMPLIED WARRANTIES OF MERCHANTABILITY AND FITNESS FOR A PARTICULAR PURPOSE ARE
> DISCLAIMED. IN NO EVENT SHALL THE COPYRIGHT HOLDER OR CONTRIBUTORS BE LIABLE
> FOR ANY DIRECT, INDIRECT, INCIDENTAL, SPECIAL, EXEMPLARY, OR CONSEQUENTIAL
> DAMAGES (INCLUDING, BUT NOT LIMITED TO, PROCUREMENT OF SUBSTITUTE GOODS OR
> SERVICES; LOSS OF USE, DATA, OR PROFITS; OR BUSINESS INTERRUPTION) HOWEVER
> CAUSED AND ON ANY THEORY OF LIABILITY, WHETHER IN CONTRACT, STRICT LIABILITY,
> OR TORT (INCLUDING NEGLIGENCE OR OTHERWISE) ARISING IN ANY WAY OUT OF THE USE
> OF THIS SOFTWARE, EVEN IF ADVISED OF THE POSSIBILITY OF SUCH DAMAGE.

## The sounds of the game

`public/sounds/piano.flac` is made from ten recorded tones of the grand piano *Steinway B* in the [Versilian Community Sample Library](https://github.com/sgossner/VCSL) by Versilian Studios LLC, which has dedicated them to the public domain with [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/).
Checked at the source on 2026-12-28, at the commit from which we take them (`7f9e4b5`): `LICENSE` is the text of CC0 1.0, and `README.md` says "you can do whatever you want with these sounds (even make commercial software), no royalties, no credit, no special terms". The folder of this piano was added by the owner of the library and names no other terms.
CC0 asks for no notice; we give it to say thank you. What we changed is in [SOUNDS.md](SOUNDS.md). Our file is CC0, too.

## The voice of the fox

`public/voice/` was spoken by the program [Piper](https://github.com/OHF-Voice/piper1-gpl) with the voice `en_GB-cori-high` by [Bryce Beattie](https://brycebeattie.com/files/tts/), who trained it on recordings of volunteers of [LibriVox](https://librivox.org/). Both the voice and the recordings are in the public domain, and nobody asks for a notice; we give it to say thank you. Details: [LICENSES.md](LICENSES.md#the-voice).

## The gallop of the fox

`tools/fox/gallop.py`, and through it the run in `public/fox/`, uses numbers which we traced from the figures 1, 3 and 4 of G. Catavitello, Y. P. Ivanenko and F. Lacquaniti (2015), [Planar covariation of hindlimb and forelimb elevation angles during terrestrial and aquatic locomotion of dogs](https://doi.org/10.1371/journal.pone.0133936), *PLoS ONE* 10(7), e0133936, © 2015 Catavitello et al., [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). We smoothed the curves, set their middle anew, and fitted them to the legs of the fox.

## Software in the page

### ONNX Runtime Web (MIT)

[onnxruntime](https://github.com/microsoft/onnxruntime), Copyright (c) Microsoft Corporation

The [text of the MIT license](#the-mit-license) follows below. ONNX Runtime contains further works, see its [list of notices](https://github.com/microsoft/onnxruntime/blob/main/ThirdPartyNotices.txt).

### abcjs (MIT)

[abcjs](https://github.com/paulrosen/abcjs), Copyright (c) 2009-2026 Paul Rosen and Gregory Dyke

The [text of the MIT license](#the-mit-license) follows below. abcjs contains `sprintf`:

> Copyright (c) 2007-present, Alexandru Mărășteanu \<hello@alexei.ro\>
> All rights reserved.
>
> Redistribution and use in source and binary forms, with or without
> modification, are permitted provided that the following conditions are met:
> * Redistributions of source code must retain the above copyright
> notice, this list of conditions and the following disclaimer.
> * Redistributions in binary form must reproduce the above copyright
> notice, this list of conditions and the following disclaimer in the
> documentation and/or other materials provided with the distribution.
> * Neither the name of this software nor the names of its contributors may be
> used to endorse or promote products derived from this software without
> specific prior written permission.
>
> THIS SOFTWARE IS PROVIDED BY THE COPYRIGHT HOLDERS AND CONTRIBUTORS "AS IS" AND
> ANY EXPRESS OR IMPLIED WARRANTIES, INCLUDING, BUT NOT LIMITED TO, THE IMPLIED
> WARRANTIES OF MERCHANTABILITY AND FITNESS FOR A PARTICULAR PURPOSE ARE
> DISCLAIMED. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR
> ANY DIRECT, INDIRECT, INCIDENTAL, SPECIAL, EXEMPLARY, OR CONSEQUENTIAL DAMAGES
> (INCLUDING, BUT NOT LIMITED TO, PROCUREMENT OF SUBSTITUTE GOODS OR SERVICES;
> LOSS OF USE, DATA, OR PROFITS; OR BUSINESS INTERRUPTION) HOWEVER CAUSED AND
> ON ANY THEORY OF LIABILITY, WHETHER IN CONTRACT, STRICT LIABILITY, OR TORT
> (INCLUDING NEGLIGENCE OR OTHERWISE) ARISING IN ANY WAY OUT OF THE USE OF THIS
> SOFTWARE, EVEN IF ADVISED OF THE POSSIBILITY OF SUCH DAMAGE.

## The MIT license

> Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the "Software"), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions:
>
> The above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software.
>
> THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.
