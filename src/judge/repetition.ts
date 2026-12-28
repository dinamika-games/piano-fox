// What happens after a mistake in a song (DESIGN.md, section 4), the heart of the game: stop,
// find the exact place, slow down, and repeat until the mistake is gone, as the best pianists did
// in Duke, Simmons and Cash (2009). The numbers and the order of the help are ours.
//
// This stands above the single tries. It tells what to do now (`step`), makes the try for it, and
// learns from the news of that try what is next. It draws and plays nothing, and knows no clock.
// All choices which the design leaves open are explained in docs/REPETITION.md.

import type { Song } from "../music/song.ts";
import { Echo } from "./echo.ts";
import { InTime } from "./intime.ts";
import { type Expected, halvesOf, type Passage, partOf, passageOf } from "./passage.ts";
import type { TimeRule } from "./timing.ts";
import type { Ending, News, NoteVerdict, Try } from "./try.ts";
import { Waiting } from "./waiting.ts";

/** How much help there is. Up with the mistakes, down again with each try without one. */
export const STAGES = ["as written", "slower", "slowest", "halves", "keys shown", "fox first"] as const;
export type Stage = (typeof STAGES)[number];

/**
 * After so many mistakes in the phrase: the table of the design. It never gives less than
 * before, also if the phrase went well in between, so nobody goes to and fro for ever.
 */
const AFTER_MISTAKES: readonly Stage[] = ["as written", "as written", "slower", "slowest", "halves", "fox first"];
/** What follows a try without a mistake: one help less. "Keys shown" is only on this way. */
const LESS: Readonly<Record<Stage, Stage | undefined>> = {
  "fox first": "keys shown",
  "keys shown": "slowest",
  halves: "slowest",
  slowest: "slower",
  slower: "as written",
  "as written": undefined,
};
const TEMPO: Readonly<Record<Stage, number>> = { "as written": 1, slower: 0.8, slowest: 0.65, halves: 0.65, "keys shown": 0.65, "fox first": 0.65 };

/** After so many mistakes, the fox suggests a game or a break, and then again after so many more. */
const OFFER_AFTER = 6;
const OFFER_AGAIN = 3;
/** So many wrong tones at one note without the beat, and the keys are shown. */
export const STUCK = 3;
/** So many tries may be off the beat while the delay is still learned. After that, it is the child. */
const MOST_EXCUSED = 3;

export type Step = { phrase: number } & (
  | {
      /** The missed note and the one before it, without the beat. `missed` glows. */
      do: "notes";
      passage: Passage;
      missed: Expected;
      showKeys: boolean;
    }
  | {
      /** Count in and play. In the concert, the passage may go on over the next phrases. */
      do: "play";
      passage: Passage;
      /** Beats per minute. */
      tempo: number;
      part: "whole" | "first half" | "second half";
      stage: Stage;
      showKeys: boolean;
      /** The fox plays it first: `newTry` gives an `Echo`. */
      foxFirst: boolean;
      /** Without a mistake, the phrase is won: no help is left. */
      wins: boolean;
      /** The note missed last, if it is in this passage: it still glows. */
      missed?: Expected;
    }
  /** Ask, and answer with `choose`. The passage has the notes for the short game. */
  | { do: "offer"; passage: Passage }
  /** Stepping stones with the notes of this phrase, without the beat. */
  | { do: "game"; passage: Passage; showKeys: boolean }
  /** All phrases are finished; `phrase` is their number. */
  | { do: "done" }
);

/**
 * - "same again": a mistake, but the first one changes nothing
 * - "more help", "offer": a mistake
 * - "other half", "less help", "phrase won", "all won": it went well
 * - "to the phrase": the notes were found, or the short game is over
 * - "show keys": the child looks for this note in vain; the try goes on, the step has changed
 * - "getting to know", "not sure", "stopped": no mistake was counted, and the same step comes again
 */
export type Change =
  | "same again"
  | "more help"
  | "offer"
  | "other half"
  | "less help"
  | "phrase won"
  | "all won"
  | "to the phrase"
  | "show keys"
  | "getting to know"
  | "not sure"
  | "stopped";

export interface FinishedPhrase {
  /** So many mistakes on the way. */
  mistakes: number;
  /** An adult went on without it. */
  skipped?: true;
}

/** Plain data, to be kept with the session of the child. After reading it, the child goes on at the same place. */
export interface RepetitionState {
  /** By their order. The next one is the current one. */
  finished: FinishedPhrase[];
  at: "play" | "notes" | "offer" | "game";
  /** All in the current phrase. */
  mistakes: number;
  stage: Stage;
  /** For the stages with halves: which one now, and whether the other one still comes. */
  half: 0 | 1;
  otherHalf: boolean;
  /** The number of the note in its phrase. */
  missed?: number;
  /** So many tries did not count, as the delay was not known yet. */
  excused: number;
}

export interface RepetitionOptions {
  /** `false`: phrase by phrase, at the slow tempo. `true`: one after the other, at that of the song. */
  concert?: boolean;
  /** From an earlier `state`. What does not fit to the song is left out. */
  state?: unknown;
}

const NEW_PHRASE = { at: "play", mistakes: 0, stage: "as written", half: 0, otherHalf: false, missed: undefined } as const;

export class Repetition {
  private readonly song: Song;
  private readonly isConcert: boolean;
  /** Each phrase alone. */
  private readonly phrases: readonly Passage[];
  private now: RepetitionState;
  private current: Step;
  /** Wrong tones in a row at one note. Not kept: it is soon seen again. */
  private wrong = 0;
  /** Of the try which runs. */
  private time: TimeRule | undefined;
  private isClean = true;

  constructor(song: Song, { concert = false, state }: RepetitionOptions = {}) {
    this.song = song;
    this.isConcert = concert;
    this.phrases = song.phrases.map((phrase) => passageOf(song, [phrase]));
    this.now = restored(state, this.phrases);
    this.current = this.makeStep();
  }

  /** What to do now. During a try it stays the same, but for "show keys". */
  get step(): Step {
    return this.current;
  }

  /** To be kept after each `Change`; in the concert, also during a try. */
  get state(): RepetitionState {
    return structuredClone(this.now);
  }

  /** The try for this step, for `Judge.begin`; `undefined` if there is nothing to play. `time` is from `Timekeeper.rule()`. */
  newTry(time: TimeRule): Try | undefined {
    const { current: step } = this;
    if (step.do === "offer" || step.do === "done") return undefined;
    this.time = time;
    this.isClean = true;
    if (step.do !== "play") return new Waiting(step.passage);
    const { passage, tempo } = step;
    // NOTE: Hesitating on the first tries belongs here, too: it decides after what the music stops.
    const stopsAt = (verdict: NoteVerdict) => verdict.result !== "right" && !this.isExcused(verdict);
    if (step.foxFirst) return new Echo({ sounds: passage, answer: passage, tempo, answered: "in time", time, stopsAt });
    return new InTime(passage, { tempo, time, stopsAt });
  }

  /** All news of the try from `newTry`. After its end, `step` is what comes next. */
  hear(news: News): Change | undefined {
    if (this.time === undefined) return undefined;
    let change: Change | undefined;
    if (news.what === "verdict") change = this.onVerdict(news.verdict);
    if (news.what === "end") {
      change = this.current.do === "play" ? this.onPlayed(news.ending) : this.onFound(news.ending);
      this.time = undefined;
      this.wrong = 0;
      this.current = this.makeStep();
    }
    return change;
  }

  /**
   * Whether the child is off the beat, but perhaps only because we do not know the delay yet. Then
   * the music goes on, nothing counts, and the fox should not stumble.
   */
  isExcused({ result, strike }: NoteVerdict): boolean {
    if (result !== "too early" && result !== "too late") return false;
    return strike !== undefined && this.now.excused < MOST_EXCUSED && (this.time?.learning?.includes(strike.way) ?? false);
  }

  /**
   * The answer to the offer. All of them lead back to the same phrase, with the same help; after
   * "break", whenever the child comes back.
   */
  choose(choice: "game" | "break" | "again"): void {
    if (this.now.at !== "offer") return;
    this.go(choice === "game" ? "game" : "notes");
  }

  /** Only for an adult, on the page for the parents: the only way past a phrase which was not won. */
  skip(): void {
    if (this.current.do === "done") return;
    this.finish({ mistakes: this.now.mistakes, skipped: true });
    this.time = undefined;
    this.current = this.makeStep();
  }

  private get phrase(): number {
    return this.now.finished.length;
  }

  private go(at: RepetitionState["at"]): void {
    this.now.at = at;
    this.time = undefined;
    this.wrong = 0;
    this.current = this.makeStep();
  }

  private finish(result: FinishedPhrase): void {
    const { finished, excused } = this.now;
    this.now = { ...NEW_PHRASE, finished: [...finished, result], excused };
  }

  private finishUntil(phrase: number): void {
    while (this.phrase < phrase) this.finish({ mistakes: this.now.mistakes });
  }

  private onVerdict(verdict: NoteVerdict): Change | undefined {
    const { result, note } = verdict;
    const { current: step } = this;
    if (step.do === "play") {
      if (result !== "right") this.isClean = false;
      // In the concert, each finished phrase is a checkpoint at once.
      const next = note && step.passage.notes.at(note.index + 1);
      if (this.isClean && note !== undefined && next !== undefined && next.phrase > note.phrase) {
        this.finishUntil(step.phrase + next.phrase);
        return "phrase won";
      }
      return undefined;
    }
    if (result === "right") this.wrong = 0;
    if (result === "wrong") this.wrong++;
    if (this.wrong !== STUCK) return undefined;
    this.current = this.makeStep();
    return "show keys";
  }

  /** The end of a try without a beat, in which each note was asked for until it was right. */
  private onFound({ open }: Ending): Change {
    if (open.length > 0) return "stopped";
    this.now.at = this.now.at === "game" ? "notes" : "play";
    return "to the phrase";
  }

  private onPlayed({ won, open, mistakes }: Ending): Change {
    if (won) return this.onWon();
    const [first] = open;
    this.finishUntil(this.current.phrase + (first?.phrase ?? 0));
    // While excused, the try goes on, so what counts may come after the note where the child has to go on.
    const counted = mistakes.find((verdict) => verdict.note?.phrase === first?.phrase && !this.isExcused(verdict));
    if (counted?.note !== undefined) return this.onMistake(counted.note);
    if (mistakes.length > 0) {
      this.now.excused++;
      return "getting to know";
    }
    // NOTE: "Not sure" ends the try, and the same one comes again. What else to do belongs here.
    return this.isClean ? "stopped" : "not sure";
  }

  private onWon(): Change {
    const { now } = this;
    now.missed = undefined;
    if (now.otherHalf) {
      now.half = now.half === 0 ? 1 : 0;
      now.otherHalf = false;
      return "other half";
    }
    const less = LESS[now.stage];
    if (less !== undefined) {
      now.stage = less;
      return "less help";
    }
    const { current: step } = this;
    const last = step.do === "play" ? step.passage.notes.at(-1) : undefined;
    this.finishUntil(step.phrase + (last?.phrase ?? 0) + 1);
    return this.phrase === this.phrases.length ? "all won" : "phrase won";
  }

  private onMistake(note: Expected): Change {
    const { now } = this;
    const passage = this.phrases[this.phrase];
    const halves = halvesOf(passage);
    // A half has other numbers, but the notes of the song are the same.
    const missed = passage.notes.findIndex(({ notes }) => notes[0] === note.notes[0]);
    const before = now.stage;
    now.missed = missed;
    now.mistakes++;
    now.stage = AFTER_MISTAKES[Math.min(now.mistakes, AFTER_MISTAKES.length - 1)];
    if (now.stage === "halves" && halves === undefined) now.stage = "fox first";
    const wasHalf = halves !== undefined && isHalved(before);
    if (!isHalved(now.stage) || halves === undefined) now.otherHalf = false;
    else if (!wasHalf) {
      // First the half with the missed note, then the other one.
      now.half = missed < halves[0].notes.length ? 0 : 1;
      now.otherHalf = true;
    }
    const isOffer = now.mistakes >= OFFER_AFTER && (now.mistakes - OFFER_AFTER) % OFFER_AGAIN === 0;
    now.at = isOffer ? "offer" : "notes";
    if (isOffer) return "offer";
    return now.stage === before ? "same again" : "more help";
  }

  private makeStep(): Step {
    const { phrase, now, phrases, song, isConcert } = this;
    const passage = phrases.at(phrase);
    if (passage === undefined) return { do: "done", phrase };
    const showKeys = this.wrong >= STUCK;
    if (now.at === "offer") return { do: "offer", phrase, passage };
    if (now.at === "game") return { do: "game", phrase, passage, showKeys };
    const missedNote = now.missed === undefined ? undefined : passage.notes[now.missed];
    if (now.at === "notes" && missedNote !== undefined) {
      // NOTE: If the first note was missed, there is none before it, and it is asked for alone.
      const from = passage.notes[Math.max(0, missedNote.index - 1)].start;
      const two = partOf(passage, from, passage.notes.at(missedNote.index + 1)?.start ?? passage.length);
      return { do: "notes", phrase, passage: two, missed: two.notes[two.notes.length - 1], showKeys };
    }

    const { stage } = now;
    const { tempo } = song.phrases[phrase];
    const halves = isHalved(stage) ? halvesOf(passage) : undefined;
    const wins = stage === "as written";
    let played = halves?.[now.half] ?? passage;
    if (wins && isConcert) {
      // One beat has one tempo. Where the song changes it, we count in again.
      const following = song.phrases.slice(phrase);
      const other = following.findIndex((one) => one.tempo.song !== tempo.song);
      played = passageOf(song, other < 0 ? following : following.slice(0, other));
    }
    return {
      do: "play",
      phrase,
      passage: played,
      tempo: (isConcert ? tempo.song : tempo.slow) * TEMPO[stage],
      part: halves === undefined ? "whole" : now.half === 0 ? "first half" : "second half",
      stage,
      showKeys: stage === "keys shown" || stage === "fox first",
      foxFirst: stage === "fox first",
      wins,
      missed: missedNote && played.notes.find(({ notes }) => notes[0] === missedNote.notes[0]),
    };
  }
}

const isHalved = (stage: Stage) => stage === "halves" || stage === "fox first";

/** What was kept may be damaged, or of an older version of the song. Then the child goes on as near as possible. */
function restored(state: unknown, phrases: readonly Passage[]): RepetitionState {
  const kept = (typeof state === "object" && state !== null ? state : {}) as Partial<Record<keyof RepetitionState, unknown>>;
  const list: unknown[] = Array.isArray(kept.finished) ? kept.finished : [];
  const finished = list.slice(0, phrases.length).map((one): FinishedPhrase => {
    const { mistakes, skipped } = (one ?? {}) as Partial<Record<keyof FinishedPhrase, unknown>>;
    return { mistakes: countOf(mistakes), ...(skipped === true ? { skipped } : {}) };
  });
  const fresh: RepetitionState = { ...NEW_PHRASE, finished, excused: countOf(kept.excused) };
  const passage = phrases.at(finished.length);
  const mistakes = countOf(kept.mistakes);
  if (passage === undefined || mistakes === 0) return fresh;
  const canHalve = halvesOf(passage) !== undefined;
  const mostHelp = AFTER_MISTAKES[Math.min(mistakes, AFTER_MISTAKES.length - 1)];
  const stage = STAGES.find((one) => one === kept.stage) ?? mostHelp;
  const missed = typeof kept.missed === "number" && passage.notes[kept.missed] !== undefined ? kept.missed : undefined;
  const at = (["notes", "offer", "game"] as const).find((one) => one === kept.at) ?? "play";
  return {
    ...fresh,
    at: at === "notes" && missed === undefined ? "play" : at,
    mistakes,
    stage: stage === "halves" && !canHalve ? "fox first" : stage,
    half: kept.half === 1 ? 1 : 0,
    otherHalf: kept.otherHalf === true && isHalved(stage) && canHalve,
    missed,
  };
}

function countOf(value: unknown): number {
  return typeof value === "number" && Number.isInteger(value) && value > 0 ? value : 0;
}
