// What all repetition with a beat has in common, for songs (`repetition.ts`) and for clapping
// (`rhythm.ts`): which phrases are won, how much help there is, one step more with each mistake and one less with each
// try without one, which half comes next, and when to offer a break. Why: docs/REPETITION.md.

import { halvesOf, type Passage } from "./passage.ts";
import type { TimeRule } from "./timing.ts";
import type { NoteVerdict } from "./try.ts";

/** After so many tries which went wrong, the game offers a break, and then again after so many more. */
const OFFER_AFTER = 6;
const OFFER_AGAIN = 3;
/** So many tries may be off the beat while the delay is still learned. After that, it is the child. */
const MOST_EXCUSED = 3;
/** On so many tries of a phrase the beat waits: those before the first help in the table of the design. */
const FIRST_TRIES = 2;

/** The stages of the help. The first one is without any. */
export interface Help<Stage extends string> {
  stages: readonly Stage[];
  /**
   * After so many tries which went wrong in the phrase, one after the other; the last one stays. Whoever has had less help
   * again since then gets only the next one after its own, and not all which the number of the mistakes would give.
   */
  afterMistakes: readonly Stage[];
  /** What follows a try without a mistake: one help less. `undefined`: the phrase is won. */
  less: Readonly<Record<Stage, Stage | undefined>>;
  /** In these, the phrase comes in halves. */
  halved: readonly Stage[];
  /** Instead of "halves", for a phrase which cannot be halved. */
  unhalved: Stage;
}

export interface FinishedPhrase {
  /** So many mistakes on the way. */
  mistakes: number;
  /** An adult went on without it. */
  skipped?: true;
}

/** Plain data, a part of what is kept with the session of the child. */
export interface LadderState<Stage extends string> {
  /** By their order. The next one is the current one. */
  finished: FinishedPhrase[];
  /** All in the current phrase. */
  mistakes: number;
  /** So many tries of it went on to the end, but the beat had to wait. No mistakes, but they count as tries. */
  hesitated: number;
  stage: Stage;
  /** For the stages with halves: which one now, and whether the other one still comes. */
  half: 0 | 1;
  otherHalf: boolean;
  /** So many tries did not count, as the delay was not known yet. */
  excused: number;
}

export type Part = "whole" | "first half" | "second half";

export class Ladder<Stage extends string> {
  private readonly help: Help<Stage>;
  /** Each phrase alone. */
  private readonly phrases: readonly Passage[];
  private now: LadderState<Stage>;

  /** `kept` is an earlier `state`, perhaps damaged, or of an older version of the song. */
  constructor(help: Help<Stage>, phrases: readonly Passage[], kept: Kept) {
    this.help = help;
    this.phrases = phrases;
    this.now = this.restored(kept);
  }

  get state(): LadderState<Stage> {
    return this.now;
  }

  /** The number of the current phrase. */
  get phrase(): number {
    return this.now.finished.length;
  }

  /** `undefined` if all are finished. */
  get passage(): Passage | undefined {
    return this.phrases.at(this.phrase);
  }

  /** What of the phrase is to be played now, and from which of its beats on. */
  get part(): { passage: Passage; part: Part; from: number } | undefined {
    const { passage, now } = this;
    if (passage === undefined) return undefined;
    const halves = this.isHalved(now.stage) ? halvesOf(passage) : undefined;
    if (halves === undefined) return { passage, part: "whole", from: 0 };
    return now.half === 0 ? { passage: halves[0], part: "first half", from: 0 } : { passage: halves[1], part: "second half", from: halves[0].length };
  }

  /** Whether the child is off the beat, but perhaps only because we do not know the delay yet. */
  isExcused({ result, strike }: NoteVerdict, time: TimeRule | undefined): boolean {
    if (result !== "too early" && result !== "too late") return false;
    return strike !== undefined && this.now.excused < MOST_EXCUSED && (time?.learning?.includes(strike.way) ?? false);
  }

  /** A try in which nothing but such verdicts were wrong. */
  excuse(): void {
    this.now.excused++;
  }

  /** Tries of the phrase with a mistake, or with the beat waiting. */
  private get tries(): number {
    return this.now.mistakes + this.now.hesitated;
  }

  /** Whether this is one of the first tries of the phrase, in which the beat may wait. */
  get isFirstTry(): boolean {
    return this.tries < FIRST_TRIES;
  }

  /**
   * A try without a mistake, but the beat had to wait. The help grows as after a mistake, so nobody
   * can hesitate for ever, but nothing is counted against the child.
   */
  hesitate(): void {
    const { now } = this;
    if (!this.isFirstTry) return;
    now.hesitated++;
    now.stage = this.moreHelp();
  }

  /** The current phrase is over, and the next one begins without help. */
  finish(skipped = false): void {
    const { finished, mistakes, excused } = this.now;
    this.now = { ...this.newPhrase(), finished: [...finished, { mistakes, ...(skipped ? { skipped } : {}) }], excused };
  }

  finishUntil(phrase: number): void {
    while (this.phrase < phrase) this.finish();
  }

  /** A try without a mistake; without help, all phrases before `until` are won. */
  won(until = this.phrase + 1): "other half" | "less help" | "phrase won" | "all won" {
    const { now } = this;
    if (now.otherHalf) {
      now.half = now.half === 0 ? 1 : 0;
      now.otherHalf = false;
      return "other half";
    }
    const less = this.help.less[now.stage];
    if (less !== undefined) {
      now.stage = less;
      return "less help";
    }
    this.finishUntil(until);
    return this.passage === undefined ? "all won" : "phrase won";
  }

  /** A mistake at the note of this number in the phrase. */
  failed(missed: number): "same again" | "more help" | "offer" {
    const { now, passage } = this;
    const halves = passage && halvesOf(passage);
    const before = now.stage;
    now.mistakes++;
    now.stage = this.mended(this.moreHelp(), halves !== undefined);
    const wasHalf = halves !== undefined && this.isHalved(before);
    if (!this.isHalved(now.stage) || halves === undefined) now.otherHalf = false;
    else if (!wasHalf) {
      // First the half with the missed note, then the other one.
      now.half = missed < halves[0].notes.length ? 0 : 1;
      now.otherHalf = true;
    }
    if (this.tries >= OFFER_AFTER && (this.tries - OFFER_AFTER) % OFFER_AGAIN === 0) return "offer";
    return now.stage === before ? "same again" : "more help";
  }

  private isHalved(stage: Stage): boolean {
    return this.help.halved.includes(stage);
  }

  /**
   * After one more try which went wrong: one step from where the child is now, however many mistakes there were before. As long
   * as no try went well, this is the same as `stageAfter`.
   */
  private moreHelp(): Stage {
    if (this.isFirstTry) return this.now.stage;
    const { stages, afterMistakes } = this.help;
    const now = stages.indexOf(this.now.stage);
    return afterMistakes.find((one) => stages.indexOf(one) > now) ?? this.now.stage;
  }

  /** For a state which does not tell the stage. */
  private stageAfter(tries: number): Stage {
    const { afterMistakes } = this.help;
    return afterMistakes[Math.min(tries, afterMistakes.length - 1)];
  }

  private mended(stage: Stage, canHalve: boolean): Stage {
    return stage === "halves" && !canHalve ? this.help.unhalved : stage;
  }

  private newPhrase(): Omit<LadderState<Stage>, "finished" | "excused"> {
    return { mistakes: 0, hesitated: 0, stage: this.help.stages[0], half: 0, otherHalf: false };
  }

  /** The child goes on as near as possible. */
  private restored(kept: Kept): LadderState<Stage> {
    const list: unknown[] = Array.isArray(kept.finished) ? kept.finished : [];
    const finished = list.slice(0, this.phrases.length).map((one): FinishedPhrase => {
      const { mistakes, skipped } = keptOf(one);
      return { mistakes: countOf(mistakes), ...(skipped === true ? { skipped } : {}) };
    });
    const fresh: LadderState<Stage> = { ...this.newPhrase(), finished, excused: countOf(kept.excused) };
    const passage = this.phrases.at(finished.length);
    const mistakes = countOf(kept.mistakes);
    const hesitated = Math.min(countOf(kept.hesitated), FIRST_TRIES);
    if (passage === undefined || mistakes + hesitated === 0) return fresh;
    const canHalve = halvesOf(passage) !== undefined;
    const stage = this.mended(this.help.stages.find((one) => one === kept.stage) ?? this.stageAfter(mistakes + hesitated), canHalve);
    return {
      ...fresh,
      mistakes,
      hesitated,
      stage,
      half: kept.half === 1 ? 1 : 0,
      otherHalf: kept.otherHalf === true && this.isHalved(stage) && canHalve,
    };
  }
}

/** What was read again; it may be damaged. */
export type Kept = Readonly<Record<string, unknown>>;

export function keptOf(value: unknown): Kept {
  return typeof value === "object" && value !== null ? { ...value } : {};
}

export function countOf(value: unknown): number {
  return typeof value === "number" && Number.isInteger(value) && value > 0 ? value : 0;
}
