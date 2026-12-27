// The spectrum of a short piece of sound, with the fast Fourier transform of
// Cooley and Tukey (1965), see `docs/REFERENCES.md`.

export class Spectrum {
  /**
   * How strong each frequency is, from 0 to half of the sample rate, in steps of
   * the sample rate divided by `size`. A full sine gives about 1.
   */
  readonly power: Float32Array;

  private readonly half: number;
  private readonly window: Float32Array;
  // Half a turn of the circle, in `size / 2` steps.
  private readonly cos: Float32Array;
  private readonly sin: Float32Array;
  private readonly reversed: Uint32Array;
  private readonly real: Float32Array;
  private readonly imaginary: Float32Array;

  /** `size` has to be a power of two, at least 4. */
  constructor(size: number) {
    if (!(size >= 4 && Number.isInteger(Math.log2(size)))) throw new RangeError(`Not a power of two: ${size}`);
    const half = size / 2;
    this.half = half;
    this.power = new Float32Array(half + 1);
    this.real = new Float32Array(half);
    this.imaginary = new Float32Array(half);
    const angle = (i: number) => (2 * Math.PI * i) / size;
    // Hann's window; its sum is half of `size`.
    this.window = Float32Array.from({ length: size }, (_, i) => (0.5 - 0.5 * Math.cos(angle(i))) / (size / 4));
    this.cos = Float32Array.from({ length: half }, (_, i) => Math.cos(angle(i)));
    this.sin = Float32Array.from({ length: half }, (_, i) => -Math.sin(angle(i)));
    this.reversed = new Uint32Array(half);
    for (let i = 1; i < half; i++) this.reversed[i] = (this.reversed[i >> 1] >> 1) | (i & 1 ? half >> 1 : 0);
  }

  /** Takes `size` samples, and gives `power`, which the next call overwrites. */
  compute(samples: Float32Array): Float32Array {
    const { half, window, reversed, real, imaginary, cos, sin, power } = this;
    // The samples are real numbers, so two of them make one complex number: that
    // takes half the time, and the two are told apart at the end.
    for (let i = 0; i < half; i++) {
      real[reversed[i]] = samples[2 * i] * window[2 * i];
      imaginary[reversed[i]] = samples[2 * i + 1] * window[2 * i + 1];
    }
    for (let width = 1, turn = half; width < half; width <<= 1, turn >>= 1) {
      for (let start = 0; start < half; start += width << 1) {
        for (let i = 0, at = 0; i < width; i++, at += turn) {
          const a = start + i;
          const b = a + width;
          const re = real[b] * cos[at] - imaginary[b] * sin[at];
          const im = real[b] * sin[at] + imaginary[b] * cos[at];
          real[b] = real[a] - re;
          imaginary[b] = imaginary[a] - im;
          real[a] += re;
          imaginary[a] += im;
        }
      }
    }
    power[0] = (real[0] + imaginary[0]) ** 2;
    power[half] = (real[0] - imaginary[0]) ** 2;
    for (let i = 1; i < half; i++) {
      const j = half - i;
      // Twice the spectra of the even and of the odd samples.
      const evenRe = real[i] + real[j];
      const evenIm = imaginary[i] - imaginary[j];
      const oddRe = imaginary[i] + imaginary[j];
      const oddIm = real[j] - real[i];
      const re = evenRe + oddRe * cos[i] - oddIm * sin[i];
      const im = evenIm + oddRe * sin[i] + oddIm * cos[i];
      power[i] = (re * re + im * im) / 4;
    }
    return power;
  }
}
