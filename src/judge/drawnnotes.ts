// Which notes a reading game asks for (DESIGN.md, sections 3 and 4): drawn by lot, so that nobody can learn the order by
// heart, and those which were wrong come more often. When a phrase comes again after a mistake, it has other notes in
// another order. All else is as in `Rounds`. The choices are in docs/REPETITION.md. Knows no browser.

import type { Hand } from "../music/abc.ts";
import type { Song } from "../music/song.ts";
import { songOfKeys, type SongOfKeysOptions } from "../music/songofkeys.ts";
import { type PaceBook, Times, type TimesState } from "./pace.ts";
import { type Passage, passageOf } from "./passage.ts";
import { type Round, type RoundChange, Rounds, type RoundsState } from "./rounds.ts";
import type { News, NoteVerdict } from "./try.ts";

/** How many phrases are to be won, and how many notes each has: two bars. */
export const PHRASES = 5;
export const NOTES = 8;
/** What a note weighs more for each time it was missed, against 1 for one which never was. */
const MISSED = 2;
/** A note is not remembered as missed more often than this. */
const MOST_MISSED = 3;
/** Each time it was right at once, so much is forgotten. */
const LEARNED = 0.5;
/** So much it counts as missed if it was right, but took long; only where the time is measured. */
const TOOK_LONG = 0.5;
/** The same note never comes more often in a row, nor more often in a phrase. */
const IN_A_ROW = 2;
const IN_A_PHRASE = 3;
/** In semitones: within a phrase, the notes are no further apart, so that the hand needs not leap about. */
const WIDEST = 12;
/** But so many tones there are, if the hand has so many. */
const LEAST_TONES = 4;
/** So many orders are tried until one fits. */
const TRIES = 200;

/** For a game in which not the single tones count, but the way from one to the next, as in *Climbing tree*. */
export interface Way {
  /** So many kinds of ways there are, e.g., a step up. Of each, it is remembered how often it was missed. */
  kinds: number;
  /** From 0; which kind leads to this note of the phrase. `undefined`: none, as to the first one. */
  kindOf(keys: readonly number[], index: number): number | undefined;
  /** The keys of a phrase, of these tones. `won`: so many phrases are won. `last`: what came before. */
  draw(tones: readonly number[], from: { count: number; won: number; missed: readonly number[]; last: readonly number[]; random: () => number }): number[];
}

export interface DrawnNotesOptions {
  /** The keys to be read, e.g., 60, 62, 64, 65 and 67 in world 1. Of the black ones, `spellings` must tell how they are written. */
  tones: readonly number[];
  /**
   * With both hands: which of the tones each one reads, on its own staff. The phrases take turns, the first hand first. Without it, there is
   * one hand, and the tones tell which one.
   */
  hands?: readonly { hand: Hand; tones: readonly number[] }[];
  /** As in `songOfKeys`. */
  sharps?: number;
  spellings?: SongOfKeysOptions["spellings"];
  phrases?: number;
  /** In each phrase; whole bars of four. */
  notes?: number;
  /** Without it, each tone is drawn by itself. */
  way?: Way;
  /** The time is measured, notes which take long come more often, and at the end the pace is written here. */
  pace?: PaceBook;
  /** From 0 to 1, as `Math.random`. */
  random?: () => number;
}

/** Plain data, to be kept with the session of the child. */
export interface DrawnNotesState {
  rounds: RoundsState;
  /** The present phrase. */
  keys: number[];
  /** For each of the tones, how often it was missed lately; with both hands, those of the first one first. With `way`: for each of its kinds. */
  missed: number[];
  /** Whose turn it is, as an index of `hands`. */
  turn?: number;
  /** Only with `pace`. */
  times?: TimesState;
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

/** Those tones which lie together, around one which is drawn by lot: the hand stays where it is. Returned as indices of `tones`. */
export function drawPlace(tones: readonly number[], missed: readonly number[], random: () => number): number[] {
  const all = tones.map((_, i) => i);
  if (Math.max(...tones) - Math.min(...tones) <= WIDEST) return all;
  // Rather around a missed one.
  let at = random() * missed.reduce((sum, one) => sum + 1 + MISSED * one, 0);
  const middle = tones[all.find((i) => (at -= 1 + MISSED * missed[i]) < 0) ?? 0];
  const nearest = all.sort((a, b) => Math.abs(tones[a] - middle) - Math.abs(tones[b] - middle));
  const [from, to] = [middle - WIDEST / 2, middle + WIDEST / 2];
  return nearest.filter((i, n) => n < LEAST_TONES || (tones[i] >= from && tones[i] <= to));
}

export class DrawnNotes {
  /** The tones of all hands, one hand after the other. */
  private readonly tones: readonly { key: number; turn: number }[];
  private readonly hands: readonly (Hand | undefined)[];
  private readonly written: Pick<DrawnNotesOptions, "sharps" | "spellings">;
  private readonly way: Way | undefined;
  private readonly pace: PaceBook | undefined;
  private readonly times: Times | undefined;
  private readonly notes: number;
  private readonly random: () => number;
  private readonly rounds: Rounds;
  private readonly phrases: number;
  private turn: number;
  private keys: number[];
  private missed: number[];
  private drawn: { song: Song; passage: Passage };
  /** The present note was wrong already. */
  private wasWrong = false;

  constructor({ tones, hands, sharps, spellings, phrases = PHRASES, notes = NOTES, way, pace, random = Math.random }: DrawnNotesOptions, state?: unknown) {
    this.hands = hands?.map(({ hand }) => hand) ?? [undefined];
    this.tones = (hands ?? [{ tones }]).flatMap((one, turn) => one.tones.map((key) => ({ key, turn })));
    this.written = { sharps, spellings };
    this.way = way;
    this.pace = pace;
    this.notes = notes;
    this.random = random;
    this.phrases = phrases;
    const kept = (typeof state === "object" && state !== null ? state : {}) as Partial<Record<keyof DrawnNotesState, unknown>>;
    // The rounds need to know only how many there are, as the notes are drawn when their turn comes.
    this.rounds = new Rounds(Array.from({ length: phrases }, () => ({ notes: [], length: 0, beatsPerBar: 4, upbeat: 0 })), kept.rounds);
    const { missed, keys, turn } = kept;
    this.times = pace && new Times(kept.times);
    const kinds = way?.kinds ?? this.tones.length;
    const isMissed = Array.isArray(missed) && missed.length === kinds && missed.every((one) => typeof one === "number" && one >= 0 && one <= MOST_MISSED);
    this.missed = isMissed ? [...missed] : Array<number>(kinds).fill(0);
    this.turn = this.hands.findIndex((_, i) => i === turn);
    const isKeys = Array.isArray(keys) && keys.length === notes && keys.every((key) => this.tones.some((tone) => tone.key === key && tone.turn === Math.max(0, this.turn)));
    if (this.turn < 0) this.turn = 0;
    this.keys = isKeys ? [...keys] : this.draw([]);
    this.drawn = this.engraved();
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
    return { rounds: this.rounds.state, keys: [...this.keys], missed: [...this.missed], ...(this.hands.length > 1 ? { turn: this.turn } : {}), ...(this.times === undefined ? {} : { times: this.times.state }) };
  }

  hear(news: News): RoundChange | undefined {
    const { times } = this;
    if (news.what === "verdict") this.learn(news.verdict, times?.hear(news.verdict) === true);
    const change = this.rounds.hear(news);
    const { step } = this.rounds;
    if (step.do === "ask" && step.showKeys) times?.skip();
    if (news.what !== "end") return change;
    times?.end(change !== undefined && change !== "stopped");
    if (change === "all won") this.pace?.close(times?.pace);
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

  private learn({ result, note }: NoteVerdict, tookLong: boolean): void {
    if (note === undefined || note.keys === "clap") return;
    const [asked] = note.keys;
    const i = this.way === undefined ? this.tones.findIndex(({ key, turn }) => key === asked && turn === this.turn) : (this.way.kindOf(this.keys, note.index) ?? -1);
    if (i < 0) return;
    // NOTE: What we did not hear clearly tells nothing about the child. And a note which is wrong several times is missed once.
    if (result === "wrong" && !this.wasWrong) {
      this.wasWrong = true;
      this.missed[i] = Math.min(MOST_MISSED, this.missed[i] + 1);
    }
    if (result !== "right") return;
    if (!this.wasWrong) this.missed[i] = tookLong ? Math.min(MOST_MISSED, this.missed[i] + TOOK_LONG) : Math.max(0, this.missed[i] - LEARNED);
    this.wasWrong = false;
  }

  private next(): void {
    this.turn = (this.turn + 1) % this.hands.length;
    this.keys = this.draw(this.keys);
    this.drawn = this.engraved();
  }

  private draw(last: readonly number[]): number[] {
    if (this.way !== undefined) {
      const tones = this.tones.flatMap(({ key, turn }) => (turn === this.turn ? [key] : []));
      return this.way.draw(tones, { count: this.notes, won: this.progress.won, missed: this.missed, last, random: this.random });
    }
    const own = this.tones.flatMap(({ key, turn }, i) => (turn === this.turn ? [{ key, missed: this.missed[i] }] : []));
    const place = drawPlace(own.map(({ key }) => key), own.map(({ missed }) => missed), this.random).map((i) => own[i]);
    return drawKeys(place.map(({ key }) => key), this.notes, place.map(({ missed }) => missed), last, this.random);
  }

  private engraved(): { song: Song; passage: Passage } {
    const song = songOfKeys(this.keys, { ...this.written, hand: this.hands[this.turn] });
    return { song, passage: passageOf(song, song.phrases) };
  }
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
