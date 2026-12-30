// The band which plays softly along with the child in the concert, only where no microphone listens: docs/GAMES.md, "The band plays along". As the
// ticks, it is planned a little ahead on the clock of the sound, and goes by the news of the try: so it starts with the beat, waits with it, and is
// silent as soon as the music stops. Knows no browser: `gamepage.ts` gives it the piano.

import type { Beat } from "../judge/beat.ts";
import type { News, NoteVerdict } from "../judge/try.ts";
import type { BandNote } from "../music/band.ts";
import { AHEAD } from "./ticker.ts";

/** In seconds: what would begin sooner than this could not be in time any more, and is left out, as a late tick is. */
const SOONEST = 0.03;
/** In seconds after its end: so long a tone may still be heard, and has to be stopped with the others. */
export const DAMPED_BY = 0.7;
/** Two times so close are the same. */
const SAME = 0.001;

/** What begins at one moment, in beats. */
type Group = readonly BandNote[];
/** Plays them together from this moment of the AudioContext on; `beat` is the length of one in seconds. */
export type PlayBand = (notes: readonly BandNote[], seconds: number, beat: number) => { stop(): void };

export class Accompanist {
  /** From the next `begin` on. */
  isOn = true;
  private readonly playBand: PlayBand;
  private groups: Group[] = [];
  private beat: Beat | undefined;
  /** In beats: nothing before this is played. */
  private from = 0;
  private isWaiting = false;
  private last: NoteVerdict | undefined;
  private count = 0;
  /** What was planned and is not over for sure, with the moment when it begins. */
  private readonly planned = new Map<Group, { seconds: number; until: number; stop(): void }>();

  constructor(playBand: PlayBand) {
    this.playBand = playBand;
  }

  /** The next try, with so many notes for the child. Without a band for it, all is silent. */
  begin(band: readonly BandNote[] = [], count = 0): void {
    this.hush();
    this.count = count;
    this.last = undefined;
    const groups = new Map<number, BandNote[]>();
    if (this.isOn) for (const note of band) groups.set(note.start, [...(groups.get(note.start) ?? []), note]);
    this.groups = [...groups.values()];
  }

  /** All news of the try. */
  hear(news: News): void {
    if (news.what === "beat") {
      this.beat = news.beat;
      this.from = news.from;
      this.isWaiting = false;
    } else if (news.what === "wait") this.isWaiting = true;
    else if (news.what === "verdict") this.last = news.verdict;
    // Whoever has come to the end is not cut off: the last bar sounds as long as it is written.
    else if (news.what === "end" && !this.isPlayedToEnd) this.hush();
  }

  private get isPlayedToEnd(): boolean {
    const { last, count } = this;
    return last?.note !== undefined && last.note.index === count - 1 && (last.result === "right" || last.result === "hesitated");
  }

  /** With each picture. */
  update(now: number): void {
    const { beat, planned } = this;
    for (const [group, { until }] of planned) if (until + DAMPED_BY <= now) planned.delete(group);
    if (beat === undefined) return;
    for (const group of this.groups) {
      const [{ start }] = group;
      const seconds = beat.secondsAt(start);
      const known = planned.get(group);
      if (known !== undefined) {
        // It has begun, or is still right.
        if (known.seconds <= now || (!this.isWaiting && Math.abs(known.seconds - seconds) < SAME)) continue;
        known.stop();
        planned.delete(group);
      }
      if (this.isWaiting || start < this.from || seconds < now + SOONEST || seconds > now + AHEAD) continue;
      const until = Math.max(...group.map((one) => beat.secondsAt(one.start + one.length)));
      planned.set(group, { seconds, until, stop: this.playBand(group, seconds, beat.length).stop });
    }
  }

  /** At once, also what is still to come. */
  hush(): void {
    for (const { stop } of this.planned.values()) stop();
    this.planned.clear();
    this.groups = [];
    this.beat = undefined;
    this.isWaiting = false;
  }
}
