// What one counts to the beat: "1, 2, 3, 4", and when the beat is slow, "1-and-2-and". For the tick,
// the voice and the woodpecker, who all have to say the same.
//
// Slower is not always easier for children: the third graders of Kertész and Honbolygó (2023) were
// further from the beat at 80 beats a minute than at 120 or 150. So below 80 we count what lies
// between the beats, too. The limit is ours, taken from the slowest tempo of that study.

import { isMixed, type Passage } from "./passage.ts";

/** In beats per minute: below this, the eighths are counted. */
export const SLOW = 80;
/** Thirds of a beat, and 80% of a tempo, are not exact. */
const NEAR = 1e-6;

export interface Tick {
  /** In beats from the start of the passage; negative in the count-in. */
  beat: number;
  /** The first of a bar, another beat, or between two beats: for how loud or high it ticks. */
  kind: "bar" | "beat" | "between";
  /** What one says there. The number is that in the bar, from 1. */
  says: number | "and";
}

export class Count {
  /** Into so many ticks each beat is divided: 1, 2, or 3 where a beat is a dotted note, as in 6/8. */
  readonly parts: 1 | 2 | 3;
  readonly beatsPerBar: number;
  private readonly upbeat: number;
  /** Among keys, what is clapped, in beats. */
  private readonly claps: readonly number[];

  /** For one try: when help makes it slower, or takes that away again, the next try has another one. */
  constructor({ beatsPerBar, upbeat, partsPerBeat = 2, notes = [] }: Pick<Passage, "beatsPerBar" | "upbeat" | "partsPerBeat"> & Partial<Pick<Passage, "notes">>, perMinute: number) {
    this.parts = perMinute < SLOW - NEAR ? partsPerBeat : 1;
    this.beatsPerBar = beatsPerBar;
    this.upbeat = upbeat;
    this.claps = isMixed(notes) ? notes.filter(({ keys }) => keys === "clap").map(({ start }) => start) : [];
  }

  /**
   * Among keys, nothing ticks where a clap is due: only by its moment, the microphone could not tell it from the tick, and the clap is the tick
   * there.
   */
  isSilentAt(beat: number): boolean {
    return this.claps.some((clap) => Math.abs(clap - beat) < NEAR);
  }

  /** The last tick at or before this beat, and which part of the way to the next one has passed, from 0 on and below 1. */
  at(beat: number): { tick: Tick; part: number } {
    const ticks = (beat - this.upbeat) * this.parts;
    const last = Math.floor(ticks + NEAR);
    const from = this.upbeat + last / this.parts;
    const [tick] = this.ticks(from, from + 0.5 / this.parts);
    return { tick, part: Math.max(0, ticks - last) };
  }

  /** All from this beat on and before that one. They follow the bars, also if the passage begins between two beats. */
  ticks(from: number, to: number): Tick[] {
    const { parts, beatsPerBar, upbeat } = this;
    const perBar = Math.round(beatsPerBar * parts);
    const ticks: Tick[] = [];
    // Counted from the first bar line.
    for (let i = Math.ceil((from - upbeat) * parts - NEAR); i < (to - upbeat) * parts - NEAR; i++) {
      const inBar = ((i % perBar) + perBar) % perBar;
      const isBeat = inBar % parts === 0;
      ticks.push({
        beat: upbeat + i / parts,
        kind: inBar === 0 ? "bar" : isBeat ? "beat" : "between",
        // In a slow 6/8, one counts to six.
        says: parts === 3 ? inBar + 1 : isBeat ? inBar / parts + 1 : "and",
      });
    }
    return ticks;
  }
}
