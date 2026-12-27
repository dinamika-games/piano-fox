# The network which hears the piano

`piano.onnx` in this directory is **not covered by the MIT license of Piano Fox**.

* It contains the weights of [online_amt](https://github.com/jdasam/online_amt) by Dasaem Jeong, the file `model-180000.pt` at the commit `ad12550`, turned into another format, and rounded to 16 bits, by `tools/network/export.py` of [Piano Fox](https://github.com/dinamika-games/piano-fox). The weights lie in the repository of online_amt under the MIT license below.
* The weights were trained on [MAESTRO v2.0.0](https://magenta.tensorflow.org/datasets/maestro) by Hawthorne et al. (2019), which Google LLC makes available under [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/), thus only for non-commercial use.
* Whether the license of the recordings reaches the weights is not settled. So **use them non-commercially, unless you have cleared it yourself**. Piano Fox is free of charge and has no advertising.

The model: T. Kwon, D. Jeong and J. Nam (2020), [Polyphonic piano transcription using autoregressive multi-state note model](https://arxiv.org/abs/2010.01104). For live sound: D. Jeong (2020), [Real-time automatic piano music transcription system](https://program.ismir2020.net/static/lbd/ISMIR2020-LBD-444-abstract.pdf).

## The license of online_amt

> MIT License
>
> Copyright (c) 2025 Dasaem Jeong
>
> Permission is hereby granted, free of charge, to any person obtaining a copy
> of this software and associated documentation files (the "Software"), to deal
> in the Software without restriction, including without limitation the rights
> to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
> copies of the Software, and to permit persons to whom the Software is
> furnished to do so, subject to the following conditions:
>
> The above copyright notice and this permission notice shall be included in all
> copies or substantial portions of the Software.
>
> THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
> IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
> FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
> AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
> LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
> OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
> SOFTWARE.
