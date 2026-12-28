// The beat of one try: which moment belongs to which beat. Whoever draws or ticks reads it, too.

export class Beat {
  /** The moment of beat 0, where the passage starts; the count-in has the negative beats. */
  readonly start: number;
  readonly perMinute: number;

  constructor(start: number, perMinute: number) {
    this.start = start;
    this.perMinute = perMinute;
  }

  /** The length of one beat in seconds. */
  get length(): number {
    return 60 / this.perMinute;
  }

  secondsAt(beat: number): number {
    return this.start + beat * this.length;
  }

  beatAt(seconds: number): number {
    return (seconds - this.start) / this.length;
  }
}
