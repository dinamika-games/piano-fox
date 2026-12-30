// Right, wrong or not sure: compares what was played with the keys which the game
// expects (DESIGN.md, section 9). It knows neither the microphone nor the network,
// only strikes with a certainty, so that MIDI and the keys of the computer can use it, too.
//
// A false "wrong" is the worst error, as it destroys the trust of a child. So an expected
// key needs little evidence, and any other key much: the two thresholds of Benetos,
// Klapuri and Dixon (2012), who check extra notes with a strict one and missing notes
// with a relaxed one. That extra notes are the hardest to tell was also seen by Ewert et
// al. (2016). See `docs/REFERENCES.md`, and `docs/DECISION.md` for how the numbers
// here were chosen.
//
// A clap needs only its certainty, see `clapfinder.ts`.
//
// Whether it was in time, and what happens next, is not decided here (`src/judge/`, step 1).

import type { Played } from "../input/played.ts";
import { CLAP_CERTAINTY, PAUSE } from "./clapfinder.ts";

export interface Question {
  /** The expected keys as MIDI numbers, one or several together, each once; or a clap. */
  keys: readonly number[] | "clap";
  /** What was struck before this moment does not count; on the clock of `Played`. */
  since: number;
  /**
   * The keys which are due so soon after these that they may sound within `TOGETHER`, as in quick eighths over a chord. They are no wrong
   * keys then, and not taken for a part of this answer.
   */
  next?: readonly number[];
  /** In seconds: keys which are expected together may come so far apart. Without it, `TOGETHER`. */
  together?: number;
}

export interface Verdict {
  /**
   * After "right" and "wrong", the question is answered. After "not sure" it stays open,
   * so that whoever plays the key once more, or only a little later, is still heard.
   */
  result: "right" | "wrong" | "not sure";
  /** What was heard, in the order of time, also what did not count. */
  played: readonly Played[];
  /** The moment of the answer: of its first strike which counted. */
  seconds: number;
  /** From 0 to 1, how sure we are of the result; 0 for "not sure". */
  certainty: number;
  /** All until this moment belongs to this answer: good for `since` of the next question. */
  until: number;
}

export interface Thresholds {
  /** From this certainty on, an expected key counts as struck. */
  expected: number;
  /** From this certainty on, another key counts as clearly struck. */
  other: number;
  /** The same if all expected keys were struck as well, so that it may be their echo. */
  extra: number;
  /** An expected key with less than this beside another clear one may be only its echo. */
  echo: number;
  /** From this certainty on, an expected clap counts. */
  clap: number;
  /** What is less certain, but has at least this, may have been a clap: then we are not sure. */
  maybeClap: number;
}

export const THRESHOLDS: Readonly<Thresholds> = {
  expected: 0.2,
  other: 0.9,
  extra: 0.7,
  echo: 0.5,
  clap: CLAP_CERTAINTY,
  maybeClap: 0.25,
};

// All in seconds.
/** What is struck so soon after a single key belongs to the same answer. */
export const TOGETHER_SINGLE = 0.06;
/** Keys which are expected together may come so far apart (DESIGN.md, section 9). */
export const TOGETHER = 0.15;
/** The same for whoever just learns to play with both hands. Ours, and tried with nobody yet. */
export const TOGETHER_AT_FIRST = 0.25;
/**
 * After something unclear, we ask again only when nothing else came for so long: perhaps
 * something clear follows, and nobody should be asked while somebody talks.
 */
export const QUIET = 0.6;
/** But not later than this after the first unclear thing, as the child may be trying again and again. */
export const PATIENCE = 2.5;
// Longer than any answer, but after "right" the next question looks back.
const KEPT = 3;

/**
 * How many semitones above a tone its strongest partials lie: the octave, the twelfth and two
 * octaves. The network now and then takes them for keys of their own, mostly the octave;
 * it takes nothing else for a key beside the right one (`docs/DECISION.md`).
 */
const PARTIALS = [12, 19, 24];

/** Whether this key may be only a partial of an expected one, or the other way round. */
function isEcho(key: number, expected: readonly number[]): boolean {
  return expected.some((one) => PARTIALS.includes(Math.abs(key - one)));
}

export class Decision {
  private readonly onVerdict: (verdict: Verdict) => void;
  private readonly thresholds: Readonly<Thresholds>;
  private question: Question | undefined;
  private played: Played[] = [];
  private unclear: number[] = [];
  private complete = -Infinity;

  constructor(onVerdict: (verdict: Verdict) => void, thresholds: Readonly<Thresholds> = THRESHOLDS) {
    this.onVerdict = onVerdict;
    this.thresholds = thresholds;
  }

  /**
   * Asks for these keys from now on; `undefined`: nothing is expected.
   *
   * NOTE: A verdict comes some tenths of a second after the strike, and the next key may
   * have been struck by then. So `since` may lie in the past: the strikes of the
   * last seconds are remembered. The verdict on them may come before this returns.
   */
  ask(question: Question | undefined): void {
    this.question = question;
    this.decide();
  }

  addPlayed(played: Played): void {
    this.played.push(played);
    this.played.sort((a, b) => a.seconds - b.seconds);
    // Nothing which comes later could change it.
    if (this.question?.keys === "clap") this.decide();
  }

  /** Something sounded at this moment, and nobody knows what. */
  addUnclear(seconds: number): void {
    this.unclear.push(seconds);
    this.unclear.sort((a, b) => a - b);
  }

  /** All which was struck until this moment has been added. Without this, nothing is decided. */
  setComplete(seconds: number): void {
    this.complete = Math.max(this.complete, seconds);
    this.played = this.played.filter((played) => played.seconds > this.complete - KEPT);
    this.unclear = this.unclear.filter((unclear) => unclear > this.complete - KEPT);
    this.decide();
  }

  private decide(): void {
    if (this.question === undefined) return;
    const { keys, since, next = [], together: apart = TOGETHER } = this.question;
    const { thresholds, complete } = this;
    const played = this.played.filter(({ seconds }) => seconds >= since);
    if (keys === "clap") return this.decideClap(played, since);
    const isExpected = ({ what }: Played) => what !== "clap" && keys.includes(what);
    const counts = (one: Played) => one.certainty >= (isExpected(one) ? thresholds.expected : thresholds.other);

    for (const first of played.filter((one) => one.what !== "clap" && counts(one))) {
      const together = keys.length > 1 ? apart : TOGETHER_SINGLE;
      const group = played.filter(({ seconds }) => Math.abs(seconds - first.seconds) <= together);
      const best = keys.map((key) => Math.max(0, ...group.filter(({ what }) => what === key).map(({ certainty }) => certainty)));
      // If none of the expected keys was heard, the next one tells that this note was left out.
      const isBegun = best.some((certainty) => certainty >= thresholds.expected);
      const isNext = ({ what, seconds }: Played) => isBegun && what !== "clap" && next.includes(what) && seconds >= first.seconds;
      const others = group.filter((one) => one.what !== "clap" && !isExpected(one) && !isEcho(one.what, keys) && !isNext(one));
      const other = Math.max(0, ...others.map(({ certainty }) => certainty));
      const weakest = Math.min(...best);
      const doubtful = best.some((certainty) => certainty >= thresholds.expected && certainty < thresholds.echo);

      const end = first.seconds + together;
      if (complete < end) return;
      // The next note may have been struck before the end, also the same key again.
      const own = keys.map((key) => group.find(({ what, certainty }) => what === key && certainty >= thresholds.expected)?.seconds ?? first.seconds);
      const isAgain = keys.some((key) => next.includes(key));
      const until = next.length === 0 ? end : Math.min(end, Math.max(...own) + (isAgain ? TOGETHER_SINGLE : 1e-3));
      if (weakest >= thresholds.expected) {
        if (other >= thresholds.extra && !doubtful) return this.tell("wrong", group, first, other, end);
        if (other < thresholds.other || !doubtful) return this.tell("right", group, first, weakest, until);
      } else if (other >= thresholds.other && !doubtful) {
        return this.tell("wrong", group, first, other, end);
      }
      // Otherwise something is missing or doubtful, and the next strikes may be clearer.
    }

    this.askAgain([...this.unclear.filter((seconds) => seconds >= since), ...played.map(({ seconds }) => seconds)], played);
  }

  /**
   * A clap is never "wrong": whether it came in time is not decided here. And whoever counts
   * aloud makes many sounds which are no claps, so these do not count as unclear.
   */
  private decideClap(played: Played[], since: number): void {
    const { clap, maybeClap } = this.thresholds;
    const heard = played.find(({ what, certainty }) => what === "clap" && certainty >= clap);
    if (heard !== undefined) return this.tell("right", [heard], heard, heard.certainty, Math.max(since, heard.seconds + PAUSE));
    const unclear = played.filter(({ certainty }) => certainty >= maybeClap);
    this.askAgain(unclear.map(({ seconds }) => seconds), unclear);
  }

  /** Something was unclear at these moments: tells so if nothing else came for a while. */
  private askAgain(unclear: number[], played: Played[]): void {
    const { complete } = this;
    if (unclear.length === 0) return;
    const first = Math.min(...unclear);
    if (complete < Math.min(Math.max(...unclear) + QUIET, first + PATIENCE)) return;
    // From here on, only what comes later can ask again.
    this.question = { ...this.question!, since: complete };
    this.onVerdict({ result: "not sure", played, seconds: first, certainty: 0, until: complete });
  }

  private tell(result: "right" | "wrong", played: Played[], { seconds }: Played, certainty: number, until: number): void {
    this.question = undefined;
    this.onVerdict({ result, played, seconds, certainty, until });
  }
}
