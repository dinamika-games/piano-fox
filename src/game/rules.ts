// One form for all rules of a game, so that the frame can drive any of them: songs and the concert (`repetition.ts`),
// clapping (`rhythm.ts`), reading and ear games (`rounds.ts`), playing freely, and only listening. It decides nothing
// itself. Knows no browser.

import type { Hand } from "../music/abc.ts";
import type { Song } from "../music/song.ts";
import { accompanimentIn, accompanimentOf, type BandNote, bandOf } from "../music/band.ts";
import { Cases, type CasesOptions, type Clues } from "../judge/cases.ts";
import { ClappedCases, type ClappedCasesOptions } from "../judge/clappedcases.ts";
import type { Trouble } from "../judge/doubt.ts";
import { DrawnCalls, MOST_WRONG, type DrawnCallsOptions } from "../judge/drawncalls.ts";
import { DrawnNotes, type DrawnNotesOptions } from "../judge/drawnnotes.ts";
import { Echo } from "../judge/echo.ts";
import { Echoes, type EchoesOptions } from "../judge/echoes.ts";
import { Free } from "../judge/free.ts";
import { LineUps, type LineUpsOptions } from "../judge/lineups.ts";
import { type Expected, type Passage, passageOf } from "../judge/passage.ts";
import { type Change, Repetition } from "../judge/repetition.ts";
import { type Fog, ONE_CLAP, type Rhythm, type RhythmChange, RhythmRepetition, type RhythmStep } from "../judge/rhythm.ts";
import { type RoundChange, Rounds } from "../judge/rounds.ts";
import { type Snow, SnowedPieces, type SnowOptions } from "../judge/snow.ts";
import { type TimeRule, toleranceOf, WIDE } from "../judge/timing.ts";
import type { News, NoteVerdict, Try } from "../judge/try.ts";
import { UnknownSongs, type UnknownSongsOptions } from "../judge/unknownsongs.ts";
import { Waiting } from "../judge/waiting.ts";
import { LEAST_COUNT_IN, WhichOne } from "../judge/whichone.ts";
import { Listening } from "./listening.ts";
import { morningRules } from "./morningrules.ts";
import type { OwnSongRules } from "./ownsong.ts";

/** Which rules a game has. All but "ear", "free" and drawn notes need a song. */
export type RulesChoice =
  /** In time, phrase by phrase, or all of the song. */
  | { kind: "song"; song: Song }
  /** The morning round: phrases of several songs, each a song of its own. One which needs help is let go, and comes back another day. */
  | { kind: "morning"; pieces: readonly Song[] }
  /** `encore`: when it is won, a band plays the song once more, and the child listens. */
  | { kind: "concert"; song: Song; encore?: boolean }
  /** The game plays the whole song several times, the last time with a band. Nothing is judged. */
  | { kind: "listen"; song: Song }
  /** Each note until it is right, without a beat. `phrases`: which ones, as indices of `song.phrases`; without it, all. */
  | { kind: "reading"; song: Song; phrases?: readonly number[] }
  /** The same, but the game draws the notes by lot, and those which were wrong come more often. */
  | { kind: "reading"; drawn: DrawnNotesOptions }
  /** *Snowed tracks*: pieces of a song, each a song of its own, and some notes are gone when they are to be played. */
  | { kind: "reading"; snowed: SnowOptions }
  /** Clapped in time; "woodpecker": the game sounds it first. `fogs`: only even beats are clapped, and in these phrases, the beat falls silent on the way. */
  | { kind: "clapping" | "woodpecker"; song: Song; hand?: Hand; fogs?: readonly (Fog | undefined)[] }
  /** The game sounds each of these and the child claps it back; then all hang there, written, and it claps which one it was. `random`: for the order. */
  | { kind: "woodpecker"; rhythms: readonly Rhythm[]; random?: () => number }
  /** *Fox detective*, the false rhythm: the song is on the staff, with its tones, but one of them sounds too early or too late. The child claps it as it is written. */
  | { kind: "woodpecker"; song: Song; cases: ClappedCasesOptions }
  /** The game sounds these, and the child finds them, without a beat. `tempo` in beats a minute. */
  | { kind: "ear"; passages: readonly Passage[]; tempo: number }
  /** One tone at a time, in an order drawn by lot, and the child guesses which key it is. */
  | { kind: "ear"; drawn: DrawnCallsOptions; tempo: number }
  /** *Fox detective*: what sounds is not what stands on the staff of the song, and the child answers with what it should be. */
  | { kind: "ear"; song: Song; cases: CasesOptions }
  /** *Fox detective*, the swapped bars: three witnesses play bars of the song, only one as they are written. The child chooses one, and plays what is written. */
  | { kind: "ear"; song: Song; lineUps: LineUpsOptions }
  /** *Fox detective*, the unknown song: the child plays the beginning of a song without knowing which one it is, and then chooses its picture. Each is a song of its own. */
  | { kind: "ear"; unknown: UnknownSongsOptions }
  /** *Echo valley*: a few tones of the song are called, and the child plays them back. Then their notes are there. */
  | { kind: "ear"; song: Song; echoes: EchoesOptions }
  /** Nothing is judged, for so many seconds, or until somebody stops. */
  | { kind: "free"; seconds?: number }
  /** The same with the notes of a song from the notebook, until the child leaves. */
  | { kind: "free"; song: Song }
  /** The child invents something. The game itself needs the same rules, so they are made with it. `tones`: the keys on the screen. */
  | { kind: "free"; own: OwnSongRules; tones: readonly number[] };

/** What the child has to do now. */
export interface Part {
  /**
   * - "play": in time, after a count-in
   * - "find": without a beat, each note until it is right
   * - "ready": the game waits for one clap, whenever it comes, as nobody seemed to be there
   * - "free": whatever one likes
   * - "hear": nothing, the game plays; whoever likes claps along or sings
   * - "choose": one of the `witnesses`, by `Stage.choose`; no key counts
   */
  do: "play" | "find" | "ready" | "free" | "hear" | "choose";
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
  /** If the game sounds something else than the passage: the same notes with other keys, or one of them at another moment. */
  sounds?: Passage;
  /** With `sounds`: what the child has to play; each note is one of the passage. */
  answer?: Passage;
  /** With `sounds` or `fromStart`: how much the game shows of it. */
  clues?: Clues;
  /** Only in ear games: it is played back as a whole. Its first key is shown, and whenever it sounds again, the child begins anew, too. */
  fromStart?: true;
  /** If several witnesses play the same bars: which one is as it is written, which were not found out yet, which of them may be chosen now, and which one plays or was chosen. */
  witnesses?: { versions: readonly Passage[]; truth: number; left: readonly number[]; ready: readonly number[]; now?: number };
  /** Only in *The unknown song*: the pictures of the `witnesses`, and those which were found in this game, by their names. */
  pictures?: { names: readonly string[]; found: readonly string[] };
  /** Only in ear games: nothing may sound before the child has played, whoever asks for it. */
  isSecret?: true;
  /** Only in ear games: the child is in the midst of a tune, so after a wrong key, or one we are not sure of, nothing sounds again. */
  playsOn?: true;
  /** Only in ear games, in seconds: without an answer for so long, the same sounds again. Without it, as usual. */
  remindsAfter?: number;
  /** What sounds with the notes when the game plays them. */
  band?: readonly BandNote[];
  /** Only in the concert: what the band plays along with the child, where nobody has to listen by the microphone. */
  along?: readonly BandNote[];
  /** If single tones call in turn: those which were found already. */
  found?: readonly number[];
  /** If written rhythms hang there, and the child claps one: those which were found, and those which went away, as help. */
  cards?: { found: readonly number[]; gone: readonly number[] };
  /** The help: which keys these are, and to count along. */
  showKeys: boolean;
  countAlong: boolean;
  /** From here on, the beat falls silent; until a mistake, as then the child needs it. */
  fog?: Fog;
  /** Only in *Snowed tracks*: which notes lie under the snow, besides those which were played. */
  snow?: Snow;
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
/** What came of a try, or happened in the midst of it. "heard": the game has played it to its end, and nothing was judged. "answered": the offer. "chosen": a witness. "let go": it was not won, and the next one comes. */
export type AnyChange = Change | RhythmChange | RoundChange | "heard" | "answered" | "chosen" | "let go";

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
  /**
   * Only if there are `witnesses`: this one, or, without a number, all of them once more. `takes`: it is the answer, where a tap alone only lets one
   * hear it. Returns whether it is possible now.
   */
  chooseWitness?(witness?: number, takes?: boolean): boolean;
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
    case "morning":
      // Nobody goes on with it later: it is only for the start of a session.
      return morningRules(choice.pieces, (piece) => songRules("song", piece, undefined));
    case "concert": {
      const rules = songRules(choice.kind, choice.song, state);
      return choice.encore === true ? withEncore(rules, choice.song, state) : rules;
    }
    case "listen":
      return listenRules(choice.song, state);
    case "reading": {
      if ("drawn" in choice) return drawnRules(choice.drawn, state);
      if ("snowed" in choice) return snowedRules(choice.snowed, state);
      const { song, phrases = song.phrases.map((_, i) => i) } = choice;
      return roundRules("reading", phrases.map((phrase) => ({ phrase, passage: passageOf(song, [song.phrases[phrase]]) })), undefined, state);
    }
    case "ear":
      if ("drawn" in choice) return calledRules(choice.drawn, choice.tempo, state);
      if ("cases" in choice) return casesRules(choice.song, choice.cases, state);
      if ("lineUps" in choice) return lineUpsRules(choice.song, choice.lineUps, state);
      if ("unknown" in choice) return unknownSongsRules(choice.unknown, state);
      if ("echoes" in choice) return echoesRules(choice.song, choice.echoes, state);
      return roundRules("ear", choice.passages.map((passage, phrase) => ({ phrase, passage })), choice.tempo, state);
    case "clapping":
    case "woodpecker":
      if ("rhythms" in choice) return woodpeckerRules(choice.rhythms, choice.random, state);
      if ("cases" in choice) return clappedCasesRules(choice.song, choice.cases, state);
      return clappingRules(choice.kind, choice.song, choice.hand ?? choice.song.written.hands[0].hand, choice.fogs, state);
    case "free":
      return "own" in choice ? choice.own : "song" in choice ? freeRules(undefined, choice.song) : freeRules(choice.seconds);
  }
}

function songRules(kind: "song" | "concert", song: Song, state: unknown): Rules {
  const repetition = new Repetition(song, { concert: kind === "concert", state });
  const whole = passageOf(song, song.phrases);
  const along = kind === "concert" ? accompanimentOf(whole, song.written.sharps) : [];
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
      return { ...PLAIN, do: "play", phrase, passage, showKeys, trouble, tempo, soundsFirst: foxFirst, wins, glows: missed, unclear, ...(kind === "concert" && wins ? { along: accompanimentIn(along, whole, passage) } : {}) };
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

/** The whole song, also where it gets faster on its way. `play` makes the try for it. */
function heardPart(song: Song, tempo: "slow" | "song", withBand: boolean): { part: Part; play(): Try } {
  const passage = passageOf(song, song.phrases);
  const [first, ...others] = song.phrases.map((phrase) => ({ beat: phrase.start, perMinute: phrase.tempo[tempo] }));
  const changes = others.filter(({ perMinute }, i) => perMinute !== (others[i - 1] ?? first).perMinute);
  const part: Part = { ...PLAIN, do: "hear", phrase: 0, passage, tempo: first.perMinute, soundsFirst: true, ...(withBand ? { band: bandOf(passage, song.written.sharps) } : {}) };
  return { part, play: () => new Listening(passage, first.perMinute, changes) };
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
      const round = rounds.at(heard);
      return round === undefined ? { do: "done" } : { ...round.part, progress: { won: heard, of: rounds.length } };
    },
    newTry: () => rounds.at(heard)?.play(),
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
      return isEncore() ? encore.part : rules.next;
    },
    newTry: (time) => (isEncore() ? encore.play() : rules.newTry(time)),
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

/**
 * In the first level, a clap may be so many times further off the beat than usual: whoever claps for the first time has to learn what to do at all.
 * The same where only even beats are clapped, as then it still belongs to no other one.
 */
const EASY = 1.5;

/** Also for a child who plays steadily, whose tolerance has shrunk. */
function easy(time: TimeRule): TimeRule {
  return { ...time, tolerance: (beat) => Math.max(time.tolerance(beat), toleranceOf(beat, WIDE, EASY)) };
}

function clappingRules(kind: "clapping" | "woodpecker", song: Song, hand: Hand, fogs: readonly (Fog | undefined)[] | undefined, state: unknown): Rules {
  const rhythms = song.phrases.map((phrase, i): Rhythm => {
    const own = { ...phrase, notes: phrase.notes.filter((note) => note.hand === hand) };
    return { passage: passageOf(song, [own], "claps"), tempo: phrase.tempo.slow, fog: fogs?.[i] };
  });
  const isFirstLevel = song.written.world === 1 && song.written.level === 1;
  return rhythmRules(kind, new RhythmRepetition(rhythms, { echo: kind === "woodpecker", state }), isFirstLevel || fogs !== undefined);
}

function rhythmRules(kind: "clapping" | "woodpecker", repetition: RhythmRepetition, isEasy: boolean): Rules {
  const partOf = (step: Exclude<RhythmStep, { do: "offer" | "done" }>): Part => {
    const { phrase, passage } = step;
    if (step.do === "ready") return { ...PLAIN, do: "ready", phrase, passage };
    const { tempo, shownFirst, countAlong, wins, missed, fog } = step;
    return { ...PLAIN, do: "play", phrase, passage, tempo, soundsFirst: shownFirst, countAlong, wins, glows: missed, ...(fog === undefined ? {} : { fog }) };
  };
  return {
    kind,
    get next(): Next {
      const { step } = repetition;
      if (step.do === "done") return { do: "done" };
      if (step.do === "offer") return { do: "offer", phrase: step.phrase, why: step.why, canPlay: false, trouble: step.trouble };
      return partOf(step);
    },
    newTry: (time) => repetition.newTry(isEasy ? easy(time) : time),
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

/** First, each rhythm is clapped back; when all are won, the game asks which one it was. What comes now, and what is kept, is of both. */
function woodpeckerRules(rhythms: readonly Rhythm[], random: (() => number) | undefined, state: unknown): Rules {
  const { which, ...kept } = (typeof state === "object" && state !== null ? state : {}) as { which?: unknown };
  // Without eighths, a clap further off the beat still belongs to no other note.
  const isEasy = rhythms.every(({ passage: { notes } }) => notes.every(({ start }, i) => i === 0 || start - notes[i - 1].start >= 1 - 1e-6));
  const echo = rhythmRules("woodpecker", new RhythmRepetition(rhythms, { echo: true, leastCountIn: LEAST_COUNT_IN, state: kept }), isEasy);
  const asking = new WhichOne(rhythms, which, random);
  const isEcho = () => echo.next.do !== "done";
  const of = 2 * rhythms.length;
  return {
    kind: "woodpecker",
    get next(): Next {
      const { next } = echo;
      if (next.do !== "done") return { ...next, progress: { won: next.phrase, of } };
      const { step } = asking;
      if (step.do === "done") return { do: "done" };
      const { card: phrase } = step;
      const progress = { won: rhythms.length + asking.state.found, of };
      if (step.do === "offer") return { do: "offer", phrase, why: step.why, canPlay: false, trouble: step.trouble, progress };
      const { found, gone } = step;
      const part = { ...PLAIN, phrase, progress, cards: { found, gone } };
      if (step.do === "ready") return { ...part, do: "ready", passage: ONE_CLAP };
      return { ...part, do: "play", ...step.rhythm, soundsFirst: true, wins: true };
    },
    newTry: (time) => (isEcho() ? echo.newTry(time) : asking.newTry(isEasy ? easy(time) : time)),
    hear(news) {
      if (!isEcho()) return asking.hear(news);
      const change = echo.hear(news);
      // The written ones still come.
      return change === "all won" ? "phrase won" : change;
    },
    isExcused: (verdict) => echo.isExcused(verdict),
    answer: (answer) => (isEcho() ? echo.answer(answer) : asking.goOn()),
    skip: () => (isEcho() ? echo.skip() : asking.skip()),
    setTooSoft: () => (isEcho() ? echo.setTooSoft() : asking.setTooSoft()),
    get state() {
      return { ...(echo.state as object), which: asking.state };
    },
  };
}

/** What sounds is not what is written, and one claps what is written, in time. */
function clappedCasesRules(song: Song, options: ClappedCasesOptions, state: unknown): Rules {
  const cases = new ClappedCases(options, state);
  const usual = (phrase: number) => song.phrases[phrase].tempo.slow;
  return {
    kind: "woodpecker",
    get next(): Next {
      const { riddle, at, why, trouble, progress, clues } = cases;
      if (riddle === undefined) return { do: "done" };
      const { phrase, passage, sounds } = riddle;
      if (at === "offer") return { do: "offer", phrase, why, canPlay: false, trouble, progress };
      if (at === "ready") return { ...PLAIN, do: "ready", phrase, passage: ONE_CLAP, progress };
      return { ...PLAIN, do: "play", phrase, passage, sounds, tempo: cases.tempoFor(usual(phrase)), soundsFirst: true, progress, clues, wins: true, trouble };
    },
    newTry: (time) => cases.newTry(time, usual(cases.riddle?.phrase ?? 0)),
    hear: (news) => cases.hear(news),
    isExcused: (verdict) => cases.isExcused(verdict),
    answer: () => cases.goOn(),
    skip: () => cases.skip(),
    setTooSoft: () => cases.setTooSoft(),
    get state() {
      return cases.state;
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

/** The same with pieces of a song, and with snow on them. */
function snowedRules(options: SnowOptions, state: unknown): Rules {
  const pieces = new SnowedPieces(options, state);
  return {
    kind: "reading",
    get next(): Next {
      const { step, song, progress, snow } = pieces;
      if (step.do === "done") return { do: "done" };
      if (step.do === "offer") return { do: "offer", phrase: 0, why: "mistakes", canPlay: false, progress };
      const { passage, showKeys, trouble } = step;
      return { ...PLAIN, do: "find", phrase: 0, passage, song, progress, snow, showKeys, wins: !showKeys, trouble };
    },
    newTry: () => (pieces.step.do === "ask" ? new Waiting(pieces.step.passage) : undefined),
    hear: (news) => pieces.hear(news),
    isExcused: ({ result }) => result === "not sure",
    answer: () => pieces.goOn(),
    skip: () => pieces.skip(),
    setTooSoft() {},
    get state() {
      return pieces.state;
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

/** In seconds: who compares the notes with what it heard needs time to think. */
const COMPARES = 15;

/** What sounds is not what is written, and one answers with single notes of it. */
function casesRules(song: Song, options: CasesOptions, state: unknown): Rules {
  const cases = new Cases(options, state);
  const tempoOf = (phrase: number) => cases.tempoFor(song.phrases[phrase].tempo.slow);
  return {
    kind: "ear",
    get next(): Next {
      const { riddle, progress, clues, showKeys, wins, trouble } = cases;
      if (riddle === undefined) return { do: "done" };
      const { phrase, passage, sounds, answer } = riddle;
      return { ...PLAIN, do: "find", phrase, passage, sounds, answer, tempo: tempoOf(phrase), soundsFirst: true, progress, clues, showKeys, wins, trouble, remindsAfter: COMPARES };
    },
    newTry() {
      const { riddle } = cases;
      // An octave off is another note of the staff, and so a wrong suspicion like any other.
      return riddle && new Echo({ sounds: riddle.sounds, answer: riddle.answer, tempo: tempoOf(riddle.phrase), answered: "waiting", early: true, guessing: { mostWrong: Infinity } });
    },
    hear: (news) => cases.hear(news),
    isExcused: ({ result }) => result === "not sure",
    answer() {},
    skip: () => cases.skip(),
    setTooSoft() {},
    get state() {
      return cases.state;
    },
  };
}

/** In seconds, before the first witness plays, to look at the notes; and before each of the others. */
const LOOKS_AT_NOTES = 2;
const NEXT_WITNESS = 0.5;

/** Several witnesses play one after the other. Then one is chosen, plays once more, and the child plays what is written. */
function lineUpsRules(song: Song, options: LineUpsOptions, state: unknown): Rules {
  const lineUps = new LineUps(options, state);
  const usual = (phrase: number) => song.phrases[phrase].tempo.slow;
  return {
    kind: "ear",
    get next(): Next {
      const { lineUp, step, left, ready, progress, clues, showKeys, wins, trouble } = lineUps;
      if (lineUp === undefined) return { do: "done" };
      const { phrase, passage, versions, truth } = lineUp;
      const part = { ...PLAIN, phrase, passage, progress, clues };
      if (step.do === "choose") return { ...part, do: "choose", witnesses: { versions, truth, left, ready } };
      const { witness } = step;
      const heard = { ...part, sounds: versions[witness], tempo: lineUps.tempoFor(usual(phrase)), soundsFirst: true, witnesses: { versions, truth, left, ready, now: witness } };
      if (step.do === "hear") return { ...heard, do: "hear" };
      return { ...heard, do: "find", showKeys, wins, trouble, playsOn: true, remindsAfter: COMPARES };
    },
    newTry: () => lineUps.newTry(usual(lineUps.lineUp?.phrase ?? 0), (sounds, tempo, isFirst) => new Listening(sounds, tempo, [], isFirst ? LOOKS_AT_NOTES : NEXT_WITNESS)),
    hear: (news) => lineUps.hear(news),
    isExcused: ({ result }) => result === "not sure",
    answer() {},
    skip: () => lineUps.skip(),
    chooseWitness: (witness) => lineUps.choose(witness),
    setTooSoft() {},
    get state() {
      return lineUps.state;
    },
  };
}

/** In seconds, before the game sounds what the child has just played. */
const AFTER_PLAYING = 0.8;

/** The child plays, hears it once as a whole, and chooses a picture; each picture can be heard first. */
function unknownSongsRules(options: UnknownSongsOptions, state: unknown): Rules {
  const songs = new UnknownSongs(options, state);
  return {
    kind: "ear",
    get next(): Next {
      const { riddle, step, front, left, found, progress, clues, showKeys, wins, trouble } = songs;
      if (riddle === undefined) return { do: "done" };
      const { song, passage, pictures: names, versions, tempos, truth } = riddle;
      const part = { ...PLAIN, phrase: 0, passage, song, progress, clues, pictures: { names, found } };
      if (step === "play") return { ...part, do: "find", showKeys, wins: true, trouble, isSecret: true, playsOn: true };
      const witnesses = { versions, truth, left, ready: left, now: front };
      if (step === "choose") return { ...part, do: "choose", witnesses, wins };
      const sounds = front ?? truth;
      return { ...part, do: "hear", witnesses, sounds: versions[sounds], tempo: tempos[sounds], soundsFirst: true };
    },
    newTry: () => songs.newTry((sounds, tempo) => new Listening(sounds, tempo, [], songs.front === undefined ? AFTER_PLAYING : NEXT_WITNESS)),
    hear: (news) => songs.hear(news),
    isExcused: ({ result }) => result === "not sure",
    answer() {},
    skip: () => songs.skip(),
    chooseWitness: (picture, takes) => songs.choose(picture, takes),
    setTooSoft() {},
    get state() {
      return songs.state;
    },
  };
}

/** In seconds: whoever looks for the keys of several tones needs longer than for one. */
const LOOKS_FOR_KEYS = 10;
/** In seconds, before the notes sound: long enough to see them appear. */
const NOTES_APPEAR = 1.2;

/** A few tones, played back from the first one on. A wrong key ends the try, so that the child always begins together with the call. */
function echoesRules(song: Song, options: EchoesOptions, state: unknown): Rules {
  const echoes = new Echoes(options, state);
  const usual = (phrase: number) => song.phrases[phrase].tempo.slow;
  return {
    kind: "ear",
    get next(): Next {
      const { sings, motif, progress, clues, showKeys, wins, trouble } = echoes;
      if (sings !== undefined) return { ...PLAIN, do: "hear", ...sings, tempo: usual(sings.phrase), soundsFirst: true, progress };
      if (motif === undefined) return { do: "done" };
      const { phrase, passage } = motif;
      return { ...PLAIN, do: "find", phrase, passage, tempo: echoes.tempoFor(usual(phrase)), soundsFirst: true, progress, clues, showKeys, wins, trouble, fromStart: true, remindsAfter: LOOKS_FOR_KEYS };
    },
    newTry() {
      const { sings, motif } = echoes;
      if (sings !== undefined) return new Listening(sings.passage, usual(sings.phrase), [], NOTES_APPEAR);
      return motif && new Echo({ sounds: motif.passage, answer: motif.passage, tempo: echoes.tempoFor(usual(motif.phrase)), answered: "waiting", early: true, guessing: { mostWrong: 1 } });
    },
    hear: (news) => echoes.hear(news),
    isExcused: (verdict) => echoes.isExcused(verdict),
    answer() {},
    skip: () => echoes.skip(),
    setTooSoft() {},
    get state() {
      return echoes.state;
    },
  };
}

function freeRules(seconds = Infinity, song?: Song): Rules {
  let isDone = false;
  const passage: Passage = song === undefined ? { notes: [], length: 0, beatsPerBar: 4, upbeat: 0 } : passageOf(song, song.phrases);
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
