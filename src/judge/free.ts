// "Free" (DESIGN.md, section 3): nothing is judged, and all is kept, also what the microphone is
// unsure of. Whoever draws it or writes it down looks at the certainty.

import type { Played } from "../input/played.ts";
import { endingOf, type Tell, type Try } from "./try.ts";

export class Free implements Try {
  readonly kind = "free";
  private readonly length: number;
  private tell: Tell = () => {};
  private begin = 0;
  private time = -Infinity;
  private coming: Played[] = [];
  private kept: Played[] = [];
  private ended = false;

  /** `length` in seconds, e.g., of two bars. Without it, it goes on until `stop`. */
  constructor(length = Infinity) {
    this.length = length;
  }

  start(seconds: number, tell: Tell): void {
    this.tell = tell;
    this.begin = seconds;
    this.time = seconds;
  }

  add(played: Played): void {
    if (played.seconds >= this.begin && played.seconds < this.begin + this.length) this.coming.push(played);
  }

  addUnclear(): void {}

  addLost(): void {}

  setQuiet(): void {}

  advance(complete: number): void {
    if (this.ended) return;
    this.time = Math.max(this.time, Math.min(complete, this.begin + this.length));
    this.keep(this.time);
    if (this.time >= this.begin + this.length) this.end();
  }

  /** Also keeps what was played just now. */
  stop(): void {
    this.keep(Infinity);
    this.end();
  }

  private keep(until: number): void {
    const ready = this.coming.filter(({ seconds }) => seconds <= until).sort((a, b) => a.seconds - b.seconds);
    this.coming = this.coming.filter(({ seconds }) => seconds > until);
    this.kept.push(...ready);
    for (const played of ready) if (!this.ended) this.tell({ what: "played", played });
  }

  private end(): void {
    if (this.ended) return;
    this.ended = true;
    const played = this.kept.sort((a, b) => a.seconds - b.seconds);
    const until = Math.max(this.time, played.at(-1)?.seconds ?? this.time);
    this.tell({ what: "end", ending: { ...endingOf([], [], until), played } });
  }
}
