// What happens after a mistake in a song (DESIGN.md, section 4), the heart of the game: stop,
// find the exact place, slow down, and repeat until the mistake is gone, as the best pianists did
// in Duke, Simmons and Cash (2009). The numbers and the order of the help are ours.
//
// This stands above the single tries. It tells what to do now (`step`), makes the try for it, and
// learns from the news of that try what is next. It draws and plays nothing, and knows no clock.
// All choices which the design leaves open are explained in docs/REPETITION.md.

import type { Note, Song } from "../music/song.ts";
import { MOST_UNSURE, type Trouble, TROUBLES, type Why } from "./doubt.ts";
import { Echo } from "./echo.ts";
import { InTime } from "./intime.ts";
import { countOf, type Help, keptOf, Ladder, type LadderState, type Part } from "./ladder.ts";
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

/**
 * The music goes on over a tone which was not clear for one of these reasons, if something sounded when it was due. It
 * is asked for in the next try. How often this lets a wrong tone go on: docs/REPETITION.md.
 */
const GOES_ON: readonly Why[] = ["unclear", "some keys", "lost sound"];
/**
 * So often in a row, a note at which nothing was heard is not counted as a mistake, each time another one. The last time, the
 * game tells what may help, see `MOST_UNSURE`; only after that, it counts.
 */
const MOST_FORGIVEN = 3;

/** `trouble`: we were not sure, and this may help. Tell it once, or show it until it is gone. */
export type Step = { phrase: number; trouble?: Trouble } & (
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
      /** The notes which we want to hear once more, as they were not clear. This is no mistake, and must not look like one. */
      unclear: readonly Expected[];
    }
  /**
   * Ask, and answer with `choose`. The passage has the notes for the short game. "Not sure": the child did
   * nothing wrong, but we do not hear it well. Tell what may help against the `trouble`, and suggest a break,
   * "Hello, piano!" or the keys of the computer.
   */
  | { do: "offer"; passage: Passage; why: "mistakes" | "not sure" }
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
 * - "hard to hear": we were not sure several times at this note; the try goes on, the step tells what may help
 * - "not sure": no mistake was counted, and the same step comes again, or an offer. What was clear need not be clear again
 * - "not heard": nothing sounded at a note: no mistake the first time, but we ask for it without the beat, or make an offer
 * - "getting to know", "stopped": no mistake was counted, and the same step comes again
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
  | "hard to hear"
  | "getting to know"
  | "not sure"
  | "not heard"
  | "stopped";

/** Plain data, to be kept with the session of the child. After reading it, the child goes on at the same place. */
export interface RepetitionState extends LadderState<Stage> {
  at: "play" | "notes" | "offer" | "game";
  /** The number of the note in its phrase. */
  missed?: number;
  /**
   * The notes of the song, by their number in it, which were clearly right in the last tries of the step. All those
   * tries were without a mistake, and only not clear enough.
   */
  heard: number[];
  /** So many tries in a row counted nothing, as we were not sure. */
  unsure: number;
  trouble?: Trouble;
  /** The note of the song, by its number, at which nothing was heard the last time. */
  silent?: number;
  /** So many tries in a row were not counted, as nothing was heard at a note. */
  forgiven: number;
  /** The keys are shown, as the child has looked for this note in vain. */
  stuck?: true;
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
  /** The number of each note in the song, by its first one. */
  private readonly numbers: ReadonlyMap<Note, number>;
  private at: RepetitionState["at"] = "play";
  private missed: number | undefined;
  private current: Step;
  /** Wrong tones in a row at one note. Only `STUCK` is kept, as it shows the keys. */
  private wrong = 0;
  /** So many times in a row "not sure" at one note without the beat. */
  private doubts = 0;
  private heard = new Set<number>();
  private unsure = 0;
  private trouble: Trouble | undefined;
  private silent: number | undefined;
  private forgiven = 0;
  /** Of the try which runs. */
  private time: TimeRule | undefined;
  private told: NoteVerdict[] = [];

  constructor(song: Song, { concert = false, state }: RepetitionOptions = {}) {
    this.song = song;
    this.isConcert = concert;
    this.numbers = new Map(passageOf(song, song.phrases).notes.map(({ notes: [first], index }) => [first, index]));
    const kept = keptOf(state);
    this.ladder = new Ladder(HELP, song.phrases.map((phrase) => passageOf(song, [phrase])), kept);
    const { passage } = this.ladder;
    if (passage !== undefined) {
      this.missed = typeof kept.missed === "number" && passage.notes[kept.missed] !== undefined ? kept.missed : undefined;
      this.unsure = Math.min(MOST_UNSURE, countOf(kept.unsure));
      this.trouble = TROUBLES.find((one) => one === kept.trouble);
      const known = new Set<unknown>(this.numbers.values());
      this.silent = typeof kept.silent === "number" && known.has(kept.silent) ? kept.silent : undefined;
      this.forgiven = Math.min(MOST_FORGIVEN, countOf(kept.forgiven));
      this.heard = new Set((Array.isArray(kept.heard) ? kept.heard : []).filter((one) => known.has(one) && one >= this.firstOf(this.ladder.phrase)));
      const at = (["notes", "offer", "game"] as const).find((one) => one === kept.at) ?? "play";
      const canOffer = this.unsure >= MOST_UNSURE || this.ladder.state.mistakes + this.ladder.state.hesitated > 0;
      this.at = (at === "notes" && this.missed === undefined) || (at === "offer" && !canOffer) ? "play" : at;
      if (kept.stuck === true && this.isSearch) this.wrong = STUCK;
    }
    this.current = this.makeStep();
  }

  /** What to do now. During a try it stays the same, but for "show keys" and `trouble`. */
  get step(): Step {
    return this.current;
  }

  /** To be kept after each `Change`; in the concert, also during a try. */
  get state(): RepetitionState {
    const { ladder, at, missed, unsure, trouble, silent, forgiven } = this;
    const heard = [...this.heard].sort((a, b) => a - b);
    return structuredClone({ ...ladder.state, at, missed, heard, unsure, trouble, silent, forgiven, ...(this.isSearch && this.wrong >= STUCK ? { stuck: true as const } : {}) });
  }

  /** The child looks for notes, without the beat. */
  private get isSearch(): boolean {
    return this.at === "notes" || this.at === "game";
  }

  /** The try for this step, for `Judge.begin`; `undefined` if there is nothing to play. `time` is from `Timekeeper.rule()`. */
  newTry(time: TimeRule): Try | undefined {
    const { current: step } = this;
    if (step.do === "offer" || step.do === "done") return undefined;
    this.time = time;
    this.told = [];
    if (step.do !== "play") return new Waiting(step.passage);
    const { passage, tempo, waits } = step;
    const stopsAt = (verdict: NoteVerdict) => this.stopsAt(verdict);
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
      // After a pause, the keys are still shown.
      if (change !== "stopped" || this.wrong < STUCK) this.wrong = 0;
      this.doubts = 0;
      this.current = this.makeStep();
    }
    return change;
  }

  /**
   * Whether the fox should not stumble, although this was not right: we are not sure, or heard nothing, or the child is off
   * the beat, but perhaps only because we do not know the delay yet. Nothing counts then.
   */
  isExcused(verdict: NoteVerdict): boolean {
    return verdict.result === "not sure" || this.mayBeTooSoft(verdict) || this.isLateOne(verdict) || this.ladder.isExcused(verdict, this.time);
  }

  /**
   * Nothing was heard at this note. The child may have left it out, or played it too softly for us. If it is the same note
   * again, or one after the other, it counts. Keys and the screen cannot be too soft.
   */
  private mayBeTooSoft({ result, note }: NoteVerdict): boolean {
    if (result !== "missing" || note === undefined || this.forgiven >= MOST_FORGIVEN) return false;
    return this.numberOf(note) !== this.silent && !this.told.some(({ strike }) => strike !== undefined && strike.way !== "piano" && strike.way !== "claps");
  }

  /** Whether the music stops at this verdict. */
  private stopsAt(verdict: NoteVerdict): boolean {
    return verdict.result !== "right" && verdict.result !== "hesitated" && !goesOn(verdict) && !this.ladder.isExcused(verdict, this.time);
  }

  /** The key of the last note, where we were not sure: perhaps something else sounded there, and the child played it only now. */
  private isLateOne({ result, seconds, played }: NoteVerdict): boolean {
    const before = this.told.filter((one) => one.seconds < seconds).at(-1);
    if (result !== "wrong" || before?.result !== "not sure") return false;
    const keys = before.note?.keys ?? [];
    return keys !== "clap" && played.some(({ what }) => what !== "clap" && keys.includes(what));
  }

  /**
   * The answer to the offer. All of them lead back to the same phrase, with the same help; after
   * "break", whenever the child comes back.
   */
  choose(choice: "game" | "break" | "again"): void {
    if (this.at !== "offer") return;
    // Whoever made no mistake needs not look for the notes.
    const isUnsure = this.unsure >= MOST_UNSURE;
    this.unsure = 0;
    this.go(choice === "game" ? "game" : isUnsure || this.missed === undefined ? "play" : "notes");
  }

  /** Only for an adult, on the page for the parents: the only way past a phrase which was not won. */
  skip(): void {
    if (this.current.do === "done") return;
    this.ladder.finish(true);
    this.forget();
    this.go("play");
  }

  private go(at: RepetitionState["at"]): void {
    this.at = at;
    this.time = undefined;
    this.wrong = 0;
    this.doubts = 0;
    this.current = this.makeStep();
  }

  /** All which belongs only to the last step. */
  private forget(): void {
    this.missed = undefined;
    this.heard.clear();
    this.unsure = 0;
    this.trouble = undefined;
    this.silent = undefined;
    this.forgiven = 0;
  }

  private numberOf({ notes: [first] }: Expected): number {
    return this.numbers.get(first) ?? -1;
  }

  /** The number of the first note from this phrase on. */
  private firstOf(phrase: number): number {
    const first = passageOf(this.song, this.song.phrases.slice(phrase)).notes.at(0);
    return first === undefined ? Infinity : this.numberOf(first);
  }

  private finishUntil(phrase: number): void {
    if (phrase <= this.ladder.phrase) return;
    this.ladder.finishUntil(phrase);
    this.at = "play";
    this.missed = undefined;
    this.unsure = 0;
    this.forgiven = 0;
    this.trouble = undefined;
    this.forgetBefore(phrase);
  }

  private forgetBefore(phrase: number): void {
    this.heard = new Set([...this.heard].filter((number) => number >= this.firstOf(phrase)));
  }

  private onVerdict(verdict: NoteVerdict): Change | undefined {
    const { result, note } = verdict;
    const { current: step } = this;
    this.told.push(verdict);
    if (step.do === "play") {
      // In the concert, each finished phrase is a checkpoint at once.
      const next = note && step.passage.notes.at(note.index + 1);
      if (note === undefined || next === undefined || next.phrase === note.phrase) return undefined;
      const heard = this.heardWith(this.told);
      if (!step.passage.notes.slice(0, next.index).every((one) => heard.has(this.numberOf(one)))) return undefined;
      if (step.phrase + next.phrase <= this.ladder.phrase) return undefined;
      this.finishUntil(step.phrase + next.phrase);
      return "phrase won";
    }
    if (result === "wrong") this.wrong++;
    if (result === "not sure") this.doubts++;
    else this.doubts = 0;
    if (result === "right") {
      this.wrong = 0;
      this.trouble = undefined;
    }
    const isStuck = result === "wrong" && this.wrong === STUCK;
    const isHard = result === "not sure" && this.doubts === MOST_UNSURE;
    if (isHard) this.trouble = verdict.doubt?.why ?? "unclear";
    this.current = this.makeStep();
    return isStuck ? "show keys" : isHard ? "hard to hear" : undefined;
  }

  /**
   * The notes which were clearly right, in the last tries and in this one. But from the phrase on in which the music stopped,
   * or something was off the beat, all has to be right anew.
   */
  private heardWith(verdicts: readonly NoteVerdict[]): Set<number> {
    const right = verdicts.flatMap(({ result, note }) => (result === "right" && note !== undefined ? [this.numberOf(note)] : []));
    const other = verdicts.find((verdict) => verdict.result !== "right" && !goesOn(verdict));
    const until = other === undefined ? Infinity : this.firstOf(this.current.phrase + (other.note?.phrase ?? 0));
    return new Set([...this.heard, ...right].filter((number) => number < until));
  }

  /** The end of a try without a beat, in which each note was asked for until it was right. */
  private onFound({ open }: Ending): Change {
    if (open.length > 0) return "stopped";
    this.at = this.at === "game" && this.missed !== undefined ? "notes" : "play";
    return "to the phrase";
  }

  private onPlayed({ mistakes, verdicts }: Ending): Change {
    const { current: step } = this;
    if (step.do !== "play") return "stopped";
    const { notes } = step.passage;
    // Paused: nothing counts, but in the concert the finished phrases do.
    if (verdicts.length < notes.length && !verdicts.some((verdict) => this.stopsAt(verdict))) return "stopped";
    this.heard = this.heardWith(verdicts);
    // NOTE: In the concert, some phrases may have been finished in the midst of the try.
    const open = notes.find((note) => step.phrase + note.phrase >= this.ladder.phrase && !this.heard.has(this.numberOf(note)));
    if (open === undefined) return this.onWon();
    this.finishUntil(step.phrase + open.phrase);
    this.forgetBefore(step.phrase + open.phrase);
    // While excused, the try goes on, so what counts may come after the note where the child has to go on.
    const counted = mistakes.find((verdict) => verdict.note?.phrase === open.phrase && !this.isExcused(verdict));
    if (counted !== undefined) return this.onMistake(counted);
    const hesitated = verdicts.find(({ result }) => result === "hesitated");
    if (hesitated?.note !== undefined && verdicts.length === notes.length) {
      // There it glows.
      this.missed = hesitated.note.index;
      this.ladder.hesitate();
      return "hesitated";
    }
    // In the concert, something before it may not have been clear, and then we go back there.
    const silent = verdicts.find(({ result, note }) => result === "missing" && note?.phrase === open.phrase);
    if (silent?.note !== undefined) return this.onSilence(silent.note);
    const unsure = verdicts.filter(({ result }) => result === "not sure");
    if (unsure.length > 0) return this.onUnsure(unsure);
    this.ladder.excuse();
    return "getting to know";
  }

  /** The try was without a mistake, but not all was clear. */
  private onUnsure(verdicts: readonly NoteVerdict[]): Change {
    // What stopped the music tells most.
    this.askAgain(verdicts.at(-1)?.doubt?.why ?? "unclear", "play");
    return "not sure";
  }

  /** Whether it was left out or too soft: asking for it without the beat helps in both cases, and does not count in for nobody. */
  private onSilence(note: Expected): Change {
    this.missed = this.indexOf(note);
    this.silent = this.numberOf(note);
    this.forgiven++;
    this.askAgain("not heard", "notes");
    return "not heard";
  }

  private askAgain(trouble: Trouble, at: "play" | "notes"): void {
    this.unsure++;
    this.trouble = trouble;
    this.at = this.unsure >= MOST_UNSURE ? "offer" : at;
  }

  private onWon(): Change {
    const { current: step } = this;
    const last = step.do === "play" ? step.passage.notes.at(-1) : undefined;
    let until = step.phrase + (last?.phrase ?? 0) + 1;
    // In the concert, the phrases after it may have been clear before.
    while (until < this.song.phrases.length && this.isHeard(until)) until++;
    this.forget();
    return this.ladder.won(until);
  }

  /** In the whole phrase, nothing has to be heard again. */
  private isHeard(phrase: number): boolean {
    return passageOf(this.song, [this.song.phrases[phrase]]).notes.every((note) => this.heard.has(this.numberOf(note)));
  }

  /** A half has other numbers, but the notes of the song are the same. */
  private indexOf(note: Expected): number {
    return this.ladder.passage?.notes.findIndex(({ notes }) => notes[0] === note.notes[0]) ?? 0;
  }

  private onMistake({ note, result }: NoteVerdict): Change {
    if (note === undefined) return "stopped";
    this.forget();
    if (result === "missing") {
      this.silent = this.numberOf(note);
      // All we know is that we did not hear it.
      this.trouble = "not heard";
    }
    this.missed = this.indexOf(note);
    const change = this.ladder.failed(this.missed);
    this.at = change === "offer" ? "offer" : "notes";
    return change;
  }

  private makeStep(): Step {
    const { ladder, at, missed, song, isConcert, trouble } = this;
    const { phrase, passage, part } = ladder;
    if (passage === undefined || part === undefined) return { do: "done", phrase };
    const showKeys = this.wrong >= STUCK;
    if (at === "offer") return { do: "offer", phrase, passage, why: this.unsure >= MOST_UNSURE ? "not sure" : "mistakes", trouble };
    if (at === "game") return { do: "game", phrase, passage, showKeys, trouble };
    const missedNote = missed === undefined ? undefined : passage.notes[missed];
    if (at === "notes" && missedNote !== undefined) {
      // NOTE: If the first note was missed, there is none before it, and it is asked for alone.
      const from = passage.notes[Math.max(0, missedNote.index - 1)].start;
      const two = partOf(passage, from, passage.notes.at(missedNote.index + 1)?.start ?? passage.length);
      return { do: "notes", phrase, passage: two, missed: two.notes[two.notes.length - 1], showKeys, trouble };
    }

    const { stage } = ladder.state;
    const { tempo } = song.phrases[phrase];
    const wins = stage === "as written";
    let played = part.passage;
    if (wins && isConcert) {
      // One beat has one tempo. Where the song changes it, we count in again.
      const following = song.phrases.slice(phrase);
      const other = following.findIndex((one) => one.tempo.song !== tempo.song);
      const together = other < 0 ? following : following.slice(0, other);
      // What was clear before needs not come again, up to the end of the song.
      while (together.length > 1 && this.isHeard(phrase + together.length - 1)) together.pop();
      played = passageOf(song, together);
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
      trouble,
      unclear: this.heard.size === 0 ? [] : played.notes.filter((note) => !this.heard.has(this.numberOf(note))),
      missed: missedNote && played.notes.find(({ notes }) => notes[0] === missedNote.notes[0]),
    };
  }
}

/** The music goes on after such a verdict, and nothing tells against the child. */
function goesOn({ result, doubt }: NoteVerdict): boolean {
  return result === "not sure" && doubt?.inTime === true && GOES_ON.includes(doubt.why);
}
