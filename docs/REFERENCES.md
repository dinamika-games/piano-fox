# References

The papers, data and ideas of others which Piano Fox uses or follows, with what we take from each and where.
[SURVEY.md](SURVEY.md) tells more about the studies, and also about works which we only compared. The licenses of the network and of the code around it are in [LICENSES.md](LICENSES.md).

Authors, years, titles and links were checked on 2026-12-27 at the publisher, in the DOI register or in the paper itself, unless an entry says otherwise. Each entry ends with how much of the work we read:

* **[read]**: the relevant parts of the text.
* **[abstract]**: only the abstract.
* **[not read]**: we know the work through the source which the entry names.

"Planned" means that the design relies on it, but the code does not exist yet; § is a section of [DESIGN.md](../DESIGN.md).
**Whoever adds a method, adds its source here**, one entry per work, and names authors and year in a comment at the code.

## Processing the sound

* **Kaiser, J. F. (1974).** Nonrecursive digital filter design using the I₀-sinh window function. *Proc. IEEE International Symposium on Circuits and Systems*, 20–23. No DOI found; cited, e.g., in the [documentation of MATLAB](https://www.mathworks.com/help/signal/ref/kaiser.html).
  The window of the low-pass filter, its shape for a wanted suppression, and the estimate of its length: `src/hearing/resampler.ts`. [not read; the formulas are as in [SciPy](https://github.com/scipy/scipy/blob/main/scipy/signal/_fir_filter_design.py), which takes them from the textbook of Oppenheim and Schafer, *Discrete-Time Signal Processing*]
* **Smith, J. O., and Gossett, P. (1984).** A flexible sampling-rate conversion method. *Proc. ICASSP '84*, vol. 9, 112–115. [doi:10.1109/ICASSP.1984.1172555](https://doi.org/10.1109/ICASSP.1984.1172555)
  Changing the sample rate by any ratio, with a windowed sinc from a table and linear interpolation between its entries: `src/hearing/resampler.ts`. [not read; we read Smith's own [later description](https://ccrma.stanford.edu/~jos/resample/) of the method]

## Measuring the speed

* **Hyndman, R. J., and Fan, Y. (1996).** Sample quantiles in statistical packages. *The American Statistician* 50(4), 361–365. [doi:10.1080/00031305.1996.10473566](https://doi.org/10.1080/00031305.1996.10473566)
  The definition of the percentiles, their number 1 (the "nearest rank"): `src/speed/statistics.ts`. [not read; the definition is as in the [documentation of R](https://stat.ethz.ch/R-manual/R-devel/library/stats/html/quantile.html)]

## The network which hears the piano

* **Kwon, T., Jeong, D., and Nam, J. (2020).** Polyphonic piano transcription using autoregressive multi-state note model. *Proc. ISMIR 2020*. [doi:10.5281/zenodo.4245466](https://doi.org/10.5281/zenodo.4245466), [arXiv:2010.01104](https://arxiv.org/abs/2010.01104)
  The model behind `online_amt` (§9); its layers and the states of a key are in `tools/network/streaming.py` and `src/hearing/network.ts`, its steps of 512 samples at 16 kHz in `src/hearing/soundstream.ts`. [read, in parts]
* **Jeong, D. (2020).** Real-time automatic piano music transcription system. *Extended Abstracts for the Late-Breaking Demo Session of ISMIR 2020*. [PDF](https://program.ismir2020.net/static/lbd/ISMIR2020-LBD-444-abstract.pdf), [code](https://github.com/jdasam/online_amt)
  `online_amt` itself: the same model on live sound, and the weights we chose (§9). We follow its code, step by step, in `tools/network/streaming.py`, and compare with it in `tools/network/check.py`. [read, also the code]
* **Hawthorne, C., Elsen, E., Song, J., Roberts, A., Simon, I., Raffel, C., Engel, J., Oore, S., and Eck, D. (2018).** Onsets and Frames: Dual-objective piano transcription. *Proc. ISMIR 2018*. [doi:10.5281/zenodo.1492341](https://doi.org/10.5281/zenodo.1492341), [arXiv:1710.11153](https://arxiv.org/abs/1710.11153)
  The work on which Kwon et al. build: strikes and sounding tones are recognized separately. The code of `online_amt` started from [a version of it](https://github.com/jongwook/onsets-and-frames) by Jong Wook Kim, and so ours in `tools/network/streaming.py` goes back to it. [abstract]
* **Hawthorne, C., Stasyuk, A., Roberts, A., Simon, I., Huang, C.-Z. A., Dieleman, S., Elsen, E., Engel, J., and Eck, D. (2019).** Enabling factorized piano music modeling and generation with the MAESTRO dataset. *ICLR 2019*. [OpenReview](https://openreview.net/forum?id=r1lYRjC9F7), [arXiv:1810.12247](https://arxiv.org/abs/1810.12247)
  MAESTRO, the recordings on which the weights were trained (§9). [abstract]
* **Fernandez, A. (2023).** Onsets and Velocities: Affordable real-time piano transcription using convolutional neural networks. *Proc. EUSIPCO 2023*, 151–155. [doi:10.23919/EUSIPCO58844.2023.10290067](https://doi.org/10.23919/EUSIPCO58844.2023.10290067), [arXiv:2303.04485](https://arxiv.org/abs/2303.04485)
  Only compared, in the table of §9; not used. [read, in parts]
* **claudeberg (2026).** [piano-listener](https://github.com/claudeberg/piano-listener), a port of `online_amt` to the browser.
  Shows that the network runs in a browser, and gives the times we hope for (§9). We copy no code from it. [read: README]
* **Versilian Studios (2016).** [VSCO 2: Community Edition](https://github.com/sgossner/VSCO-2-CE), CC0. Its upright piano was recorded by Simon Dalzell of Ivy Audio.
  Real piano tones to try out the network without a piano: `tools/network/tune.py`. They are not in our repository. [read: the descriptions]

* **Jacob, B., Kligys, S., Chen, B., Zhu, M., Tang, M., Howard, A., Adam, H., and Kalenichenko, D. (2018).** Quantization and training of neural networks for efficient integer-arithmetic-only inference. *Proc. CVPR 2018*, 2704–2713. [doi:10.1109/CVPR.2018.00286](https://doi.org/10.1109/CVPR.2018.00286), [arXiv:1712.05877](https://arxiv.org/abs/1712.05877)
  Whole numbers of 8 bits with a scale and a zero point, as ONNX Runtime computes with them; we tried it and do not use it: `tools/network/shrink.py`, [NETWORK-SIZE.md](NETWORK-SIZE.md). [abstract]
* **Moorer, J. A. (1979).** About this reverberation business. *Computer Music Journal* 3(2), 13–28. [doi:10.2307/3680280](https://doi.org/10.2307/3680280)
  The echo of a room as noise which fades away exponentially, to test the network in one: `tools/network/sounds.py`. [read, in parts]

## Comparing with the score

All planned, for the decision *right / wrong / not sure* (§9).

* **Benetos, E., Klapuri, A., and Dixon, S. (2012).** Score-informed transcription for automatic piano tutoring. *Proc. EUSIPCO 2012*, 2153–2157. [Open access](https://openaccess.city.ac.uk/id/eprint/2094/)
  Two thresholds, a strict and a relaxed one; and that it helps to know the sound of the very piano (plan B). [read]
* **Ewert, S., Wang, S., Müller, M., and Sandler, M. (2016).** Score-informed identification of missing and extra notes in piano recordings. *Proc. ISMIR 2016*. [doi:10.5281/zenodo.1418317](https://doi.org/10.5281/zenodo.1418317), [PDF](https://archives.ismir.net/ismir2016/paper/000123.pdf)
  Extra notes are the hardest to find, so with two hands an extra note must be clearly heard; neighbouring keys are confused when their sound is unknown (plan B). [read]
* **Wang, S., Ewert, S., and Dixon, S. (2017).** Identifying missing and extra notes in piano recordings using score-informed dictionary learning. *IEEE/ACM Transactions on Audio, Speech, and Language Processing* 25(10), 1877–1889. [doi:10.1109/TASLP.2017.2724203](https://doi.org/10.1109/TASLP.2017.2724203)
  The same, improved: extra notes stay the hardest. [read, in parts, for the survey]
* **Cheng, C.-C., Hu, D. J., and Saul, L. K. (2008).** Nonnegative matrix factorization for real time musical analysis and sight-reading evaluation. *Proc. ICASSP 2008*, 2017–2020. [doi:10.1109/ICASSP.2008.4518035](https://doi.org/10.1109/ICASSP.2008.4518035), [poster](https://cseweb.ucsd.edu/~dhu/docs/icassp08_poster.pdf)
  Recording each key of the piano once and comparing with it: plan B. [read: the poster, not the paper]

## Learning and practising

* **Duke, R. A., Simmons, A. L., and Cash, C. D. (2009).** It's not how much; it's how: Characteristics of practice behavior and retention of performance skills. *Journal of Research in Music Education* 56(4), 310–321. [doi:10.1177/0022429408328851](https://doi.org/10.1177/0022429408328851)
  Stopping at a mistake, isolating it, slowing down and repeating until it is right; hesitating on the first tries (§4). [read, for the survey]
* **Stambaugh, L. A. (2011).** When repetition isn't the best practice strategy: Effects of blocked and random practice schedules. *Journal of Research in Music Education* 58(4), 368–383. [doi:10.1177/0022429410385945](https://doi.org/10.1177/0022429410385945)
  Mixing old and new phrases: the morning round (§5). [abstract]
* **Mishra, J. (2014).** Improving sightreading accuracy: A meta-analysis. *Psychology of Music* 42(2), 131–156. [doi:10.1177/0305735612463770](https://doi.org/10.1177/0305735612463770)
  The ear before the eye, and the games Echo valley, Snowed tracks and The fox's own song (§3). [read, in parts, for the survey]
* **Mishra, J. (2016).** Rhythmic and melodic sight reading interventions: Two meta-analyses. *Psychology of Music* 44(5), 1082–1094. [doi:10.1177/0305735615610925](https://doi.org/10.1177/0305735615610925)
  Counting aloud and clapping, always with the written rhythm (§3, §4). [abstract]
* **Deja, J. A., Mayer, S., Čopič Pucihar, K., and Kljun, M. (2022).** A survey of augmented piano prototypes: Has augmentation improved learning experiences? *Proceedings of the ACM on Human-Computer Interaction* 6 (ISS), 226–253. [doi:10.1145/3567719](https://doi.org/10.1145/3567719), [arXiv:2208.09929](https://arxiv.org/abs/2208.09929)
  No falling notes; the picture of the keyboard is only a help, next to the staff (§1). [read, in parts]
* **DiCienzo, A. (2019).** A comparison of the middle C and the mixed intervallic reading approaches on music reading among beginner piano students. Master's thesis, University of Ottawa. [doi:10.20381/ruor-24183](https://doi.org/10.20381/ruor-24183)
  Starting at middle C, and reading by distance as well: Climbing tree (§3, §6). [read, in parts]
* **Kertész, C., and Honbolygó, F. (2023).** First school year tapping predicts children's third-grade literacy skills. *Scientific Reports* 13, 2298. [doi:10.1038/s41598-023-29367-5](https://doi.org/10.1038/s41598-023-29367-5)
  The tolerance of a quarter of a beat and the tempos of the songs (§9), counting the eighths when it is slow (§4), and Raft (§3). [read, in parts]

## Recognizing claps

Planned (§9).

* **MartynU (2026).** [esp32-clap-detection](https://huggingface.co/MartynU/esp32-clap-detection), MIT.
  A small classifier on a few features after an onset: how sudden, how bright, how quickly gone. We take the idea, neither the code nor the numbers. [read: the description]
* **Jylhä, A., and Erkut, C. (2008).** Inferring the hand configuration from hand clapping sounds. *Proc. DAFx-08*, Espoo. [PDF](https://www.dafx.de/paper-archive/2008/papers/dafx08_52.pdf)
  A clap as a short burst of noise, coloured by the hollow between the hands. [not read: the site did not answer, so we know it, its details included, only from a search engine]

## Ideas from other games

* ***Mario Teaches Typing*** (Interplay, 1992). [Wikipedia](https://en.wikipedia.org/wiki/Mario_Teaches_Typing)
  Playing is the skill itself (§1); the hands with the finger to use (§7).
* ***Rocksmith*** (Ubisoft, 2011), its *Riff Repeater*. [Wikipedia](https://en.wikipedia.org/wiki/Rocksmith)
  Repeating a hard part, slower and simpler (§4), but by itself instead of in a menu.
* ***Synthesia*** (Synthesia LLC). [Website](https://www.synthesiagame.com/)
  Waiting for the right tone, apart from playing in time (§3). We do not take its falling notes.
* ***Donkey Konga*** (Namco for Nintendo, 2003). [Review](https://www.nintendoworldreport.com/review/4268/donkey-konga-gamecube)
  Clapping as a controller, and why two players take turns (§9).
