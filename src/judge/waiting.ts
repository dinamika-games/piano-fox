// "Waiting" (DESIGN.md, section 3): there is no beat, and each note is asked for until it is right.

import { THRESHOLDS, type Verdict } from "../hearing/decision.ts";
import type { Played } from "../input/played.ts";
import { Answers } from "./answers.ts";
import { countOf, isLost, isOnly, whyOf } from "./doubt.ts";
import type { Expected, Passage } from "./passage.ts";
import { endingOf, type NoteVerdict, type Tell, type Try } from "./try.ts";
import { Whereabouts } from "./whereabouts.ts";

/**
 * In seconds: who strikes the same key again so soon after it was right did not read the next note yet. The answer comes
 * 0.3 s after the strike at best, so a child may think that it was not heard.
 */
const AGAIN = 0.8;

/**
 * In seconds: so long after a key which was excused, the same one may only be ringing on. Whoever strikes it again as an
 * answer to what the game said needs longer.
 */
const RINGS = 1;

/** For who only guesses, as in *Hide and seek*. */
export interface Guessing {
  /** After so many wrong keys, the try ends by itself, and the note stays open. */
  mostWrong: number;
}

export class Waiting implements Try {
  readonly kind = "waiting";
  readonly passage: Passage;
  private readonly guessing: Guessing | undefined;
  private readonly answers: Answers;
  private readonly verdicts: NoteVerdict[] = [];
  private readonly whereabouts: Whereabouts;
  private tell: Tell = () => {};
  private index = 0;
  private since = 0;
  private ended = false;
  /** Until here, all sounds have been thought of in `whereabouts`. */
  private counted = 0;
  /** The key which was heard instead of a missed one. */
  private excused: { keys: readonly number[]; seconds: number } | undefined;
  /** Of the asked chord, the keys which were clearly heard so far. */
  private readonly known = new Set<number>();
  private lastRight: { keys: readonly number[]; seconds: number; mayRing: boolean } | undefined;

  constructor(passage: Passage, guessing?: Guessing) {
    this.passage = passage;
    this.guessing = guessing;
    this.whereabouts = new Whereabouts(passage.notes);
    this.answers = new Answers(passage.notes.every(({ keys }) => keys === "clap"), (answer) => this.onAnswer(answer));
  }

  start(seconds: number, tell: Tell): void {
    this.tell = tell;
    this.since = this.counted = seconds;
    this.answers.begin(seconds);
    this.ask();
  }

  add(played: Played): void {
    this.answers.add(played);
  }

  addUnclear(seconds: number): void {
    this.answers.addUnclear(seconds);
  }

  addLost(from: number, to: number): void {
    this.answers.addLost(from, to);
  }

  /** Before the start: the child may have played a part of it already, while nobody listened. */
  mayBeAnywhere(): void {
    this.whereabouts.addUnclear(this.passage.notes.length);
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
    if (!this.ended) this.askFor(note, this.since);
  }

  private askFor({ keys }: Expected, since: number): void {
    this.answers.ask(keys, since, { together: this.passage.together });
  }

  private onAnswer(answer: Verdict): void {
    if (this.ended) return;
    const { played, seconds, until } = answer;
    const note = this.passage.notes[this.index];
    const result = this.guessing === undefined ? this.withThoseBefore(answer, note) : this.amongOctaves(answer);
    this.since = until;
    const keysFrom = (least: number) => played.flatMap(({ what, certainty }) => (what !== "clap" && certainty >= least ? [what] : []));
    if (result === "wrong" && this.isAgain(played, seconds)) return this.askFor(note, until);

    const verdict: NoteVerdict = { result, note, played, seconds };
    if (result === "not sure") verdict.doubt = { why: whyOf(note.keys, this.answers.doubtful(note.keys, seconds, until)) };
    else {
      // NOTE: As certain as an asked key has to be. Beside a right key, its octave may be the clearer one.
      this.follow(verdict, keysFrom(THRESHOLDS.expected), seconds);
    }
    if (verdict.result === "wrong" && this.isRinging(played, seconds)) return this.askFor(note, until);
    this.excused = verdict.doubt?.why === "missed one" ? { keys: keysFrom(THRESHOLDS.expected), seconds } : undefined;
    // The only way on.
    if (result === "right") {
      this.index++;
      this.known.clear();
      this.lastRight = { keys: note.keys === "clap" ? [] : note.keys, seconds, mayRing: true };
      this.whereabouts.ask(this.index);
    }
    this.verdicts.push(verdict);
    this.tell({ what: "verdict", verdict });
    // NOTE: After "not sure", the question of the decision stays open.
    if (this.ended) return;
    if (this.verdicts.filter((one) => one.result === "wrong").length >= (this.guessing?.mostWrong ?? Infinity)) return this.end();
    if (result !== "not sure") this.ask();
    else if (verdict.doubt?.why === "missed one" || answer.result === "right") this.askFor(note, this.since);
  }

  /**
   * Only for who guesses, as there the two Cs are two burrows. The decision takes the octave of the asked key for a partial, which it mostly is.
   * Measured with `tools/game/octave.mjs` (docs/GAMES.md, "Hide and seek"):
   *
   * - The octave alone, clearly heard: another key. A right key was never heard so.
   * - The octave below, beside the asked key: then the lower one was struck, as partials are only above a key. If it is not clear, we are not sure.
   */
  private amongOctaves({ result, played, seconds, until }: Verdict): Verdict["result"] {
    const { keys } = this.passage.notes[this.index];
    if (keys === "clap") return result;
    const certaintyOf = (isMeant: (key: number) => boolean) => Math.max(0, ...played.map(({ what, certainty }) => (what !== "clap" && isMeant(what) ? certainty : 0)));
    if (result === "right") {
      const below = certaintyOf((key) => keys.includes(key + 12));
      return below >= THRESHOLDS.other ? "wrong" : below >= THRESHOLDS.expected ? "not sure" : result;
    }
    if (result === "wrong" || this.answers.doubtful(keys, seconds, until).some(isLost)) return result;
    return certaintyOf((key) => !keys.includes(key)) >= THRESHOLDS.other && certaintyOf((key) => keys.includes(key)) < THRESHOLDS.expected ? "wrong" : result;
  }

  /**
   * A chord of which we did not hear all keys at once, but by and by each of them, while the child struck it again and again: then it was
   * right. The microphone misses some keys of a chord again and again, and the child would never get on. All else hears each key.
   */
  private withThoseBefore({ result, played }: Verdict, { keys }: Expected): Verdict["result"] {
    if (keys === "clap" || keys.length < 2 || result === "right") return result;
    if (result === "wrong") {
      this.known.clear();
      return result;
    }
    if (!played.every((one) => this.answers.wayOf(one) === "piano")) return result;
    for (const { what, certainty } of played) if (what !== "clap" && keys.includes(what) && certainty >= THRESHOLDS.expected) this.known.add(what);
    return this.known.size === keys.length ? "right" : result;
  }

  /** The key which was right before, struck too soon to be an answer. */
  private isAgain(played: readonly Played[], seconds: number): boolean {
    const { lastRight } = this;
    return lastRight !== undefined && seconds - lastRight.seconds < AGAIN && isOnly(lastRight.keys, played);
  }

  /** The key which was right or excused before, once more: it may only ring on. That excuses once. */
  private isRinging(played: readonly Played[], seconds: number): boolean {
    const { lastRight, excused, answers } = this;
    if (!played.every((one) => answers.wayOf(one) === "piano")) return false;
    if (excused !== undefined && seconds - excused.seconds < RINGS && isOnly(excused.keys, played)) {
      this.excused = undefined;
      return true;
    }
    if (lastRight?.mayRing !== true || !isOnly(lastRight.keys, played)) return false;
    lastRight.mayRing = false;
    return true;
  }

  /** Something was clear. If it was another key, but the child may have gone on after a tone which we missed, we are not sure. */
  private follow(verdict: NoteVerdict, keys: readonly number[], seconds: number): void {
    const { whereabouts, index, answers } = this;
    const { result, played, note } = verdict;
    if (note === undefined) return;
    whereabouts.addUnclear(countOf(answers.doubtful(note.keys, this.counted, seconds).filter((sound) => sound.played === undefined || !played.includes(sound.played))));
    this.counted = this.since;
    if (result === "right") return whereabouts.setRight(index);
    // Keys and the screen are never missed.
    const isHeard = played.every((one) => answers.wayOf(one) === "piano");
    if (!isHeard || !whereabouts.isFurtherOn(index, keys)) return;
    verdict.result = "not sure";
    verdict.doubt = { why: "missed one" };
  }

  private end(): void {
    if (this.ended) return;
    this.ended = true;
    this.answers.ask(undefined, 0);
    this.tell({ what: "end", ending: endingOf(this.passage.notes, this.verdicts, this.since) });
  }
}
