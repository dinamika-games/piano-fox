// The beat as it is seen and heard: follows the news of a try, and tells at any moment where the fox
// is, and which ticks come next. For who draws and ticks; it judges nothing.
//
// The answer of the microphone comes about 0.3 s after the strike. Where the beat waits for a late
// tone, we only know later that it should have stood still. So there the picture never goes past a
// note which was not answered yet, and nothing has to jump back.

import type { Beat } from "./beat.ts";
import type { Count, Tick } from "./count.ts";
import type { News } from "./try.ts";

interface Running {
  beat: Beat;
  count: Count;
  /** In beats: it runs from here on. */
  from: number;
  waits: boolean;
}

export class Pulse {
  private running: Running | undefined;
  /** In beats: where the note is which is not answered yet. */
  private open: number | undefined;
  private stands = false;
  /** In beats: from here on, nothing ticks, as in the fog of *The raft*. The beat goes on all the same. */
  silentFrom = Infinity;

  /** All news of `Judge`. */
  hear(news: News): void {
    if (news.what === "play") {
      this.running = { beat: news.beat, count: news.count, from: 0, waits: false };
      this.stands = false;
    } else if (news.what === "beat") {
      this.running = news;
      this.stands = false;
    } else if (news.what === "wait") {
      this.stands = true;
    } else if (news.what === "ask") {
      this.open = news.note.start;
    } else if (news.what === "end") {
      this.running = undefined;
      this.open = undefined;
    }
  }

  /** The fox balances on its note, and the beat stands still. */
  get isWaiting(): boolean {
    return this.running !== undefined && this.stands;
  }

  /** What is counted to the beat, for the picture of it; `undefined` if there is none. */
  get count(): Count | undefined {
    return this.running?.count;
  }

  /** Which beat to show at this moment; `undefined` if there is none. */
  shownAt(seconds: number): number | undefined {
    const { running, open } = this;
    if (running === undefined) return undefined;
    const beat = Math.max(running.from, running.beat.beatAt(seconds));
    return running.waits && open !== undefined ? Math.min(beat, open) : beat;
  }

  /**
   * The ticks from this moment on and before that one. None while the beat waits.
   * NOTE: That it waits is told later than the note was due, so one tick may already have sounded, or
   * be on its way to the loudspeaker: take back those which are still to come.
   */
  ticks(from: number, to: number): (Tick & { seconds: number })[] {
    const { running, stands } = this;
    if (running === undefined || stands) return [];
    const { beat, count } = running;
    return count.ticks(Math.max(running.from, beat.beatAt(from)), Math.min(this.silentFrom, beat.beatAt(to))).filter((tick) => !count.isSilentAt(tick.beat)).map((tick) => ({ ...tick, seconds: beat.secondsAt(tick.beat) }));
  }
}
