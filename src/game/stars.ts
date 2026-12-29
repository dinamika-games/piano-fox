// The three stars of a level (DESIGN.md, section 5): what came of a game, and which stars that brings. It shows and saves nothing.
// How we read the rules: docs/GAMES.md, "The stars".

import type { Song } from "../music/song.ts";
import type { Game, GameEvent } from "./game.ts";
import type { Part } from "./rules.ts";

/** By the calendar of the child, e.g., "2026-12-29". */
export type Day = string;

export const dayOf = (date: Date): Day => [date.getFullYear(), date.getMonth() + 1, date.getDate()].map((part) => String(part).padStart(2, "0")).join("-");

/** When each star was first won. */
export interface Stars {
  /** ★ Every phrase won. It opens the next level. */
  readonly notes?: Day;
  /** ★★ The concert, at the tempo of the song. */
  readonly beat?: Day;
  /** ★★★ The concert once more on another day, without any help. */
  readonly heart?: Day;
}

export interface PlayedPhrase {
  /** An adult skipped it. */
  readonly skipped: boolean;
  /** Slower, in halves, with the keys shown, or after the fox. It was won without that in the end. */
  readonly helped: boolean;
  /** All on a real piano, not on the keys of the computer or the screen. */
  readonly onPiano: boolean;
}

/** A sublevel which was played to its end: phrase by phrase, or as the concert. */
export interface Performance {
  readonly of: "song" | "concert";
  readonly phrases: readonly PlayedPhrase[];
}

export const starCount = ({ notes, beat, heart }: Stars): number => [notes, beat, heart].filter((day) => day !== undefined).length;

/** What was won is never taken away. */
export function starsAfter(stars: Stars, { of, phrases }: Performance, today: Day): Stars {
  if (phrases.length === 0 || !phrases.every(({ skipped, onPiano }) => onPiano && !skipped)) return stars;
  // NOTE: Whoever plays all phrases at the tempo of the song has also won them at a slower one.
  const notes = stars.notes ?? today;
  if (of === "song") return { ...stars, notes };
  if (stars.beat === undefined) return { ...stars, notes, beat: today };
  const isHeart = stars.beat !== today && phrases.every(({ helped }) => !helped);
  return { ...stars, notes, ...(stars.heart === undefined && isHeart ? { heart: today } : {}) };
}

/** Plain data, to be kept with the state of the rules: the numbers of the phrases. */
export interface WatcherState {
  helped: number[];
  byFinger: number[];
}

const TEMPO = { song: "slow", concert: "song" } as const;

/** Looks on as a game does, and notes what the stars depend on. */
export class PerformanceWatcher implements Game {
  private readonly of: Performance["of"];
  private readonly song: Song;
  private readonly helped: Set<number>;
  /** At least one tone which counts was played with a finger on the screen or on the computer. */
  private readonly byFinger: Set<number>;
  private part: Part | undefined;

  constructor(of: Performance["of"], song: Song, state?: unknown) {
    this.of = of;
    this.song = song;
    const kept = (typeof state === "object" && state !== null ? state : {}) as Partial<Record<keyof WatcherState, unknown>>;
    const numbersOf = (value: unknown) => new Set((Array.isArray(value) ? value : []).filter((one) => song.phrases[one] !== undefined));
    this.helped = numbersOf(kept.helped);
    this.byFinger = numbersOf(kept.byFinger);
  }

  get state(): WatcherState {
    return { helped: [...this.helped], byFinger: [...this.byFinger] };
  }

  begin(part: Part): void {
    this.look(part);
    // All of this has to be right anew, so what was played before does not count any more.
    if (part.do === "play" && part.unclear.length === 0) for (const phrase of this.byFinger) if (phrase >= part.phrase) this.byFinger.delete(phrase);
  }

  hear(event: GameEvent): void {
    if (event.what === "changed") this.look(event.part);
    if (event.what !== "verdict" || event.how !== "right" || event.note === undefined || this.part?.do !== "play") return;
    if (event.verdict.played.some(({ source }) => source === "computer keys" || source === "screen")) this.byFinger.add(this.part.phrase + event.note.phrase);
  }

  /** `finished` as in the state of `Repetition`. */
  resultOf(finished: readonly { skipped?: boolean }[]): Performance {
    return { of: this.of, phrases: finished.map(({ skipped = false }, phrase) => ({ skipped, helped: this.helped.has(phrase), onPiano: !this.byFinger.has(phrase) })) };
  }

  private look(part: Part): void {
    this.part = part;
    const full = this.song.phrases[part.phrase]?.tempo[TEMPO[this.of]] ?? 0;
    const isSlower = part.do === "play" && (part.tempo ?? full) < full - 1e-6;
    if (part.do !== "hear" && (part.showKeys || part.soundsFirst || isSlower)) this.helped.add(part.phrase);
  }
}
