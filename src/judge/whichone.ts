// "Which one was it?" in *Woodpecker*: three written rhythms hang on the tree. The game knocks one of them, and the child claps it: so it
// tells which one it was. We ask which card the claps fit best, and not whether each clap was right, as that was the game before.
//
// Another card than the right one is no failure: the same is knocked again. After some such tries, a wrong card goes away, so that there is
// always a way on. Why so, and all numbers: docs/GAMES.md, "Woodpecker".

import { CLAP_CERTAINTY } from "../hearing/clapfinder.ts";
import type { Played } from "../input/played.ts";
import { MOST_UNSURE, type Trouble, TROUBLES } from "./doubt.ts";
import { Echo } from "./echo.ts";
import { countOf, keptOf } from "./ladder.ts";
import { ONE_CLAP, type Rhythm, type RhythmChange } from "./rhythm.ts";
import type { TimeRule } from "./timing.ts";
import type { Ending, News, NoteVerdict, Tell, Try } from "./try.ts";
import { Waiting } from "./waiting.ts";

/** So many claps may be missing, too many or off the beat, and it still is this card. The microphone errs in about one phrase of five. */
const MOST_FLAWS = 1;
/** Another card than the right one has to fit by so much better: we never say so without being sure. */
const SURE = 2;
/** After so many tries at a card which went wrong, one of the other cards goes away, and then the last one. */
const GOES_AFTER = [2, 4];
/** With only one card left, it is also slower, as in `rhythm.ts`. */
const SLOWER = 0.8;
/** As in `ladder.ts`. */
const OFFER_AFTER = 6;
const OFFER_AGAIN = 3;

/** In beats: after the knocking, a child needs a moment to get ready. */
export const LEAST_COUNT_IN = 2;

/** Plain data, to be kept with the session of the child. */
export interface WhichOneState {
  /** The cards in the order in which they are knocked. */
  order: number[];
  /** So many of them were found. */
  found: number;
  /** Tries at the present one which went wrong. */
  misses: number;
  /** The cards which have gone away meanwhile. */
  gone: number[];
  at: "play" | "ready" | "offer";
  /** So many tries in a row fitted no card, and we do not know why. */
  unsure: number;
  trouble?: Trouble;
}

export type WhichOneStep =
  | { do: "play"; card: number; rhythm: Rhythm; found: readonly number[]; gone: readonly number[] }
  | { do: "ready"; card: number; found: readonly number[]; gone: readonly number[] }
  | { do: "offer"; card: number; why: "mistakes" | "not sure"; trouble?: Trouble }
  | { do: "done" };

export class WhichOne {
  private readonly cards: readonly Rhythm[];
  private now: WhichOneState;
  private current: OneOf | Waiting | undefined;
  private isTooSoft = false;

  /** `random` from 0 to 1, for the order. */
  constructor(cards: readonly Rhythm[], state: unknown, random: () => number = Math.random) {
    this.cards = cards;
    this.now = restored(state, cards.length) ?? { order: shuffled(cards.length, random), found: 0, misses: 0, gone: [], at: "play", unsure: 0 };
  }

  get state(): WhichOneState {
    return structuredClone(this.now);
  }

  get step(): WhichOneStep {
    const { order, found: count, gone, at, unsure, trouble } = this.now;
    const card = order.at(count);
    if (card === undefined) return { do: "done" };
    if (at === "offer") return { do: "offer", card, ...(unsure >= MOST_UNSURE ? { why: "not sure", trouble } : { why: "mistakes" }) };
    const found = order.slice(0, count);
    if (at === "ready") return { do: "ready", card, found, gone };
    const { passage, tempo } = this.cards[card];
    return { do: "play", card, rhythm: { passage, tempo: tempo * (gone.length >= this.cards.length - 1 ? SLOWER : 1) }, found, gone };
  }

  newTry(time: TimeRule): Try | undefined {
    const { step } = this;
    this.isTooSoft = false;
    if (step.do === "ready") return (this.current = new Waiting(ONE_CLAP));
    if (step.do !== "play") return (this.current = undefined);
    return (this.current = new OneOf(this.cards.map(({ passage }) => passage), { right: step.card, gone: step.gone, tempo: step.rhythm.tempo, time }));
  }

  /** As in `RhythmRepetition`. */
  setTooSoft(): void {
    this.isTooSoft = true;
  }

  /** The changes are those of a rhythm. "Same again", "more help" and "offer": it was another card, or none, and we are sure of it. */
  hear(news: News): RhythmChange | undefined {
    const { current, now } = this;
    if (news.what !== "end" || current === undefined) return undefined;
    this.current = undefined;
    if (current instanceof Waiting) {
      if (news.ending.open.length > 0) return "stopped";
      now.at = "play";
      return "ready";
    }
    if (!current.isOver) return "stopped";
    const { chosen } = news.ending;
    const { heard } = current;
    if (chosen === now.order[now.found]) return this.onFound();
    if (this.isTooSoft) return "too soft";
    if (heard.length === 0) {
      now.at = "ready";
      return "not heard";
    }
    if (chosen !== undefined || heard.every(({ source }) => source !== "microphone")) {
      now.unsure = 0;
      return this.onMiss(chosen);
    }
    now.unsure++;
    now.trouble = "unclear";
    // It costs nothing, but whoever cannot clap any of the three gets the same help.
    if (this.onMiss(undefined) === "offer" || now.unsure >= MOST_UNSURE) now.at = "offer";
    return "not sure";
  }

  /** After the offer. */
  goOn(): void {
    if (this.now.at !== "offer") return;
    Object.assign(this.now, { at: "play", unsure: 0, trouble: undefined });
  }

  /** Only for an adult. */
  skip(): void {
    this.current = undefined;
    this.onFound();
  }

  private onFound(): "phrase won" | "all won" {
    const { order, found } = this.now;
    this.now = { order, found: Math.min(order.length, found + 1), misses: 0, gone: [], at: "play", unsure: 0 };
    return found + 1 >= order.length ? "all won" : "phrase won";
  }

  private onMiss(chosen: number | undefined): "same again" | "more help" | "offer" {
    const { now } = this;
    const right = now.order[now.found];
    now.misses++;
    const isDue = now.gone.length < GOES_AFTER.filter((misses) => now.misses >= misses).length;
    const others = this.cards.map((_, i) => i).filter((i) => i !== right && !now.gone.includes(i));
    if (isDue && others.length > 0) now.gone.push(others.find((i) => i === chosen) ?? others[0]);
    if (now.misses >= OFFER_AFTER && (now.misses - OFFER_AFTER) % OFFER_AGAIN === 0) {
      now.at = "offer";
      return "offer";
    }
    return isDue ? "more help" : "same again";
  }
}

/**
 * The game knocks one rhythm, and the answer is judged by all cards at the same time. Which one it was is only told at the end, as
 * `Ending.chosen`; until then, only that something was clapped.
 */
export class OneOf implements Try {
  readonly kind = "echo";
  /** All cards were judged to their end. */
  isOver = false;
  /** The claps after the knocking, also those which nobody expected. */
  heard: Played[] = [];
  private readonly right: number;
  /** So many claps has the right card. */
  private readonly count: number;
  private readonly echoes: ReadonlyMap<number, Echo>;
  private readonly endings = new Map<number, Ending>();
  private tell: Tell = () => {};
  /** From here on, a clap is one for the answer. */
  private from = Infinity;
  private early: Played[] = [];

  constructor(cards: readonly Rhythm["passage"][], { right, gone, tempo, time }: { right: number; gone: readonly number[]; tempo: number; time: TimeRule }) {
    this.right = right;
    this.count = cards[right].notes.length;
    this.echoes = new Map(cards.flatMap((answer, i) => (gone.includes(i) ? [] : [[i, new Echo({ sounds: cards[right], answer, tempo, answered: "in time", time, leastCountIn: LEAST_COUNT_IN })] as const])));
  }

  start(seconds: number, tell: Tell): void {
    this.tell = tell;
    for (const [i, echo] of this.echoes) echo.start(seconds, (news) => this.onNews(i, news));
  }

  add(played: Played): void {
    for (const echo of this.echoes.values()) echo.add(played);
    if (this.from === Infinity) this.early.push(played);
    else this.show(played);
  }

  addUnclear(seconds: number): void {
    for (const echo of this.echoes.values()) echo.addUnclear(seconds);
  }

  addLost(from: number, to: number): void {
    for (const echo of this.echoes.values()) echo.addLost(from, to);
  }

  setQuiet(seconds: number): void {
    for (const echo of this.echoes.values()) echo.setQuiet(seconds);
  }

  retime(): void {
    for (const echo of this.echoes.values()) echo.retime();
  }

  advance(complete: number): void {
    for (const echo of [...this.echoes.values()]) echo.advance(complete);
    if (!this.isOver && this.endings.size === this.echoes.size) this.end();
  }

  stop(): void {
    if (this.isOver) return;
    for (const echo of this.echoes.values()) echo.stop();
    this.tell({ what: "end", ending: { ...this.endings.get(this.right)!, verdicts: [], won: false } });
  }

  private onNews(card: number, news: News): void {
    if (news.what === "end") this.endings.set(card, news.ending);
    // The beat is the same for all.
    if (card !== this.right || news.what === "verdict" || news.what === "end") return;
    this.tell(news);
    if (news.what !== "beat") return;
    this.from = news.beat.secondsAt(-0.5);
    for (const played of this.early.splice(0)) this.show(played);
  }

  /** NOTE: Of the microphone, also what is hardly a clap is told. */
  private show(played: Played): void {
    if (played.seconds < this.from || played.certainty < CLAP_CERTAINTY) return;
    this.heard.push(played);
    this.tell({ what: "played", played });
  }

  /**
   * With only one card left, there is nothing to choose, and its rhythm was won before. So about as many claps are enough, also if they are not
   * in time: else, whoever gets slower and slower would hear for ever that we are not sure.
   */
  private get isEnough(): boolean {
    return this.echoes.size === 1 && Math.abs(this.heard.length - this.count) <= MOST_FLAWS;
  }

  private end(): void {
    this.isOver = true;
    const chosen = cardOf(new Map([...this.endings].map(([card, { verdicts }]) => [card, verdicts])), this.right);
    if (chosen === undefined && this.isEnough) return this.tell({ what: "end", ending: { ...this.endings.get(this.right)!, verdicts: [], won: true, chosen: this.right } });
    const ending = this.endings.get(chosen ?? this.right)!;
    // NOTE: Of claps which fit no card, nothing can be learnt about the delay.
    this.tell({ what: "end", ending: chosen === undefined ? { ...ending, verdicts: [], won: false } : { ...ending, won: chosen === this.right, chosen } });
  }
}

/** Which card was clapped; `undefined`: none, or it could be more than one. */
export function cardOf(all: ReadonlyMap<number, readonly NoteVerdict[]>, right: number): number | undefined {
  const flaws = [...all].map(([card, verdicts]) => ({ card, count: verdicts.filter(({ result }) => result !== "right").length })).sort((a, b) => a.count - b.count);
  const [best, next] = flaws;
  if (best === undefined || best.count > MOST_FLAWS) return undefined;
  return (next?.count ?? Infinity) - best.count >= (best.card === right ? 1 : SURE) ? best.card : undefined;
}

function shuffled(count: number, random: () => number): number[] {
  const all = Array.from({ length: count }, (_, i) => i);
  for (let i = count - 1; i > 0; i--) {
    const j = Math.min(i, Math.floor(random() * (i + 1)));
    [all[i], all[j]] = [all[j], all[i]];
  }
  return all;
}

/** `undefined`: nothing was kept, or it is damaged, or of another number of cards. */
function restored(state: unknown, count: number): WhichOneState | undefined {
  const kept = keptOf(state);
  const numbers = (value: unknown) => (Array.isArray(value) ? value.filter((one): one is number => Number.isInteger(one) && one >= 0 && one < count) : []);
  const order = numbers(kept.order);
  if (order.length !== count || new Set(order).size !== count) return undefined;
  const found = Math.min(count, countOf(kept.found));
  return {
    order,
    found,
    misses: countOf(kept.misses),
    gone: [...new Set(numbers(kept.gone))].filter((card) => card !== order[found]),
    at: (["ready", "offer"] as const).find((one) => one === kept.at) ?? "play",
    unsure: Math.min(MOST_UNSURE, countOf(kept.unsure)),
    trouble: TROUBLES.find((one) => one === kept.trouble),
  };
}
