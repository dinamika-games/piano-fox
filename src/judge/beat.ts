// The beat of one try: which moment belongs to which beat. Whoever draws or ticks reads it, too.

/** From this beat on, the music has another tempo. */
export interface TempoChange {
  beat: number;
  perMinute: number;
}

export class Beat {
  /** The moment of beat 0, where the passage starts; the count-in has the negative beats. */
  readonly start: number;
  /** At the beginning. */
  readonly perMinute: number;
  private readonly changes: readonly (TempoChange & { seconds: number })[];

  /**
   * `changes` in their order, all after beat 0. NOTE: Only where the game plays by itself (`Listening`). Whoever is judged is counted in
   * anew at another tempo, see `Repetition`.
   */
  constructor(start: number, perMinute: number, changes: readonly TempoChange[] = []) {
    this.start = start;
    this.perMinute = perMinute;
    let last = { beat: 0, perMinute, seconds: start };
    this.changes = changes.map((change) => (last = { ...change, seconds: last.seconds + ((change.beat - last.beat) * 60) / last.perMinute }));
  }

  /** The length of one beat in seconds, at the beginning. */
  get length(): number {
    return 60 / this.perMinute;
  }

  secondsAt(beat: number): number {
    const last = this.changes.filter((one) => one.beat <= beat).at(-1);
    return last === undefined ? this.start + beat * this.length : last.seconds + ((beat - last.beat) * 60) / last.perMinute;
  }

  beatAt(seconds: number): number {
    const last = this.changes.filter((one) => one.seconds <= seconds).at(-1);
    return last === undefined ? (seconds - this.start) / this.length : last.beat + ((seconds - last.seconds) * last.perMinute) / 60;
  }
}
