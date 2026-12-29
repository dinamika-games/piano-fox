// One form for all rules of a game, so that the frame can drive any of them: songs and the concert (`repetition.ts`),
// clapping (`rhythm.ts`), reading and ear games (`rounds.ts`), playing freely, and only listening. It decides nothing
// itself. Knows no browser.

import type { Hand } from "../music/abc.ts";
import type { Song } from "../music/song.ts";
import { type BandNote, bandOf } from "../music/band.ts";
import type { Trouble } from "../judge/doubt.ts";
import { DrawnCalls, MOST_WRONG, type DrawnCallsOptions } from "../judge/drawncalls.ts";
import { DrawnNotes, type DrawnNotesOptions } from "../judge/drawnnotes.ts";
import { Echo } from "../judge/echo.ts";
import { Free } from "../judge/free.ts";
import { type Expected, type Passage, passageOf } from "../judge/passage.ts";
import { type Change, Repetition } from "../judge/repetition.ts";
import { type RhythmChange, RhythmRepetition, type RhythmStep } from "../judge/rhythm.ts";
import { type RoundChange, Rounds } from "../judge/rounds.ts";
import { type TimeRule, toleranceOf, WIDE } from "../judge/timing.ts";
import type { News, NoteVerdict, Try } from "../judge/try.ts";
import { Waiting } from "../judge/waiting.ts";
import { Listening } from "./listening.ts";

/** Which rules a game has. All but "ear", "free" and drawn notes need a song. */
export type RulesChoice =
  /** In time, phrase by phrase, or all of the song. */
  | { kind: "song"; song: Song }
  /** `encore`: when it is won, a band plays the song once more, and the child listens. */
  | { kind: "concert"; song: Song; encore?: boolean }
  /** The game plays the whole song several times, the last time with a band. Nothing is judged. */
  | { kind: "listen"; song: Song }
  /** Each note until it is right, without a beat. `phrases`: which ones, as indices of `song.phrases`; without it, all. */
  | { kind: "reading"; song: Song; phrases?: readonly number[] }
  /** The same, but the game draws the notes by lot, and those which were wrong come more often. */
  | { kind: "reading"; drawn: DrawnNotesOptions }
  /** Clapped in time; "woodpecker": the game sounds it first. */
  | { kind: "clapping" | "woodpecker"; song: Song; hand?: Hand }
  /** The game sounds these, and the child finds them, without a beat. `tempo` in beats a minute. */
  | { kind: "ear"; passages: readonly Passage[]; tempo: number }
  /** One tone at a time, in an order drawn by lot, and the child guesses which key it is. */
  | { kind: "ear"; drawn: DrawnCallsOptions; tempo: number }
  /** Nothing is judged, for so many seconds, or until somebody stops. */
  | { kind: "free"; seconds?: number };

/** What the child has to do now. */
export interface Part {
  /**
   * - "play": in time, after a count-in
   * - "find": without a beat, each note until it is right
   * - "ready": the game waits for one clap, whenever it comes, as nobody seemed to be there
   * - "free": whatever one likes
   * - "hear": nothing, the game plays; whoever likes claps along or sings
   */
  do: "play" | "find" | "ready" | "free" | "hear";
  /** Of the first note of the passage, as an index of `song.phrases`; `Expected.phrase` counts on from it. */
  phrase: number;
  passage: Passage;
  /** If the notes were drawn by lot: only this phrase, and another object for each new one. */
  song?: Song;
  /** Where the game knows it: how many phrases are won already, and of how many. */
  progress?: { won: number; of: number };
  /** Beats a minute; also of what the game sounds. `undefined`: there is no beat. */
  tempo?: number;
  /** The game sounds it first. */
  soundsFirst: boolean;
  /** What sounds with the notes when the game plays them. */
  band?: readonly BandNote[];
  /** If single tones call in turn: those which were found already. */
  found?: readonly number[];
  /** The help: which keys these are, and to count along. */
  showKeys: boolean;
  countAlong: boolean;
  /** Without a mistake, the phrase is won. */
  wins: boolean;
  /** The note which was missed last. */
  glows?: Expected;
  /** We want to hear these once more, as they were not clear. It is no mistake, and must not look like one. */
  unclear: readonly Expected[];
  /** We were not sure, and this may help. */
  trouble?: Trouble;
}

export type Next =
  | Part
  /** Ask what to do, and tell it to `answer`. `canPlay`: a short game with these notes is possible. */
  | { do: "offer"; phrase: number; why: "mistakes" | "not sure"; canPlay: boolean; trouble?: Trouble; progress?: Part["progress"] }
  | { do: "done" };

export type Answer = "game" | "break" | "again";
/** What came of a try, or happened in the midst of it. "heard": the game has played it to its end, and nothing was judged. "answered": the offer. */
export type AnyChange = Change | RhythmChange | RoundChange | "heard" | "answered";

export interface Rules {
  /** The kind of `RulesChoice`. */
  readonly kind: RulesChoice["kind"];
  readonly next: Next;
  /** For `Judge.begin`; `undefined` if there is nothing to play. */
  newTry(time: TimeRule): Try | undefined;
  /** All news of the try. After its end, `next` is what comes then. */
  hear(news: News): AnyChange | undefined;
  /** To be asked at the news of the verdict: it was not right, but nothing must look like a mistake. */
  isExcused(verdict: NoteVerdict): boolean;
  answer(answer: Answer): void;
  /** Only for an adult. */
  skip(): void;
  /** The level of the claps was lowered during the try. */
  setTooSoft(): void;
  /** Plain data, to be kept after each change; give it to `rulesOf` again. */
  readonly state: unknown;
}

/** How many phrases are won, and of how many, so that one sees it without opening the game; `undefined` where nothing is counted. */
export function progressOf({ next, state }: Rules, phrases: number | undefined): { won: number; of: number } | undefined {
  if ("progress" in next && next.progress !== undefined) return next.progress;
  const { finished } = (state ?? {}) as { finished?: unknown };
  return Array.isArray(finished) && phrases !== undefined ? { won: finished.length, of: phrases } : undefined;
}

const PLAIN = { soundsFirst: false, showKeys: false, countAlong: false, wins: false, unclear: [] } as const;

export function rulesOf(choice: RulesChoice, state?: unknown): Rules {
  const rules = rulesFrom(choice, state);
  // Whoever closed the page at the offer of a break has had it, and is not asked first thing.
  if (rules.next.do === "offer") rules.answer("break");
  return rules;
}

function rulesFrom(choice: RulesChoice, state: unknown): Rules {
  switch (choice.kind) {
    case "song":
      return songRules(choice.kind, choice.song, state);
    case "concert": {
      const rules = songRules(choice.kind, choice.song, state);
      return choice.encore === true ? withEncore(rules, choice.song, state) : rules;
    }
    case "listen":
      return listenRules(choice.song, state);
    case "reading": {
      if ("drawn" in choice) return drawnRules(choice.drawn, state);
      const { song, phrases = song.phrases.map((_, i) => i) } = choice;
      return roundRules("reading", phrases.map((phrase) => ({ phrase, passage: passageOf(song, [song.phrases[phrase]]) })), undefined, state);
    }
    case "ear":
      if ("drawn" in choice) return calledRules(choice.drawn, choice.tempo, state);
      return roundRules("ear", choice.passages.map((passage, phrase) => ({ phrase, passage })), choice.tempo, state);
    case "clapping":
    case "woodpecker":
      return clappingRules(choice.kind, choice.song, choice.hand ?? choice.song.written.hands[0].hand, state);
    case "free":
      return freeRules(choice.seconds);
  }
}

function songRules(kind: "song" | "concert", song: Song, state: unknown): Rules {
  const repetition = new Repetition(song, { concert: kind === "concert", state });
  return {
    kind,
    get next(): Next {
      const { step } = repetition;
      const { phrase, trouble } = step;
      if (step.do === "done") return { do: "done" };
      if (step.do === "offer") return { do: "offer", phrase, why: step.why, canPlay: true, trouble };
      const { passage, showKeys } = step;
      if (step.do === "game") return { ...PLAIN, do: "find", phrase, passage, showKeys, trouble };
      if (step.do === "notes") return { ...PLAIN, do: "find", phrase, passage, showKeys, trouble, glows: step.missed };
      const { tempo, foxFirst, wins, missed, unclear } = step;
      return { ...PLAIN, do: "play", phrase, passage, showKeys, trouble, tempo, soundsFirst: foxFirst, wins, glows: missed, unclear };
    },
    newTry: (time) => repetition.newTry(time),
    hear: (news) => repetition.hear(news),
    isExcused: (verdict) => repetition.isExcused(verdict),
    answer: (answer) => repetition.choose(answer),
    skip: () => repetition.skip(),
    setTooSoft() {},
    get state() {
      return repetition.state;
    },
  };
}

/** The whole song. NOTE: At one tempo, that of its beginning, as a `Beat` has only one. */
function heardPart(song: Song, tempo: "slow" | "song", withBand: boolean): Part & { tempo: number } {
  const passage = passageOf(song, song.phrases);
  return { ...PLAIN, do: "hear", phrase: 0, passage, tempo: song.phrases[0].tempo[tempo], soundsFirst: true, ...(withBand ? { band: bandOf(passage, song.written.sharps) } : {}) };
}

/** Whether all was heard, or it was stopped. */
const wasHeard = (news: News) => news.what === "end" && news.ending.open.length === 0;

/** The song three times: slowly to listen, the same to clap along, and at its own tempo with the band. */
function listenRules(song: Song, state: unknown): Rules {
  const rounds = [heardPart(song, "slow", false), heardPart(song, "slow", false), heardPart(song, "song", true)];
  const kept = (state as { heard?: unknown } | undefined)?.heard;
  let heard = typeof kept === "number" && rounds[kept] !== undefined ? kept : 0;
  return {
    kind: "listen",
    get next(): Next {
      const part = rounds.at(heard);
      return heard >= rounds.length || part === undefined ? { do: "done" } : { ...part, progress: { won: heard, of: rounds.length } };
    },
    newTry() {
      const { next } = this;
      return next.do === "hear" ? new Listening(next.passage, next.tempo as number) : undefined;
    },
    hear(news) {
      if (news.what !== "end") return undefined;
      if (!wasHeard(news)) return "stopped";
      heard++;
      return heard === rounds.length ? "all won" : "heard";
    },
    isExcused: () => true,
    answer() {},
    skip: () => void heard++,
    setTooSoft() {},
    get state() {
      return { heard };
    },
  };
}

/** The reward: nobody needs to be heard any more, so all may sound together. Whoever leaves before gets it the next time. */
function withEncore(rules: Rules, song: Song, state: unknown): Rules {
  const encore = heardPart(song, "song", true);
  let isOver = (state as { encored?: unknown } | undefined)?.encored === true;
  const isEncore = () => !isOver && rules.next.do === "done";
  return {
    kind: rules.kind,
    get next(): Next {
      return isEncore() ? encore : rules.next;
    },
    newTry: (time) => (isEncore() ? new Listening(encore.passage, encore.tempo) : rules.newTry(time)),
    hear(news) {
      if (!isEncore()) return rules.hear(news);
      if (news.what !== "end") return undefined;
      if (!wasHeard(news)) return "stopped";
      isOver = true;
      return "heard";
    },
    isExcused: (verdict) => rules.isExcused(verdict),
    answer: (answer) => rules.answer(answer),
    skip() {
      if (isEncore()) isOver = true;
      else rules.skip();
    },
    setTooSoft: () => rules.setTooSoft(),
    get state() {
      return { ...(rules.state as object), encored: isOver };
    },
  };
}

/** In the first level, a clap may be so many times further off the beat than usual: whoever claps for the first time has to learn what to do at all. */
const EASY = 1.5;

/** Also for a child who plays steadily, whose tolerance has shrunk. */
function easy(time: TimeRule): TimeRule {
  return { ...time, tolerance: (beat) => Math.max(time.tolerance(beat), toleranceOf(beat, WIDE, EASY)) };
}

function clappingRules(kind: "clapping" | "woodpecker", song: Song, hand: Hand, state: unknown): Rules {
  const rhythms = song.phrases.map((phrase) => {
    const own = { ...phrase, notes: phrase.notes.filter((note) => note.hand === hand) };
    return { passage: passageOf(song, [own], "claps"), tempo: phrase.tempo.slow };
  });
  const repetition = new RhythmRepetition(rhythms, { echo: kind === "woodpecker", state });
  const isFirstLevel = song.written.world === 1 && song.written.level === 1;
  const partOf = (step: Exclude<RhythmStep, { do: "offer" | "done" }>): Part => {
    const { phrase, passage } = step;
    if (step.do === "ready") return { ...PLAIN, do: "ready", phrase, passage };
    const { tempo, shownFirst, countAlong, wins, missed } = step;
    return { ...PLAIN, do: "play", phrase, passage, tempo, soundsFirst: shownFirst, countAlong, wins, glows: missed };
  };
  return {
    kind,
    get next(): Next {
      const { step } = repetition;
      if (step.do === "done") return { do: "done" };
      if (step.do === "offer") return { do: "offer", phrase: step.phrase, why: step.why, canPlay: false, trouble: step.trouble };
      return partOf(step);
    },
    newTry: (time) => repetition.newTry(isFirstLevel ? easy(time) : time),
    hear: (news) => repetition.hear(news),
    isExcused: (verdict) => repetition.isForgiven(verdict),
    answer: () => repetition.goOn(),
    skip: () => repetition.skip(),
    setTooSoft: () => repetition.setTooSoft(),
    get state() {
      return repetition.state;
    },
  };
}

/** With `tempo`, the game sounds each passage first. */
function roundRules(kind: "reading" | "ear", all: readonly { phrase: number; passage: Passage }[], tempo: number | undefined, state: unknown): Rules {
  const rounds = new Rounds(all.map(({ passage }) => passage), state);
  return {
    kind,
    get next(): Next {
      const { step } = rounds;
      if (step.do === "done") return { do: "done" };
      const { phrase } = all[step.phrase];
      if (step.do === "offer") return { do: "offer", phrase, why: "mistakes", canPlay: false };
      const { passage, showKeys, trouble } = step;
      return { ...PLAIN, do: "find", phrase, passage, tempo, soundsFirst: tempo !== undefined, showKeys, wins: !showKeys, trouble };
    },
    newTry() {
      const { step } = rounds;
      if (step.do !== "ask") return undefined;
      const { passage } = step;
      return tempo === undefined ? new Waiting(passage) : new Echo({ sounds: passage, answer: passage, tempo, answered: "waiting", early: true });
    },
    hear: (news) => rounds.hear(news),
    isExcused: ({ result }) => result === "not sure",
    answer: () => rounds.goOn(),
    skip: () => rounds.skip(),
    setTooSoft() {},
    get state() {
      return rounds.state;
    },
  };
}

/** The same without a beat, with notes drawn by lot. Each phrase is a song of its own, so its number is 0. */
function drawnRules(options: DrawnNotesOptions, state: unknown): Rules {
  const notes = new DrawnNotes(options, state);
  return {
    kind: "reading",
    get next(): Next {
      const { step, song, progress } = notes;
      if (step.do === "done") return { do: "done" };
      if (step.do === "offer") return { do: "offer", phrase: 0, why: "mistakes", canPlay: false, progress };
      const { passage, showKeys, trouble } = step;
      return { ...PLAIN, do: "find", phrase: 0, passage, song, progress, showKeys, wins: !showKeys, trouble };
    },
    newTry: () => (notes.step.do === "ask" ? new Waiting(notes.step.passage) : undefined),
    hear: (news) => notes.hear(news),
    isExcused: ({ result }) => result === "not sure",
    answer: () => notes.goOn(),
    skip: () => notes.skip(),
    setTooSoft() {},
    get state() {
      return notes.state;
    },
  };
}

/** One tone after the other for the ear. Guessing is the game, so there is no help, and nothing is "won only without mistakes". */
function calledRules(options: DrawnCallsOptions, tempo: number, state: unknown): Rules {
  const calls = new DrawnCalls(options, state);
  return {
    kind: "ear",
    get next(): Next {
      const { passage, found, progress } = calls;
      return passage === undefined ? { do: "done" } : { ...PLAIN, do: "find", phrase: 0, passage, tempo, soundsFirst: true, found, progress, wins: true };
    },
    newTry() {
      const { passage } = calls;
      return passage && new Echo({ sounds: passage, answer: passage, tempo, answered: "waiting", early: true, guessing: { mostWrong: MOST_WRONG } });
    },
    hear: (news) => calls.hear(news),
    isExcused: ({ result }) => result === "not sure",
    answer() {},
    skip: () => calls.skip(),
    setTooSoft() {},
    get state() {
      return calls.state;
    },
  };
}

function freeRules(seconds = Infinity): Rules {
  let isDone = false;
  const passage: Passage = { notes: [], length: 0, beatsPerBar: 4, upbeat: 0 };
  return {
    kind: "free",
    get next(): Next {
      return isDone ? { do: "done" } : { ...PLAIN, do: "free", phrase: 0, passage };
    },
    newTry: () => (isDone ? undefined : new Free(seconds)),
    hear(news) {
      if (news.what !== "end") return undefined;
      isDone = true;
      return "all won";
    },
    isExcused: () => true,
    answer() {},
    skip() {
      isDone = true;
    },
    setTooSoft() {},
    state: undefined,
  };
}
