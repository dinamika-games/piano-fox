// The rules of "Snowed tracks" (DESIGN.md, section 3): some notes lie under the snow by the time when they are to be played, so one has to
// have looked at them before. Whoever has not looked waits until the snow melts, reads the note then, and goes on; but too often in a piece, and
// it comes again later, with less snow. All else is as in `Rounds`. Why so: docs/GAMES.md, "Snowed tracks". Knows no browser.

import type { Song } from "../music/song.ts";
import type { Passage } from "./passage.ts";
import { type Round, type RoundChange, Rounds, type RoundsState } from "./rounds.ts";
import type { News } from "./try.ts";

/**
 * What lies under the snow besides what was played. It falls when the note before was struck.
 * - 0: nothing
 * - 1: every other note, when it is to be played
 * - 2: each note, when it is to be played
 * - 3: also the one after it
 */
export type Snow = 0 | 1 | 2 | 3;

/** In seconds: when the child waits so long at a snowed note, the snow melts. */
export const MELTS_AFTER = 8;
/** In seconds: a strike so much later still counts as by heart. The picture hears of the last strike 0.3 s later, and the snow needs a moment to melt. */
const SPARE = 1.2;
/** So often in a piece the snow may melt, as anybody hesitates once. */
const MAY_MELT = 1;
/** Only wrong keys lead so far, as from the third time on there is no snow any more. */
const KEYS_AFTER = 4;

/** Whether this note lies under the snow, while that one is to be played. The first one never does, so nobody has to hurry before it. */
export function isUnder(index: number, asked: number, snow: Snow): boolean {
  if (asked < 1 || index < asked) return false;
  return index === asked ? snow > 1 || (snow === 1 && index % 2 === 1) : snow === 3 && index === asked + 1;
}

export interface SnowedPiece {
  /** One phrase, and nothing else. */
  song: Song;
  passage: Passage;
}

export interface SnowOptions {
  /** For each piece of the game, how much snow falls at first. */
  snow: readonly Snow[];
  /** All keys which may be asked for. */
  keys: readonly number[];
  /** The names of the pieces, as many as in `snow`. */
  draw(random: () => number): string[];
  pieceOf(name: string): SnowedPiece | undefined;
  /** From 0 to 1, as `Math.random`. */
  random?: () => number;
}

/** Plain data, to be kept with the session of the child. */
export interface SnowState {
  rounds: RoundsState;
  pieces: string[];
}

export class SnowedPieces {
  private readonly names: readonly string[];
  private readonly pieces: readonly SnowedPiece[];
  private readonly amounts: readonly Snow[];
  private readonly rounds: Rounds;
  /** When the last note was right. */
  private last: number | undefined;
  /** At the present note, the snow is gone: after a wrong key, or as we did not hear well. */
  private isBare = false;
  private melted = 0;

  constructor({ snow, draw, pieceOf, random = Math.random }: SnowOptions, state?: unknown) {
    const { rounds, pieces } = (typeof state === "object" && state !== null ? state : {}) as Partial<Record<keyof SnowState, unknown>>;
    const isKept = Array.isArray(pieces) && pieces.length === snow.length && pieces.every((name) => typeof name === "string" && pieceOf(name) !== undefined);
    this.amounts = snow;
    this.names = isKept ? [...pieces] : draw(random);
    this.pieces = this.names.map((name) => pieceOf(name)!);
    // NOTE: With other pieces, what was won of the old ones does not count.
    this.rounds = new Rounds(this.pieces.map(({ passage }) => passage), isKept ? rounds : undefined, { keysAfter: KEYS_AFTER });
  }

  get step(): Round {
    return this.rounds.step;
  }

  get song(): Song | undefined {
    const { step } = this;
    return step.do === "done" ? undefined : this.pieces[step.phrase].song;
  }

  /** Each time the piece went wrong, there is less. Where the keys are shown, nobody has to look ahead. */
  get snow(): Snow {
    const { step } = this;
    if (step.do !== "ask" || step.showKeys) return 0;
    return Math.max(0, this.amounts[step.phrase] - this.rounds.state.helped[step.phrase]) as Snow;
  }

  get progress(): { won: number; of: number } {
    return { won: this.pieces.length - this.rounds.state.open.length, of: this.pieces.length };
  }

  get state(): SnowState {
    return { rounds: this.rounds.state, pieces: [...this.names] };
  }

  hear(news: News): RoundChange | undefined {
    if (news.what === "verdict") {
      const { result, note, seconds } = news.verdict;
      if (result !== "right") this.isBare = true;
      else {
        const wasUnder = note !== undefined && !this.isBare && isUnder(note.index, note.index, this.snow);
        if (wasUnder && this.last !== undefined && seconds - this.last > MELTS_AFTER + SPARE) this.melted++;
        this.last = seconds;
        this.isBare = false;
      }
    }
    if (news.what !== "end") return this.rounds.hear(news);
    const won = news.ending.won && this.melted <= MAY_MELT;
    this.last = undefined;
    this.isBare = false;
    this.melted = 0;
    return this.rounds.hear({ ...news, ending: { ...news.ending, won } });
  }

  goOn(): void {
    this.rounds.goOn();
  }

  skip(): void {
    this.rounds.skip();
  }
}
