// The repetition in reading and ear games (DESIGN.md, section 4). There is no beat, and each note
// is asked for until it is right (`Waiting`). A phrase with a wrong tone on the way is only
// "helped": it comes again later, after the others, until it is played without a mistake.
//
// It is used as `Repetition`, which does the same for songs. The choices are in docs/REPETITION.md.

import { MOST_UNSURE, type Trouble } from "./doubt.ts";
import type { Passage } from "./passage.ts";
import { STUCK } from "./repetition.ts";
import type { News } from "./try.ts";

/** From so many rounds with a mistake on, the keys are shown. */
const KEYS_AFTER = 2;
/** After so many, the fox suggests a break, and then again after so many more. */
const OFFER_AFTER = 4;
const OFFER_AGAIN = 2;

export type Round =
  /**
   * `again`: it was played with a mistake before. `trouble`: we were not sure several times at this note: tell what may
   * help, until it is right, and suggest a break, "Hello, piano!" or the keys of the computer. It is no mistake.
   */
  | { do: "ask"; phrase: number; passage: Passage; showKeys: boolean; again: boolean; trouble?: Trouble }
  /** Ask whether to make a break, and answer with `goOn`. */
  | { do: "offer"; phrase: number }
  | { do: "done" };

/**
 * "Less help": without a mistake, but with the keys shown, so it comes once more without them. "Hard to hear": the step
 * now tells of `trouble`, and the try goes on.
 */
export type RoundChange = "won" | "all won" | "helped" | "less help" | "offer" | "show keys" | "hard to hear" | "stopped";

/** Plain data, to be kept with the session of the child. */
export interface RoundsState {
  /** The phrases which are not won yet, in the order in which they come. */
  open: number[];
  /** For each phrase, how often it was played with a mistake. */
  helped: number[];
  /** For each phrase, whether the keys are shown. */
  keys: boolean[];
  /** The offer waits for its answer. */
  offer: boolean;
}

export class Rounds {
  private readonly passages: readonly Passage[];
  private readonly keysAfter: number;
  private now: RoundsState;
  private current: Round;
  /** Wrong tones in a row at one note. */
  private wrong = 0;
  /** So many times in a row "not sure" at one note. */
  private doubts = 0;
  private trouble: Trouble | undefined;

  /** The passages in the order in which they are asked for. `state` is an earlier one, for the same passages. `keysAfter`: where something else helps first. */
  constructor(passages: readonly Passage[], state?: unknown, { keysAfter = KEYS_AFTER }: { keysAfter?: number } = {}) {
    this.passages = passages;
    this.keysAfter = keysAfter;
    this.now = restored(state, passages.length);
    this.current = this.makeRound();
  }

  /** For this, begin a `Waiting`, or an `Echo` which is answered so. */
  get step(): Round {
    return this.current;
  }

  /** To be kept after each change. */
  get state(): RoundsState {
    return structuredClone(this.now);
  }

  /** All news of the try. After its end, `step` is what comes next. */
  hear(news: News): RoundChange | undefined {
    const { current: step } = this;
    if (step.do !== "ask") return undefined;
    if (news.what === "verdict") {
      const { result, doubt } = news.verdict;
      if (result === "wrong") this.wrong++;
      if (result === "not sure") this.doubts++;
      else this.doubts = 0;
      if (result === "right") {
        this.wrong = 0;
        this.trouble = undefined;
      }
      const isStuck = result === "wrong" && this.wrong === STUCK && !step.showKeys;
      const isHard = result === "not sure" && this.doubts === MOST_UNSURE;
      if (isHard) this.trouble = doubt?.why ?? "unclear";
      // Also after a pause, or when the page is opened anew.
      if (isStuck) this.now.keys[step.phrase] = true;
      this.current = this.makeRound();
      return isStuck ? "show keys" : isHard ? "hard to hear" : undefined;
    }
    if (news.what !== "end") return undefined;
    const change = this.onEnd(step.phrase, news.ending.open.length === 0, news.ending.won);
    this.wrong = 0;
    this.doubts = 0;
    this.trouble = undefined;
    this.current = this.makeRound();
    return change;
  }

  /** After the offer, at once or whenever the child comes back. */
  goOn(): void {
    this.now.offer = false;
    this.current = this.makeRound();
  }

  /** Only for an adult. */
  skip(): void {
    this.now.open.shift();
    this.wrong = 0;
    this.goOn();
  }

  private onEnd(phrase: number, isComplete: boolean, isWon: boolean): RoundChange {
    const { now } = this;
    if (!isComplete) return "stopped";
    now.open.shift();
    if (isWon && !now.keys[phrase]) return now.open.length === 0 ? "all won" : "won";
    now.open.push(phrase);
    if (isWon) {
      now.keys[phrase] = false;
      return "less help";
    }
    const helped = ++now.helped[phrase];
    now.keys[phrase] = helped >= this.keysAfter;
    now.offer = helped >= OFFER_AFTER && (helped - OFFER_AFTER) % OFFER_AGAIN === 0;
    return now.offer ? "offer" : "helped";
  }

  private makeRound(): Round {
    const { open, helped, keys, offer } = this.now;
    const [phrase] = open;
    if (phrase === undefined) return { do: "done" };
    if (offer) return { do: "offer", phrase };
    return { do: "ask", phrase, passage: this.passages[phrase], showKeys: keys[phrase] || this.wrong >= STUCK, again: helped[phrase] > 0, trouble: this.trouble };
  }
}

/** Whatever is damaged begins anew, and no phrase gets lost: one which is not known to be won is open. */
function restored(state: unknown, count: number): RoundsState {
  const all = Array.from({ length: count }, (_, i) => i);
  const kept = (typeof state === "object" && state !== null ? state : {}) as Partial<Record<keyof RoundsState, unknown>>;
  const { open, helped, keys } = kept;
  const isUsable =
    Array.isArray(open) && new Set(open).size === open.length && open.every((one) => all.includes(one)) &&
    Array.isArray(helped) && helped.length === count && helped.every((one) => Number.isInteger(one) && one >= 0) &&
    Array.isArray(keys) && keys.length === count && keys.every((one) => typeof one === "boolean");
  if (!isUsable) return { open: all, helped: all.map(() => 0), keys: all.map(() => false), offer: false };
  return { open: [...open], helped: [...helped], keys: [...keys], offer: kept.offer === true };
}
