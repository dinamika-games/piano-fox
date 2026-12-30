// A try in which the game plays and the child only listens: nothing is judged, and nothing can go wrong. For "Listen", and for the
// band at the end of the concert.

import { Beat, type TempoChange } from "../judge/beat.ts";
import { Count } from "../judge/count.ts";
import type { Passage } from "../judge/passage.ts";
import { endingOf, type Tell, type Try } from "../judge/try.ts";

/** In seconds, before the first tone: to look at the notes, and to hear what is said. */
export const LEAD = 2.5;

export class Listening implements Try {
  readonly kind = "free";
  private readonly passage: Passage;
  private readonly tempo: number;
  private readonly changes: readonly TempoChange[];
  private readonly lead: number;
  private tell: Tell = () => {};
  private begun = 0;
  private ended = false;

  /** `tempo` in beats a minute, at the beginning; `changes`: where the song gets faster or slower; `lead`: in seconds, before the first tone. */
  constructor(passage: Passage, tempo: number, changes: readonly TempoChange[] = [], lead = LEAD) {
    this.passage = passage;
    this.tempo = tempo;
    this.changes = changes;
    this.lead = lead;
  }

  start(seconds: number, tell: Tell): void {
    this.tell = tell;
    this.begun = seconds;
    const { passage, tempo, changes, lead } = this;
    tell({ what: "play", passage, beat: new Beat(seconds + lead, tempo, changes), count: new Count(passage, tempo) });
  }

  add(): void {}

  addUnclear(): void {}

  addLost(): void {}

  advance(): void {}

  /** All of it has sounded. */
  setQuiet(seconds: number): void {
    this.end([], seconds);
  }

  /** The end then says that the notes are still `open`. */
  stop(): void {
    this.end(this.passage.notes, this.begun);
  }

  private end(open: Passage["notes"], until: number): void {
    if (this.ended) return;
    this.ended = true;
    this.tell({ what: "end", ending: { ...endingOf([], [], until), open, won: open.length === 0 } });
  }
}
