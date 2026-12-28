// "Waiting" (DESIGN.md, section 3): there is no beat, and each note is asked for until it is right.

import type { Verdict } from "../hearing/decision.ts";
import type { Played } from "../input/played.ts";
import { Answers } from "./answers.ts";
import { whyOf } from "./doubt.ts";
import type { Passage } from "./passage.ts";
import { endingOf, type NoteVerdict, type Tell, type Try } from "./try.ts";

export class Waiting implements Try {
  readonly kind = "waiting";
  readonly passage: Passage;
  private readonly answers: Answers;
  private readonly verdicts: NoteVerdict[] = [];
  private tell: Tell = () => {};
  private index = 0;
  private since = 0;
  private ended = false;

  constructor(passage: Passage) {
    this.passage = passage;
    this.answers = new Answers(passage.notes.every(({ keys }) => keys === "clap"), (answer) => this.onAnswer(answer));
  }

  start(seconds: number, tell: Tell): void {
    this.tell = tell;
    this.since = seconds;
    this.answers.begin(seconds);
    this.ask();
  }

  add(played: Played): void {
    this.answers.add(played);
  }

  addUnclear(seconds: number): void {
    this.answers.addUnclear(seconds);
  }

  setQuiet(): void {}

  advance(complete: number): void {
    if (!this.ended) this.answers.advance(complete);
  }

  stop(): void {
    this.since = Math.max(this.since, this.answers.time);
    this.end();
  }

  private ask(): void {
    const note = this.passage.notes.at(this.index);
    if (note === undefined) return this.end();
    this.tell({ what: "ask", note });
    if (!this.ended) this.answers.ask(note.keys, this.since);
  }

  private onAnswer({ result, played, seconds, until }: Verdict): void {
    if (this.ended) return;
    const note = this.passage.notes[this.index];
    this.since = until;
    // The only way on.
    if (result === "right") this.index++;
    const verdict: NoteVerdict = { result, note, played, seconds };
    if (result === "not sure") verdict.doubt = { why: whyOf(note.keys, this.answers.doubtful(note.keys, seconds, until)) };
    this.verdicts.push(verdict);
    this.tell({ what: "verdict", verdict });
    // NOTE: After "not sure", the question of the decision stays open.
    if (!this.ended && result !== "not sure") this.ask();
  }

  private end(): void {
    if (this.ended) return;
    this.ended = true;
    this.answers.ask(undefined, 0);
    this.tell({ what: "end", ending: endingOf(this.passage.notes, this.verdicts, this.since) });
  }
}
