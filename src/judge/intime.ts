// "In time" (DESIGN.md, section 3): there is a beat, and each note has its moment.
//
// A song stops at the first note which is not right. A rhythm goes on to its end, also through
// its last rest, and all its verdicts are told.
//
// With `waits`, the beat of a song waits for a late tone instead, and goes on from it, as two of the
// three best pianists in Duke, Simmons and Cash (2009) slowed down before a hard spot. How, and
// why so: docs/JUDGE.md, "Hesitating".

import { THRESHOLDS, TOGETHER, TOGETHER_SINGLE, type Verdict } from "../hearing/decision.ts";
import type { Played } from "../input/played.ts";
import { Answers } from "./answers.ts";
import { assign } from "./assign.ts";
import { Beat } from "./beat.ts";
import { Count } from "./count.ts";
import { isLost, isOnly, type Sound, whyOf } from "./doubt.ts";
import type { Expected, Passage } from "./passage.ts";
import { PLAIN_TIME, type TimeRule, timingOf } from "./timing.ts";
import { endingOf, type NoteVerdict, type Strike, type Tell, type Try } from "./try.ts";

export interface InTimeOptions {
  /** Beats per minute, for the whole passage. */
  tempo: number;
  /** How many beats are counted before the first note. Without it: until the bar is full, but at least 2. */
  countIn?: number;
  /** From `Timekeeper.rule()`; it stays the same for the whole try. */
  time?: TimeRule;
  /** Whether the music stops after this verdict. */
  stopsAt?: (verdict: NoteVerdict) => boolean;
  /**
   * The beat waits for a tone which is late, instead of stopping at it. Only for songs, as the point
   * of a rhythm is the beat. A "too late" at which `stopsAt` does not stop stays as it is.
   */
  waits?: boolean;
  /**
   * Only for a rhythm: from this beat on, the child neither hears nor sees the beat, and keeps it by itself. So the beat goes with its claps, as
   * long as they stay close to the tempo: docs/JUDGE.md, "Alone with the beat".
   */
  aloneFrom?: number;
}

/** In seconds after a note was due: so long the beat waits before the note is missing. Time to think goes by no tempo. */
export const PATIENCE = 4;

/**
 * In times of `TOGETHER`: what is due so soon after a note may be struck while the decision still waits for the other keys of a chord, as nobody is
 * exact.
 */
const SOON = 2;

/** So much of what a clap was early or late, the beat goes with a child which is alone: not all, as each single clap wavers. */
const FOLLOWS = 0.85;
/** In beats, for each beat alone: so far the beat goes with it at most. Children were 20% faster once the beat was silent (Šerbetar et al., 2024). */
const FOLLOWS_AT_MOST = 0.25;

/** In beats: what is struck further away belongs to no note. */
const NEAR = 0.5;

/** An answer which may belong to another note: we wait until we know what was struck after it. */
interface Held {
  answer: Verdict;
  until: number;
}

export class InTime implements Try {
  readonly kind = "in time";
  readonly passage: Passage;
  private readonly tempo: number;
  private readonly countIn: number;
  private readonly time: TimeRule;
  private readonly stopsAt: (verdict: NoteVerdict) => boolean;
  private readonly isRhythm: boolean;
  private readonly waits: boolean;
  private readonly aloneFrom: number;
  /** In seconds: so far the beat went with a child which is alone. */
  private strayed = 0;
  private readonly answers: Answers;
  private readonly verdicts: NoteVerdict[] = [];
  private tell: Tell = () => {};
  private beat = new Beat(0, 60);
  private index = 0;
  private since = 0;
  private begun = 0;
  /** At this note, the key of the one before was heard once more. */
  private ringing: number | undefined;
  private held: Held | undefined;
  private ended = false;
  /** The beat stands still at the present note. */
  private isWaiting = false;
  /** Something unclear sounded when the present note was due, so the beat does not wait for it. */
  private isUnclear = false;
  /** From the first time on, the beat follows the child. */
  private hasHesitated = false;
  /** The beat as it was before it waited: perhaps the child never hesitated, but we missed one of several notes with the same key. */
  private beatBefore: Beat | undefined;

  constructor(passage: Passage, options: InTimeOptions) {
    this.passage = passage;
    this.isRhythm = passage.notes.every(({ keys }) => keys === "clap");
    this.waits = options.waits === true && !this.isRhythm;
    this.aloneFrom = this.isRhythm ? (options.aloneFrom ?? Infinity) : Infinity;
    this.tempo = options.tempo;
    this.countIn = options.countIn ?? countInOf(passage);
    this.time = options.time ?? PLAIN_TIME;
    this.stopsAt = options.stopsAt ?? (({ result }) => !this.isRhythm && result !== "right");
    this.answers = new Answers(this.isRhythm, (answer) => this.onAnswer(answer));
  }

  /** `seconds` is the first beat of the count-in. */
  start(seconds: number, tell: Tell): void {
    this.tell = tell;
    this.beat = new Beat(seconds + (this.countIn * 60) / this.tempo, this.tempo);
    // Whoever claps along with the count-in does nothing wrong.
    this.begun = seconds;
    this.since = this.sinceFirst();
    this.answers.begin(this.since);
    this.tellBeat(-this.countIn, this.countIn);
    if (!this.ended) this.ask();
  }

  /**
   * `time.delay` was still a guess when the try began, and the ticks of the count-in have told the true one. What was struck before is looked at
   * anew: with a late loudspeaker, a clap along with the last tick of the count-in seemed to be the one for the first note.
   */
  retime(): void {
    if (this.ended || this.verdicts.length > 0 || this.isWaiting) return;
    this.held = undefined;
    this.since = this.sinceFirst();
    this.askFor(this.note, this.since);
  }

  private sinceFirst(): number {
    const first = this.passage.notes.at(0);
    if (first === undefined) return this.begun;
    // A rhythm may begin with a rest, and that counts as any other. What comes clearly before it was still a clap along with the count-in.
    const rest = this.isRhythm ? this.beat.secondsAt(0) - this.tolerance + Math.min(...Object.values(this.time.delay)) : Infinity;
    return Math.max(this.begun, Math.min(rest, this.nearFrom(first)));
  }

  add(played: Played): void {
    this.answers.add(played);
  }

  addUnclear(seconds: number): void {
    this.answers.addUnclear(seconds);
  }

  addLost(from: number, to: number): void {
    this.answers.addLost(from, to);
  }

  setQuiet(): void {}

  advance(complete: number): void {
    const { answers } = this;
    while (!this.ended) {
      // It moves on with each answer, but never back.
      const deadline = this.deadline();
      if (answers.time >= deadline) this.onDeadline();
      else if (answers.time >= complete) break;
      else answers.step(Math.min(complete, deadline));
    }
  }

  stop(): void {
    this.since = Math.max(this.since, this.answers.time);
    this.end();
  }

  private get note(): Expected | undefined {
    return this.passage.notes.at(this.index);
  }

  private get tolerance(): number {
    return this.time.tolerance(this.beat.length);
  }

  /** How far apart the keys of a chord may come, in seconds. */
  private get together(): number {
    return this.passage.together ?? TOGETHER;
  }

  /** How far before the note it is still closer to it than to the last one, in seconds. */
  private before({ index, start }: Expected): number {
    const before = this.passage.notes[index - 1];
    return this.beat.length * Math.min(NEAR, before === undefined ? NEAR : (start - before.start) / 2);
  }

  /** The same after the note. */
  private after({ index, start }: Expected): number {
    const after = this.passage.notes.at(index + 1);
    return this.beat.length * Math.min(NEAR, after === undefined ? NEAR : (after.start - start) / 2);
  }

  /** So much later than due, a strike may still be one for this note. */
  private latest(note: Expected): number {
    return Math.max(this.after(note), this.tolerance);
  }

  /** From here on, a strike is one for this note, in whichever way it comes. */
  private nearFrom(note: Expected): number {
    return this.beat.secondsAt(note.start) - this.before(note) + Math.min(...Object.values(this.time.delay));
  }

  /** Until here, a strike may still be one for this note, in whichever way it comes. */
  private nearUntil(note: Expected): number {
    return this.beat.secondsAt(note.start) + this.latest(note) + Math.max(...Object.values(this.time.delay));
  }

  /** Until here, a strike is one for this note, as the beat may wait for it. */
  private openUntil(note: Expected): number {
    const until = this.nearUntil(note);
    return this.waits ? Math.max(until, this.beat.secondsAt(note.start) + PATIENCE) : until;
  }

  /** From here on, no strike for this note can be in time any more, in whichever way it comes. */
  private lateFrom(note: Expected): number {
    return this.beat.secondsAt(note.start) + this.tolerance + Math.max(...Object.values(this.time.delay));
  }

  /** What sounded at this note until this moment, if nobody could decide what it was. */
  private doubtful(note: Expected, until: number): Sound[] {
    return this.answers.doubtful(note.keys, Math.max(this.since, this.nearFrom(note)), until);
  }

  /** Whether one of these came when the note was due, in whichever way it was struck. */
  private isInTime(note: Expected, sounds: readonly Sound[]): boolean {
    const from = this.beat.secondsAt(note.start) + Math.min(...Object.values(this.time.delay)) - this.tolerance;
    return sounds.some(({ seconds, lostFrom = seconds }) => seconds >= from && lostFrom <= this.lateFrom(note));
  }

  /**
   * When the beat begins to wait for the note; then, when the note is missing, if there was no answer;
   * after the last one, when the rhythm is over.
   */
  private deadline(): number {
    const { note, held } = this;
    if (held !== undefined) return held.until;
    if (note !== undefined) {
      // The decision waits so long to see what is struck together.
      const settled = note.keys === "clap" ? 0 : note.keys.length > 1 ? this.together : TOGETHER_SINGLE;
      if (this.isUnclear) return this.nearUntil(note) + settled;
      if (this.isWaiting && this.hasGoneOn(note)) return this.answers.time;
      return (this.waits && !this.isWaiting ? this.lateFrom(note) : this.openUntil(note)) + settled;
    }
    const last = this.passage.notes.at(-1);
    const end = this.beat.secondsAt(this.passage.length - NEAR);
    return last === undefined ? end : Math.max(end, this.nearUntil(last));
  }

  /** Between keys, a clap was left out, and the next key was played: nobody has to wait for it any more. */
  private hasGoneOn({ keys, index }: Expected): boolean {
    const next = this.passage.notes.at(index + 1);
    if (keys !== "clap" || this.isRhythm || next === undefined || next.keys === "clap") return false;
    return this.answers.strikesFrom(next.keys, Math.max(this.since, this.beat.secondsAt(next.start) - this.before(next))).length > 0;
  }

  private ask(): void {
    const { note } = this;
    // What is played after the last note of a song is no mistake.
    if (note === undefined && !this.isRhythm) return this.end();
    if (note !== undefined) this.tell({ what: "ask", note });
    if (!this.ended) this.askFor(note, this.since);
  }

  private askFor(note: Expected | undefined, since: number): void {
    const next = note && this.passage.notes.at(note.index + 1);
    const { together } = this;
    const isSoon = note !== undefined && next !== undefined && (next.start - note.start) * this.beat.length < SOON * together;
    this.answers.ask(note?.keys ?? "clap", since, { together, next: isSoon && next.keys !== "clap" ? next.keys : undefined });
  }

  private onAnswer(heardAnswer: Verdict): void {
    // NOTE: "Not sure" does not matter as long as something clear may follow, see `onDeadline`.
    if (this.ended || heardAnswer.result === "not sure") return;
    const answer = this.isRhythm ? { ...heardAnswer, until: this.answers.after(heardAnswer.played[0]) } : heardAnswer;
    const { note } = this;
    const { result: heard, played, seconds, until } = answer;
    if (note === undefined) {
      this.since = until;
      return this.give({ result: "too many", note, played, seconds }, false);
    }
    if (heard === "wrong" && this.isRinging(answer, note)) {
      this.ringing = note.index;
      this.since = until;
      return this.askFor(note, until);
    }
    const { way, late } = this.strikeOf(answer, note);
    const offset = late - this.time.delay[way];
    const { tolerance } = this;
    // NOTE: Between keys, a clap is any sound which is no tone. So before its time, it may be anything, and is no mistake; if
    // nothing follows, we are not sure.
    const isAnything = note.keys === "clap" && !this.isRhythm && way === "claps" && !this.hasHesitated;
    if (isAnything && offset < -tolerance) return this.askFor(note, until);
    if (heard === "wrong" && this.isOnBeatBefore(answer, note)) return this.miss(note);
    if (this.waits && offset > tolerance && !this.isExcused(answer, note)) return this.onLate(answer, note, offset);
    // The next note is closer. Either this strike cannot be for the last one, or the key tells.
    const next = offset > this.after(note) ? this.passage.notes.at(note.index + 1) : undefined;
    if (next !== undefined && (offset > this.latest(note) || heard === "wrong")) return this.miss(note);

    const due = seconds - offset;
    if (next !== undefined && isSame(note, next)) {
      return this.hold(answer, due + (next.start - note.start) * this.beat.length + tolerance);
    }
    // Perhaps it is only one too many, and the right one comes yet. A song stops at once anyway.
    if (this.isRhythm && offset < -tolerance && offset >= -this.before(note)) return this.hold(answer, due + tolerance);
    this.judge(answer, note);
  }

  /** The key of the note before, once more: it may only ring on. That excuses once at each note. */
  private isRinging({ played }: Verdict, note: Expected): boolean {
    const before = this.verdicts.at(-1);
    if (this.ringing === note.index || note.keys === "clap" || before?.note === undefined || before.note.keys === "clap") return false;
    if (before.result !== "right" && before.result !== "hesitated") return false;
    // Or it is the next note, and this one was left out or missed.
    const next = this.passage.notes.at(note.index + 1);
    if (next !== undefined && next.keys !== "clap" && isOnly(next.keys, played)) return false;
    return isOnly(before.note.keys, played) && played.every((one) => this.answers.wayOf(one) === "piano");
  }

  /** Being so late does not stop the music, as it may be a delay which we do not know yet. */
  private isExcused(answer: Verdict, note: Expected): boolean {
    const strike = this.strikeOf(answer, note);
    const offset = strike.late - this.time.delay[strike.way];
    const { result, played, seconds } = answer;
    if (result === "wrong" || this.hasHesitated || offset > this.latest(note)) return false;
    return !this.stopsAt({ result: "too late", note, played, seconds, offset, strike });
  }

  /** The beat waits for the right key, but not for another one. */
  private onLate(answer: Verdict, note: Expected, offset: number): void {
    if (answer.result === "right") return this.hesitate(answer, note, offset);
    const next = this.passage.notes.at(note.index + 1);
    // Whoever plays the next note at its moment has left this one out.
    const isNext = next !== undefined && next.keys !== "clap" && next.keys.some((key) => answer.played.some(({ what }) => what === key));
    // NOTE: From the microphone, at any other moment as well: the note itself was probably played, and we missed it.
    const mayBeMissed = answer.played.every((played) => this.answers.wayOf(played) === "piano");
    if (isNext && (mayBeMissed || Math.abs(offset - (next.start - note.start) * this.beat.length) <= this.tolerance)) return this.miss(note);
    if (mayBeMissed && this.isLater(answer, note, offset)) return this.miss(note);
    this.judge(answer, note);
  }

  /** The beat waits, but the child did not: this is a note further on, at its moment. So we missed several in a row, or it left them out. */
  private isLater({ played }: Verdict, note: Expected, offset: number): boolean {
    return this.passage.notes.slice(note.index + 2).some(({ keys, start }) => {
      const isDue = Math.abs(offset - (start - note.start) * this.beat.length) <= this.tolerance;
      return isDue && keys !== "clap" && played.some(({ what }) => what !== "clap" && keys.includes(what));
    });
  }

  /** What is wrong now would have been right before the beat waited, so the child has just gone on. */
  private isOnBeatBefore(answer: Verdict, note: Expected): boolean {
    const { beatBefore } = this;
    if (beatBefore === undefined || !answer.played.every((one) => this.answers.wayOf(one) === "piano")) return false;
    const { way } = this.strikeOf(answer, note);
    return this.passage.notes.slice(note.index).some(({ keys, start }) => {
      const isDue = Math.abs(answer.seconds - this.time.delay[way] - beatBefore.secondsAt(start)) <= this.tolerance;
      return isDue && keys !== "clap" && answer.played.some(({ what }) => what !== "clap" && keys.includes(what));
    });
  }

  /** The right key, but not in time: from here on, the beat goes on as if it had been. */
  private hesitate({ played, seconds, until }: Verdict, note: Expected, offset: number): void {
    this.since = until;
    this.hasHesitated = true;
    this.beatBefore ??= this.beat;
    this.beat = new Beat(this.beat.start + offset, this.tempo);
    this.give({ result: "hesitated", note, played, seconds, offset }, true);
  }

  private hold(answer: Verdict, until: number): void {
    if (this.answers.time >= until) return this.release(answer, until);
    this.held = { answer, until };
  }

  /** Now we know what came after it. */
  private release(answer: Verdict, known: number): void {
    const { note, beat, tolerance } = this;
    this.held = undefined;
    if (note === undefined) return;
    const delay = this.time.delay[this.strikeOf(answer, note).way];
    const strikes = this.answers.strikesFrom(note.keys, answer.seconds).filter((seconds) => seconds <= known);
    const notes: { due: number; reach: number }[] = [];
    for (const one of this.passage.notes.slice(note.index)) {
      const due = beat.secondsAt(one.start) + delay;
      if (!isSame(note, one) || due > known + tolerance) break;
      notes.push({ due, reach: Math.max(this.before(one), this.latest(one)) });
    }
    const whose = assign(strikes, notes, tolerance, known);
    if (whose === "this note") return this.judge(answer, note);
    if (whose === "missing") return this.miss(note);
    this.since = answer.until;
    this.give({ result: "too many", note, played: answer.played, seconds: answer.seconds, offset: answer.seconds - notes[0].due }, false);
  }

  /** The strike belongs to this note, or before it. */
  private judge(answer: Verdict, note: Expected): void {
    const { result: heard, played, seconds, until } = answer;
    const strike = this.strikeOf(answer, note);
    const offset = strike.late - this.time.delay[strike.way];
    const timing = timingOf(offset, this.tolerance);
    // Perhaps the child found back to the old beat, or did not wait for the new one.
    if (this.hasHesitated && heard === "right" && timing === "too early" && offset >= -this.before(note)) return this.hesitate(answer, note, offset);
    this.since = until;
    const isTooMany = this.isRhythm && timing === "too early" && offset < -this.before(note);
    if (isTooMany) return this.give({ result: "too many", note, played, seconds, offset }, false);
    const result = heard === "wrong" ? "wrong" : timing === "in time" ? "right" : timing;
    const isAlone = note.start >= this.aloneFrom;
    if (isAlone && result === "right") this.goWith(note, offset);
    this.give({ result, note, played, seconds, offset, timing, ...(this.hasHesitated || isAlone ? {} : { strike }) }, true);
  }

  /** The child is alone with the beat: the next clap is expected where this one leads to, and not where the silent beat would be. */
  private goWith({ start }: Expected, offset: number): void {
    const most = FOLLOWS_AT_MOST * (start - this.aloneFrom + 1) * this.beat.length;
    const strayed = Math.max(-most, Math.min(most, this.strayed + FOLLOWS * offset));
    this.beat = new Beat(this.beat.start + strayed - this.strayed, this.tempo);
    this.strayed = strayed;
  }

  /** The note is missing, and what was struck is one for the next note. */
  private miss(note: Expected): void {
    const some = this.someOf(note);
    if (some !== undefined) {
      this.since = some.until;
      return this.give({ result: "not sure", note, played: some.played, seconds: some.played[0].seconds, doubt: { why: "some keys", inTime: true } }, true);
    }
    const lost = this.doubtful(note, this.nearUntil(note)).filter(isLost);
    if (lost.length > 0) return this.give({ result: "not sure", note, played: [], seconds: this.beat.secondsAt(note.start), doubt: { why: whyOf(note.keys, lost), inTime: this.isInTime(note, lost) } }, true);
    this.give({ result: "missing", note, played: [], seconds: this.beat.secondsAt(note.start) }, true);
  }

  /** The microphone heard only some keys of this chord, but those in time. So it was not left out, whatever came after it. */
  private someOf({ keys, index, start }: Expected): { played: Played[]; until: number } | undefined {
    if (keys === "clap" || keys.length < 2) return undefined;
    const note = this.passage.notes[index];
    const played = this.doubtful(note, this.nearUntil(note)).flatMap((sound) => sound.played ?? []);
    const own = played.filter(({ what, certainty }) => what !== "clap" && keys.includes(what) && certainty >= THRESHOLDS.expected);
    const isInTime = own.some((one) => Math.abs(one.seconds - this.beat.secondsAt(start) - this.time.delay[this.answers.wayOf(one)]) <= this.tolerance);
    if (!isInTime || own.some((one) => this.answers.wayOf(one) !== "piano")) return undefined;
    return { played: own, until: own[own.length - 1].seconds + 1e-3 };
  }

  private strikeOf({ played, seconds }: Verdict, { index, start }: Expected): Strike {
    const { beat, passage } = this;
    const first = played.find((one) => one.seconds === seconds) ?? played[0];
    const due = beat.secondsAt(start);
    const gaps = [index - 1, index + 1].flatMap((i) => (i < 0 ? [] : passage.notes[i] ?? [])).map((one) => Math.abs(one.start - start));
    return { way: this.answers.wayOf(first), due, late: seconds - due, beat: beat.length, room: Math.min(...gaps) * beat.length };
  }

  private onDeadline(): void {
    const { note, held } = this;
    if (held !== undefined) return this.release(held.answer, held.until);
    if (note === undefined) {
      this.since = this.deadline();
      return this.end();
    }
    if (this.waits && !this.isWaiting && !this.isUnclear) {
      // Most probably, this was the note. Whoever only comes late still has half a beat.
      this.isUnclear = this.isInTime(note, this.doubtful(note, this.lateFrom(note)));
      if (this.isUnclear) return;
      this.isWaiting = true;
      return this.tell({ what: "wait", note });
    }
    const until = this.isUnclear ? this.nearUntil(note) : this.openUntil(note);
    const sounds = this.doubtful(note, until);
    // At quick notes, the next one was struck by then, and must not be lost with this one.
    const next = this.passage.notes.at(note.index + 1);
    const early = next === undefined || next.keys === "clap" ? [] : this.answers.strikesFrom(next.keys, this.nearFrom(next));
    this.since = Math.max(this.since, Math.min(until, ...early.map((strike) => strike - 1e-3)));
    const seconds = this.beat.secondsAt(note.start);
    if (sounds.length === 0) return this.give({ result: "missing", note, played: [], seconds }, true);
    const played = sounds.flatMap((sound) => sound.played ?? []);
    // Of a chord, some keys are missing. Those of the computer, the screen and a digital piano are never missed.
    const isKnown = played.length === sounds.length && played.every((one) => one.what !== "clap" && this.answers.wayOf(one) !== "piano");
    if (isKnown && note.keys !== "clap") return this.give({ result: "missing", note, played, seconds }, true);
    this.give({ result: "not sure", note, played, seconds, doubt: { why: whyOf(note.keys, sounds), inTime: this.isInTime(note, sounds) } }, true);
  }

  private give(verdict: NoteVerdict, isAnswered: boolean): void {
    if (isAnswered) this.index++;
    this.verdicts.push(verdict);
    this.tell({ what: "verdict", verdict });
    if (this.ended) return;
    const { result, note } = verdict;
    if (result !== "hesitated" && this.stopsAt(verdict)) return this.end();
    // NOTE: If it waited for a tone which is excused, it goes on as if it had not.
    const isFollowed = result === "right" && note !== undefined && note.start >= this.aloneFrom;
    const goesOn = result === "hesitated" || this.isWaiting || isFollowed;
    this.isWaiting = false;
    if (isAnswered) this.isUnclear = false;
    // Of a rhythm, also its end moves with the beat.
    if (goesOn && note !== undefined && (this.note !== undefined || isFollowed)) this.tellBeat(note.start);
    if (!this.ended) this.ask();
  }

  private tellBeat(from: number, countIn = 0): void {
    const { beat, passage, tempo, waits } = this;
    this.tell({ what: "beat", beat, from, countIn, count: new Count(passage, tempo), waits });
  }

  private end(): void {
    if (this.ended) return;
    this.ended = true;
    this.answers.ask(undefined, 0);
    this.tell({ what: "end", ending: endingOf(this.passage.notes, this.verdicts, this.since) });
  }
}

/** Whether the strike alone cannot tell which of the two was meant. */
function isSame(one: Expected, other: Expected): boolean {
  if (one.keys === "clap" || other.keys === "clap") return one.keys === other.keys;
  return one.keys.length === 1 && other.keys.length === 1 && one.keys[0] === other.keys[0];
}

/** So that the first note comes where its bar has it: before an upbeat of one beat in 4/4, "1, 2, 3". */
function countInOf({ beatsPerBar, upbeat }: Passage): number {
  const rest = beatsPerBar - (upbeat % beatsPerBar);
  return rest < 2 ? rest + beatsPerBar : rest;
}
