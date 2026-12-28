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
import { type Help, keptOf, Ladder, type LadderState, type Part } from "./ladder.ts";
import { type Expected, type Passage, partOf, passageOf } from "./passage.ts";
import type { TimeRule } from "./timing.ts";
import type { Ending, News, NoteVerdict, Try } from "./try.ts";
import { Waiting } from "./waiting.ts";

/** How much help there is. Up with the mistakes, down again with each try without one. */
export const STAGES = ["as written", "slower", "slowest", "halves", "keys shown", "fox first"] as const;
export type Stage = (typeof STAGES)[number];

const HELP: Help<Stage> = {
  stages: STAGES,
  // The table of the design.
  afterMistakes: ["as written", "as written", "slower", "slowest", "halves", "fox first"],
  // "Keys shown" is only on this way.
  less: {
    "fox first": "keys shown",
    "keys shown": "slowest",
    halves: "slowest",
    slowest: "slower",
    slower: "as written",
    "as written": undefined,
  },
  halved: ["halves", "fox first"],
  unhalved: "fox first",
};
const TEMPO: Readonly<Record<Stage, number>> = { "as written": 1, slower: 0.8, slowest: 0.65, halves: 0.65, "keys shown": 0.65, "fox first": 0.65 };

/** So many wrong tones at one note without the beat, and the keys are shown. */
export const STUCK = 3;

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
      part: Part;
      stage: Stage;
      showKeys: boolean;
      /** The fox plays it first: `newTry` gives an `Echo`. */
      foxFirst: boolean;
      /** Without a mistake, the phrase is won: no help is left. */
      wins: boolean;
      /** The beat waits for a late tone: on the first tries. */
      waits: boolean;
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
 * - "hesitated": all was right, but the beat had to wait: no mistake, and the phrase comes again, the
 *   second time slower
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
  | "hesitated"
  | "to the phrase"
  | "show keys"
  | "getting to know"
  | "not sure"
  | "stopped";

/** Plain data, to be kept with the session of the child. After reading it, the child goes on at the same place. */
export interface RepetitionState extends LadderState<Stage> {
  at: "play" | "notes" | "offer" | "game";
  /** The number of the note in its phrase. */
  missed?: number;
}

export interface RepetitionOptions {
  /** `false`: phrase by phrase, at the slow tempo. `true`: one after the other, at that of the song. */
  concert?: boolean;
  /** From an earlier `state`. What does not fit to the song is left out. */
  state?: unknown;
}

export class Repetition {
  private readonly song: Song;
  private readonly isConcert: boolean;
  private readonly ladder: Ladder<Stage>;
  private at: RepetitionState["at"] = "play";
  private missed: number | undefined;
  private current: Step;
  /** Wrong tones in a row at one note. Not kept: it is soon seen again. */
  private wrong = 0;
  /** Of the try which runs. */
  private time: TimeRule | undefined;
  private isClean = true;

  constructor(song: Song, { concert = false, state }: RepetitionOptions = {}) {
    this.song = song;
    this.isConcert = concert;
    const kept = keptOf(state);
    this.ladder = new Ladder(HELP, song.phrases.map((phrase) => passageOf(song, [phrase])), kept);
    const { passage } = this.ladder;
    // Without a mistake, nothing was missed.
    if (passage !== undefined && this.ladder.state.mistakes + this.ladder.state.hesitated > 0) {
      this.missed = typeof kept.missed === "number" && passage.notes[kept.missed] !== undefined ? kept.missed : undefined;
      const at = (["notes", "offer", "game"] as const).find((one) => one === kept.at) ?? "play";
      this.at = at === "notes" && this.missed === undefined ? "play" : at;
    }
    this.current = this.makeStep();
  }

  /** What to do now. During a try it stays the same, but for "show keys". */
  get step(): Step {
    return this.current;
  }

  /** To be kept after each `Change`; in the concert, also during a try. */
  get state(): RepetitionState {
    const { ladder, at, missed } = this;
    return structuredClone({ ...ladder.state, at, missed });
  }

  /** The try for this step, for `Judge.begin`; `undefined` if there is nothing to play. `time` is from `Timekeeper.rule()`. */
  newTry(time: TimeRule): Try | undefined {
    const { current: step } = this;
    if (step.do === "offer" || step.do === "done") return undefined;
    this.time = time;
    this.isClean = true;
    if (step.do !== "play") return new Waiting(step.passage);
    const { passage, tempo, waits } = step;
    const stopsAt = (verdict: NoteVerdict) => verdict.result !== "right" && !this.isExcused(verdict);
    if (step.foxFirst) return new Echo({ sounds: passage, answer: passage, tempo, answered: "in time", time, stopsAt });
    return new InTime(passage, { tempo, time, stopsAt, waits });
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
  isExcused(verdict: NoteVerdict): boolean {
    return this.ladder.isExcused(verdict, this.time);
  }

  /**
   * The answer to the offer. All of them lead back to the same phrase, with the same help; after
   * "break", whenever the child comes back.
   */
  choose(choice: "game" | "break" | "again"): void {
    if (this.at !== "offer") return;
    this.go(choice === "game" ? "game" : "notes");
  }

  /** Only for an adult, on the page for the parents: the only way past a phrase which was not won. */
  skip(): void {
    if (this.current.do === "done") return;
    this.ladder.finish(true);
    this.missed = undefined;
    this.go("play");
  }

  private go(at: RepetitionState["at"]): void {
    this.at = at;
    this.time = undefined;
    this.wrong = 0;
    this.current = this.makeStep();
  }

  private finishUntil(phrase: number): void {
    if (phrase <= this.ladder.phrase) return;
    this.ladder.finishUntil(phrase);
    this.at = "play";
    this.missed = undefined;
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
    this.at = this.at === "game" ? "notes" : "play";
    return "to the phrase";
  }

  private onPlayed({ won, open, mistakes, verdicts }: Ending): Change {
    if (won) return this.onWon();
    const [first] = open;
    this.finishUntil(this.current.phrase + (first?.phrase ?? 0));
    // While excused, the try goes on, so what counts may come after the note where the child has to go on.
    const counted = mistakes.find((verdict) => verdict.note?.phrase === first?.phrase && !this.isExcused(verdict));
    if (counted?.note !== undefined) return this.onMistake(counted.note);
    const isUnsure = verdicts.some(({ result }) => result === "not sure");
    const hesitated = verdicts.find(({ result }) => result === "hesitated");
    const { current: step } = this;
    // Only if it went on to the end: a pause counts nothing.
    if (hesitated?.note !== undefined && !isUnsure && step.do === "play" && verdicts.length === step.passage.notes.length) {
      // There it glows.
      this.missed = hesitated.note.index;
      this.ladder.hesitate();
      return "hesitated";
    }
    if (mistakes.length > 0) {
      this.ladder.excuse();
      return "getting to know";
    }
    // NOTE: "Not sure" ends the try, and the same one comes again. What else to do belongs here.
    return isUnsure ? "not sure" : "stopped";
  }

  private onWon(): Change {
    const { current: step } = this;
    this.missed = undefined;
    const last = step.do === "play" ? step.passage.notes.at(-1) : undefined;
    return this.ladder.won(step.phrase + (last?.phrase ?? 0) + 1);
  }

  private onMistake(note: Expected): Change {
    // A half has other numbers, but the notes of the song are the same.
    this.missed = this.ladder.passage?.notes.findIndex(({ notes }) => notes[0] === note.notes[0]) ?? 0;
    const change = this.ladder.failed(this.missed);
    this.at = change === "offer" ? "offer" : "notes";
    return change;
  }

  private makeStep(): Step {
    const { ladder, at, missed, song, isConcert } = this;
    const { phrase, passage, part } = ladder;
    if (passage === undefined || part === undefined) return { do: "done", phrase };
    const showKeys = this.wrong >= STUCK;
    if (at === "offer") return { do: "offer", phrase, passage };
    if (at === "game") return { do: "game", phrase, passage, showKeys };
    const missedNote = missed === undefined ? undefined : passage.notes[missed];
    if (at === "notes" && missedNote !== undefined) {
      // NOTE: If the first note was missed, there is none before it, and it is asked for alone.
      const from = passage.notes[Math.max(0, missedNote.index - 1)].start;
      const two = partOf(passage, from, passage.notes.at(missedNote.index + 1)?.start ?? passage.length);
      return { do: "notes", phrase, passage: two, missed: two.notes[two.notes.length - 1], showKeys };
    }

    const { stage } = ladder.state;
    const { tempo } = song.phrases[phrase];
    const wins = stage === "as written";
    let played = part.passage;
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
      part: part.part,
      stage,
      showKeys: stage === "keys shown" || stage === "fox first",
      foxFirst: stage === "fox first",
      wins,
      // In the concert, all phrases were played before, and it has to go through.
      waits: wins && !isConcert && ladder.isFirstTry,
      missed: missedNote && played.notes.find(({ notes }) => notes[0] === missedNote.notes[0]),
    };
  }
}
