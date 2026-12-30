// The repetition in the games of the beat (DESIGN.md, section 4), as `repetition.ts` for songs. A
// rhythm goes on to its end and tells all its mistakes; then the same bars come again, with more
// help the more often it fails, and the help is taken away again.
//
// The microphone misses a clap now and then, or takes a "t" for one, about once in five phrases
// (docs/CLAPS.md). So a single clap missing or too many is forgiven: we ask again and count nothing.
// But if it is the same clap again, it was the child, as the microphone errs by chance. And only a
// try without any flaw wins. How well this works, and all other choices: docs/REPETITION.md.
//
// Counting along, with the rhythm written, follows Mishra (2016).

import { Beat } from "./beat.ts";
import { MOST_UNSURE, type Trouble, TROUBLES } from "./doubt.ts";
import { Echo } from "./echo.ts";
import { InTime } from "./intime.ts";
import { countOf, type Help, keptOf, Ladder, type LadderState, type Part } from "./ladder.ts";
import type { Expected, Passage } from "./passage.ts";
import type { TimeRule } from "./timing.ts";
import type { Ending, News, NoteVerdict, Try } from "./try.ts";
import { Waiting } from "./waiting.ts";

/** Each has the help of those before it, too. */
export const RHYTHM_STAGES = ["as written", "shown first", "slower", "halves"] as const;
export type RhythmStage = (typeof RHYTHM_STAGES)[number];

const HELP: Help<RhythmStage> = {
  stages: RHYTHM_STAGES,
  afterMistakes: ["as written", "as written", "shown first", "slower", "halves"],
  less: { halves: "slower", slower: "shown first", "shown first": "as written", "as written": undefined },
  halved: ["halves"],
  unhalved: "slower",
};
/** Not slower than this: children are not steadier then (Kertész and Honbolygó, 2023). */
const SLOWER = 0.8;
/** A single clap is forgiven in so many tries in a row, each time another one. */
const MOST_FORGIVEN = 2;
/** In beats: a rhythm is over so long before the end of its last bar, see `InTime`. */
const OVER = 0.5;

/** One phrase to be clapped: `passageOf(song, [phrase], "claps")`, and its beats per minute. */
export interface Rhythm {
  passage: Passage;
  tempo: number;
  fog?: Fog;
}

/** *The raft*: from this beat of the passage on, the beat falls silent. */
export interface Fog {
  from: number;
  /** It is not to be seen either, so the child is alone with it. */
  hides: boolean;
}

export type RhythmStep = { phrase: number } & (
  | {
      /** Count in and clap. */
      do: "play";
      passage: Passage;
      /** Beats per minute. */
      tempo: number;
      part: Part;
      stage: RhythmStage;
      /** The woodpecker knocks it first: `newTry` gives an `Echo`. */
      shownFirst: boolean;
      /** The child counts along, "1, 2-and, 3, 4"; in the echo game, the rhythm is also written. */
      countAlong: boolean;
      /** Without a mistake, the phrase is won: no help is left. */
      wins: boolean;
      /** With help, there is less of it, or none. */
      fog?: Fog;
      /** From the last mistake, if it was in this passage: before or at which note, and what it was. */
      missed?: Expected;
      how?: Mistake;
    }
  /** Nothing was heard: wait for one clap, however long, before counting in again. */
  | { do: "ready"; passage: Passage }
  /**
   * A break, and `goOn`. "Not sure": the child did nothing wrong, but we do not hear it well.
   * Suggest "Hello, hands!" or tapping on the screen, and tell what may help against the `trouble`.
   */
  | { do: "offer"; why: "mistakes" | "not sure"; trouble?: Trouble }
  | { do: "done" }
);

type Mistake = Exclude<NoteVerdict["result"], "right" | "not sure">;
const MISTAKES: readonly Mistake[] = ["wrong", "too early", "too late", "missing", "too many"];

/**
 * - "same again", "more help", "offer": a mistake
 * - "other half", "less help", "phrase won", "all won": it went well
 * - "ready": the child is there again
 * - all others: no mistake was counted, and the same comes again. "Forgiven" is for a single clap, "not
 *   heard" if there was none at all, "too soft" if the level of the claps had to be lowered
 */
export type RhythmChange =
  | "same again"
  | "more help"
  | "offer"
  | "other half"
  | "less help"
  | "phrase won"
  | "all won"
  | "ready"
  | "forgiven"
  | "not sure"
  | "not heard"
  | "too soft"
  | "getting to know"
  | "stopped";

/** Where something was not right: at the note on this beat of the phrase, or before it, if too many. */
interface Flaw {
  what: NoteVerdict["result"];
  beat: number;
}

/** Plain data, to be kept with the session of the child. */
export interface RhythmState extends LadderState<RhythmStage> {
  at: "play" | "ready" | "offer";
  /** The number of the note in its phrase, and what was wrong there. */
  missed?: number;
  how?: Mistake;
  /** All flaws of the last try. */
  flaws: Flaw[];
  /** So many tries in a row had a clap which was forgiven. */
  forgiven: number;
  /** So many tries in a row counted nothing, as we were not sure. */
  unsure: number;
  /** Why, the last time. */
  trouble?: Trouble;
  /** The child has just clapped for "ready", so we do hear it. */
  isThere: boolean;
}

export interface RhythmOptions {
  /** The game sounds first anyway, as in *Woodpecker*, so that is no help. */
  echo?: boolean;
  /** As in `Echo`. */
  leastCountIn?: number;
  /** From an earlier `state`. What does not fit is left out. */
  state?: unknown;
}

/** What to wait for if nobody seems to be there. */
export const ONE_CLAP: Passage = { notes: [{ index: 0, keys: "clap", start: 0, length: 1, notes: [], phrase: 0 }], length: 1, beatsPerBar: 4, upbeat: 0 };
const NEW_PHRASE = { at: "play", missed: undefined, how: undefined, flaws: [], forgiven: 0, unsure: 0, trouble: undefined, isThere: false } as const satisfies Omit<RhythmState, keyof LadderState<RhythmStage>>;

export class RhythmRepetition {
  private readonly rhythms: readonly Rhythm[];
  private readonly isEcho: boolean;
  private readonly leastCountIn: number | undefined;
  private readonly ladder: Ladder<RhythmStage>;
  private now: Omit<RhythmState, keyof LadderState<RhythmStage>>;
  private current: RhythmStep;
  /** Of the try which runs. */
  private time: TimeRule | undefined;
  private beat: Beat | undefined;
  private told: NoteVerdict[] = [];
  private isTooSoft = false;

  constructor(rhythms: readonly Rhythm[], { echo = false, leastCountIn, state }: RhythmOptions = {}) {
    if (rhythms.some(({ passage }) => passage.notes.length === 0 || passage.notes.some(({ keys }) => keys !== "clap"))) {
      throw new Error("Only claps, and at least one in each phrase");
    }
    this.rhythms = rhythms;
    this.isEcho = echo;
    this.leastCountIn = leastCountIn;
    const kept = keptOf(state);
    this.ladder = new Ladder(HELP, rhythms.map(({ passage }) => passage), kept);
    this.now = restored(kept, this.ladder.passage);
    this.current = this.makeStep();
  }

  /** What to do now. During a try it stays the same. */
  get step(): RhythmStep {
    return this.current;
  }

  /** To be kept after each change. */
  get state(): RhythmState {
    return structuredClone({ ...this.ladder.state, ...this.now });
  }

  /** The try for this step, for `Judge.begin`; `undefined` if there is nothing to clap. `time` is from `Timekeeper.rule()`. */
  newTry(time: TimeRule): Try | undefined {
    const { current: step } = this;
    if (step.do === "offer" || step.do === "done") return undefined;
    this.time = time;
    this.beat = undefined;
    this.told = [];
    this.isTooSoft = false;
    if (step.do === "ready") return new Waiting(step.passage);
    const { passage, tempo, fog } = step;
    if (step.shownFirst) return new Echo({ sounds: passage, answer: passage, tempo, answered: "in time", time, leastCountIn: this.leastCountIn });
    return new InTime(passage, { tempo, time, ...(fog?.hides === true ? { aloneFrom: fog.from } : {}) });
  }

  /** `ClapLevelFollower` has lowered the level: the claps of this try were not all heard, which is not the child's fault. */
  setTooSoft(): void {
    this.isTooSoft = true;
  }

  /** All news of the try from `newTry`. After its end, `step` is what comes next. */
  hear(news: News): RhythmChange | undefined {
    if (this.time === undefined) return undefined;
    if (news.what === "beat") this.beat = news.beat;
    if (news.what === "verdict") this.told.push(news.verdict);
    if (news.what !== "end") return undefined;
    const change = this.current.do === "ready" ? this.onReady(news.ending) : this.onClapped(news.ending);
    this.time = undefined;
    this.current = this.makeStep();
    return change;
  }

  /**
   * Whether the fox should not stumble at this verdict, although it is not right: we are not sure, or
   * do not know the delay yet, or it is the first clap missing or too many in this try, and may be
   * the fault of the microphone.
   */
  isForgiven(verdict: NoteVerdict): boolean {
    if (verdict.result === "right") return false;
    if (verdict.result === "not sure" || this.ladder.isExcused(verdict, this.time)) return true;
    const first = this.told.find((one) => one === verdict || (one.result !== "right" && !this.ladder.isExcused(one, this.time)));
    return (first === undefined || first === verdict) && this.mayBeMisheard(verdict);
  }

  /** After the offer, at once or whenever the child comes back. */
  goOn(): void {
    if (this.now.at !== "offer") return;
    this.now.at = "play";
    this.now.unsure = 0;
    this.now.trouble = undefined;
    this.current = this.makeStep();
  }

  /** Only for an adult, on the page for the parents: the only way past a phrase which was not won. */
  skip(): void {
    if (this.current.do === "done") return;
    this.ladder.finish(true);
    this.now = { ...NEW_PHRASE, flaws: [] };
    this.time = undefined;
    this.current = this.makeStep();
  }

  /**
   * A clap missing or too many, which was not so in the last try, and not one time after the other. Keys and the screen cannot be
   * misheard, so nothing is forgiven to who used one of them in this try.
   */
  private mayBeMisheard(verdict: NoteVerdict): boolean {
    if (verdict.result !== "missing" && verdict.result !== "too many") return false;
    if (this.now.forgiven >= MOST_FORGIVEN) return false;
    if (verdict.played.some(({ source }) => source !== "microphone")) return false;
    if (this.told.some(({ strike }) => strike !== undefined && strike.way !== "claps")) return false;
    const { what, beat } = this.flawOf(verdict);
    return !this.now.flaws.some((flaw) => flaw.what === what && isSame(flaw.beat, beat));
  }

  private flawOf({ result, note }: NoteVerdict): Flaw {
    const { part } = this.ladder;
    return { what: result, beat: (part?.from ?? 0) + (note?.start ?? part?.passage.length ?? 0) };
  }

  /** One clap, whenever it comes. */
  private onReady({ open }: Ending): RhythmChange {
    if (open.length > 0) return "stopped";
    this.now.at = "play";
    this.now.isThere = true;
    return "ready";
  }

  private onClapped({ verdicts, mistakes, until }: Ending): RhythmChange {
    const { now, ladder, current: step, beat } = this;
    if (step.do !== "play" || beat === undefined || until < beat.secondsAt(step.passage.length - OVER) - 1e-6) return "stopped";
    const flawed = verdicts.filter((verdict) => verdict.result !== "right" && !ladder.isExcused(verdict, this.time));
    const isExcused = mistakes.some((verdict) => ladder.isExcused(verdict, this.time));
    if (flawed.length === 0 && !isExcused) return this.onWon();
    if (this.isTooSoft) return this.askAgain("too soft", "not heard");

    const isSilent = verdicts.every(({ result }) => result === "missing");
    const wasThere = now.isThere;
    now.isThere = false;
    if (isSilent && !wasThere) {
      now.at = "ready";
      return "not heard";
    }
    const counted = flawed.filter(({ result }) => result !== "not sure");
    const isMisheard = counted.length === 0 || (counted.length === 1 && this.mayBeMisheard(counted[0]));
    now.flaws = flawed.map((verdict) => this.flawOf(verdict));
    if (!isMisheard) return this.onMistake(counted[0], isSilent);
    if (counted.length > 0) {
      now.forgiven++;
      return this.askAgain("forgiven", counted[0].result === "missing" ? "not heard" : "talking");
    }
    if (flawed.length > 0) return this.askAgain("not sure", flawed[0].doubt?.why ?? "unclear");
    ladder.excuse();
    return "getting to know";
  }

  private askAgain(why: "too soft" | "not sure" | "forgiven", trouble: Trouble): RhythmChange {
    this.now.unsure++;
    this.now.trouble = trouble;
    if (this.now.unsure >= MOST_UNSURE) this.now.at = "offer";
    return why;
  }

  private onWon(): RhythmChange {
    this.now = { ...NEW_PHRASE, flaws: [] };
    return this.ladder.won();
  }

  private onMistake({ note, result }: NoteVerdict, isSilent: boolean): RhythmChange {
    const { now, ladder } = this;
    const { passage, part } = ladder;
    const notes = passage?.notes ?? [];
    const start = (part?.from ?? 0) + (note?.start ?? Infinity);
    const at = notes.findIndex((one) => isSame(one.start, start));
    // After the last note, as in the last rest: the last one is the closest.
    now.missed = at < 0 ? notes.length - 1 : at;
    now.how = MISTAKES.find((one) => one === result);
    now.unsure = 0;
    now.trouble = undefined;
    now.forgiven = 0;
    const change = ladder.failed(now.missed);
    // Whoever went away is waited for, instead of counting in for nobody.
    now.at = change === "offer" ? "offer" : isSilent ? "ready" : "play";
    return change;
  }

  private makeStep(): RhythmStep {
    const { ladder, now, isEcho } = this;
    const { phrase, part, state } = ladder;
    if (part === undefined) return { do: "done", phrase };
    if (now.at === "offer") return { do: "offer", phrase, ...(now.unsure >= MOST_UNSURE ? { why: "not sure", trouble: now.trouble } : { why: "mistakes" }) };
    if (now.at === "ready") return { do: "ready", phrase, passage: ONE_CLAP };
    const { stage } = state;
    const wins = stage === "as written";
    const missed = now.missed === undefined ? undefined : ladder.passage?.notes[now.missed];
    const { fog } = this.rhythms[phrase];
    const inPart = missed && part.passage.notes.find(({ start }) => isSame(part.from + start, missed.start));
    return {
      do: "play",
      phrase,
      passage: part.passage,
      tempo: this.rhythms[phrase].tempo * (stage === "slower" || stage === "halves" ? SLOWER : 1),
      part: part.part,
      stage,
      shownFirst: isEcho || !wins,
      countAlong: !wins,
      wins,
      // It comes back step by step: at first, one still sees the beat.
      fog: stage === "as written" ? fog : stage === "shown first" ? fog && { ...fog, hides: false } : undefined,
      missed: inPart,
      how: inPart && now.how,
    };
  }
}

/** Thirds of a beat are not exact. */
const isSame = (beat: number, other: number) => Math.abs(beat - other) < 1e-6;

/** Whatever is damaged is left out. */
function restored(kept: Readonly<Record<string, unknown>>, passage: Passage | undefined): Omit<RhythmState, keyof LadderState<RhythmStage>> {
  if (passage === undefined) return { ...NEW_PHRASE, flaws: [] };
  const missed = typeof kept.missed === "number" && passage.notes[kept.missed] !== undefined ? kept.missed : undefined;
  const flaws = (Array.isArray(kept.flaws) ? kept.flaws : []).flatMap((one): Flaw[] => {
    const { what, beat } = keptOf(one);
    const known = [...MISTAKES, "not sure" as const].find((mistake) => mistake === what);
    return known !== undefined && typeof beat === "number" && Number.isFinite(beat) ? [{ what: known, beat }] : [];
  });
  return {
    at: (["ready", "offer"] as const).find((one) => one === kept.at) ?? "play",
    missed,
    how: missed === undefined ? undefined : MISTAKES.find((one) => one === kept.how),
    flaws,
    forgiven: countOf(kept.forgiven),
    unsure: Math.min(MOST_UNSURE, countOf(kept.unsure)),
    trouble: TROUBLES.find((one) => one === kept.trouble),
    isThere: kept.isThere === true,
  };
}
