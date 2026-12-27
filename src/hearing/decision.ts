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
// Whether it was in time, and what happens next, is not decided here (`src/judge/`, step 1).

import type { Played } from "../input/played.ts";

export interface Question {
  /** The expected keys as MIDI numbers, one or several together, each once. */
  keys: readonly number[];
  /** What was struck before this moment does not count; on the clock of the AudioContext. */
  since: number;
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
}

export const THRESHOLDS: Readonly<Thresholds> = { expected: 0.2, other: 0.9, extra: 0.7, echo: 0.5 };

// All in seconds.
/** What is struck so soon after a single key belongs to the same answer. */
export const TOGETHER_SINGLE = 0.06;
/** Keys which are expected together may come so far apart (DESIGN.md, section 9). */
export const TOGETHER = 0.15;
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
    const { keys, since } = this.question;
    const { thresholds, complete } = this;
    const played = this.played.filter(({ seconds }) => seconds >= since);
    const isExpected = ({ what }: Played) => what !== "clap" && keys.includes(what);
    const counts = (one: Played) => one.certainty >= (isExpected(one) ? thresholds.expected : thresholds.other);

    for (const first of played.filter((one) => one.what !== "clap" && counts(one))) {
      const together = keys.length > 1 ? TOGETHER : TOGETHER_SINGLE;
      const group = played.filter(({ seconds }) => Math.abs(seconds - first.seconds) <= together);
      const best = keys.map((key) => Math.max(0, ...group.filter(({ what }) => what === key).map(({ certainty }) => certainty)));
      const others = group.filter((one) => one.what !== "clap" && !isExpected(one) && !isEcho(one.what, keys));
      const other = Math.max(0, ...others.map(({ certainty }) => certainty));
      const weakest = Math.min(...best);
      const doubtful = best.some((certainty) => certainty >= thresholds.expected && certainty < thresholds.echo);

      const end = first.seconds + together;
      if (complete < end) return;
      if (weakest >= thresholds.expected) {
        if (other >= thresholds.extra && !doubtful) return this.tell("wrong", group, first, other, end);
        if (other < thresholds.other || !doubtful) return this.tell("right", group, first, weakest, end);
      } else if (other >= thresholds.other && !doubtful) {
        return this.tell("wrong", group, first, other, end);
      }
      // Otherwise something is missing or doubtful, and the next strikes may be clearer.
    }

    const unclear = [...this.unclear.filter((seconds) => seconds >= since), ...played.map(({ seconds }) => seconds)];
    if (unclear.length === 0) return;
    const first = Math.min(...unclear);
    if (complete < Math.min(Math.max(...unclear) + QUIET, first + PATIENCE)) return;
    // From here on, only what comes later can ask again.
    this.question = { keys, since: complete };
    this.onVerdict({ result: "not sure", played, seconds: first, certainty: 0, until: complete });
  }

  private tell(result: "right" | "wrong", played: Played[], { seconds }: Played, certainty: number, until: number): void {
    this.question = undefined;
    this.onVerdict({ result, played, seconds, certainty, until });
  }
}
