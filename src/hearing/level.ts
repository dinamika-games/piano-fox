// How loud the sound is.

export class Level {
  private sum = 0;
  private count = 0;

  add(samples: Float32Array): void {
    for (let i = 0; i < samples.length; i++) this.sum += samples[i] * samples[i];
    this.count += samples.length;
  }

  /**
   * The effective level (RMS) since the last call, in dB: 0 is the loudest
   * constant sound possible, a full sine has -3. Silence is `-Infinity`.
   */
  take(): number {
    const level = this.count === 0 ? -Infinity : 10 * Math.log10(this.sum / this.count);
    this.sum = 0;
    this.count = 0;
    return level;
  }
}
