// The rules of a case of "Fox detective" which is answered by clapping (DESIGN.md, section 3): the witness plays some bars with one tone at a false
// moment, and the child claps them as they are written. The thief sits at that tone, so it is caught when just this clap is right; of the others, a
// few may fail. Why so, and all numbers: docs/GAMES.md, "The false rhythm". Knows no browser.

import type { Clues } from "./cases.ts";
import type { Beat } from "./beat.ts";
import { MOST_UNSURE, type Trouble, TROUBLES } from "./doubt.ts";
import { Echo } from "./echo.ts";
import { countOf, keptOf } from "./ladder.ts";
import type { Passage } from "./passage.ts";
import { ONE_CLAP, type RhythmChange } from "./rhythm.ts";
import type { TimeRule } from "./timing.ts";
import type { Ending, News, NoteVerdict, Try } from "./try.ts";
import { Waiting } from "./waiting.ts";
import { LEAST_COUNT_IN } from "./whichone.ts";

export interface ClappedRiddle {
  /** As an index of `song.phrases`. */
  phrase: number;
  /** What is written, and to be clapped. */
  passage: Passage;
  /** What the witness plays: the same notes, but one at another moment. */
  sounds: Passage;
  /** Which one that is, as an index of the notes. */
  moved: number;
}

export interface ClappedCasesOptions {
  /** So many are to be solved. */
  count: number;
  /** A riddle for the place `number`, from 0 on; `last`: the one before. Its name is plain text, to be kept. */
  draw(place: { number: number; last?: string }, random: () => number): string;
  /** `undefined`: there is none of this name, e.g., as the song has changed. */
  riddleOf(name: string): ClappedRiddle | undefined;
  /** From 0 to 1, as `Math.random`. */
  random?: () => number;
}

/** Plain data, to be kept with the session of the child. */
export interface ClappedCasesState {
  won: number;
  /** The present riddle. */
  riddle: string;
  /** Tries at it which went wrong. */
  misses: number;
  at: "play" | "ready" | "offer";
  /** So many tries in a row counted nothing, and why the last one did not. */
  unsure: number;
  trouble?: Trouble;
  /** In the last try, one clap was forgiven, as the microphone may have missed it. */
  forgiven: boolean;
  /** So many tries were off the beat while the delay was still learned. */
  excused: number;
}

/** Of so many claps, one may fail besides that of the thief, but at least one in all: the microphone errs in about one phrase of five. */
const ONE_FAILS_OF = 4;
/** The next clue comes after so many tries which went wrong; from the first clue on, it is slower, as in `rhythm.ts`. */
const CLUE_AFTER = 2;
const SLOWER = 0.8;
/** As in `ladder.ts`. */
const OFFER_AFTER = 6;
const OFFER_AGAIN = 3;
const MOST_EXCUSED = 3;
/** In beats: a rhythm is over so long before the end of its last bar, see `InTime`. */
const OVER = 0.5;

export class ClappedCases {
  private readonly options: ClappedCasesOptions;
  private readonly random: () => number;
  private now: ClappedCasesState;
  private current: Echo | Waiting | undefined;
  /** Of the try which runs. */
  private time: TimeRule | undefined;
  private beat: Beat | undefined;
  private told: NoteVerdict[] = [];
  private isTooSoft = false;
  private known: { name: string; riddle: ClappedRiddle | undefined } | undefined;

  constructor(options: ClappedCasesOptions, state?: unknown) {
    this.options = options;
    this.random = options.random ?? Math.random;
    this.now = restored(state, options) ?? { won: 0, riddle: options.draw({ number: 0 }, this.random), misses: 0, at: "play", unsure: 0, forgiven: false, excused: 0 };
  }

  /** `undefined`: all are solved. NOTE: Who draws tells the notes apart by the objects, so they stay the same as long as it is this riddle. */
  get riddle(): ClappedRiddle | undefined {
    const { won, riddle: name } = this.now;
    if (won >= this.options.count) return undefined;
    if (this.known?.name !== name) this.known = { name, riddle: this.options.riddleOf(name) };
    return this.known.riddle;
  }

  get at(): ClappedCasesState["at"] {
    return this.now.at;
  }

  /** Why a break is offered. */
  get why(): "mistakes" | "not sure" {
    return this.now.unsure >= MOST_UNSURE ? "not sure" : "mistakes";
  }

  get trouble(): Trouble | undefined {
    return this.now.trouble;
  }

  get progress(): { won: number; of: number } {
    return { won: this.now.won, of: this.options.count };
  }

  get clues(): Clues {
    return Math.min(2, Math.floor(this.now.misses / CLUE_AFTER)) as Clues;
  }

  get state(): ClappedCasesState {
    return structuredClone(this.now);
  }

  tempoFor(usual: number): number {
    return usual * (this.clues > 0 ? SLOWER : 1);
  }

  /** `usual`: beats a minute. */
  newTry(time: TimeRule, usual: number): Try | undefined {
    const { riddle } = this;
    this.time = time;
    this.beat = undefined;
    this.told = [];
    this.isTooSoft = false;
    this.current = undefined;
    if (riddle === undefined || this.now.at === "offer") return undefined;
    if (this.now.at === "ready") return (this.current = new Waiting(ONE_CLAP));
    return (this.current = new Echo({ sounds: riddle.sounds, answer: riddle.passage, tempo: this.tempoFor(usual), answered: "in time", time, leastCountIn: LEAST_COUNT_IN }));
  }

  /** As in `RhythmRepetition`. */
  setTooSoft(): void {
    this.isTooSoft = true;
  }

  /** The changes are those of a rhythm. */
  hear(news: News): RhythmChange | undefined {
    const { current, now } = this;
    if (current === undefined) return undefined;
    if (news.what === "beat") this.beat = news.beat;
    if (news.what === "verdict") this.told.push(news.verdict);
    if (news.what !== "end") return undefined;
    this.current = undefined;
    if (current instanceof Echo) return this.onClapped(news.ending);
    if (news.ending.open.length > 0) return "stopped";
    now.at = "play";
    return "ready";
  }

  /** Whether nothing must look like a mistake at this verdict, although it is not right. */
  isExcused(verdict: NoteVerdict): boolean {
    if (verdict.result === "right") return false;
    if (verdict.result === "not sure" || this.isLearning(verdict)) return true;
    const first = this.told.find(({ result }) => result !== "right" && result !== "not sure");
    return this.mayBeMisheard(verdict) && (first === undefined || first === verdict);
  }

  /** After the offer. */
  goOn(): void {
    if (this.now.at !== "offer") return;
    Object.assign(this.now, { at: "play", unsure: 0, trouble: undefined });
  }

  /** Only for an adult. */
  skip(): void {
    this.current = undefined;
    if (this.riddle !== undefined) this.onCaught();
  }

  private onClapped({ verdicts, until }: Ending): RhythmChange {
    const { now, riddle, beat } = this;
    if (riddle === undefined || beat === undefined || until < beat.secondsAt(riddle.passage.length - OVER) - 1e-6) return "stopped";
    const { passage: { notes }, moved } = riddle;
    const flawed = verdicts.filter(({ result }) => result !== "right");
    const isAtThief = ({ result, note }: NoteVerdict) => {
      const index = note?.index ?? notes.length;
      // A clap too many is told with the note after it. Around the thief, it is the false rhythm, or somebody who claps on and on.
      return index === moved || (result === "too many" && index === moved + 1);
    };
    const others = flawed.filter((verdict) => !isAtThief(verdict)).length;
    const isRight = verdicts.some(({ result, note }) => result === "right" && note?.index === moved);
    if (isRight && !flawed.some(isAtThief) && others <= Math.max(1, Math.floor(notes.length / ONE_FAILS_OF))) return this.onCaught();
    if (this.isTooSoft) return this.askAgain("too soft", "not heard");
    if (verdicts.every(({ result }) => result === "missing")) {
      now.at = "ready";
      return "not heard";
    }
    // By now, one sees all, and it is slow. Whoever claps about as often has done its best, so there is always a way on.
    const claps = verdicts.reduce((sum, { played }) => sum + played.length, 0);
    if (this.clues === 2 && Math.abs(claps - notes.length) <= 1) return this.onCaught();
    const counted = flawed.filter((verdict) => verdict.result !== "not sure" && !this.isLearning(verdict));
    if (counted.length === 0 || (counted.length === 1 && this.mayBeMisheard(counted[0]))) {
      const learnt = counted.length === 0 && flawed.every((verdict) => this.isLearning(verdict));
      now.forgiven = counted.length > 0;
      if (!learnt) return this.askAgain(counted.length === 0 ? "not sure" : "forgiven", flawed.find(({ doubt }) => doubt !== undefined)?.doubt?.why ?? "unclear");
      now.excused++;
      return "getting to know";
    }
    Object.assign(now, { unsure: 0, trouble: undefined, forgiven: false });
    now.misses++;
    if (now.misses >= OFFER_AFTER && (now.misses - OFFER_AFTER) % OFFER_AGAIN === 0) {
      now.at = "offer";
      return "offer";
    }
    return now.misses % CLUE_AFTER === 0 && now.misses <= 2 * CLUE_AFTER ? "more help" : "same again";
  }

  /** It costs nothing. */
  private askAgain(why: "too soft" | "not sure" | "forgiven", trouble: Trouble): RhythmChange {
    const { now } = this;
    now.unsure++;
    now.trouble = trouble;
    if (now.unsure >= MOST_UNSURE) now.at = "offer";
    return why;
  }

  private onCaught(): "phrase won" | "all won" {
    const { won, riddle: last, excused } = this.now;
    const { count, draw } = this.options;
    const number = won + 1;
    this.now = { won: number, riddle: number < count ? draw({ number, last }, this.random) : last, misses: 0, at: "play", unsure: 0, forgiven: false, excused };
    return number < count ? "phrase won" : "all won";
  }

  /** Off the beat, but perhaps only since we do not know the delay yet. Then most claps are off, and not only that of the thief. */
  private isLearning({ result, strike }: NoteVerdict): boolean {
    if (!isOff(result) || strike === undefined) return false;
    const isMostlyOff = this.told.filter(({ result }) => isOff(result)).length >= this.told.filter(({ result }) => result === "right").length;
    return isMostlyOff && this.now.excused < MOST_EXCUSED && (this.time?.learning?.includes(strike.way) ?? false);
  }

  /** The microphone misses a clap now and then, or hears one too many; but hardly twice in a row, so then it was the child. Keys and the screen are never misheard. */
  private mayBeMisheard({ result, played }: NoteVerdict): boolean {
    if (this.now.forgiven || (result !== "missing" && result !== "too many")) return false;
    return ![...played, ...this.told.flatMap((one) => one.played)].some(({ source }) => source !== "microphone");
  }
}

const isOff = (result: NoteVerdict["result"]) => result === "too early" || result === "too late";

/** Whatever is damaged begins anew. */
function restored(state: unknown, { count, riddleOf }: ClappedCasesOptions): ClappedCasesState | undefined {
  const kept = keptOf(state);
  const won = countOf(kept.won);
  const { riddle } = kept;
  if (typeof riddle !== "string" || won > count || (won < count && riddleOf(riddle) === undefined)) return undefined;
  return {
    won, riddle,
    misses: countOf(kept.misses),
    at: (["ready", "offer"] as const).find((one) => one === kept.at) ?? "play",
    unsure: Math.min(MOST_UNSURE, countOf(kept.unsure)),
    trouble: TROUBLES.find((one) => one === kept.trouble),
    forgiven: kept.forgiven === true,
    excused: countOf(kept.excused),
  };
}
