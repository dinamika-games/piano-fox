// The rules of "Echo valley" (DESIGN.md, section 3): the game calls a few tones, and the child plays them back from the first one on, without a
// beat. Only the keys count. At a wrong key the call comes again, slower and with more help, and the child begins anew. Who needed more than one
// slip gets a shorter call in its place later. When all was right, it sounds once more, and the notes are there. The choices are in docs/GAMES.md.
// Knows no browser.

import type { Clues } from "./cases.ts";
import { MOST_UNSURE, type Trouble } from "./doubt.ts";
import type { Passage } from "./passage.ts";
import type { RoundChange } from "./rounds.ts";
import type { News, NoteVerdict } from "./try.ts";

export interface Motif {
  /** As an index of `song.phrases`. */
  phrase: number;
  passage: Passage;
}

export interface EchoesOptions {
  /** So many are to be echoed. */
  count: number;
  /** All keys which may be asked for. */
  keys: readonly number[];
  /** A motif for the place `number`, from 0 on. `helped`: how often the child needed help here; `past`: what was called already. Its name is plain text, to be kept. */
  draw(place: { number: number; helped: number; past: readonly string[] }, random: () => number): string;
  /** `undefined`: there is none of this name, e.g., as the song has changed. */
  motifOf(name: string): Motif | undefined;
  /** From 0 to 1, as `Math.random`. */
  random?: () => number;
}

/** The call gets slower after each miss, but never slower than this, in beats a minute: then one could not follow the tune any more. */
const SLOWER = [1, 0.8, 0.65];
const SLOWEST = 50;
/** One slip is allowed from so many tones on: two tones one could guess, as the first one is shown. */
const LONG = 3;
/** With all help but the keys themselves. */
const MOST_CLUES = 2;

/** Plain data, to be kept with the session of the child. */
export interface EchoesState {
  /** The places which are not won yet, in the order in which they come. */
  open: number[];
  /** For each place, how often help was needed. */
  helped: number[];
  /** What is called at the first open place, and the misses at it. */
  motif: string;
  wrong: number;
  /** What was called before. */
  past: string[];
  /** This one was right just now, and still has to sound with its notes. */
  sings?: string;
}

export class Echoes {
  private readonly options: EchoesOptions;
  private readonly random: () => number;
  private now: EchoesState;
  /** So many times in a row "not sure". */
  private doubts = 0;
  private doubt: Trouble | undefined;
  /** In this try, something was not clear, so a wrong key may be a right one which comes later. */
  private isDoubtful = false;
  private hasMissed = false;
  private excused: NoteVerdict | undefined;
  /** At this motif, the child has once begun anew by itself. */
  private hasBegunAnew = false;

  constructor(options: EchoesOptions, state?: unknown) {
    this.options = options;
    this.random = options.random ?? Math.random;
    this.now = restored(state, options) ?? this.begun();
  }

  /** What is to be echoed; `undefined`: all are won. */
  get motif(): Motif | undefined {
    return this.now.open.length === 0 ? undefined : this.options.motifOf(this.now.motif);
  }

  /** What was right just now: the game plays it, and shows its notes. It comes before `motif`. */
  get sings(): Motif | undefined {
    return this.now.sings === undefined ? undefined : this.options.motifOf(this.now.sings);
  }

  get progress(): { won: number; of: number } {
    const { count } = this.options;
    return { won: count - this.now.open.length, of: count };
  }

  /** 1: how high each tone is; 2: also which keys are needed. The first key is always shown, as nobody can guess it. */
  get clues(): Clues {
    return Math.min(MOST_CLUES, this.help) as Clues;
  }

  /** The last help: each key in its turn. */
  get showKeys(): boolean {
    return this.help > MOST_CLUES;
  }

  /** If all is right now, it is won. */
  get wins(): boolean {
    const { helped, wrong, open } = this.now;
    const maySlip = (this.motif?.passage.notes.length ?? 0) >= LONG || helped[open[0]] >= MOST_CLUES;
    return wrong <= (maySlip ? 1 : 0);
  }

  get trouble(): Trouble | undefined {
    return this.doubt;
  }

  get state(): EchoesState {
    return structuredClone(this.now);
  }

  /** From the usual tempo of the song. */
  tempoFor(usual: number): number {
    const slower = usual * SLOWER[Math.min(this.now.wrong, SLOWER.length - 1)];
    return Math.max(slower, Math.min(usual, SLOWEST));
  }

  isExcused(verdict: NoteVerdict): boolean {
    return verdict.result === "not sure" || verdict === this.excused;
  }

  hear(news: News): RoundChange | "more help" | "heard" | undefined {
    if (news.what === "verdict") return this.judge(news.verdict);
    if (news.what !== "end") return undefined;
    const { now, hasMissed } = this;
    const isComplete = news.ending.open.length === 0;
    this.isDoubtful = this.hasMissed = false;
    if (now.sings !== undefined) {
      if (!isComplete) return this.unlessOver("stopped");
      now.sings = undefined;
      return this.unlessOver("heard");
    }
    if (!isComplete) return hasMissed ? "more help" : "stopped";
    const { wins } = this;
    const [place] = now.open;
    now.sings = now.motif;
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
    if (this.now.sings !== undefined) this.now.sings = undefined;
    else {
      this.now.open.shift();
      this.drawNext();
    }
  }

  private judge(verdict: NoteVerdict): "hard to hear" | undefined {
    const { now } = this;
    const { result, doubt, note, played } = verdict;
    if (result === "not sure") {
      this.isDoubtful = true;
      if (++this.doubts !== MOST_UNSURE) return undefined;
      this.doubt = doubt?.why ?? "unclear";
      return "hard to hear";
    }
    if (result !== "wrong") {
      if (!this.isDoubtful) this.doubts = 0;
      this.doubt = undefined;
      return undefined;
    }
    // Whoever has lost the thread begins again with the first tone, without waiting for the call.
    const [first] = this.motif?.passage.notes ?? [];
    const beginsAnew = !this.hasBegunAnew && note !== undefined && note.index > 0 && played.length > 0 && played.every(({ what }) => what !== "clap" && (first?.keys as readonly number[]).includes(what));
    if (beginsAnew) this.hasBegunAnew = true;
    if (beginsAnew || this.isDoubtful) this.excused = verdict;
    else {
      this.doubts = 0;
      this.doubt = undefined;
      this.hasMissed = true;
      now.wrong++;
    }
    return undefined;
  }

  /** NOTE: When all is won, nothing is to be kept any more, or the finished game would be there the next time. */
  private unlessOver<Change>(change: Change): Change | undefined {
    return this.now.open.length === 0 ? undefined : change;
  }

  /** After the first miss, the call is only slower. What helped the last time is there from the start. */
  private get help(): number {
    const { helped, open, wrong } = this.now;
    return Math.min(MOST_CLUES, helped[open[0]] ?? 0) + Math.max(0, wrong - 1);
  }

  private begun(): EchoesState {
    const open = Array.from({ length: this.options.count }, (_, i) => i);
    return { open, helped: open.map(() => 0), motif: this.options.draw({ number: 0, helped: 0, past: [] }, this.random), wrong: 0, past: [] };
  }

  private drawNext(): void {
    const { now } = this;
    now.wrong = 0;
    this.hasBegunAnew = false;
    now.past.push(now.motif);
    if (now.open.length > 0) now.motif = this.options.draw({ number: now.open[0], helped: now.helped[now.open[0]], past: now.past }, this.random);
  }
}

/** Whatever is damaged begins anew, as does a game which was won. */
function restored(state: unknown, { count, motifOf }: EchoesOptions): EchoesState | undefined {
  const { open, helped, motif, wrong, past, sings } = (typeof state === "object" && state !== null ? state : {}) as Partial<Record<keyof EchoesState, unknown>>;
  const isCount = (one: unknown): one is number => Number.isInteger(one) && (one as number) >= 0;
  const isUsable =
    Array.isArray(open) && open.length > 0 && new Set(open).size === open.length && open.every((one) => isCount(one) && one < count) &&
    Array.isArray(helped) && helped.length === count && helped.every(isCount) &&
    typeof motif === "string" && motifOf(motif) !== undefined && isCount(wrong) &&
    Array.isArray(past) && past.every((one) => typeof one === "string");
  if (!isUsable) return undefined;
  const kept: EchoesState = { open: [...open], helped: [...helped], motif, wrong, past: [...past] };
  return typeof sings === "string" && motifOf(sings) !== undefined ? { ...kept, sings } : kept;
}
