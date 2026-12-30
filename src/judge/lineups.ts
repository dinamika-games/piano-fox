// The rules of "Fox detective, case 4: the swapped bars" (DESIGN.md, section 3): three witnesses play the same bars, but only one as they are
// written. The child chooses one, hears it once more, and then plays what is written, without a beat. If that witness has played something else, it
// is found out at the first tone where the two differ. So the ear chooses, and playing puts it to the test. The choices are in docs/GAMES.md, "Case 4:
// the swapped bars". Knows no browser.

import type { Played } from "../input/played.ts";
import type { Clues } from "./cases.ts";
import { MOST_UNSURE, type Trouble } from "./doubt.ts";
import { Echo } from "./echo.ts";
import type { Passage } from "./passage.ts";
import { STUCK } from "./repetition.ts";
import type { RoundChange } from "./rounds.ts";
import { endingOf, type News, type Tell, type Try } from "./try.ts";

export interface LineUp {
  /** As an index of `song.phrases`. */
  phrase: number;
  /** What is to be read and played. */
  passage: Passage;
  /** What each witness plays: as many notes as the passage. */
  versions: readonly Passage[];
  /** Which of them is as it is written. */
  truth: number;
}

export interface LineUpsOptions {
  /** So many are to be solved. */
  count: number;
  /** A line-up for the place `number`, from 0 on. `helped`: how often one was not solved here; `last`: the one before. Its name is plain text, to be kept. */
  draw(place: { number: number; helped: number; last?: string }, random: () => number): string;
  /** `undefined`: there is none of this name, e.g., as the song has changed. */
  lineUpOf(name: string): LineUp | undefined;
  /** From 0 to 1, as `Math.random`. */
  random?: () => number;
}

/** With each witness who was found out, the others play slower, but never slower than this, in beats a minute. */
const SLOWER = [1, 0.8, 0.65];
const SLOWEST = 50;
/** After so many riddles which were not solved at this place, one wrong witness is allowed, and after one more both: so everybody gets to the end. */
const KIND_AFTER = 2;
/** In seconds: if nobody is chosen for so long, all play again; at most so many times. */
const REMINDS_AFTER = 15;
const MOST_REMINDERS = 3;

/** Plain data, to be kept with the session of the child. */
export interface LineUpsState {
  /** The places which are not solved yet, in the order in which they come. */
  open: number[];
  /** For each place, how often it was not solved. */
  helped: number[];
  /** The line-up of the first open place. */
  lineUp: string;
  /** The witnesses who were found out. */
  gone: number[];
  /** So many of them have played, one after the other. */
  heard: number;
  /** The one who was chosen. */
  front?: number;
  /** The next key is shown. */
  keys: boolean;
}

export type LineUpStep =
  /** This witness plays, and the child only listens. */
  | { do: "hear"; witness: number }
  /** The game waits until one is chosen. */
  | { do: "choose" }
  /** This one was chosen: it plays once more, and then the child plays what is written. */
  | { do: "play"; witness: number };

export class LineUps {
  private readonly options: LineUpsOptions;
  private readonly random: () => number;
  private now: LineUpsState;
  private current: Try | undefined;
  /** Wrong keys in a row at one note. */
  private wrong = 0;
  /** So many times in a row "not sure". */
  private doubts = 0;
  private doubt: Trouble | undefined;
  private reminders = 0;
  /** Of these witnesses, all have played once. */
  private hasHeardAll = false;

  constructor(options: LineUpsOptions, state?: unknown) {
    this.options = options;
    this.random = options.random ?? Math.random;
    this.now = restored(state, options) ?? this.begun();
  }

  /** `undefined`: all are solved. */
  get lineUp(): LineUp | undefined {
    return this.now.open.length === 0 ? undefined : this.options.lineUpOf(this.now.lineUp);
  }

  get step(): LineUpStep {
    const { heard, front } = this.now;
    if (front !== undefined) return { do: "play", witness: front };
    const witness = this.left[heard];
    return witness === undefined ? { do: "choose" } : { do: "hear", witness };
  }

  /** The witnesses who were not found out yet. */
  get left(): readonly number[] {
    return (this.lineUp?.versions ?? []).map((_, i) => i).filter((i) => !this.now.gone.includes(i));
  }

  /** Who may be chosen now: whoever has not played yet has to wait, as it takes all three to compare. */
  get ready(): readonly number[] {
    const { heard, front } = this.now;
    const { left } = this;
    return this.hasHeardAll || front !== undefined || left.length < (this.lineUp?.versions.length ?? 0) ? left : left.slice(0, heard + 1);
  }

  get progress(): { won: number; of: number } {
    const { count } = this.options;
    return { won: count - this.now.open.length, of: count };
  }

  /** 1: at which height each tone sounds; 2: also which written note it is. What helped the last time is there from the start. */
  get clues(): Clues {
    const { helped, open, gone } = this.now;
    return Math.min(2, (helped[open[0]] ?? 0) + gone.length) as Clues;
  }

  get showKeys(): boolean {
    return this.now.keys;
  }

  /** If all is right now, it is solved. Wrong keys do not matter: this is about the ear, and who reads them finds them in the end. */
  get wins(): boolean {
    const { helped, open, gone } = this.now;
    return gone.length <= Math.max(0, helped[open[0]] - KIND_AFTER + 1);
  }

  get trouble(): Trouble | undefined {
    return this.doubt;
  }

  get state(): LineUpsState {
    return structuredClone(this.now);
  }

  /** From the usual tempo of the song. */
  tempoFor(usual: number): number {
    const slower = usual * SLOWER[Math.min(this.now.gone.length, SLOWER.length - 1)];
    return Math.max(slower, Math.min(usual, SLOWEST));
  }

  /** This witness, or, without a number, all of them once more. Costs nothing. Returns whether it is possible: it has to be one of `ready`. */
  choose(witness?: number): boolean {
    const { left, now } = this;
    if (this.lineUp === undefined) return false;
    if (witness === undefined) {
      if (left.length < 2) return false;
      now.front = undefined;
      now.heard = 0;
    } else {
      if (!this.ready.includes(witness)) return false;
      now.front = witness;
      now.heard = left.length;
    }
    this.begins();
    return true;
  }

  /** `usual`: the tempo of the song. `listens`: a try in which the game plays this, and nobody is judged. */
  newTry(usual: number, listens: (sounds: Passage, tempo: number, isFirst: boolean) => Try): Try | undefined {
    const { lineUp, step } = this;
    if (lineUp === undefined) return (this.current = undefined);
    if (step.do === "choose") return (this.current = new Choosing(this.reminders < MOST_REMINDERS ? REMINDS_AFTER : Infinity));
    const tempo = this.tempoFor(usual);
    const sounds = lineUp.versions[step.witness];
    return (this.current = step.do === "hear" ? listens(sounds, tempo, this.now.heard === 0) : new Test(lineUp, step.witness, tempo));
  }

  /** All news of the try. "More help": a witness was found out. */
  hear(news: News): RoundChange | "more help" | "heard" | undefined {
    if (news.what === "verdict") return this.judge(news);
    if (news.what !== "end") return undefined;
    const { current, now } = this;
    this.begins();
    if (current instanceof Test) {
      if (current.isFoundOut && now.front !== undefined) {
        now.gone.push(now.front);
        now.front = undefined;
        now.heard = this.left.length;
        // Nothing is left to choose.
        if (this.left.length === 1) [now.front] = this.left;
        this.reminders = 0;
        return "more help";
      }
      return news.ending.open.length > 0 ? "stopped" : this.onSolved();
    }
    if (current instanceof Choosing) {
      if (!current.isOver) return "stopped";
      this.reminders++;
      now.heard = 0;
      return "heard";
    }
    if (news.ending.open.length > 0) return "stopped";
    now.heard++;
    if (now.heard >= this.left.length) this.hasHeardAll = true;
    return "heard";
  }

  /** Only for an adult. */
  skip(): void {
    this.now.open.shift();
    this.drawNext();
  }

  private judge({ verdict: { result, doubt } }: News & { what: "verdict" }): RoundChange | undefined {
    const { now } = this;
    this.doubts = result === "not sure" ? this.doubts + 1 : 0;
    if (result === "not sure") {
      if (this.doubts !== MOST_UNSURE) return undefined;
      this.doubt = doubt?.why ?? "unclear";
      return "hard to hear";
    }
    this.doubt = undefined;
    if (result === "wrong") {
      this.wrong++;
      if (now.keys || this.wrong < STUCK) return undefined;
      now.keys = true;
      return "show keys";
    }
    this.wrong = 0;
    if (!now.keys) return undefined;
    // It was only for this note.
    now.keys = false;
    return "less help";
  }

  private begins(): void {
    this.wrong = this.doubts = 0;
    this.doubt = undefined;
  }

  private onSolved(): "won" | "all won" | "helped" {
    const { wins, now } = this;
    const [place] = now.open;
    now.open.shift();
    if (!wins) {
      now.helped[place]++;
      now.open.push(place);
    }
    this.drawNext();
    return !wins ? "helped" : now.open.length === 0 ? "all won" : "won";
  }

  private begun(): LineUpsState {
    const open = Array.from({ length: this.options.count }, (_, i) => i);
    return { open, helped: open.map(() => 0), lineUp: this.options.draw({ number: 0, helped: 0 }, this.random), gone: [], heard: 0, keys: false };
  }

  private drawNext(): void {
    const { open, helped, lineUp: last } = this.now;
    this.reminders = 0;
    this.hasHeardAll = false;
    const lineUp = open.length === 0 ? last : this.options.draw({ number: open[0], helped: helped[open[0]], last }, this.random);
    this.now = { open, helped, lineUp, gone: [], heard: 0, keys: false };
  }
}

/** The game waits for the choice, which does not come from here. What is played meanwhile is only told. After so many seconds, it ends by itself. */
export class Choosing implements Try {
  readonly kind = "free";
  isOver = false;
  private readonly most: number;
  private tell: Tell = () => {};
  private since = 0;
  private time = 0;
  private coming: Played[] = [];
  private ended = false;

  constructor(most: number) {
    this.most = most;
  }

  start(seconds: number, tell: Tell): void {
    this.tell = tell;
    this.since = this.time = seconds;
  }

  add(played: Played): void {
    if (played.seconds >= this.since) this.coming.push(played);
  }

  addUnclear(): void {}

  addLost(): void {}

  setQuiet(): void {}

  advance(complete: number): void {
    if (this.ended) return;
    this.time = Math.max(this.time, complete);
    const ready = this.coming.filter(({ seconds }) => seconds <= complete);
    this.coming = this.coming.filter(({ seconds }) => seconds > complete);
    for (const played of ready) this.tell({ what: "played", played });
    if (this.time - this.since < this.most) return;
    this.isOver = true;
    this.stop();
  }

  stop(): void {
    if (this.ended) return;
    this.ended = true;
    this.tell({ what: "end", ending: endingOf([], [], this.time) });
  }
}

/** The witness who was chosen plays, and then the child plays what is written. A false witness is found out where the two differ first. */
class Test implements Try {
  readonly kind = "echo";
  isFoundOut = false;
  private readonly echo: Echo;
  private readonly sounds: Passage;
  /** The number of the first note which the witness has played otherwise; -1: all is as it is written. */
  private readonly differsAt: number;

  constructor({ passage, versions }: LineUp, witness: number, tempo: number) {
    this.sounds = versions[witness];
    this.differsAt = firstOther(passage, this.sounds);
    this.echo = new Echo({ sounds: this.sounds, answer: passage, tempo, answered: "waiting", early: true });
  }

  start(seconds: number, tell: Tell): void {
    this.echo.start(seconds, (news) => {
      tell(news);
      if (news.what !== "verdict" || this.isFoundOut || news.verdict.note?.index !== this.differsAt) return;
      const { result, played } = news.verdict;
      // Whoever plays what the witness has played believes it, too.
      const own = this.sounds.notes[this.differsAt].keys as readonly number[];
      if (result !== "right" && !(result === "wrong" && played.some(({ what }) => what !== "clap" && own.includes(what)))) return;
      this.isFoundOut = true;
      this.echo.stop();
    });
  }

  add(played: Played): void {
    this.echo.add(played);
  }

  addUnclear(seconds: number): void {
    this.echo.addUnclear(seconds);
  }

  addLost(from: number, to: number): void {
    this.echo.addLost(from, to);
  }

  setQuiet(seconds: number): void {
    this.echo.setQuiet(seconds);
  }

  advance(complete: number): void {
    this.echo.advance(complete);
  }

  stop(): void {
    this.echo.stop();
  }
}

/** -1: there is none. Beats are not exact. */
export const firstOther = ({ notes }: Passage, { notes: others }: Passage): number =>
  notes.findIndex(({ start, keys }, i) => Math.abs(others[i].start - start) > 1e-6 || String(others[i].keys) !== String(keys));

/** Whatever is damaged begins anew. */
function restored(state: unknown, { count, lineUpOf }: LineUpsOptions): LineUpsState | undefined {
  const { open, helped, lineUp: name, gone, heard, front, keys } = (typeof state === "object" && state !== null ? state : {}) as Partial<Record<keyof LineUpsState, unknown>>;
  const isCount = (one: unknown): one is number => Number.isInteger(one) && (one as number) >= 0;
  if (!Array.isArray(open) || new Set(open).size !== open.length || !open.every((one) => isCount(one) && one < count)) return undefined;
  if (!Array.isArray(helped) || helped.length !== count || !helped.every(isCount) || typeof name !== "string") return undefined;
  const lineUp = lineUpOf(name);
  if (open.length > 0 && lineUp === undefined) return undefined;
  // NOTE: The true one never goes away, or there would be no way on.
  const isWitness = (one: unknown): one is number => isCount(one) && one < (lineUp?.versions.length ?? 0);
  const isGood = Array.isArray(gone) && new Set(gone).size === gone.length && gone.every((one) => isWitness(one) && one !== lineUp?.truth) && isCount(heard);
  const kept: LineUpsState = { open: [...open], helped: [...helped], lineUp: name, gone: isGood ? [...gone] : [], heard: isGood ? heard : 0, keys: keys === true };
  return isGood && isWitness(front) && !gone.includes(front) ? { ...kept, front } : kept;
}
