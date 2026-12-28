// "In time" (DESIGN.md, section 3): there is a beat, and each note has its moment.
//
// A song stops at the first note which is not right. A rhythm goes on to its end, also through
// its last rest, and all its verdicts are told.

import { TOGETHER, TOGETHER_SINGLE, type Verdict } from "../hearing/decision.ts";
import type { Played } from "../input/played.ts";
import { Answers } from "./answers.ts";
import { Beat } from "./beat.ts";
import type { Expected, Passage } from "./passage.ts";
import { PLAIN_TIME, type TimeRule } from "./timing.ts";
import { endingOf, type NoteVerdict, type Tell, type Try } from "./try.ts";

export interface InTimeOptions {
  /** Beats per minute, for the whole passage. */
  tempo: number;
  /** How many beats are counted before the first note. Without it: until the bar is full, but at least 2. */
  countIn?: number;
  time?: TimeRule;
  /** Whether the music stops after this verdict. */
  stopsAt?: (verdict: NoteVerdict) => boolean;
}

/** In beats: what is struck further away belongs to no note. */
const NEAR = 0.5;

export class InTime implements Try {
  readonly kind = "in time";
  private readonly passage: Passage;
  private readonly tempo: number;
  private readonly countIn: number;
  private readonly time: TimeRule;
  private readonly stopsAt: (verdict: NoteVerdict) => boolean;
  private readonly isRhythm: boolean;
  private readonly answers: Answers;
  private readonly verdicts: NoteVerdict[] = [];
  private tell: Tell = () => {};
  private beat = new Beat(0, 60);
  private index = 0;
  private since = 0;
  private ended = false;

  constructor(passage: Passage, options: InTimeOptions) {
    this.passage = passage;
    this.isRhythm = passage.notes.every(({ keys }) => keys === "clap");
    this.tempo = options.tempo;
    this.countIn = options.countIn ?? countInOf(passage);
    this.time = options.time ?? PLAIN_TIME;
    this.stopsAt = options.stopsAt ?? (({ result }) => !this.isRhythm && result !== "right");
    this.answers = new Answers(this.isRhythm, (answer) => this.onAnswer(answer));
  }

  /** `seconds` is the first beat of the count-in. */
  start(seconds: number, tell: Tell): void {
    this.tell = tell;
    this.beat = new Beat(seconds + (this.countIn * 60) / this.tempo, this.tempo);
    // Whoever claps along with the count-in does nothing wrong.
    const first = this.passage.notes.at(0);
    this.since = first === undefined ? seconds : Math.max(seconds, this.nearFrom(first));
    this.answers.begin(this.since);
    this.tell({ what: "beat", beat: this.beat, countIn: this.countIn });
    if (!this.ended) this.ask();
  }

  add(played: Played): void {
    this.answers.add(played);
  }

  addUnclear(seconds: number): void {
    this.answers.addUnclear(seconds);
  }

  setQuiet(): void {}

  advance(complete: number): void {
    const { answers } = this;
    while (!this.ended) {
      // It moves on with each answer, but never back.
      const deadline = this.deadline();
      if (answers.time >= deadline) this.onDeadline();
      else if (answers.time >= complete) break;
      else answers.advance(Math.min(complete, deadline));
    }
  }

  stop(): void {
    this.since = Math.max(this.since, this.answers.time);
    this.end();
  }

  private get note(): Expected | undefined {
    return this.passage.notes.at(this.index);
  }

  /** From here on, a strike is one for this note. */
  private nearFrom({ index, start }: Expected): number {
    const before = this.passage.notes[index - 1];
    return this.beat.secondsAt(start - Math.min(NEAR, before === undefined ? NEAR : (start - before.start) / 2));
  }

  /** Until here, a strike may still be one for this note. */
  private nearUntil({ index, start }: Expected): number {
    const { beat, time } = this;
    const after = this.passage.notes.at(index + 1);
    const near = beat.secondsAt(start + Math.min(NEAR, after === undefined ? NEAR : (after.start - start) / 2));
    return Math.max(near, time.latest(beat.secondsAt(start), beat.length));
  }

  /** When the note is missing, if there was no answer; after the last one, when the rhythm is over. */
  private deadline(): number {
    const { note } = this;
    if (note !== undefined) {
      // The decision waits so long to see what is struck together.
      const settled = note.keys === "clap" ? 0 : note.keys.length > 1 ? TOGETHER : TOGETHER_SINGLE;
      return this.nearUntil(note) + settled;
    }
    const last = this.passage.notes.at(-1);
    const end = this.beat.secondsAt(this.passage.length - NEAR);
    return last === undefined ? end : Math.max(end, this.nearUntil(last));
  }

  private ask(): void {
    const { note } = this;
    // What is played after the last note of a song is no mistake.
    if (note === undefined && !this.isRhythm) return this.end();
    if (note !== undefined) this.tell({ what: "ask", note });
    if (!this.ended) this.answers.ask(note === undefined ? "clap" : note.keys, this.since);
  }

  private onAnswer({ result: heard, played, seconds, until }: Verdict): void {
    // NOTE: "Not sure" does not matter as long as something clear may follow, see `onDeadline`.
    if (this.ended || heard === "not sure") return;
    this.since = until;
    const { note, beat } = this;
    if (note === undefined) return this.give({ result: "too many", note, played, seconds }, false);
    const { result: timing, offset } = this.time.compare(seconds, beat.secondsAt(note.start), beat.length);
    const isTooMany = this.isRhythm && timing === "too early" && seconds < this.nearFrom(note);
    if (isTooMany) return this.give({ result: "too many", note, played, seconds, offset }, false);
    const result = heard === "wrong" ? "wrong" : timing === "in time" ? "right" : timing;
    this.give({ result, note, played, seconds, offset }, true);
  }

  private onDeadline(): void {
    const { note } = this;
    if (note === undefined) {
      this.since = this.deadline();
      return this.end();
    }
    const until = this.nearUntil(note);
    const played = this.answers.doubtful(note.keys, Math.max(this.since, this.nearFrom(note)), until);
    this.since = Math.max(this.since, until);
    const seconds = this.beat.secondsAt(note.start);
    this.give({ result: played === undefined ? "missing" : "not sure", note, played: played ?? [], seconds }, true);
  }

  private give(verdict: NoteVerdict, isAnswered: boolean): void {
    if (isAnswered) this.index++;
    this.verdicts.push(verdict);
    this.tell({ what: "verdict", verdict });
    if (this.ended) return;
    if (this.stopsAt(verdict)) this.end();
    else this.ask();
  }

  private end(): void {
    if (this.ended) return;
    this.ended = true;
    this.answers.ask(undefined, 0);
    this.tell({ what: "end", ending: endingOf(this.passage.notes, this.verdicts, this.since) });
  }
}

/** So that the first note comes where its bar has it: before an upbeat of one beat in 4/4, "1, 2, 3". */
function countInOf({ beatsPerBar, upbeat }: Passage): number {
  const rest = beatsPerBar - (upbeat % beatsPerBar);
  return rest < 2 ? rest + beatsPerBar : rest;
}
