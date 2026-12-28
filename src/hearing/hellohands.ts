// The part of "Hello, hands!" (DESIGN.md, section 9) which needs no browser: how loud the
// child claps, from four claps, and what to do when it later claps more softly.
//
// The claps are found by their sound alone, whatever level is known. So somebody who talks
// could be taken for the child. Against that, nothing else nearly as loud may be heard between
// the four claps: a voice also makes other sounds, as loud as those which resemble a clap.
// The level is the median of the four, so that a single odd one hardly moves it (Hampel, 1974).
//
// `docs/CLAPS.md` has what we measured, `docs/REFERENCES.md` has the work.

import { type ClapLevel, PAUSE, type SoundHeard, soundsLikeClap } from "./clapfinder.ts";
import { median } from "./tuning.ts";

const ASKED_CLAPS = 4;
/** So many are enough once it is quiet again, as now and then the detector misses one. */
const LEAST_CLAPS = 3;

/** Why we ask again, or went on without a level. */
export type HandsProblem =
  /** Not a single clap. */
  | "nothing"
  /** Too few in a row. */
  | "few"
  /** Something else was heard, such as talking. */
  | "other"
  /** They hardly stand out from what was heard before each, so some will be missed. */
  | "soft"
  /** More than the microphone can take, so they are at least as loud as measured. */
  | "loud"
  | "uneven";

export interface HandsLevel extends ClapLevel {
  /** It can be used, but this did not get better in all tries. */
  but?: "soft" | "loud";
}

export type HelloHandsState =
  /** `claps` were heard of the four; `again` tells why it is not the first try. */
  | { state: "asking"; claps: number; again?: HandsProblem }
  | { state: "done"; level: HandsLevel }
  /** The game goes on without a level, and says so. */
  | { state: "failed"; problem: HandsProblem };

const MOST_TRIES = 3;
/** Seconds for each try, if it does not end before; if a clap was just heard, `LONGEST_GAP` more. */
const TRY_SECONDS = 10;
/** Claps further apart do not belong together. */
const LONGEST_GAP = 2;
/** What is so many dB softer than the claps, or more, may be heard between them. */
const OTHER_SOFTER = 10;
/**
 * So many dB, the claps have to stand out from what was before each. In our trial, 1 clap in 70 was
 * missed at 21 to 24 dB above the noise, 1 in 14 at 18 to 21, and 1 in 6 at 15 to 18.
 */
const LEAST_ABOVE = 18;
/** So many dB may lie between the softest clap and the loudest. */
const MOST_SPREAD = 15;
/** From here on, a sample is at the limit of the microphone. */
const LIMIT = 0.97;

export class HelloHands {
  private tries = 0;
  private heardOther = false;
  private heardClap = false;
  /** Of this try; undefined until we know the time. */
  private until: number | undefined;
  private since = -Infinity;
  /** The claps in a row, and what else was heard since the first of them. */
  private row: SoundHeard[] = [];
  private others: SoundHeard[] = [];
  state: HelloHandsState = { state: "asking", claps: 0 };

  /** Everything which the finder tells, in the order of time. Gives the new `state`. */
  add(sound: SoundHeard): HelloHandsState {
    if (this.state.state !== "asking" || sound.seconds < this.since) return this.state;
    if (sound.seconds - this.lastClap < PAUSE) return this.state;
    // The row may have ended since we last heard of the time.
    this.endRow(sound.seconds);
    if (this.state.state !== "asking") return this.state;
    if (!soundsLikeClap(sound)) {
      this.heardOther = true;
      this.others.push(sound);
      return this.state;
    }
    if (this.row.length === 0) this.others = [];
    this.heardClap = true;
    this.row.push(sound);
    if (this.row.length === ASKED_CLAPS) return this.judge(sound.seconds);
    this.state = { ...this.state, claps: this.row.length };
    return this.state;
  }

  /** Until when all is known which was heard, some times a second: nobody has to wait for ever. */
  setHeardUntil(seconds: number): HelloHandsState {
    if (this.state.state !== "asking") return this.state;
    if (this.until === undefined) {
      this.since = seconds;
      this.until = seconds + TRY_SECONDS;
    }
    this.endRow(seconds);
    if (this.state.state !== "asking" || seconds < this.until || this.row.length > 0) return this.state;
    return this.askAgain(this.heardOther ? "other" : this.heardClap ? "few" : "nothing", seconds);
  }

  private get lastClap(): number {
    return this.row.at(-1)?.seconds ?? -Infinity;
  }

  /** After some silence, no further clap belongs to those before. */
  private endRow(seconds: number): void {
    if (this.row.length === 0 || seconds - this.lastClap <= LONGEST_GAP || this.state.state !== "asking") return;
    // NOTE: A single one was rather a bump or a word, and the child has not begun yet.
    if (this.row.length > 1) {
      this.judge(seconds);
      return;
    }
    this.row = [];
    this.state = { ...this.state, claps: 0 };
  }

  private judge(seconds: number): HelloHandsState {
    const level = median(this.row.map(({ features }) => features.level));
    const problem = this.problemOf(level);
    if (problem === undefined) this.state = { state: "done", level: { level } };
    // NOTE: These two do not make the level wrong, or only too low, so it hides no clap.
    else if ((problem === "loud" || problem === "soft") && this.row.length >= LEAST_CLAPS && this.tries === MOST_TRIES - 1) {
      this.state = { state: "done", level: { level, but: problem } };
    } else this.askAgain(problem, seconds);
    return this.state;
  }

  private problemOf(level: number): HandsProblem | undefined {
    const levels = this.row.map(({ features }) => features.level);
    if (this.others.some(({ features }) => features.level > level - OTHER_SOFTER)) return "other";
    if (2 * this.row.filter(({ features }) => features.highest >= LIMIT).length >= this.row.length) return "loud";
    // Before "few", as the others were probably too soft to be found.
    if (-median(this.row.map(({ features }) => features.before)) < LEAST_ABOVE) return "soft";
    if (this.row.length < LEAST_CLAPS) return "few";
    if (Math.max(...levels) - Math.min(...levels) > MOST_SPREAD) return "uneven";
    return undefined;
  }

  private askAgain(problem: HandsProblem, seconds: number): HelloHandsState {
    this.row = [];
    this.others = [];
    this.heardOther = this.heardClap = false;
    this.since = seconds;
    this.until = seconds + TRY_SECONDS;
    this.state = ++this.tries < MOST_TRIES ? { state: "asking", claps: 0, again: problem } : { state: "failed", problem };
    return this.state;
  }
}

/** So many claps which were too soft lower the level, if they came within so many seconds. */
const SOFT_CLAPS = 4;
const SOFT_SECONDS = 20;
/**
 * And if they were at least this part of all which was about as loud in the meantime, or louder. Of
 * the sounds of a voice, far fewer resemble a clap.
 */
const SOFT_PART = 0.25;

/**
 * Follows a child which claps more softly than at "Hello, hands!", as it is tired or sits
 * elsewhere: its claps must not be ignored for ever.
 *
 * NOTE: The level only falls. If it was a voice which lowered it, we hear no worse than without
 * a level, and the next "Hello, hands!" sets it right.
 */
export class ClapLevelFollower {
  private recent: SoundHeard[] = [];

  /** Takes all which the finder tells, and gives the new level if it has to change. */
  add(sound: SoundHeard): ClapLevel | undefined {
    const last = this.recent.filter(soundsLikeClap).at(-1);
    // The echo of a clap which did not count.
    if (last !== undefined && sound.seconds - last.seconds < PAUSE) return undefined;
    this.recent = this.recent.filter(({ seconds }) => seconds > sound.seconds - SOFT_SECONDS);
    this.recent.push(sound);
    const soft = this.recent.filter(({ tooSoft }) => tooSoft).slice(-SOFT_CLAPS);
    if (!sound.tooSoft || soft.length < SOFT_CLAPS) return undefined;
    const level = median(soft.map(({ features }) => features.level));
    const all = this.recent.filter(({ seconds, features }) => seconds >= soft[0].seconds && features.level > level - OTHER_SOFTER);
    if (SOFT_CLAPS < SOFT_PART * all.length) return undefined;
    this.recent = [];
    return { level };
  }
}
