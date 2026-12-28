// How loud the sound is, and whether it is too loud for the microphone.

/** From here on, of 1, we take a sample for one at the limit of the microphone. */
export const LIMIT = 0.97;

export interface Loudness {
  /**
   * The effective level (RMS) in dB: 0 is the loudest constant sound possible,
   * a full sine has -3. Silence is `-Infinity`.
   */
  level: number;
  /** How many samples were at the limit: if there are some, the sound is distorted. */
  clipped: number;
}

export class Level {
  private sum = 0;
  private count = 0;
  private clipped = 0;

  add(samples: Float32Array): void {
    for (let i = 0; i < samples.length; i++) {
      const square = samples[i] * samples[i];
      this.sum += square;
      if (square >= LIMIT * LIMIT) this.clipped++;
    }
    this.count += samples.length;
  }

  /** Of all sound since the last call. */
  take(): Loudness {
    const level = this.count === 0 ? -Infinity : 10 * Math.log10(this.sum / this.count);
    const { clipped } = this;
    this.sum = this.count = this.clipped = 0;
    return { level, clipped };
  }
}
