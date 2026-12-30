// "Echo" (DESIGN.md, section 3): the game sounds first, then the child answers, either
// without a beat, as in "Waiting", or in time.
//
// What sounds and what is to be answered may differ: *Fox detective* plays a wrong tone and wants
// the right one.

import type { Played } from "../input/played.ts";
import { Beat } from "./beat.ts";
import { Count } from "./count.ts";
import { InTime, type InTimeOptions } from "./intime.ts";
import type { Passage } from "./passage.ts";
import { endingOf, type Tell, type Try } from "./try.ts";
import { wayOf } from "./timing.ts";
import { type Guessing, Waiting } from "./waiting.ts";

export interface EchoOptions {
  sounds: Passage;
  answer: Passage;
  /** Beats per minute, of what sounds and of an answer in time. */
  tempo: number;
  answered: "waiting" | "in time";
  time?: InTimeOptions["time"];
  stopsAt?: InTimeOptions["stopsAt"];
  /**
   * Without a beat: MIDI, keys and the screen count as soon as one can have recognized the last tone, although it still sounds. They
   * cannot be mistaken for the game, and who knows the answer at once has not done anything wrong.
   */
  early?: boolean;
  /** In time: at least so many beats lie between the end of what sounded and the answer; 1 if it is not given. */
  leastCountIn?: number;
  /** Without a beat: as in `Waiting`. */
  guessing?: Guessing;
}

/** In seconds after the last tone began: whoever strikes before did not answer it. */
const RECOGNIZED = 0.15;

export class Echo implements Try {
  readonly kind = "echo";
  private readonly options: EchoOptions;
  private tell: Tell = () => {};
  private beat = new Beat(0, 60);
  /** Not before the game is silent. */
  private answer: Waiting | InTime | undefined;
  private ended = false;
  // What comes before `setQuiet` may have been struck after that moment.
  private played: Played[] = [];
  private unclear: number[] = [];
  private lost: (readonly [from: number, to: number])[] = [];

  constructor(options: EchoOptions) {
    this.options = options;
  }

  start(seconds: number, tell: Tell): void {
    this.tell = tell;
    this.beat = new Beat(seconds, this.options.tempo);
    const { sounds, tempo } = this.options;
    tell({ what: "play", passage: sounds, beat: this.beat, count: new Count(sounds, tempo) });
  }

  add(played: Played): void {
    if (this.answer === undefined) this.played.push(played);
    else this.answer.add(played);
    const { sounds, early } = this.options;
    const last = sounds.notes.at(-1);
    if (this.answer !== undefined || !early || last === undefined || wayOf(played) === "piano") return;
    const from = this.beat.secondsAt(last.start) + RECOGNIZED;
    if (played.seconds >= from) this.setQuiet(from);
  }

  addUnclear(seconds: number): void {
    if (this.answer === undefined) this.unclear.push(seconds);
    else this.answer.addUnclear(seconds);
  }

  addLost(from: number, to: number): void {
    if (this.answer === undefined) this.lost.push([from, to]);
    else this.answer.addLost(from, to);
  }

  setQuiet(seconds: number): void {
    if (this.answer !== undefined || this.ended) return;
    const { answer: passage, answered, tempo, time, stopsAt, guessing } = this.options;
    if (answered === "waiting") {
      this.answer = new Waiting(passage, guessing);
      this.answer.start(seconds, this.tell);
    } else {
      const { from, countIn } = this.nextBar(seconds);
      this.answer = new InTime(passage, { tempo, countIn, time, stopsAt });
      this.answer.start(from, this.tell);
    }
    for (const played of this.played) this.answer.add(played);
    for (const unclear of this.unclear) this.answer.addUnclear(unclear);
    for (const [from, to] of this.lost) this.answer.addLost(from, to);
  }

  /** The beat of what sounded goes on: the answer comes with the next bar, at least `leastCountIn` beats later. */
  private nextBar(quiet: number): { from: number; countIn: number } {
    const { sounds, answer, leastCountIn = 1 } = this.options;
    // The first beat of a bar or between which is not over yet. An upbeat may begin in between.
    const first = sounds.upbeat + Math.ceil(this.beat.beatAt(quiet) - sounds.upbeat - 1e-6);
    const bars = Math.ceil((first + leastCountIn + answer.upbeat - sounds.upbeat) / sounds.beatsPerBar - 1e-6);
    const start = sounds.upbeat + bars * sounds.beatsPerBar - answer.upbeat;
    return { from: this.beat.secondsAt(first), countIn: start - first };
  }

  retime(): void {
    if (this.answer instanceof InTime) this.answer.retime();
  }

  advance(complete: number): void {
    this.answer?.advance(complete);
  }

  stop(): void {
    if (this.answer !== undefined) return this.answer.stop();
    if (this.ended) return;
    this.ended = true;
    this.tell({ what: "end", ending: endingOf(this.options.answer.notes, [], this.beat.start) });
  }
}
