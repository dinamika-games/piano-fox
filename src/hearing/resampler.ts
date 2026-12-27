// Changes the sample rate of a sound which arrives in blocks (DESIGN.md,
// section 9): the network wants 16 kHz, the microphone gives what it likes.
//
// Each sample of the output is the input around its moment, weighted with a
// sinc under a Kaiser window: a low-pass filter which can be read at any
// moment between two samples, so the ratio of the rates can be any number.
//
// The method, with a table and interpolation, is that of Smith and Gossett
// (1984); the window is that of Kaiser (1974). See `docs/REFERENCES.md`.

/** How much is left of what lies above the new range, in dB below its level. */
const SUPPRESSION = 80;

// The part of the range, at its upper end, in which the filter falls from
// "everything passes" to "nothing passes". At 16 kHz: from 7.2 to 8 kHz. A
// smaller part needs a longer filter, thus more waiting.
const TRANSITION = 0.1;

// The filter is computed at so many places between two samples of the input,
// and interpolated linearly between these. The error is about -94 dB.
const PHASES = 256;

/** Tuning is a matter of cents; more than two semitones is a mistake. */
const MAX_SPEED = 1.125;

export class Resampler {
  /**
   * How many frames of the input after its own moment a sample of the output
   * has to wait for.
   *
   * NOTE: This is only waiting, not an error of the time: the filter is
   * symmetric, so `nextFrame` tells the true moment of the sound.
   */
  readonly delayFrames: number;

  private readonly fromRate: number;
  private readonly toRate: number;
  private step = 1;
  private readonly weights: Float32Array;

  // The input which is still needed; `buffer[0]` is the frame `start`.
  private buffer: Float32Array;
  private start = 0;
  private length = 0;

  // NOTE: The moments are multiplied, not summed up, so that they neither drift
  // over the hours nor depend on how the input is cut into blocks.
  private origin = 0;
  private count = 0;

  constructor(fromRate: number, toRate: number) {
    if (!(fromRate > 0 && toRate > 0)) throw new RangeError(`Bad sample rates: ${fromRate}, ${toRate}`);
    this.fromRate = fromRate;
    this.toRate = toRate;
    // Kaiser's estimate for the length of the filter (1974).
    const taps = (SUPPRESSION - 7.95) / (2.285 * 2 * Math.PI * this.transition());
    this.delayFrames = Math.ceil(taps / 2);
    this.weights = new Float32Array((PHASES + 1) * 2 * this.delayFrames);
    this.buffer = new Float32Array(4 * this.delayFrames);
    this.setSpeed(1);
    this.reset(0);
  }

  /** The moment of the next sample of the output, in frames of the input. */
  get nextFrame(): number {
    return this.origin + this.count * this.step;
  }

  /** The distance of two samples of the output, in frames of the input. */
  get framesPerSample(): number {
    return this.step;
  }

  /**
   * Plays the sound faster (above 1) or slower, and so higher or lower: a piano
   * which is flat by 20 cents is corrected by `2 ** (20 / 1200)`.
   *
   * The sound goes on without a break. This computes the filter anew, so do it
   * when the piano was measured, not for every block.
   */
  setSpeed(speed: number): void {
    if (!(speed >= 1 / MAX_SPEED && speed <= MAX_SPEED)) throw new RangeError(`Bad speed: ${speed}`);
    this.origin = this.nextFrame;
    this.count = 0;
    this.step = (this.fromRate / this.toRate) * speed;
    this.computeWeights();
  }

  /** Forgets the sound so far; the next input starts at `frame`, after silence. */
  reset(frame: number): void {
    this.buffer.fill(0, 0, this.delayFrames);
    this.start = frame - this.delayFrames;
    this.length = this.delayFrames;
    this.origin = frame;
    this.count = 0;
  }

  /** Takes the next block, of any length, and gives all samples which are ready. */
  process(input: Float32Array): Float32Array {
    this.append(input);
    const { buffer, weights, delayFrames: half, start, step, origin } = this;
    const taps = 2 * half;
    // The last frame whose filter lies completely in what we have.
    const last = start + this.length - 1 - half;

    const output = new Float32Array(Math.max(0, Math.ceil((last + 1 - this.nextFrame) / step) + 1));
    let written = 0;
    for (;;) {
      const moment = origin + this.count * step;
      const frame = Math.floor(moment);
      if (frame > last) break;
      const phase = (moment - frame) * PHASES;
      const row = Math.floor(phase);
      const upper = phase - row;
      const lower = 1 - upper;
      const from = frame - half + 1 - start;
      const at = row * taps;
      let sum = 0;
      for (let i = 0; i < taps; i++) {
        sum += buffer[from + i] * (lower * weights[at + i] + upper * weights[at + taps + i]);
      }
      output[written++] = sum;
      this.count++;
    }

    const done = Math.min(this.length, Math.max(0, Math.floor(this.nextFrame) - half + 1 - start));
    buffer.copyWithin(0, done, this.length);
    this.start += done;
    this.length -= done;
    return output.subarray(0, written);
  }

  private append(input: Float32Array): void {
    const needed = this.length + input.length;
    if (needed > this.buffer.length) {
      const larger = new Float32Array(2 * needed);
      larger.set(this.buffer.subarray(0, this.length));
      this.buffer = larger;
    }
    this.buffer.set(input, this.length);
    this.length = needed;
  }

  // The width of the transition, in periods per frame of the input.
  private transition(): number {
    return (TRANSITION * Math.min(1, this.toRate / this.fromRate)) / 2;
  }

  // One row for each phase: the filter for a moment `phase / PHASES` after a
  // frame. The extra row at the end is for the interpolation.
  private computeWeights(): void {
    const half = this.delayFrames;
    const taps = 2 * half;
    // Nothing may pass above half of the lower rate. The middle of the
    // transition is where the filter halves the level.
    const cutoff = Math.min(1, 1 / this.step) / 2 - this.transition() / 2;
    // Kaiser's formula, valid for a suppression above 50 dB.
    const beta = 0.1102 * (SUPPRESSION - 8.7);
    const top = bessel(beta);
    for (let row = 0; row <= PHASES; row++) {
      for (let i = 0; i < taps; i++) {
        const distance = i - half + 1 - row / PHASES;
        const window = bessel(beta * Math.sqrt(Math.max(0, 1 - (distance / half) ** 2))) / top;
        const angle = 2 * Math.PI * cutoff * distance;
        const sinc = angle === 0 ? 1 : Math.sin(angle) / angle;
        this.weights[row * taps + i] = 2 * cutoff * sinc * window;
      }
    }
  }
}

// The modified Bessel function of the first kind, of order 0.
function bessel(x: number): number {
  let sum = 1;
  let term = 1;
  for (let k = 1; term > 1e-12 * sum; k++) {
    term *= (x / (2 * k)) ** 2;
    sum += term;
  }
  return sum;
}
