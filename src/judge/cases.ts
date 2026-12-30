// The rules of "Fox detective" (DESIGN.md, section 3), for all cases which are answered on the keys: the game sounds a riddle, and the child plays
// the answer, without a beat. A wrong suspicion costs nothing: the same sounds again, slower. But who needed one has perhaps only tried one key after
// the other, so then the thief slips away, and later another riddle comes in its place. The choices are in docs/GAMES.md. Knows no browser.

import { MOST_UNSURE, type Trouble } from "./doubt.ts";
import type { Passage } from "./passage.ts";
import type { RoundChange } from "./rounds.ts";
import type { News } from "./try.ts";

export interface Riddle {
  /** As an index of `song.phrases`. */
  phrase: number;
  /** What is to be read. */
  passage: Passage;
  /** What the witness plays: the same notes with other keys, so that one sees what sounds. */
  sounds: Passage;
  /** What it plays instead from the first clue on, if that helps more. */
  told?: Passage;
  /** What the child has to play; each note is one of the passage. */
  answer: Passage;
}

export interface CasesOptions {
  /** So many are to be solved. */
  count: number;
  /** A riddle for the place `number`, from 0 on. `helped`: how often one slipped away here; `last`: the riddle before. Its name is plain text, to be kept. */
  draw(place: { number: number; helped: number; last?: string }, random: () => number): string;
  /** `undefined`: there is none of this name, e.g., as the song has changed. */
  riddleOf(name: string): Riddle | undefined;
  /** From 0 to 1, as `Math.random`. */
  random?: () => number;
  /** So many wrong keys cost nothing, as where one looks for a tone on the keys; 0 if it is not given. */
  tries?: number;
}

/**
 * What the game shows besides the notes:
 * - 0: nothing, the ear alone finds it
 * - 1: at which height each tone sounds
 * - 2: where the thief is; what is left is to read the note
 */
export type Clues = 0 | 1 | 2;

/** The next help comes after so many wrong suspicions. */
const HELPS_AFTER = 2;
/** The witness gets slower and slower, but never slower than this, in beats a minute: then one could not follow the tune any more. */
const SLOWER = [1, 0.8, 0.65];
const SLOWEST = 50;

/** Plain data, to be kept with the session of the child. */
export interface CasesState {
  /** The places which are not solved yet, in the order in which they come. */
  open: number[];
  /** For each place, how often a thief slipped away. */
  helped: number[];
  /** The riddle of the first open place, and the wrong suspicions at it. */
  riddle: string;
  wrong: number;
}

export class Cases {
  private readonly options: CasesOptions;
  private readonly random: () => number;
  private now: CasesState;
  /** So many times in a row "not sure". */
  private doubts = 0;
  private doubt: Trouble | undefined;

  constructor(options: CasesOptions, state?: unknown) {
    this.options = options;
    this.random = options.random ?? Math.random;
    this.now = restored(state, options) ?? this.begun();
  }

  /** `undefined`: all are solved. */
  get riddle(): Riddle | undefined {
    const riddle = this.now.open.length === 0 ? undefined : this.options.riddleOf(this.now.riddle);
    return riddle?.told === undefined || this.clues === 0 ? riddle : { ...riddle, sounds: riddle.told };
  }

  get progress(): { won: number; of: number } {
    const { count } = this.options;
    return { won: count - this.now.open.length, of: count };
  }

  get clues(): Clues {
    return Math.min(2, this.help) as Clues;
  }

  /** The last help: the key itself. */
  get showKeys(): boolean {
    return this.help > 2;
  }

  /** If the next answer is right, it is solved. Who finds it by the ear or by the eye does it at once; with the thief shown from the start, there is only a note to read, so one slip is allowed. */
  get wins(): boolean {
    const { helped, wrong, open } = this.now;
    return wrong <= (helped[open[0]] >= 2 ? 1 : (this.options.tries ?? 0));
  }

  get trouble(): Trouble | undefined {
    return this.doubt;
  }

  get state(): CasesState {
    return structuredClone(this.now);
  }

  /** From the usual tempo of the riddle. */
  tempoFor(usual: number): number {
    const slower = usual * SLOWER[Math.min(this.now.wrong, SLOWER.length - 1)];
    return Math.max(slower, Math.min(usual, SLOWEST));
  }

  hear(news: News): RoundChange | "more help" | undefined {
    const { now } = this;
    if (news.what === "verdict") {
      const { result, doubt } = news.verdict;
      this.doubts = result === "not sure" ? this.doubts + 1 : 0;
      if (result === "not sure") {
        if (this.doubts !== MOST_UNSURE) return undefined;
        this.doubt = doubt?.why ?? "unclear";
        return "hard to hear";
      }
      this.doubt = undefined;
      if (result !== "wrong") return undefined;
      const { showKeys } = this;
      now.wrong++;
      return this.showKeys && !showKeys ? "show keys" : "more help";
    }
    if (news.what !== "end") return undefined;
    this.doubts = 0;
    this.doubt = undefined;
    // Whoever only made a break finds the same riddle again.
    if (news.ending.open.length > 0) return "stopped";
    const { wins } = this;
    const [place] = now.open;
    now.open.shift();
    if (!wins) {
      now.helped[place]++;
      now.open.push(place);
    }
    this.drawNext();
    return !wins ? "helped" : now.open.length === 0 ? "all won" : "won";
  }

  /** Only for an adult. */
  skip(): void {
    this.now.open.shift();
    this.drawNext();
  }

  /** What helped the last time is there from the start. The key itself only comes when it is needed again, as nothing is solved with it. */
  private get help(): number {
    const { helped, open, wrong } = this.now;
    return Math.min(2, helped[open[0]] ?? 0) + Math.floor(wrong / HELPS_AFTER);
  }

  private begun(): CasesState {
    const open = Array.from({ length: this.options.count }, (_, i) => i);
    return { open, helped: open.map(() => 0), riddle: this.options.draw({ number: 0, helped: 0 }, this.random), wrong: 0 };
  }

  private drawNext(): void {
    const { open, helped, riddle } = this.now;
    this.now.wrong = 0;
    if (open.length > 0) this.now.riddle = this.options.draw({ number: open[0], helped: helped[open[0]], last: riddle }, this.random);
  }
}

/** Whatever is damaged begins anew. */
function restored(state: unknown, { count, riddleOf }: CasesOptions): CasesState | undefined {
  const { open, helped, riddle, wrong } = (typeof state === "object" && state !== null ? state : {}) as Partial<Record<keyof CasesState, unknown>>;
  const isCount = (one: unknown): one is number => Number.isInteger(one) && (one as number) >= 0;
  const isUsable =
    Array.isArray(open) && new Set(open).size === open.length && open.every((one) => isCount(one) && one < count) &&
    Array.isArray(helped) && helped.length === count && helped.every(isCount) &&
    typeof riddle === "string" && (open.length === 0 || riddleOf(riddle) !== undefined) && isCount(wrong);
  return isUsable ? { open: [...open], helped: [...helped], riddle, wrong } : undefined;
}
