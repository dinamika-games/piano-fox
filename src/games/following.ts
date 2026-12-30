// Where in the song is a child who plays it just as it likes? Only to let the fox go along, for `freely.ts`: it says nothing about right or wrong, and
// whatever does not fit is simply no news. Knows no browser. See docs/NOTEBOOK.md.

import type { Expected } from "../judge/passage.ts";

/** In seconds: what begins so close together is one stroke. */
const TOGETHER = 0.15;
/** So many notes the child may leave out, or we may not have heard, if the next two fit. */
const SKIPPED = 6;
/** So many strokes in a row have to fit if the child begins somewhere else. */
const ANYWHERE = 3;

interface Stroke {
  readonly seconds: number;
  readonly keys: Set<number>;
}

export class Follower {
  private readonly notes: readonly Expected[];
  /** Of the note which was played last. */
  private index = -1;
  /** Of this note, what was struck already. */
  private struck = new Set<number>();
  private strokes: Stroke[] = [];

  constructor(notes: readonly Expected[]) {
    this.notes = notes;
  }

  /** The note which was played last, and the one after it; after the last one comes the first again. */
  get last(): Expected | undefined {
    return this.notes[this.index];
  }
  get next(): Expected | undefined {
    return this.notes[(this.index + 1) % this.notes.length];
  }

  /** Returns the note to which this key belongs, or `undefined`: we do not know, and nothing changes. */
  play(key: number, seconds: number): Expected | undefined {
    const before = this.strokes.at(-1);
    if (before !== undefined && seconds - before.seconds <= TOGETHER) before.keys.add(key);
    else this.strokes = [...this.strokes.slice(1 - ANYWHERE), { seconds, keys: new Set([key]) }];
    const { notes, index } = this;
    // The rest of a chord, together or one after the other.
    if (this.has(index, key) && !this.struck.has(key)) {
      this.struck.add(key);
      return notes[index];
    }
    const found = this.has(index + 1, key) ? index + 1 : (this.find(2, SKIPPED) ?? this.find(ANYWHERE, notes.length));
    if (found === undefined) return undefined;
    this.index = this.within(found);
    this.struck = new Set([key]);
    return notes[this.index];
  }

  private within(index: number): number {
    return index % this.notes.length;
  }

  private has(index: number, key: number): boolean {
    const keys = index < 0 ? undefined : this.notes[this.within(index)]?.keys;
    return keys !== undefined && keys !== "clap" && keys.includes(key);
  }

  /** The nearest place further on where the last `count` strokes fit to as many notes in a row. */
  private find(count: number, most: number): number | undefined {
    const strokes = this.strokes.slice(-count);
    if (strokes.length < count) return undefined;
    for (let ahead = 2; ahead <= most + 1; ahead++) {
      const last = this.index + ahead;
      // Whoever leaves some out does not go over the end, nor does any place where the strokes are to fit.
      if (last >= this.notes.length && count < ANYWHERE) return undefined;
      const first = this.within(last) - count + 1;
      if (first >= 0 && strokes.every(({ keys }, i) => [...keys].some((key) => this.has(first + i, key)))) return last;
    }
    return undefined;
  }
}
