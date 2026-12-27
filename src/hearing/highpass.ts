// Lets only the high frequencies pass: a Butterworth filter of second order, with
// the formulas of Bristow-Johnson (2021), see `docs/REFERENCES.md`.

export class HighPass {
  private readonly b: number;
  private readonly a1: number;
  private readonly a2: number;
  // The last two samples of the input and of the output.
  private x1 = 0;
  private x2 = 0;
  private y1 = 0;
  private y2 = 0;

  /** What lies at `frequency` is 3 dB softer afterwards. */
  constructor(frequency: number, sampleRate: number) {
    const angle = (2 * Math.PI * frequency) / sampleRate;
    const alpha = Math.sin(angle) * Math.SQRT1_2;
    const a0 = 1 + alpha;
    this.b = (1 + Math.cos(angle)) / 2 / a0;
    this.a1 = (-2 * Math.cos(angle)) / a0;
    this.a2 = (1 - alpha) / a0;
  }

  reset(): void {
    this.x1 = this.x2 = this.y1 = this.y2 = 0;
  }

  /** The next samples, filtered; the sound goes on without a break. */
  process(samples: Float32Array): Float32Array {
    const output = new Float32Array(samples.length);
    let { x1, x2, y1, y2 } = this;
    for (let i = 0; i < samples.length; i++) {
      const x = samples[i];
      const y = this.b * (x - 2 * x1 + x2) - this.a1 * y1 - this.a2 * y2;
      x2 = x1;
      x1 = x;
      y2 = y1;
      y1 = y;
      output[i] = y;
    }
    // NOTE: In silence, the numbers would get so tiny that processors get slow.
    this.x1 = x1;
    this.x2 = x2;
    this.y1 = Math.abs(y1) < 1e-20 ? 0 : y1;
    this.y2 = Math.abs(y2) < 1e-20 ? 0 : y2;
    return output;
  }
}
