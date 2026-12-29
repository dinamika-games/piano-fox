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

* **Cooley, J. W., and Tukey, J. W. (1965).** An algorithm for the machine calculation of complex Fourier series. *Mathematics of Computation* 19(90), 297–301. [doi:10.1090/S0025-5718-1965-0178586-1](https://doi.org/10.1090/S0025-5718-1965-0178586-1)
  The fast Fourier transform: `src/hearing/spectrum.ts`. [not read; textbook knowledge]
* **Bristow-Johnson, R. (2021).** Audio EQ cookbook. W3C Working Group Note, edited by R. Toy. [w3.org](https://www.w3.org/TR/audio-eq-cookbook/)
  The formulas of the high-pass filter: `src/hearing/highpass.ts`. [read, in parts]

* **Ettinger, T. (2017).** Mulberry32, a generator of random numbers. [Gist](https://gist.github.com/tommyettinger/46a874533244883189143505d203312c), public domain.
  The same noise in each run of the tests: `test/sounds.ts`; the same notes in each check of a game: `src/games/seed.ts`. [not read: found through a search engine]

* **Durstenfeld, R. (1964).** Algorithm 235: Random permutation. *Communications of the ACM* 7(7), 420. [doi:10.1145/364520.364540](https://doi.org/10.1145/364520.364540)
  Shuffles the notes to be read, each order equally likely: `src/judge/drawnnotes.ts`. [not read; textbook knowledge. The entry was checked in the DOI register on 2026-12-28]

* **PKWARE (2026).** APPNOTE.TXT: .ZIP file format specification, version 6.3.11. [pkware.cachefly.net](https://pkware.cachefly.net/webdocs/casestudies/APPNOTE.TXT)
  The archive of the recordings: `src/recording/zip.ts`, and reading it: `tools/evaluate/unzip.ts`. [read, in parts]

* **Mills, D., Martin, J. (ed.), Burbank, J., and Kasch, W. (2010).** Network Time Protocol version 4: protocol and algorithms specification. RFC 5905, IETF. [rfc-editor.org](https://www.rfc-editor.org/rfc/rfc5905)
  The idea of its clock filter (section 10): of the last comparisons of two clocks, trust the one with the least delay. We use it between the clock of the page and that of the sound, but take none of its other steps: `src/input/clock.ts`. [read, section 10 only]

## Finding the moment of a strike

[ONSETS.md](ONSETS.md) tells why we chose these, and what we measured.

* **Böck, S., Krebs, F., and Schedl, M. (2012).** Evaluating the online capabilities of onset detection methods. *Proc. ISMIR 2012*, 49–54. [doi:10.5281/zenodo.1416036](https://doi.org/10.5281/zenodo.1416036), [PDF](https://archives.ismir.net/ismir2012/paper/000049.pdf)
  The spectral flux over narrow bands with logarithmic levels, and picking its peaks above a moving mean, on live sound: `src/hearing/onsets.ts`. We compare over a longer time, count in dB, and set other thresholds. [read, in parts]
* **Bello, J. P., Daudet, L., Abdallah, S., Duxbury, C., Davies, M., and Sandler, M. B. (2005).** A tutorial on onset detection in music signals. *IEEE Transactions on Speech and Audio Processing* 13(5), 1035–1047. [doi:10.1109/TSA.2005.851998](https://doi.org/10.1109/TSA.2005.851998)
  What an onset is, and the overview of the methods from which we chose. [abstract, and the beginning]
* **Maeda, N. (1985).** A method for reading and checking phase time in auto-processing system of seismic wave data. *Zisin (Journal of the Seismological Society of Japan, 2nd ser.)* 38(3), 365–379. [doi:10.4294/zisin1948.38.3_365](https://doi.org/10.4294/zisin1948.38.3_365)
  The exact moment, as the arrival of an earthquake: where Akaike's information criterion of the sound before and after is the lowest, computed from the samples themselves: `changePoint` in `src/hearing/onsets.ts`. [abstract; the text is in Japanese]
* **Stowell, D., and Plumbley, M. D. (2007).** Adaptive whitening for improved real-time audio onset detection. *Proc. International Computer Music Conference (ICMC 2007)*, 312–319. [Record at the University of Surrey](https://openresearch.surrey.ac.uk/esploro/outputs/conferencePresentation/Adaptive-whitening-for-improved-real-time-audio/99513962202346)
  The idea to judge the level against the loudest one of late, which slowly fades; we use it only for what counts as silence, and for all frequencies at once: `src/hearing/onsets.ts`. [abstract, and its description in Böck et al. (2012), section 2.1.3]
* **Goebl, W., Bresin, R., and Galembo, A. (2005).** Touch and temporal behavior of grand piano actions. *The Journal of the Acoustical Society of America* 118(2), 1154–1165. [doi:10.1121/1.1944648](https://doi.org/10.1121/1.1944648)
  That the finger meets the key well before the hammer meets the string, so "the time of the strike" has to say which of the two it means: ONSETS.md. [not read; we know it from Goebl and Palmer (2008), [doi:10.1007/s00221-007-1252-1](https://doi.org/10.1007/s00221-007-1252-1), as a search engine quotes them]

## Measuring the tuning of the piano

[TUNING.md](TUNING.md) tells how we use these, and what we measured.

* **Fletcher, H. (1964).** Normal vibration frequencies of a stiff piano string. *The Journal of the Acoustical Society of America* 36(1), 203–209. [doi:10.1121/1.1918933](https://doi.org/10.1121/1.1918933)
  The formula for the partials of a stiff string, which are sharper than multiples of the lowest one: `src/hearing/tuning.ts`. [abstract, which has the formula]
* **Hermes, D. J. (1988).** Measurement of pitch by subharmonic summation. *The Journal of the Acoustical Society of America* 83(1), 257–264. [doi:10.1121/1.396427](https://doi.org/10.1121/1.396427)
  Finding the pitch by adding up what lies at the partials, also when the lowest one is missing: the search in `src/hearing/tuning.ts`. Our weights are others, and the partials follow Fletcher's formula. [abstract]
* **Rauhala, J., Lehtonen, H.-M., and Välimäki, V. (2007).** Fast automatic inharmonicity estimation algorithm. *The Journal of the Acoustical Society of America* 121(5), EL184–EL189. [doi:10.1121/1.2719043](https://doi.org/10.1121/1.2719043)
  Making the deviations between the expected partials and the peaks small, round after round: the fit in `src/hearing/tuning.ts`. Ours is a least-squares fit of pitch and inharmonicity together. [abstract]
* **Jacobsen, E., and Kootsookos, P. (2007).** Fast, accurate frequency estimators. In R. G. Lyons (ed.), *Streamlining Digital Signal Processing*, 105–115. [doi:10.1002/9780470170090.ch10](https://doi.org/10.1002/9780470170090.ch10)
  Reading the frequency of a peak between the steps of the spectrum; we take the parabola through three levels in dB: `src/hearing/tuning.ts`. [abstract]
* **Hampel, F. R. (1974).** The influence curve and its role in robust estimation. *Journal of the American Statistical Association* 69(346), 383–393. [doi:10.1080/01621459.1974.10482962](https://doi.org/10.1080/01621459.1974.10482962)
  Why a single wrong key must not move the result: only keys near the median count, and the spread is the median distance: `src/hearing/tuning.ts`. For the same reason, the level of the claps is a median: `src/hearing/hellohands.ts`, and so is the constant delay: `src/judge/timekeeper.ts`. [abstract]
* **Beaton, A. E., and Tukey, J. W. (1974).** The fitting of power series, meaning polynomials, illustrated on band-spectroscopic data. *Technometrics* 16(2), 147–185. [doi:10.1080/00401706.1974.10489171](https://doi.org/10.1080/00401706.1974.10489171)
  Tukey's biweight: peaks which lie far from a partial count less in the fit, or not at all: `src/hearing/tuning.ts`. [not read; textbook knowledge]
* **Dixon, S., Mauch, M., and Tidhar, D. (2012).** Estimation of harpsichord inharmonicity and temperament from musical recordings. *The Journal of the Acoustical Society of America* 131(1), 878–887. [doi:10.1121/1.3651238](https://doi.org/10.1121/1.3651238)
  The plan as a whole: exact frequencies of the partials and robust statistics give the pitch and the inharmonicity of each key, and these the tuning of the instrument. [abstract]
* **Railsback, O. L. (1938).** Scale temperament as applied to piano tuning. *The Journal of the Acoustical Society of America* 9(3), 274. [doi:10.1121/1.1902056](https://doi.org/10.1121/1.1902056)
  That tuners stretch the octaves, most of all at both ends of the keyboard; so we ask for keys in its middle: TUNING.md. [abstract]
* **Rigaud, F., David, B., and Daudet, L. (2013).** A parametric model and estimation techniques for the inharmonicity and tuning of the piano. *The Journal of the Acoustical Society of America* 133(5), 3107–3118. [doi:10.1121/1.4799806](https://doi.org/10.1121/1.4799806)
  That the stretching follows from the inharmonicity, and that both can be measured when the played keys are known. [abstract]
* **Weinreich, G. (1977).** Coupled piano strings. *The Journal of the Acoustical Society of America* 62(6), 1474–1484. [doi:10.1121/1.381677](https://doi.org/10.1121/1.381677)
  That the strings of one key pull at each other over the bridge, so adding computed strings, as our tests do, is simpler than life. [abstract]
* **Kirk, R. E. (1959).** Tuning preferences for piano unison groups. *The Journal of the Acoustical Society of America* 31(12), 1644–1648. [doi:10.1121/1.1907673](https://doi.org/10.1121/1.1907673)
  How far the strings of one key of a well tuned piano are apart, 1 to 2 cents: a test in `tools/tuning/keys.mjs`. [abstract]
* **Edwards, D., Dixon, S., Benetos, E., Maezawa, A., and Kusaka, Y. (2024).** A data-driven analysis of robust automatic piano transcription. *IEEE Signal Processing Letters* 31, 681–685. [doi:10.1109/LSP.2024.3363646](https://doi.org/10.1109/LSP.2024.3363646), [arXiv:2402.01424](https://arxiv.org/abs/2402.01424)
  That networks learn the tuning of the pianos they were trained on, and lose accuracy on others; why we correct it, and measure from when on: `tools/tuning/shift.mjs`. [read, in parts]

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
  MAESTRO, the recordings on which the weights were trained (§9). Six of its pieces also serve to measure the onsets, as the piano wrote down each strike: `tools/onsets/`. [abstract]
* **Fernandez, A. (2023).** Onsets and Velocities: Affordable real-time piano transcription using convolutional neural networks. *Proc. EUSIPCO 2023*, 151–155. [doi:10.23919/EUSIPCO58844.2023.10290067](https://doi.org/10.23919/EUSIPCO58844.2023.10290067), [arXiv:2303.04485](https://arxiv.org/abs/2303.04485)
  Only compared, in the table of §9; not used. [read, in parts]
* **claudeberg (2026).** [piano-listener](https://github.com/claudeberg/piano-listener), a port of `online_amt` to the browser.
  Shows that the network runs in a browser, and gives the times we hope for (§9). We copy no code from it. [read: README]
* **Versilian Studios (2016).** [VSCO 2: Community Edition](https://github.com/sgossner/VSCO-2-CE), CC0. Its upright piano was recorded by Simon Dalzell of Ivy Audio.
  Real piano tones to try out the network without a piano: `tools/network/tune.py`; strikes with known times for the onsets: `tools/onsets/`; and tones out of tune by known amounts: `tools/tuning/`. They are not in our repository. [read: the descriptions]
* **Versilian Studios (2019).** [Versilian Community Sample Library](https://github.com/sgossner/VCSL), CC0.
  The tones of four pianos, from which we make right and wrong answers: `tools/decision/`. They are not in our repository. Ten tones of its *Steinway B* are the piano of the game, `public/sounds/piano.flac`, made by `tools/sounds/make.mjs`. Its upright piano *Knight* is the one of VSCO 2. [read: the descriptions]

* **Jacob, B., Kligys, S., Chen, B., Zhu, M., Tang, M., Howard, A., Adam, H., and Kalenichenko, D. (2018).** Quantization and training of neural networks for efficient integer-arithmetic-only inference. *Proc. CVPR 2018*, 2704–2713. [doi:10.1109/CVPR.2018.00286](https://doi.org/10.1109/CVPR.2018.00286), [arXiv:1712.05877](https://arxiv.org/abs/1712.05877)
  Whole numbers of 8 bits with a scale and a zero point, as ONNX Runtime computes with them; we tried it and do not use it: `tools/network/shrink.py`, [NETWORK-SIZE.md](NETWORK-SIZE.md). [abstract]
* **Moorer, J. A. (1979).** About this reverberation business. *Computer Music Journal* 3(2), 13–28. [doi:10.2307/3680280](https://doi.org/10.2307/3680280)
  The echo of a room as noise which fades away exponentially, to test the network and the onsets in one: `tools/network/sounds.py`, `test/sounds.ts`. [read, in parts]

## Comparing with the score

For the decision *right / wrong / not sure* (§9); [DECISION.md](DECISION.md) tells how it works, and what we measured. Plan B is only planned.

* **Benetos, E., Klapuri, A., and Dixon, S. (2012).** Score-informed transcription for automatic piano tutoring. *Proc. EUSIPCO 2012*, 2153–2157. [Open access](https://openaccess.city.ac.uk/id/eprint/2094/)
  Two thresholds, a strict and a relaxed one: `src/hearing/decision.ts`. And that it helps to know the sound of the very piano (plan B). [read]
* **Ewert, S., Wang, S., Müller, M., and Sandler, M. (2016).** Score-informed identification of missing and extra notes in piano recordings. *Proc. ISMIR 2016*. [doi:10.5281/zenodo.1418317](https://doi.org/10.5281/zenodo.1418317), [PDF](https://archives.ismir.net/ismir2016/paper/000123.pdf)
  Extra notes are the hardest to find, so with two hands an extra note must be clearly heard: `src/hearing/decision.ts`; neighbouring keys are confused when their sound is unknown (plan B). [read]
* **Wang, S., Ewert, S., and Dixon, S. (2017).** Identifying missing and extra notes in piano recordings using score-informed dictionary learning. *IEEE/ACM Transactions on Audio, Speech, and Language Processing* 25(10), 1877–1889. [doi:10.1109/TASLP.2017.2724203](https://doi.org/10.1109/TASLP.2017.2724203)
  The same, improved: extra notes stay the hardest. [read, in parts, for the survey]
* **Cheng, C.-C., Hu, D. J., and Saul, L. K. (2008).** Nonnegative matrix factorization for real time musical analysis and sight-reading evaluation. *Proc. ICASSP 2008*, 2017–2020. [doi:10.1109/ICASSP.2008.4518035](https://doi.org/10.1109/ICASSP.2008.4518035), [poster](https://cseweb.ucsd.edu/~dhu/docs/icassp08_poster.pdf)
  Recording each key of the piano once and comparing with it: plan B. [read: the poster, not the paper]

* **Wilson, E. B. (1927).** Probable inference, the law of succession, and statistical inference. *Journal of the American Statistical Association* 22(158), 209–212. [doi:10.1080/01621459.1927.10502953](https://doi.org/10.1080/01621459.1927.10502953)
  The interval of a share, so that few cases are not oversold, and how many recordings a goal needs: `src/recording/cases.ts`, used by `tools/decision/measure.mjs` and `tools/evaluate/table.ts`. [not read; textbook knowledge]
* **Garwood, F. (1936).** Fiducial limits for the Poisson distribution. *Biometrika* 28(3–4), 437–442. [doi:10.1093/biomet/28.3-4.437](https://doi.org/10.1093/biomet/28.3-4.437)
  How often something may really happen in a minute if it was seen so many times, so how long one has to listen: `src/recording/cases.ts`, `tools/evaluate/table.ts`. [not read; textbook knowledge; checked in the DOI register on 2026-12-28]
* **Needleman, S. B., and Wunsch, C. D. (1970).** A general method applicable to the search for similarities in the amino acid sequence of two proteins. *Journal of Molecular Biology* 48(3), 443–453. [doi:10.1016/0022-2836(70)90057-4](https://doi.org/10.1016/0022-2836(70)90057-4)
  The best way through two lists in order, found step by step: which strike belongs to which light in a recording, `tools/evaluate/align.ts`, and to which note in a rhythm, `src/judge/assign.ts`. [not read; textbook knowledge; checked in the DOI register on 2026-12-28]
* **Panayotov, V., Chen, G., Povey, D., and Khudanpur, S. (2015).** Librispeech: An ASR corpus based on public domain audio books. *Proc. ICASSP 2015*, 5206–5210. [doi:10.1109/ICASSP.2015.7178964](https://doi.org/10.1109/ICASSP.2015.7178964)
  Read speech, to find out what the decision makes of talking: `tools/decision/scenes.mjs`. We use the small part [Mini LibriSpeech](https://www.openslr.org/31/) (CC BY 4.0), which is not in our repository. [not read: only the page of the data]

## Learning and practising

* **Duke, R. A., Simmons, A. L., and Cash, C. D. (2009).** It's not how much; it's how: Characteristics of practice behavior and retention of performance skills. *Journal of Research in Music Education* 56(4), 310–321. [doi:10.1177/0022429408328851](https://doi.org/10.1177/0022429408328851)
  Stopping at a mistake, isolating it, slowing down and repeating until it is right: `src/judge/repetition.ts`, `rhythm.ts`, [REPETITION.md](REPETITION.md); hesitating on the first tries: `src/judge/intime.ts`. [read, for the survey]
* **Stambaugh, L. A. (2011).** When repetition isn't the best practice strategy: Effects of blocked and random practice schedules. *Journal of Research in Music Education* 58(4), 368–383. [doi:10.1177/0022429410385945](https://doi.org/10.1177/0022429410385945)
  Mixing old and new phrases: the morning round (§5). [abstract]
* **Mishra, J. (2014).** Improving sightreading accuracy: A meta-analysis. *Psychology of Music* 42(2), 131–156. [doi:10.1177/0305735612463770](https://doi.org/10.1177/0305735612463770)
  The ear before the eye, and the games Echo valley, Snowed tracks and The fox's own song (§3). [read, in parts, for the survey]
* **Mishra, J. (2016).** Rhythmic and melodic sight reading interventions: Two meta-analyses. *Psychology of Music* 44(5), 1082–1094. [doi:10.1177/0305735615610925](https://doi.org/10.1177/0305735615610925)
  Counting aloud and clapping, always with the written rhythm (§3, §4): `countAlong` in `src/judge/rhythm.ts`. [abstract]
* **Deja, J. A., Mayer, S., Čopič Pucihar, K., and Kljun, M. (2022).** A survey of augmented piano prototypes: Has augmentation improved learning experiences? *Proceedings of the ACM on Human-Computer Interaction* 6 (ISS), 226–253. [doi:10.1145/3567719](https://doi.org/10.1145/3567719), [arXiv:2208.09929](https://arxiv.org/abs/2208.09929)
  No falling notes; the picture of the keyboard is only a help, next to the staff (§1). [read, in parts]
* **Winstein, C. J., Pohl, P. S., and Lewthwaite, R. (1994).** Effects of physical guidance and knowledge of results on motor learning: Support for the guidance hypothesis. *Research Quarterly for Exercise and Sport* 65(4), 316–323. [doi:10.1080/02701367.1994.10607635](https://doi.org/10.1080/02701367.1994.10607635)
  Much guidance while practising was remembered worst. So the picture of the keys comes late, gets less, and a phrase is won only without it: `src/game/helpsteps.ts`, [GAMES.md](GAMES.md#the-help). [abstract]
* **DiCienzo, A. (2019).** A comparison of the middle C and the mixed intervallic reading approaches on music reading among beginner piano students. Master's thesis, University of Ottawa. [doi:10.20381/ruor-24183](https://doi.org/10.20381/ruor-24183)
  Starting at middle C, and reading by distance as well: Climbing tree (§3, §6). [read, in parts]
* **Kertész, C., and Honbolygó, F. (2023).** First school year tapping predicts children's third-grade literacy skills. *Scientific Reports* 13, 2298. [doi:10.1038/s41598-023-29367-5](https://doi.org/10.1038/s41598-023-29367-5)
  The tolerance of a quarter of a beat (`src/judge/timing.ts`) and the tempos of the songs (§9), counting the eighths when it is slow (§4, `src/judge/count.ts`), and Raft (§3). Why clapping gets no slower than 80%: `src/judge/rhythm.ts`. How steady our made-up children are: `tools/timing/children.ts`, [TIMING.md](TIMING.md). [read, in parts]

## Training the ear

For *Hide and seek*, `src/games/hideandseek.ts` and `src/judge/drawncalls.ts`. Checked on 2026-12-29 in the DOI register (Crossref), which has the abstracts.

* **Hair, H. I. (1977).** Discrimination of tonal direction on verbal and nonverbal tasks by first grade children. *Journal of Research in Music Education* 25(3), 197–210. [doi:10.2307/3345304](https://doi.org/10.2307/3345304)
  Many children could play in which direction tones go, but not say it. So the child answers with a key, and nothing has to be named. [abstract]
* **Webster, P. R., and Schlentrich, K. (1982).** Discrimination of pitch direction by preschool children with verbal and nonverbal tasks. *Journal of Research in Music Education* 30(3), 151–161. [doi:10.2307/3345082](https://doi.org/10.2307/3345082)
  The same for 107 children of four and five: playing is their most natural answer. A third did not get beyond chance, hence the help after some mistakes. [abstract]
* **Stalinski, S. M., Schellenberg, E. G., and Trehub, S. E. (2008).** Developmental changes in the perception of pitch contour: distinguishing up from down. *The Journal of the Acoustical Society of America* 124(3), 1759–1763. [doi:10.1121/1.2956470](https://doi.org/10.1121/1.2956470)
  Five-year-olds tell up from down also for a semitone and less, and the larger the distance, the better. So the outer tones come first, and one step is not too small later on. Their tones lasted 1 s, ours 0.5 s. [abstract]
* **Costa-Giomi, E., and Descombes, V. (1996).** Pitch labels with single and multiple meanings: a study with French-speaking children. *Journal of Research in Music Education* 44(3), 204–214. [doi:10.2307/3345594](https://doi.org/10.2307/3345594)
  Words like "high" and "low", which also mean other things, are harder for children. So an arrow, the place and the sound tell it, too. [abstract]

## The tick and the visible beat

[BEAT.md](BEAT.md) tells how they work. Checked on 2026-12-28.

* **Gan, L., Huang, Y., Zhou, L., Qian, C., and Wu, X. (2015).** Synchronization to a bouncing ball with a realistic motion trajectory. *Scientific Reports* 5, 11974. [doi:10.1038/srep11974](https://doi.org/10.1038/srep11974)
  That people keep time with a ball which bounces like a real one as steadily as with a metronome, so the visible beat is a ball which hops: `src/game/beatpicture.ts`. Ours is much smaller, and hops around a ring. [abstract]
* **Wilson, C. (2013).** A tale of two clocks. *web.dev*, 9 January 2013. [web.dev](https://web.dev/articles/audio-scheduling)
  Planning sounds a little ahead on the clock of the sound, by a timer which may be late: `src/sound/ticker.ts`. We take back what is no longer wanted. [read, through a summary]
* **W3C (2023).** Web Content Accessibility Guidelines (WCAG) 2.2, criterion 2.3.1, "Three flashes or below threshold". [w3.org](https://www.w3.org/WAI/WCAG22/Understanding/three-flashes-or-below-threshold.html)
  What must not flash, and how large it may be: `src/game/beatview.ts`. [read, this criterion only]

## The screen and the first tap

Checked on 2026-12-29. What we take from each: [LEVEL.md](LEVEL.md#the-screen-and-the-sound).

* **WHATWG (2026).** HTML Standard, section "Tracking user activation". [html.spec.whatwg.org](https://html.spec.whatwg.org/multipage/interaction.html#tracking-user-activation)
  Which events count as a tap: `src/sound/start.ts`. [read, in parts]
* **Cáceres, M. (ed.) (2026).** Screen Wake Lock API. W3C Working Draft, 24 December 2026. [w3.org](https://www.w3.org/TR/screen-wake-lock/)
  Keeping the screen on, and when the browser ends or refuses that: `src/screen.ts`. [read, in parts]
* **Adenot, P., and Wilson, M. (eds.) (2026).** Web Audio API 1.1. W3C Editor's Draft, 21 December 2026. [webaudio.github.io](https://webaudio.github.io/web-audio-api/)
  What happens to the sound before a tap and during a call: `src/sound/start.ts`. [read, in parts]
* **Cáceres, M. (2023).** The User Activation API. WebKit blog. [webkit.org](https://webkit.org/blog/13862/the-user-activation-api/)
  That Safari counts the same events. [read]
* **WebKit bug 263627 (2023).** AudioContext is not consistently resumed when page is brought to foreground. [bugs.webkit.org](https://bugs.webkit.org/show_bug.cgi?id=263627)
  Looking at the clock and not only at the state, and suspending and resuming (comment 3): `src/sound/start.ts`. [read]

## Judging the time

[TIMING.md](TIMING.md) tells how it works, and what we measured with made-up children. Checked on 2026-12-28.

* **Repp, B. H. (2005).** Sensorimotor synchronization: A review of the tapping literature. *Psychonomic Bulletin & Review* 12(6), 969–992. [doi:10.3758/BF03206433](https://doi.org/10.3758/BF03206433)
  People tap ahead of a beat, so the constant delay may be negative: `src/judge/timekeeper.ts`. [abstract; the finding as quoted by Nave et al.]
* **Nave, K. M., Carrillo, C., Jacoby, N., Trainor, L., and Hannon, E. (2024).** The development of rhythmic categories as revealed through an iterative production task. *Cognition* 242, 105634. [doi:10.1016/j.cognition.2023.105634](https://doi.org/10.1016/j.cognition.2023.105634), [manuscript](https://trainorlab.mcmaster.ca/publications/pdfs/Nave_2023.pdf)
  How early children tap, and how much that differs between them: the delay at the start in `src/judge/timekeeper.ts`, and `tools/timing/children.ts`. [read, in parts: the manuscript, not the printed version]
* **Šerbetar, I., Petanjek, Z., and Zarevski, P. (2024).** Repetitive movement timing of preschool children and young adults assessed by the Wing-Kristofferson model. *Croatian Journal of Education* 26(1), 163–184. [doi:10.15516/cje.v26i1.5318](https://doi.org/10.15516/cje.v26i1.5318)
  How much faster children get once the beat falls silent: the drifts in `tools/timing/simulate.mjs`. [read, in parts]
* **Nicosia, J., Wang, B., Aschenbrenner, A. J., Sliwinski, M. J., Yabiku, S. T., Roque, N. A., Germine, L. T., Bateman, R. J., Morris, J. C., and Hassenstab, J. (2023).** To BYOD or not: Are device latencies important for bring-your-own-device (BYOD) smartphone cognitive testing? *Behavior Research Methods* 55(6), 2800–2812. [doi:10.3758/s13428-022-01925-1](https://doi.org/10.3758/s13428-022-01925-1)
  How late phones are, for the delay at the start and its limits: `src/judge/timekeeper.ts`. [abstract]
* **Sen, P. K. (1968).** Estimates of the regression coefficient based on Kendall's tau. *Journal of the American Statistical Association* 63(324), 1379–1389. [doi:10.1080/01621459.1968.10480934](https://doi.org/10.1080/01621459.1968.10480934)
  Whether a beat runs away, although single notes are wrong: `src/judge/timekeeper.ts`. [not read; textbook knowledge]
* **Mardia, K. V., and Jupp, P. E. (1999).** *Directional Statistics*. Wiley. [doi:10.1002/9780470316979](https://doi.org/10.1002/9780470316979)
  From the consistency of tapping, as studies give it, to the spread in milliseconds: `tools/timing/children.ts`. [not read; textbook knowledge]
* **Box, G. E. P., and Muller, M. E. (1958).** A note on the generation of random normal deviates. *The Annals of Mathematical Statistics* 29(2), 610–611. [doi:10.1214/aoms/1177706645](https://doi.org/10.1214/aoms/1177706645)
  Random errors of the made-up children: `tools/timing/children.ts`. [not read; textbook knowledge]

## The piano of the game

* **International Telecommunication Union (2023).** Algorithms to measure audio programme loudness and true-peak audio level. *Recommendation ITU-R BS.1770-5*. [itu.int](https://www.itu.int/rec/R-REC-BS.1770-5-202311-I)
  How loud a tone is to people, to make all keys equally loud: `tools/sounds/loudness.mjs`. We measure one block of 0.4 s from the strike on, without its gates. [not read: the site did not give us the text; our numbers agree with those of the filter `ebur128` of FFmpeg within 0.1 dB]
* **Satish, N., and Dignam, D. (2015).** Ported enclosure and automated equalization of frequency response in a micro-speaker audio system. *US patent 9,118,992 B2*, Nvidia. [Google Patents](https://patents.google.com/patent/US9118992B2/en)
  Only for one sentence: a tiny loudspeaker in a closed box loses 12 dB per octave below a critical frequency. So we imagine the loudspeaker of a phone: `throughPhone` in `tools/sounds/loudness.mjs`. We do not use what is patented. [read, in parts]
* **Schouten, J. F., Ritsma, R. J., and Cardozo, B. L. (1962).** Pitch of the residue. *The Journal of the Acoustical Society of America* 34(9B), 1418–1424. [doi:10.1121/1.1918360](https://doi.org/10.1121/1.1918360)
  One hears the pitch of a tone also without its lowest partials, so low keys may lose them on a phone: `tools/sounds/make.mjs`. [not read; textbook knowledge]
* **van Beurden, M. Q. C., and Weaver, A. (2024).** Free Lossless Audio Codec (FLAC). *RFC 9639*, IETF. [rfc-editor.org](https://www.rfc-editor.org/rfc/rfc9639)
  The format of the tones, and its first block, which `test/sound.test.ts` reads. [read, in parts]
* **Adenot, P., and Choi, H. (eds.) (2026).** Web Audio API 1.1. W3C Working Draft. [w3.org](https://www.w3.org/TR/webaudio-1.1/)
  Playing at exact times, the damper as an exponential fall, and how late the loudspeaker is: `src/sound/piano.ts`. [read, in parts]
* **MDN contributors.** Web audio codec guide. [developer.mozilla.org](https://developer.mozilla.org/en-US/docs/Web/Media/Guides/Formats/Audio_codecs)
  Which browsers read which format: [SOUNDS.md](SOUNDS.md). [read, in parts]

## A digital piano on a cable

Checked on 2026-12-29. What we take from each: [MIDI.md](MIDI.md).

* **W3C (2026).** Web MIDI API. W3C Working Draft, 22 December 2026. [w3.org](https://www.w3.org/TR/webmidi/)
  The messages, their time stamps, what is plugged in and out, the permission and the policy: `src/input/midi.ts`. [read, in parts]
* **Chrome for Developers.** Access to MIDI devices now requires user permission. [developer.chrome.com](https://developer.chrome.com/blog/web-midi-permission-prompt)
  That Chrome asks for every use since version 124. [read]
* **Mozilla.** Site permission add-ons for Web MIDI, on the list dev-platform: [groups.google.com](https://groups.google.com/a/mozilla.org/g/dev-platform/c/15O04X2jE28), and bug 1752906: [bugzilla.mozilla.org](https://bugzilla.mozilla.org/show_bug.cgi?id=1752906)
  What Firefox asks, and that it refuses if nothing is connected. [read, in parts]
* **MDN contributors.** Web MIDI API. [developer.mozilla.org](https://developer.mozilla.org/en-US/docs/Web/API/Web_MIDI_API); **caniuse.** [caniuse.com](https://caniuse.com/midi)
  Which browsers can do it. [read, in parts]
* **MIDI Association.** *MIDI 1.0 Detailed Specification*, on ending a tone by velocity 0, as quoted in its forum: [midi.org](https://midi.org/community/midi-specifications/writing-midi-software-send-note-off-or-zero-velocity-note-on); and the summary of the messages: [midi.org](https://midi.org/summary-of-midi-1-0-messages)
  What a piano sends: `src/input/midi.ts`. [the forum and the summary read; the specification itself not read]
* **MIDI Association.** *General MIDI System Level 1.*
  That channel 10 is only for drums: `src/input/midi.ts`. [not read; taken from [Wikipedia](https://en.wikipedia.org/wiki/General_MIDI)]
* **Chromium.** `media/midi/midi_message_queue.h`. [GitHub](https://github.com/chromium/chromium/blob/main/media/midi/midi_message_queue.h)
  That the browser completes running status. [read]

## The voice of the fox

* **Kim, J., Kong, J., and Son, J. (2021).** Conditional variational autoencoder with adversarial learning for end-to-end text-to-speech. *Proc. 38th International Conference on Machine Learning (ICML)*, PMLR 139, 5530–5540. [Proceedings](https://proceedings.mlr.press/v139/kim21f.html), [arXiv:2106.06103](https://arxiv.org/abs/2106.06103)
  The kind of network with which Piper speaks. We only use the finished program. [abstract]
* ***Piper*** (Open Home Foundation; first by Michael Hansen for Rhasspy). [GitHub](https://github.com/OHF-Voice/piper1-gpl), [voices](https://huggingface.co/rhasspy/piper-voices)
  Speaks the sentences beforehand, on the computer of the developer: `tools/voice/make.py`. The voice is `en_GB-cori-high` by Bryce Beattie, trained on LibriVox: [LICENSES.md](LICENSES.md#the-voice).
* **Radford, A., Kim, J. W., Xu, T., Brockman, G., McLeavey, C., and Sutskever, I. (2022).** Robust speech recognition via large-scale weak supervision. Preprint. [arXiv:2212.04356](https://arxiv.org/abs/2212.04356)
  *Whisper*, whose small English network `base.en` listened once to the finished files, on our own computer, to find missing or garbled words: [VOICE.md](VOICE.md#the-files). It is not part of the project. [abstract]
* The loudness of the sentences is measured as that of the piano, by ITU-R BS.1770-5, [above](#the-piano-of-the-game).

## Recognizing claps

[CLAPS.md](CLAPS.md) tells how we use these, and what we measured.

* **MartynU (2026).** [esp32-clap-detection](https://huggingface.co/MartynU/esp32-clap-detection), MIT.
  A small classifier on a few features after an onset: how sudden, how bright, how quickly gone: `src/hearing/clapfeatures.ts`. We take the idea, and that the part from 1 to 4 kHz counts; neither the code nor the numbers. [read: the description, and the code of the features]
* **Repp, B. H. (1987).** The sound of two hands clapping: An exploratory study. *The Journal of the Acoustical Society of America* 81(4), 1100–1109. [doi:10.1121/1.394630](https://doi.org/10.1121/1.394630)
  That the spectrum of a clap depends on the person and on how the hands are held, so we look at many people and ways: CLAPS.md. And how evenly each person claps, as quoted by Papadakis and Stavroulakis (2020): `src/hearing/clapfinder.ts`. [abstract]
* **Jylhä, A., and Erkut, C. (2008).** Inferring the hand configuration from hand clapping sounds. *Proc. DAFx-08*, Espoo. [PDF](https://www.dafx.de/paper-archive/2008/papers/dafx08_52.pdf)
  A clap as a short burst of noise, coloured by the hollow between the hands. [not read: the site did not answer, so we know it, its details included, only from a search engine]
* **Boll, S. F. (1979).** Suppression of acoustic noise in speech using spectral subtraction. *IEEE Transactions on Acoustics, Speech, and Signal Processing* 27(2), 113–120. [doi:10.1109/TASSP.1979.1163209](https://doi.org/10.1109/TASSP.1979.1163209)
  Taking out what was heard before the onset, by subtracting its spectrum: `src/hearing/clapfeatures.ts`. [not read; textbook knowledge]
* **Rabiner, L. R. (1977).** On the use of autocorrelation analysis for pitch detection. *IEEE Transactions on Acoustics, Speech, and Signal Processing* 25(1), 24–33. [doi:10.1109/TASSP.1977.1162905](https://doi.org/10.1109/TASSP.1977.1162905)
  How much of a pitch there is, as the highest peak of the autocorrelation: `src/hearing/clapfeatures.ts`. [not read; textbook knowledge]
* **Gray, A. H., and Markel, J. D. (1974).** A spectral-flatness measure for studying the autocorrelation method of linear prediction of speech analysis. *IEEE Transactions on Acoustics, Speech, and Signal Processing* 22(3), 207–217. [doi:10.1109/TASSP.1974.1162572](https://doi.org/10.1109/TASSP.1974.1162572)
  How flat a spectrum is, as a measure of noise; tried and not used, see CLAPS.md. [not read; textbook knowledge]
* **Hanley, J. A., and McNeil, B. J. (1982).** The meaning and use of the area under a receiver operating characteristic (ROC) curve. *Radiology* 143(1), 29–36. [doi:10.1148/radiology.143.1.7063747](https://doi.org/10.1148/radiology.143.1.7063747)
  The separation of two kinds of sounds by one number, as the chance that one has more of it than the other: `tools/claps/measure.mjs`. [abstract]
* **Cox, D. R. (1958).** The regression analysis of binary sequences. *Journal of the Royal Statistical Society, Series B* 20(2), 215–232. [doi:10.1111/j.2517-6161.1958.tb00292.x](https://doi.org/10.1111/j.2517-6161.1958.tb00292.x)
  Logistic regression: the classifier of the claps, `src/hearing/clapclassifier.ts`, trained by `tools/claps/train.mjs`; and to see how much all features tell together, `tools/claps/measure.mjs`. [not read; textbook knowledge]
* **le Cessie, S., and van Houwelingen, J. C. (1992).** Ridge estimators in logistic regression. *Journal of the Royal Statistical Society, Series C (Applied Statistics)* 41(1), 191–201. [doi:10.2307/2347628](https://doi.org/10.2307/2347628)
  Keeping the weights of the regression small, so that they fit people who are not in the training: `tools/claps/train.mjs`. We do not choose the amount as they do. [abstract]
* **Papadakis, N. M., and Stavroulakis, G. E. (2020).** Handclap for acoustic measurements: Optimal application and limitations. *Acoustics* 2(2), 224–245. [doi:10.3390/acoustics2020015](https://doi.org/10.3390/acoustics2020015)
  How evenly people clap: they quote Repp (1987), whose people had a standard deviation of 0.7 to 5.2 dB each. So how much softer than usual a clap may be: `src/hearing/clapfinder.ts`. [read, in parts]

The recordings with which we measured, all got by `tools/claps/fetch.py`; none is in our repository. With a part of them, and with the piano tones of VSCO 2 and VCSL, we trained the classifier (`src/hearing/clapweights.ts`):

* **Lee, K., Lai, S.-Y., Moliner, E., and Meyer-Kahlen, N. (2026).** Anechoic Handclaps. Zenodo. [doi:10.5281/zenodo.22892926](https://doi.org/10.5281/zenodo.22892926), CC BY 4.0.
  Claps of 17 people in ten ways, without a room. Their loudness, clap after clap, also shows how evenly people clap: `tools/claps/hands.mjs`. [read: the description]
* **Fonseca, E., Favory, X., Pons, J., Font, F., and Serra, X. (2022).** FSD50K: An open dataset of human-labeled sound events. *IEEE/ACM Transactions on Audio, Speech, and Language Processing* 30, 829–852. [doi:10.1109/TASLP.2021.3133208](https://doi.org/10.1109/TASLP.2021.3133208), [arXiv:2010.00475](https://arxiv.org/abs/2010.00475)
  Claps and other sounds from Freesound, each with its own license; the clips are listed in `tools/claps/sounds.tsv`. [abstract, and the description of the data]
* **Becker, S., Vielhaben, J., Ackermann, M., Müller, K.-R., Lapuschkin, S., and Samek, W. (2024).** AudioMNIST: Exploring explainable artificial intelligence for audio analysis on a simple benchmark. *Journal of the Franklin Institute* 361(1), 418–428. [doi:10.1016/j.jfranklin.2023.11.038](https://doi.org/10.1016/j.jfranklin.2023.11.038), [data](https://github.com/soerenab/AudioMNIST), MIT.
  Spoken numbers, as when counting aloud. [abstract, and the description of the data]
* **Conneau, A., Ma, M., Khanuja, S., Zhang, Y., Axelrod, V., Dalmia, S., Riesa, J., Rivera, C., and Bapna, A. (2023).** FLEURS: Few-shot learning evaluation of universal representations of speech. *2022 IEEE Spoken Language Technology Workshop (SLT)*, 798–805. [doi:10.1109/SLT54892.2023.10023141](https://doi.org/10.1109/SLT54892.2023.10023141), [arXiv:2205.12446](https://arxiv.org/abs/2205.12446), [data](https://huggingface.co/datasets/google/fleurs), CC BY 4.0.
  Read German, Croatian and English. [abstract, and the description of the data]

## Writing the songs

* **Walshaw, C. (2011).** The abc music standard 2.1. [abcnotation.com](https://abcnotation.com/wiki/abc:standard:v2.1)
  The notation of the songs: `songs/README.md`, read by `src/music/abc.ts`. We allow only a part of it, and refuse what it leaves open. [read, in parts]
* **Parncutt, R., Sloboda, J. A., Clarke, E. F., Raekallio, M., and Desain, P. (1997).** An ergonomic model of keyboard fingering for melodic fragments. *Music Perception* 14(4), 341–382. [doi:10.2307/40285730](https://doi.org/10.2307/40285730), [PDF](https://static.uni-graz.at/fileadmin/_Persoenliche_Webseite/parncutt_richard/Pdfs/PaSlClRaDe97_FingeringModel.pdf)
  How far each pair of fingers reaches, and how far the thumb passes (table 1, "MaxPrac" and "MinPrac"), and that the table can be made smaller for smaller hands: `tools/songs/reach.ts`, `fingers.ts`. The authors estimated the numbers for an average man; making them so much smaller is ours. We do not use their rules for how difficult a fingering is. [read, in parts]
* **Boyle, R., Boyle, R., and Booker, E. (2015).** Pianist hand spans: gender and ethnic differences and implications for piano playing. *Proc. 12th Australasian Piano Pedagogy Conference*. [PDF](https://paskpiano.org/wp-content/uploads/2023/10/Boyle-Boyle-Booker-_APPCA-2015_Dec-2015.pdf), and their [table of spans and intervals](https://paskpiano.org/hand-span-versus-interval-reach/)
  The spans of 49 young pianists of 6 to 17 years, only two of them under eight, and of men: by how much the table above is made smaller, in `tools/songs/reach.ts`. [read, in parts]
* **Balliauw, M., Herremans, D., Palhazi Cuervo, D., and Sörensen, K. (2017).** A variable neighborhood search algorithm to generate piano fingerings for polyphonic sheet music. *International Transactions in Operational Research* 24(3), 509–535. [doi:10.1111/itor.12211](https://doi.org/10.1111/itor.12211), [preprint](https://dorienherremans.com/media/files/drupal/ITOR_VNS_APF_preprint.pdf)
  Applying the same distances to each pair of notes within a chord: `tools/songs/fingers.ts`. We do not search for fingers. [read, in parts]
* **European Union (2006).** Directive 2006/116/EC on the term of protection of copyright and certain related rights, articles [1](https://www.legislation.gov.uk/eudr/2006/116/article/1) and [8](https://www.legislation.gov.uk/eudr/2006/116/article/8).
  70 years after the death of the last author, from the next first of January on: `tools/songs/check.ts`. [articles 1 and 8 read]
* **U.S. Copyright Office.** Circular 15a: Duration of copyright. [PDF](https://www.copyright.gov/circs/circ15a.pdf)
  95 years after the publication, to the end of the year, so how old a printed edition must be: `tools/songs/check.ts`. [read, in parts]
* **Rosen, P., and Dyke, G. (2009–2026).** abcjs, version 6.7.3. [GitHub](https://github.com/paulrosen/abcjs), MIT.
  Draws the notes: `src/music/staff.ts`, with the text from `src/music/notation.ts`; see [ENGRAVING.md](ENGRAVING.md). We also compared our reading of made-up songs with its own. [its results, license, types and the parts of its code which draw]
* **Legge, G. E., and Bigelow, C. A. (2011).** Does print size matter for reading? A review of findings from vision science and typography. *Journal of Vision* 11(5), 8. [doi:10.1167/11.5.8](https://doi.org/10.1167/11.5.8), [text](https://pmc.ncbi.nlm.nih.gov/articles/PMC3428264)
  Print is read fast from about 0.2° of visual angle on: the smallest size of the notes, `src/music/layout.ts`. It is about letters; using it for notes is our analogy. [read, in parts]
* **Major Orchestra Librarians' Association (2006).** Music preparation guidelines for orchestral music. [PDF](https://njsymphony.org/assets/doc/Music-Preparation-Guidelines-for-Orchestral-Music-1-b9203af5a3.pdf)
  Staffs of 8.5 mm are the most readable, and less than 7 mm is not accepted: the smallest size of the notes, `src/music/layout.ts`. [read, in parts]
* **Furneaux, S., and Land, M. F. (1999).** The effects of skill on the eye–hand span during musical sight-reading. *Proceedings of the Royal Society B* 266(1436), 2435–2440. [doi:10.1098/rspb.1999.0943](https://doi.org/10.1098/rspb.1999.0943)
  Pianists look about a second ahead: when a line is exchanged for the next, `viewsOf` in `src/music/layout.ts`. [abstract]
* **Bell, T., Church, A., McPherson, J., and Bainbridge, D. (2005).** Page turning and image size in a digital music stand. *Proc. International Computer Music Conference (ICMC)*, Barcelona. [Research Commons](https://researchcommons.waikato.ac.nz/handle/10289/10241)
  Replacing the music works better than scrolling it: `viewsOf` in `src/music/layout.ts`. [a summary of the abstract]
* **Atkins, T., and Etemad, E. J. (eds.).** CSS values and units module level 4. W3C. [w3.org](https://www.w3.org/TR/css-values-4/)
  What a CSS pixel is, and why its real size differs: [ENGRAVING.md](ENGRAVING.md#how-small-may-the-notes-be). [read, in parts]
* **VexFlow contributors, and Cheppudira, M. M. (2010–2026).** VexFlow, version 5.12.0. [GitHub](https://github.com/vexflow/vexflow), MIT.
  Compared with abcjs for the drawing, and not used: [ENGRAVING.md](ENGRAVING.md). [its results and license]

## The melodies of the songs

The old editions with which we compared a melody. The file of each song names the page, and tells what we changed.

* **Coleman, S. N. (1922).** *Creative Music for Children*. New York and London: G. P. Putnam's Sons. [Page 111](https://archive.org/details/creativemusicfo01colegoog/page/n164)
  *Hot Cross Buns*, `songs/1-01-hot-cross-buns.abc`: the tones, as numbers of the scale, and that it is a folk song (p. 110). [title page and pp. 110–111 seen]
* **Coleman, S. N. (1928).** *Creative Music in the Home*. Lewis E. Myers & Company. [Page 70](https://archive.org/details/bwb_W9-ASM-035/page/n87)
  *Hot Cross Buns*: the same tones, and the rhythm in notes. [p. 70 and the copyright page seen]
* **Farnsworth, C. H. (1909).** *Education through Music*. New York: American Book Company. [Page 73](https://archive.org/details/educationthrough00farnuoft/page/n78)
  *Hot Cross Buns*: the same rhythm 13 years earlier, without tones. [pp. 43, 73 and 195 seen]
* **Gardiner, W. (1832).** *The Music of Nature*. [Page 308](https://archive.org/details/musicofnatureora00garduoft/page/n307)
  Another tune to the same cry, so not our source. [p. 308 seen]

## The movements of the fox

Checked on 2026-12-28. How the sprites are made, and which movement follows which work, is in [FOX.md](FOX.md#the-movements).

* **Magnenat-Thalmann, N., Laperrière, R., and Thalmann, D. (1988).** Joint-dependent local deformations for hand animation and object grasping. *Proc. Graphics Interface '88*, 26–33. [doi:10.20380/GI1988.04](https://doi.org/10.20380/GI1988.04), [record at EPFL](https://infoscience.epfl.ch/handle/20.500.14299/238891)
  That the skeleton carries the surface, and each joint bends what lies near it: `tools/fox/puppet.py`. How we share out the turn is our own. [abstract]
* **Gleicher, M. (1998).** Retargetting motion to new characters. *Proc. SIGGRAPH '98*, 33–42. [doi:10.1145/280814.280820](https://doi.org/10.1145/280814.280820), [page of the author](https://graphics.cs.wisc.edu/Papers/1998/Gle98/)
  Carrying a movement over to a figure with other proportions, while what matters is kept, for us the places of the paws: `tools/fox/puppet.py`. We solve each picture alone, not the whole movement at once as in the paper. [abstract, through a search engine]

* **Catavitello, G., Ivanenko, Y. P., and Lacquaniti, F. (2015).** Planar covariation of hindlimb and forelimb elevation angles during terrestrial and aquatic locomotion of dogs. *PLoS ONE* 10(7), e0133936. [doi:10.1371/journal.pone.0133936](https://doi.org/10.1371/journal.pone.0133936), CC BY 4.0
  The run: the order and the times of the paws, how long each is on the ground, and the angles of the legs over the stride, traced from Fig. 1, 3 and 4 into `tools/fox/gallop.py`. Six retrievers filmed at 60 pictures a second. [full text]
* **Schilling, N., and Carrier, D. R. (2010).** Function of the epaxial muscles in walking, trotting and galloping dogs: implications for the evolution of epaxial muscle function in tetrapods. *J. Exp. Biol.* 213, 1490–1502. [doi:10.1242/jeb.039487](https://doi.org/10.1242/jeb.039487)
  That the back bends and stretches once in each stride of the gallop: `run` in `tools/fox/movements.py`. How much is our own. [read in parts]
* **Heglund, N. C., and Taylor, C. R. (1988).** Speed, stride frequency and energy cost per stride: how do they change with body size and gait? *J. Exp. Biol.* 138, 301–318. [doi:10.1242/jeb.138.1.301](https://doi.org/10.1242/jeb.138.1.301)
  How many strides for each beat: the rate falls with the −0.15 power of the body mass, so a fox takes quicker strides than a retriever. [abstract]
* **Miró, F., López, P., Vilar, J. M., Galisteo, A. M., Vivo, J., Garrido-Castro, J. L., and Gutierrez-Cepeda, L. (2020).** Comparative kinematic analysis of hurdle clearance technique in dogs: a preliminary report. *Animals* 10(12), 2405. [doi:10.3390/ani10122405](https://doi.org/10.3390/ani10122405), CC BY 4.0
  The flight of the jump: its duration, and how the back is inclined from the take-off to the landing. `jump` in `tools/fox/movements.py`. Seven agility dogs filmed at 240 pictures a second. [full text]
* **Inkilä, L., Boström, A., Valadão, P., Avela, J., Walker, S., Mäkitaipale, J., Bergh, A., and Hyytiäinen, H. K. (2025).** Effect of bar jump height on kinetics and kinematics of take-off in agility dogs. *PLoS ONE* 20(1), e0315907. [doi:10.1371/journal.pone.0315907](https://doi.org/10.1371/journal.pone.0315907), CC BY 4.0
  The take-off, by motion capture of 17 Border Collies: the forepaws leave first, then the hind paws almost together, with the hock stretched to 175°. `jump`, as above. [full text]
* **Yuk, J., Pandey, A., Park, L., Bemis, W. E., and Jung, S. (2024).** Effect of skull morphology on fox snow diving. *PNAS* 121, e2321179121. [doi:10.1073/pnas.2321179121](https://doi.org/10.1073/pnas.2321179121)
  How high foxes jump when they pounce on mice, 50 to 60 cm. Our `jump` is much lower by itself, as it has to fit between two quarter notes; a game can lift it. Only this number is used. [full text, in parts]
* **Gorassini, M. A., Prochazka, A., Hiebert, G. W., and Gauthier, M. J. A. (1994).** Corrective responses to loss of ground support during walking. I. Intact cats. *J. Neurophysiol.* 71(2), 603–610. [doi:10.1152/jn.1994.71.2.603](https://doi.org/10.1152/jn.1994.71.2.603)
  The beginning of the stumble: a paw which steps into a hole is lifted out quickly after 35 to 200 ms. `misstep` in `tools/fox/movements.py`. They studied hind paws of cats; we use it for a forepaw. [full text, in parts]
* **Forssberg, H. (1979).** Stumbling corrective reaction: a phase-dependent compensatory reaction during locomotion. *J. Neurophysiol.* 42(4), 936–953. [doi:10.1152/jn.1979.42.4.936](https://doi.org/10.1152/jn.1979.42.4.936)
  That a leg which is held up in its swing bends more, and lifts the paw over what is in the way: `misstep`, as above. [abstract]
* **Gallup, A. C., Moscatello, L., and Massen, J. J. M. (2020).** Brain weight predicts yawn duration across domesticated dog breeds. *Current Zoology* 66(4), 401–405. [doi:10.1093/cz/zoz060](https://doi.org/10.1093/cz/zoz060)
  How long the yawn lasts, 1.4 to 1.9 s in dogs of 5 to 9 kg, and its phases (after Barbizet, 1958, which we did not read): `yawn` in `tools/fox/stills.py`. Only these numbers are used. [full text]
* **Rishniw, M., Ljungvall, I., Porciello, F., Häggström, J., and Ohad, D. G. (2012).** Sleeping respiratory rates in apparently healthy adult dogs. *Research in Veterinary Science* 93(2), 965–969. [doi:10.1016/j.rvsc.2011.12.014](https://doi.org/10.1016/j.rvsc.2011.12.014)
  How often a dog at rest breathes, about 19 times a minute: `breathe` in `tools/fox/movements.py`. [abstract]
* **Rottier, T., Schulz, A. K., Söhnel, K., Mccarthy, K., Fischer, M. S., and Jusufi, A. (2022).** "Tail wags the dog" is unsupported by biomechanical modeling of Canidae tails use during terrestrial motion. Preprint, *bioRxiv*. [doi:10.1101/2022.12.30.522334](https://doi.org/10.1101/2022.12.30.522334)
  That the tail hardly steers the body of canids in a jump: so ours only follows, late and softly. [abstract]
* **Baldwin, M.** Red fox diet: hunting strategies and behaviour. *Wildlife Online*. [Page](https://www.wildlifeonline.me.uk/animals/article/red-fox-diet-hunting-strategies-behaviour)
  How a fox pounces: up on its hind legs, off at about 40° (it cites J. D. Henry, *Red Fox: The Catlike Canine*, which we did not read), and down on the forepaws. `jump`, as above.

## The colours of the fox

* **Machado, G. M., Oliveira, M. M., and Fernandes, L. A. F. (2009).** A physiologically-based model for simulation of color vision deficiency. *IEEE Transactions on Visualization and Computer Graphics* 15(6), 1291–1298. [doi:10.1109/TVCG.2009.113](https://doi.org/10.1109/TVCG.2009.113), [page of the authors](https://www.inf.ufrgs.br/~oliveira/pubs_files/CVD_Simulation/CVD_Simulation.html)
  Whether the furs and scarves can be told apart by whoever lacks one kind of cones: `test/sprite.test.ts`. We took the three matrices from the [code of Chromium](https://github.com/chromium/chromium/blob/main/third_party/blink/renderer/core/css/vision_deficiency.cc), which names this paper as its source. [abstract]

## Ideas from other games

* ***Mario Teaches Typing*** (Interplay, 1992). [Wikipedia](https://en.wikipedia.org/wiki/Mario_Teaches_Typing)
  Playing is the skill itself (§1); the hands with the finger to use (§7).
* ***Rocksmith*** (Ubisoft, 2011), its *Riff Repeater*. [Wikipedia](https://en.wikipedia.org/wiki/Rocksmith)
  Repeating a hard part, slower and simpler (§4), but by itself instead of in a menu.
* ***Synthesia*** (Synthesia LLC). [Website](https://www.synthesiagame.com/)
  Waiting for the right tone, apart from playing in time (§3). We do not take its falling notes.
* ***Donkey Konga*** (Namco for Nintendo, 2003). [Review](https://www.nintendoworldreport.com/review/4268/donkey-konga-gamecube)
  Clapping as a controller, and why two players take turns (§9).
