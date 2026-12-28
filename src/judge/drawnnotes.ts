// Which notes a reading game asks for (DESIGN.md, sections 3 and 4): drawn by lot, so that nobody can learn the order by
// heart, and those which were wrong come more often. When a phrase comes again after a mistake, it has other notes in
// another order. All else is as in `Rounds`. The choices are in docs/REPETITION.md. Knows no browser.

import type { Song } from "../music/song.ts";
import { songOfKeys } from "../music/songofkeys.ts";
import { type Passage, passageOf } from "./passage.ts";
import { type Round, type RoundChange, Rounds, type RoundsState } from "./rounds.ts";
import type { News } from "./try.ts";

/** How many phrases are to be won, and how many notes each has: two bars. */
export const PHRASES = 5;
export const NOTES = 8;
/** What a note weighs more for each time it was missed, against 1 for one which never was. */
const MISSED = 2;
/** A note is not remembered as missed more often than this. */
const MOST_MISSED = 3;
/** Each time it was right at once, so much is forgotten. */
const LEARNED = 0.5;
/** The same note never comes more often in a row, nor more often in a phrase. */
const IN_A_ROW = 2;
const IN_A_PHRASE = 3;
/** So many orders are tried until one fits. */
const TRIES = 200;

export interface DrawnNotesOptions {
  /** The keys to be read, e.g., 60, 62, 64, 65 and 67 in world 1. Only white ones. */
  tones: readonly number[];
  phrases?: number;
  /** In each phrase; whole bars of four. */
  notes?: number;
  /** From 0 to 1, as `Math.random`. */
  random?: () => number;
}

/** Plain data, to be kept with the session of the child. */
export interface DrawnNotesState {
  rounds: RoundsState;
  /** The present phrase. */
  keys: number[];
  /** For each of the tones, how often it was missed lately. */
  missed: number[];
}

/**
 * The keys of one phrase: each tone once if there is room, a missed one twice, and the rest by lot. `last` is what came
 * before, so that it does not come again.
 */
export function drawKeys(tones: readonly number[], count: number, missed: readonly number[], last: readonly number[], random: () => number): number[] {
  const weightOf = (i: number) => 1 + MISSED * missed[i];
  const most = Math.max(IN_A_PHRASE, Math.ceil(count / tones.length));
  const taken = tones.map(() => 0);
  // The heaviest first; which one of the equal ones, chance decides.
  const order = shuffled(tones.map((_, i) => i), random).sort((a, b) => weightOf(b) - weightOf(a));
  const sure = [...order, ...order.filter((i) => missed[i] > 0)].slice(0, count);
  for (const i of sure) taken[i]++;
  for (let n = sure.length; n < count; n++) {
    const open = order.filter((i) => taken[i] < most);
    let at = random() * open.reduce((sum, i) => sum + weightOf(i), 0);
    taken[open.find((i) => (at -= weightOf(i)) < 0) ?? open[open.length - 1]]++;
  }
  const bag = taken.flatMap((times, i) => Array<number>(times).fill(tones[i]));
  let keys = bag;
  for (let i = 0; i < TRIES; i++) {
    keys = shuffled(bag, random);
    const isDull = keys.some((key, n) => n >= IN_A_ROW && keys.slice(n - IN_A_ROW, n).every((other) => other === key));
    if (!isDull && keys.join() !== last.join()) break;
  }
  return keys;
}

export class DrawnNotes {
  private readonly tones: readonly number[];
  private readonly notes: number;
  private readonly random: () => number;
  private readonly rounds: Rounds;
  private readonly phrases: number;
  private keys: number[];
  private missed: number[];
  private drawn: { song: Song; passage: Passage };
  /** The present note was wrong already. */
  private wasWrong = false;

  constructor({ tones, phrases = PHRASES, notes = NOTES, random = Math.random }: DrawnNotesOptions, state?: unknown) {
    this.tones = tones;
    this.notes = notes;
    this.random = random;
    this.phrases = phrases;
    const kept = (typeof state === "object" && state !== null ? state : {}) as Partial<Record<keyof DrawnNotesState, unknown>>;
    // The rounds need to know only how many there are, as the notes are drawn when their turn comes.
    this.rounds = new Rounds(Array.from({ length: phrases }, () => ({ notes: [], length: 0, beatsPerBar: 4, upbeat: 0 })), kept.rounds);
    const { missed, keys } = kept;
    const isMissed = Array.isArray(missed) && missed.length === tones.length && missed.every((one) => typeof one === "number" && one >= 0 && one <= MOST_MISSED);
    this.missed = isMissed ? [...missed] : tones.map(() => 0);
    const isKeys = Array.isArray(keys) && keys.length === notes && keys.every((key) => tones.includes(key));
    this.keys = isKeys ? [...keys] : this.draw([]);
    this.drawn = engraved(this.keys);
  }

  get step(): Round {
    const { step } = this.rounds;
    return step.do === "ask" ? { ...step, passage: this.drawn.passage } : step;
  }

  /** The present phrase, and nothing else; another object for each new one. */
  get song(): Song {
    return this.drawn.song;
  }

  /** How many phrases are won, and of how many. */
  get progress(): { won: number; of: number } {
    return { won: this.phrases - this.rounds.state.open.length, of: this.phrases };
  }

  get state(): DrawnNotesState {
    return { rounds: this.rounds.state, keys: [...this.keys], missed: [...this.missed] };
  }

  hear(news: News): RoundChange | undefined {
    if (news.what === "verdict") this.learn(news.verdict.result, news.verdict.note?.keys);
    const change = this.rounds.hear(news);
    if (news.what !== "end") return change;
    this.wasWrong = false;
    // Whoever only made a break finds the same notes again.
    if (change !== undefined && change !== "stopped") this.next();
    return change;
  }

  goOn(): void {
    this.rounds.goOn();
  }

  skip(): void {
    this.rounds.skip();
    this.next();
  }

  private learn(result: string, keys: readonly number[] | "clap" | undefined): void {
    const i = keys === undefined || keys === "clap" ? -1 : this.tones.indexOf(keys[0]);
    if (i < 0) return;
    // NOTE: What we did not hear clearly tells nothing about the child. And a note which is wrong several times is missed once.
    if (result === "wrong" && !this.wasWrong) {
      this.wasWrong = true;
      this.missed[i] = Math.min(MOST_MISSED, this.missed[i] + 1);
    }
    if (result !== "right") return;
    if (!this.wasWrong) this.missed[i] = Math.max(0, this.missed[i] - LEARNED);
    this.wasWrong = false;
  }

  private next(): void {
    this.keys = this.draw(this.keys);
    this.drawn = engraved(this.keys);
  }

  private draw(last: readonly number[]): number[] {
    return drawKeys(this.tones, this.notes, this.missed, last, this.random);
  }
}

function engraved(keys: readonly number[]): { song: Song; passage: Passage } {
  const song = songOfKeys(keys);
  return { song, passage: passageOf(song, song.phrases) };
}

/** Each order is equally likely: Durstenfeld (1964), see docs/REFERENCES.md. */
function shuffled<One>(all: readonly One[], random: () => number): One[] {
  const mixed = [...all];
  for (let i = mixed.length - 1; i > 0; i--) {
    const other = Math.floor(random() * (i + 1));
    [mixed[i], mixed[other]] = [mixed[other], mixed[i]];
  }
  return mixed;
}
