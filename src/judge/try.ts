// The one form of all four kinds of rules (DESIGN.md, section 3): a try of a passage. How they
// play together, and where the later rules fit in: docs/JUDGE.md.

import type { Played } from "../input/played.ts";
import type { Beat } from "./beat.ts";
import type { Count } from "./count.ts";
import type { Doubt } from "./doubt.ts";
import type { Expected, Passage } from "./passage.ts";
import type { Timing, Way } from "./timing.ts";

export type Kind = "waiting" | "in time" | "echo" | "free";

export interface NoteVerdict {
  /**
   * "Wrong" is another key. "Too early" and "too late" are the right key, or a clap, at the wrong
   * moment. "Too many" is a clap where none belongs, as in a rest. "Not sure" is no mistake.
   * "Hesitated" is none either: the right key, but the beat waited for it, or found back to the child.
   */
  result: "right" | "wrong" | "too early" | "too late" | "missing" | "too many" | "not sure" | "hesitated";
  /** The note which was expected; for "too many" the next one, or `undefined` after the last one. */
  note: Expected | undefined;
  /** What was heard. A strike for a clap is told as a clap, whatever it was. */
  played: readonly Played[];
  /** The moment of the strike, which lies in the past; of a missing note, when it was due. */
  seconds: number;
  /**
   * With a beat: how many seconds later than due it was struck; negative if earlier. The constant
   * delay is taken out, so this is what the child did, and what a picture should show.
   */
  offset?: number;
  /** With a beat, for a strike which belongs to a note: its time alone, also if it was another key. */
  timing?: Timing;
  /**
   * With a beat, for a strike which belongs to a note: from this, `Timekeeper` learns. None from the first
   * "hesitated" on, nor where the child is alone with the beat: it then follows the child, and says nothing of a delay.
   */
  strike?: Strike;
  /** For "not sure": what we know of it, for the advice. */
  doubt?: Doubt;
}

export interface Strike {
  way: Way;
  /** When the note was due, and how much later it was struck, both with nothing taken out; in seconds. */
  due: number;
  late: number;
  /** The length of a beat, and the time to the closest other note, in seconds. */
  beat: number;
  room: number;
}

export interface Ending {
  /** Each note was right in the end, and there was no mistake on the way. */
  won: boolean;
  /** In the order in which they were told. */
  verdicts: readonly NoteVerdict[];
  /** Those which are neither "right" nor "not sure" nor "hesitated". */
  mistakes: readonly NoteVerdict[];
  /** The notes which were never right, also those which were hesitated at or not reached. */
  open: readonly Expected[];
  /** What was played, by time: when free, all of it; otherwise, what the verdicts are about. */
  played: readonly Played[];
  /** What was struck before this moment belongs to this try: good for the start of the next one. */
  until: number;
  /** Only in `whichone.ts`: which of the cards was clapped. */
  chosen?: number;
}

/** What happened, and what is to be shown, played or asked next. */
export type News =
  /** The game has to play this now. When all is silent, `setQuiet` has to be called. */
  | { what: "play"; passage: Passage; beat: Beat; count: Count }
  /**
   * The beat runs from the beat `from` on: at first with so many beats of count-in before the beat 0,
   * and again after "wait" or "hesitated", then without. `count` has the ticks, and what one counts.
   * `waits`: it may have to wait. `Pulse` makes of all this what is seen and heard.
   */
  | { what: "beat"; beat: Beat; from: number; countIn: number; count: Count; waits: boolean }
  /** This note is late, and the beat stands still at it, until "beat" or "end". */
  | { what: "wait"; note: Expected }
  /**
   * This note is expected from now on.
   * NOTE: With a beat, it may be told after the note was due. Draw by the `Beat` there.
   */
  | { what: "ask"; note: Expected }
  | { what: "verdict"; verdict: NoteVerdict }
  /** Only when free: something was played. */
  | { what: "played"; played: Played }
  /** The last news of a try. */
  | { what: "end"; ending: Ending };

export type Tell = (news: News) => void;

/** One try, from its start to its end. It is used once. `Judge` drives it. */
export interface Try {
  readonly kind: Kind;
  /** Begins at this moment, which may be a little in the past. What was struck before does not count. */
  start(seconds: number, tell: Tell): void;
  /** In any order. Counts only when `advance` reaches its moment. */
  add(played: Played): void;
  /** Something sounded, and nobody knows what. */
  addUnclear(seconds: number): void;
  /** The sound between these moments was lost, so nothing is known of it. No note in it may be called missing or wrong. */
  addLost(from: number, to: number): void;
  /** The game has been silent since this moment. Only the echo waits for it. */
  setQuiet(seconds: number): void;
  /** The delay of its `TimeRule` was a guess, and is known now. Only before the first verdict. */
  retime?(): void;
  /** All which was struck until this moment is known. */
  advance(complete: number): void;
  /** Gives up, and tells the end. */
  stop(): void;
}

export function endingOf(notes: readonly Expected[], verdicts: readonly NoteVerdict[], until: number): Ending {
  const mistakes = verdicts.filter(({ result }) => result !== "right" && result !== "not sure" && result !== "hesitated");
  const right = new Set(verdicts.filter(({ result }) => result === "right").map(({ note }) => note));
  const open = notes.filter((note) => !right.has(note));
  const won = open.length === 0 && mistakes.length === 0;
  return { won, verdicts: [...verdicts], mistakes, open, played: verdicts.flatMap(({ played }) => played), until };
}
