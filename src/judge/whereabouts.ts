// Where in the phrase the child may be, if all it played was right and we did not hear some of it. Without a beat, only
// the key tells which note was meant. So when a tone was missed and the child simply goes on, each right tone after it
// looks like a wrong one for the note which is still asked for. That is the most unjust thing the game could say
// (DESIGN.md, sections 4 and 9): then we are not sure.
//
// It is only an excuse, never an answer: the asked note stays the asked one until it is clearly heard. How often it
// excuses a real mistake: docs/REPETITION.md, "A tone which we missed".

import type { Expected } from "./passage.ts";

export class Whereabouts {
  private readonly notes: readonly Expected[];
  /** The notes which may come next, by their index: the asked one, and those further on if we missed something. */
  private places = new Set<number>([0]);
  /** The asked note itself may have been missed without any sign of it. That excuses once, or a mistake would never be told. */
  private mayBeMissed = true;
  /** What was excused last. The same key again is rather the same mistake again. */
  private last: readonly number[] = [];

  constructor(notes: readonly Expected[]) {
    this.notes = notes;
  }

  /** This note is asked for, for the first time. */
  ask(index: number): void {
    this.places.add(index);
    this.mayBeMissed = true;
    this.last = [];
  }

  /** So many times something sounded, and we do not know what: each may have been the next note. */
  addUnclear(count: number): void {
    for (let i = 0; i < count; i++) for (const place of [...this.places]) this.places.add(place + 1);
  }

  /** The asked note was right. Perhaps it was a later one with the same key. */
  setRight(index: number): void {
    const { keys } = this.notes[index];
    const later = [...this.places].filter((place) => place > index && String(this.notes[place]?.keys) === String(keys));
    this.places = new Set(later.map((place) => place + 1));
  }

  /** These keys were clearly heard instead of the asked note. Returns whether they are a later note, played by who goes on. */
  isFurtherOn(index: number, keys: readonly number[]): boolean {
    const fits = (place: number) => {
      const wanted = this.notes[place]?.keys;
      return place > index && Array.isArray(wanted) && keys.some((key) => wanted.includes(key));
    };
    const { places } = this;
    let found = [...places].filter(fits);
    if (found.length === 0 && !keys.some((key) => this.last.includes(key))) {
      // Whoever is further on may have been missed again; for the asked note, that counts only once.
      found = [...places].filter((place) => place > index || this.mayBeMissed).map((place) => place + 1).filter(fits);
      if (found.includes(index + 1)) this.mayBeMissed = false;
    }
    // A real mistake, wherever the child is. It may correct it there.
    if (found.length === 0) {
      this.places.add(index);
      return false;
    }
    // Whoever heard us goes back to the asked note, and whoever does not look goes on.
    this.places = new Set([index, ...found.map((place) => place + 1)]);
    this.last = keys;
    return true;
  }
}
