// The frame for all games: it drives the rules, the judge, the beat and the sound, and tells the game what
// there is to draw. So a game needs not know how one hears, judges or repeats. Knows no browser: the page
// (`gamepage.ts`) opens the microphone and calls `update` with each picture. See docs/GAMES.md.

import type { Played } from "../input/played.ts";
import { Beat } from "../judge/beat.ts";
import { distanceOf } from "../judge/distance.ts";
import { Judge } from "../judge/judge.ts";
import { type Expected, type Passage, passageOfKeys } from "../judge/passage.ts";
import type { Timekeeper } from "../judge/timekeeper.ts";
import type { Way } from "../judge/timing.ts";
import type { News, NoteVerdict, Try } from "../judge/try.ts";
import { Waiting } from "../judge/waiting.ts";
import type { WrittenSong } from "../music/abc.ts";
import type { BandNote } from "../music/band.ts";
import { type Accompanist, DAMPED_BY } from "../sound/accompanist.ts";
import { type Air, RINGS, type Sounding } from "../sound/air.ts";
import type { Game, GameEvent, HeardTime, Moment } from "./game.ts";
import type { AnyChange, Answer, Next, Part, Rules } from "./rules.ts";

/** A try with a beat begins so much later, so that its first tick can still be planned; in seconds. */
const SOON = 0.25;
/** Between two tries, at least and at most; in seconds. */
const SHORTEST_BREAK = 0.5;
const LONGEST_BREAK = 8;
/** Without a beat, things move as at this one. */
const QUIET_TEMPO = 80;
/**
 * In seconds: normally the microphone tells of all until about 0.3 s ago. When it is so far behind for so long, the device is
 * too slow. The child would then get an answer only after it has gone on or tried again, so nothing is judged until the
 * hearing has caught up.
 */
const LATE = 1;
const LATE_FOR = 0.25;
const CAUGHT_UP = 0.6;
/**
 * Only in ear games, in seconds: so long after a wrong key, the same sounds again. Sooner, the two would sound like an interval. Until then, one sees that it was not this one, and whoever strikes
 * the next key at once is still heard, as the microphone does not count while the game sounds.
 */
const AGAIN_AFTER_WRONG = 2;
/** The same after "not sure". */
const REPEATS_AFTER = 1;
/** Without an answer for so long, the call comes again by itself, and at most so many times: perhaps the child struck a key while we did not listen. */
const REMINDS_AFTER = 7;
const MOST_REMINDERS = 3;
/** So long after the microphone has heard a tone of the game begin, in seconds, another onset is not this tone any more. */
const NOT_OURS = 0.15;
/** How long a key of the computer or the screen sounds. */
const TOUCHED = 0.5;
/** In beats: from so long before the first note on, a strike counts (`InTime`). What is said during a count-in is over by then, or an early first clap would get lost under it (docs/BEAT.md). */
const COUNTS_FROM = 0.5;
/** In seconds: when the game plays the song, some of its silence before the first tone (`listening.ts`) may be filled by the voice. */
const SPOKEN_LEAD = 1.5;
/** In seconds: a delay which is measured anew wavers by less. */
const SAME_DELAY = 0.01;
/** Beats are not exact. */
const NEAR = 1e-6;

export type Status =
  /** Not yet begun. */
  | { is: "waiting" }
  | { is: "playing"; part: Part }
  /** A try is over, and one sees what came of it. */
  | { is: "between" }
  | { is: "paused" }
  /** The hearing is far behind. The try was given up, nothing counts, and it begins again by itself. Tell the adult. */
  | { is: "late" }
  /** Ask it, then `answer`. */
  | { is: "offer"; offer: Next & { do: "offer" } }
  | { is: "done" }
  | { is: "stopped" };

/** The voice of the fox. What it says is what stands on the screen, so the frame only tells it when it may speak. */
export interface Voice {
  /** It speaks, or is just about to: whatever would begin by itself waits. NOTE: This must never last long, whatever is broken. */
  readonly isBusy: boolean;
  /** Now, and with each picture. `until`: what is not over by then is not said. */
  speak(until: number): void;
  /** The child asks for the same words once more. */
  again(until: number): void;
  /** In the midst of a word: only for a pause and at the end. */
  stop(): void;
}

export interface FrameOptions {
  rules: Rules;
  /** Each gets all, in this order: the stage first, then the game. */
  games: readonly Game[];
  /** Of the child on this device. */
  keeper: Timekeeper;
  air: Air;
  /** The clock of all which is played, e.g., `PageClock.now`. */
  now(): number;
  /** Sounds the passage from `beat.secondsAt(0)` on: tones, or knocks for claps, and with them the band, if there is one. */
  sound(passage: Passage, beat: Beat, band?: readonly BandNote[]): Sounding & { stop(): void };
  /**
   * Only in the concert, and only without the microphone: the band which plays along with the child (`Part.along`). `soundsKeys`: whoever plays on the
   * keys of the computer or the screen hears them, too, or there would be a band without its tune.
   */
  along?: { band: Accompanist; soundsKeys: boolean };
  /** Without it, all is only shown. */
  voice?: Voice;
  /** For the distance of a wrong tone. */
  written?: WrittenSong;
  onStatus?(status: Status): void;
  /** Keep `rules.state` and `keeper.state` now. */
  onChange?(change: AnyChange): void;
}

export class Frame {
  private readonly options: FrameOptions;
  private readonly judge = new Judge((news) => this.onNews(news));
  private current: Status = { is: "waiting" };
  /** What was there before the pause. */
  private before: Status = { is: "waiting" };
  /** When the next try begins. */
  private nextAt = 0;
  private sounding: (Sounding & { stop(): void }) | undefined;
  private awaitsQuiet = false;
  private heardUntil: number | undefined;
  /** Since when the hearing is far behind. */
  private lateSince: number | undefined;
  private beat: Beat | undefined;
  private at: Expected | undefined;
  /** What is to be played next. */
  private asked: Expected | undefined;
  /** Only in ear games: what comes once more, from this moment on. */
  private repeat: { at: number } | undefined;
  /** What sounds is such a repetition. */
  private isRepeating = false;
  /** When something happened last, and how often the game has called again by itself since then. */
  private busyAt = 0;
  private reminders = 0;
  /** The tones of the game: when each begins, and when the microphone counts again. */
  private strikes: readonly number[] = [];
  /** Something was struck while the game sounded its last tone, so we could not hear what. "asked": the call came again for it. */
  private overlap: "none" | "struck" | "asked" = "none";
  /** The key of the computer or the screen. */
  private touched: { stop(): void } | undefined;
  /** Those which sound with the band. */
  private own: (Sounding & { stop(): void })[] = [];
  /** The try waits until the voice has finished. `since`: it could have begun then. */
  private held: { one: Try; part: Part; since: number } | undefined;
  /** What the try goes by, as long as nothing was judged yet: until then, the ticks of the count-in may still tell the delay. */
  private open: { delay: Record<Way, number>; measured: number | undefined } | undefined;
  /** We stop the try by ourselves. */
  private isHalting = false;

  constructor(options: FrameOptions) {
    this.options = options;
  }

  get status(): Status {
    return this.current;
  }

  /** After the first tap, once all is loaded. */
  start(): void {
    if (this.current.is === "waiting") this.begin();
  }

  add(played: Played): void {
    if (played.isOverVoice && !this.answersOverVoice(played)) return;
    const { kind } = this.options.rules;
    if ((kind === "ear" || kind === "free") && !this.hearTouch(played)) return;
    if (this.options.along?.soundsKeys === true) this.soundKey(played);
    this.judge.add(played);
  }

  /** After a tap on the words. Not while the child plays in time, or the game sounds. */
  sayAgain(): void {
    if (this.current.is === "playing" || this.current.is === "between") this.options.voice?.again(this.speaksUntil);
  }

  /**
   * NOTE: What the microphone hears while the fox speaks may be the voice itself. So the right key counts, but another one is never a mistake.
   */
  private answersOverVoice({ what }: Played): boolean {
    return this.held === undefined && this.asked !== undefined && (what === "clap" ? this.asked.keys === "clap" : this.asked.keys !== "clap" && this.asked.keys.includes(what));
  }

  /** Only in ear games: the child wants to hear the same once more. It costs nothing, and answers count meanwhile, as far as we can hear them. */
  again(): void {
    // Where the answer is in time, all of it begins anew. It costs nothing, as no try is over.
    const { current } = this;
    if (current.is === "playing" && current.part.do === "play" && current.part.sounds !== undefined && this.held === undefined && !this.awaitsQuiet) {
      this.halt();
      return this.begin();
    }
    if (current.is === "playing" && current.part.do === "choose") return this.choose();
    if (!this.isAnswering || this.options.air.isSounding) return;
    this.reminders = 0;
    this.planAgain(0);
  }

  /**
   * One of several witnesses; without a number, all of them once more. It costs nothing: what is played now is given up, and it begins anew with this
   * one. `takes`: as in `Rules.chooseWitness`.
   */
  choose(witness?: number, takes = false): void {
    if (this.current.is !== "playing" || this.options.rules.chooseWitness?.(witness, takes) !== true) return;
    this.halt();
    this.options.onChange?.("chosen");
    this.begin();
  }

  addUnclear(seconds: number): void {
    this.judge.addUnclear(seconds);
  }

  /** From `Evidence.onLost`: the device was too slow. */
  addLost(from: number, to: number): void {
    this.judge.addLost(from, to);
  }

  /**
   * All what the microphone took for a strike, also while the game sounds. Only ear games need it: a child who answers while the call still sounds
   * cannot be heard, but the call then comes again soon.
   */
  addOnset(seconds: number): void {
    if (this.options.rules.kind !== "ear" || this.current.is !== "playing" || this.overlap !== "none") return;
    const last = this.strikes.at(-1);
    const isDeaf = this.options.air.spans.some(({ from, until }) => seconds >= from && seconds <= until);
    if (last !== undefined && isDeaf && seconds > last + this.options.air.latest + NOT_OURS) this.overlap = "struck";
  }

  /** As in `Judge.setTime`; `undefined`: there is no microphone. */
  setHeardUntil(seconds: number | undefined): void {
    this.heardUntil = seconds;
  }

  /**
   * Nothing counts, and the same comes again at `resume`. Also when the page goes to the background, or the phone is turned upright. `hushes`: the
   * fox is silent at once, as whoever pauses wants quiet; not if the child has only tapped to go on elsewhere.
   */
  pause(hushes = true): void {
    const { is } = this.current;
    if (is === "paused" || is === "waiting" || is === "done" || is === "stopped") return;
    this.before = this.current;
    this.halt();
    if (hushes) this.options.voice?.stop();
    this.options.air.pause();
    this.become({ is: "paused" });
  }

  resume(): void {
    if (this.current.is !== "paused") return;
    this.options.air.resume();
    if (this.before.is === "offer") this.become(this.before);
    else this.begin();
  }

  /** To the offer. After "break", it is paused. */
  answer(answer: Answer): void {
    if (this.current.is !== "offer") return;
    this.options.rules.answer(answer);
    this.options.onChange?.("answered");
    this.become({ is: "between" });
    if (answer === "break") this.pause();
    else this.begin();
  }

  /** Only for an adult. */
  skip(): void {
    const { is } = this.current;
    if (is === "done" || is === "stopped") return;
    this.halt();
    this.options.rules.skip();
    // While it is paused, it stays so.
    if (is === "paused") this.before = { is: "between" };
    else this.begin();
  }

  /** The child has played enough, where nothing is judged and no time is set. */
  finish(): void {
    if (this.options.rules.kind === "free" && this.current.is === "playing") this.judge.stop();
  }

  /** For good. `hushes` as in `pause`. */
  stop(hushes = true): void {
    if (this.current.is === "stopped") return;
    this.halt();
    if (hushes) this.options.voice?.stop();
    this.options.air.pause();
    this.become({ is: "stopped" });
    for (const game of this.options.games) game.end?.();
  }

  /** With each picture of the screen, or whenever a test likes. */
  update(): void {
    const { options, judge } = this;
    const { air, now } = options;
    const { is } = this.current;
    if (is === "waiting" || is === "paused" || is === "stopped") return;
    air.update();
    if (is === "late") {
      if (this.behind < CAUGHT_UP) this.begin();
      return this.draw();
    }
    if (is === "playing" && !this.onlySounds && this.isLate()) {
      this.halt();
      this.become({ is: "late" });
      return this.draw();
    }
    this.letBegin();
    if (this.awaitsQuiet && !air.isSounding) {
      this.awaitsQuiet = false;
      judge.setQuiet(air.quietAt ?? now());
    }
    this.learnDelay();
    judge.setTime(now(), this.heardUntil);
    options.along?.band.update(now());
    if (this.current.is === "between" && now() >= this.nextAt && !air.isSounding && !this.isSpeaking) this.begin();
    this.soundAgain();
    const { beat } = this.moment();
    if (beat !== undefined) this.follow(beat);
    this.draw();
    // Last, as the game may have changed its words.
    const { is: after } = this.current;
    if (after === "playing" || after === "between") options.voice?.speak(this.speaksUntil);
  }

  private get isSpeaking(): boolean {
    return this.options.voice?.isBusy === true;
  }

  /** By then, the voice has to be silent; -Infinity: the child plays in time, or listens to the game. */
  private get speaksUntil(): number {
    const { air, now } = this.options;
    if (this.current.is !== "playing" || this.held !== undefined) return Infinity;
    if (this.awaitsQuiet || (this.sounding !== undefined && now() < this.sounding.end)) return -Infinity;
    if (this.beat === undefined || this.current.part.do === "find") return Infinity;
    return this.beat.secondsAt(-COUNTS_FROM) - air.latest - RINGS;
  }

  /** Only the picture, e.g., after the phone was turned in a pause. */
  draw(): void {
    const moment = this.moment();
    for (const game of this.options.games) game.draw?.(moment);
  }

  /** What one hears now, and where the beat is. */
  moment(): Moment {
    const { air, now } = this.options;
    const heard = air.audible(now());
    const { current } = this;
    const tempo = current.is === "playing" ? current.part.tempo : undefined;
    return { now: heard, beat: air.pulse.shownAt(heard), isWaiting: air.pulse.isWaiting, secondsPerBeat: 60 / (tempo ?? QUIET_TEMPO) };
  }

  private become(status: Status): void {
    this.current = status;
    this.options.onStatus?.(status);
  }

  /** How far the hearing is behind, in seconds; 0 without a microphone. */
  private get behind(): number {
    return this.heardUntil === undefined ? 0 : this.options.now() - this.heardUntil;
  }

  /** NOTE: After the page itself has stood still, what the hearing told meanwhile comes only a moment later. */
  private isLate(): boolean {
    const now = this.options.now();
    this.lateSince = this.behind > LATE ? (this.lateSince ?? now) : undefined;
    return this.lateSince !== undefined && now - this.lateSince >= LATE_FOR;
  }

  /** The game plays, and nobody has to be heard. */
  private get onlySounds(): boolean {
    return this.current.is === "playing" && this.current.part.do === "hear";
  }

  private begin(): void {
    const { rules, keeper, air, games, now } = this.options;
    const { next } = rules;
    if (next.do === "offer") return this.become({ is: "offer", offer: next });
    if (next.do === "done") return this.become({ is: "done" });
    this.lateSince = undefined;
    // Also at the start: while the network was loaded, nobody could listen.
    if (this.behind > LATE && next.do !== "hear") return this.current.is === "late" ? undefined : this.become({ is: "late" });
    const { measuredDelay } = air;
    if (measuredDelay !== undefined) keeper.setDevice({ microphone: measuredDelay, output: air.output });
    const rule = keeper.rule();
    const delay = { ...rule.delay };
    this.open = next.do === "play" ? { delay, measured: measuredDelay } : undefined;
    const one = rules.newTry({ ...rule, delay });
    if (one === undefined) throw new Error(`Nothing to play at "${next.do}"`);
    // The child may not have noticed that we begin again, and simply plays on; or it began while the game was still loading.
    if ((this.current.is === "late" || this.at === undefined) && one instanceof Waiting) one.mayBeAnywhere();
    this.beat = undefined;
    this.at = undefined;
    this.asked = undefined;
    this.repeat = undefined;
    this.isRepeating = false;
    this.reminders = 0;
    this.strikes = [];
    this.overlap = "none";
    air.pulse.silentFrom = next.fog?.from ?? Infinity;
    this.options.along?.band.begin(next.along, next.passage.notes.length);
    this.become({ is: "playing", part: next });
    for (const game of games) game.begin?.(next);
    const [first] = next.passage.notes;
    if (first !== undefined) this.arrive(first);
    this.held = { one, part: next, since: now() };
    this.options.voice?.speak(Infinity);
    this.letBegin();
  }

  /** The try begins, as soon as the voice is silent. Where the child has all the time it likes, it begins at once. */
  private letBegin(): void {
    const { held } = this;
    if (held === undefined) return;
    const { one, part, since } = held;
    if (part.tempo !== undefined && this.isSpeaking) return;
    this.held = undefined;
    const now = this.options.now();
    // NOTE: What was struck before does not count: after a mistake, the child may still go on for a while.
    this.judge.begin(one, part.do === "hear" ? Math.max(since, now - SPOKEN_LEAD) + SOON : now + (part.tempo === undefined ? 0 : SOON));
  }

  /**
   * NOTE: Before the first count-in of a sitting, the delay is only a guess, or that of another loudspeaker. Over Bluetooth it may be off by 0.3 s:
   * then the first claps were missing or too late, although they were right. So what the count-in tells already holds for its own try.
   */
  private learnDelay(): void {
    const { open, judge, options: { air, keeper } } = this;
    const { measuredDelay: measured } = air;
    if (open === undefined || this.beat === undefined || measured === undefined || Math.abs(measured - (open.measured ?? Infinity)) < SAME_DELAY) return;
    open.measured = measured;
    keeper.setDevice({ microphone: measured, output: air.output });
    Object.assign(open.delay, keeper.rule().delay);
    judge.retime();
  }

  /** Ends the try and all which sounds, but for the voice: it finishes its phrase. */
  private halt(): void {
    this.isHalting = true;
    this.sounding?.stop();
    this.sounding = undefined;
    this.touched?.stop();
    for (const one of this.own.splice(0)) one.stop();
    this.options.along?.band.hush();
    this.repeat = undefined;
    this.held = undefined;
    this.awaitsQuiet = false;
    this.judge.stop();
    this.isHalting = false;
    this.options.air.update();
  }

  /** An ear game has sounded, and the child looks for the answer. */
  private get isAnswering(): boolean {
    return this.options.rules.kind === "ear" && this.current.is === "playing" && this.current.part.do === "find" && this.current.part.isSecret !== true && !this.awaitsQuiet;
  }

  /** Where no note tells how it should sound, whoever plays without a piano has to hear the tone; a digital piano sounds by itself. Returns whether it is an answer. */
  private hearTouch({ what, source }: Played): boolean {
    if (source === "microphone" || source === "midi") return true;
    // No tone, but the largest key of the computer.
    if (what === "clap") {
      this.again();
      return false;
    }
    const { sound, now, air } = this.options;
    const { is } = this.current;
    if ((is !== "playing" && is !== "between") || this.onlySounds) return true;
    // Whoever plays freely may strike several keys together.
    if (this.options.rules.kind === "ear") this.touched?.stop();
    const touched = sound(passageOfKeys(what), new Beat(now(), 60 / TOUCHED));
    this.touched = touched;
    air.add(touched);
    return true;
  }

  /** As long as the note it is for; any other key, shortly. NOTE: Not told to `air`, as nobody listens, and nothing has to wait for it. */
  private soundKey({ what, source }: Played): void {
    const { sound, now } = this.options;
    const { current, asked } = this;
    if (what === "clap" || source === "microphone" || source === "midi" || (current.is !== "playing" && current.is !== "between") || this.onlySounds) return;
    const isAsked = current.is === "playing" && asked !== undefined && asked.keys !== "clap" && asked.keys.includes(what);
    const length = isAsked ? Math.max(TOUCHED, asked.length * (this.beat?.length ?? 0)) : TOUCHED;
    const [note] = passageOfKeys(what).notes;
    const passage = { ...passageOfKeys(what), notes: [{ ...note, notes: isAsked ? softer(asked.notes.filter(({ key }) => key === what), asked.keys.length) : [] }] };
    this.own = this.own.filter(({ end }) => end > now() - DAMPED_BY);
    this.own.push(sound(passage, new Beat(now(), 60 / length)));
  }

  private planAgain(after: number): void {
    if (this.current.is !== "playing") return;
    this.repeat = { at: this.options.now() + after };
  }

  /** Sounds what is planned, and calls again if nobody answers. The try goes on, and its mistakes stay. */
  private soundAgain(): void {
    const { current, options } = this;
    const { air, now, sound } = options;
    if (!this.isAnswering || current.is !== "playing" || air.isSounding || this.isSpeaking) {
      this.busyAt = now();
      return;
    }
    if (this.repeat === undefined && this.overlap === "struck") {
      this.overlap = "asked";
      this.planAgain(REPEATS_AFTER);
    }
    if (this.repeat === undefined && now() - this.busyAt >= (current.part.remindsAfter ?? REMINDS_AFTER) && this.reminders < MOST_REMINDERS) {
      this.reminders++;
      this.planAgain(0);
    }
    const { repeat } = this;
    if (repeat === undefined || now() < repeat.at) return;
    this.repeat = undefined;
    if (current.part.fromStart === true) return this.callAnew();
    // Only now, as with a clue it may be something else.
    const passage = current.part.sounds ?? current.part.passage;
    const beat = new Beat(now() + SOON, current.part.tempo ?? QUIET_TEMPO);
    this.sounding = sound(passage, beat);
    this.strikes = strikesOf(passage, beat);
    this.isRepeating = true;
    air.add(this.sounding, this.strikes);
    this.tell({ what: "sounds", passage, beat, why: "again" });
  }

  /** The child plays back all of it, so whenever it sounds again, the answer begins anew, too. Nothing counts of what was played until now. */
  private callAnew(): void {
    const { reminders } = this;
    this.halt();
    this.begin();
    this.reminders = reminders;
    this.overlap = "asked";
  }

  /** What an ear game sounds after a verdict. */
  private answerForEar(how: "right" | "mistake" | "unsure"): void {
    this.busyAt = this.options.now();
    this.repeat = undefined;
    this.overlap = "asked";
    if (this.isRepeating && how !== "unsure") this.sounding?.stop();
    if (how === "right" || (this.current.is === "playing" && this.current.part.playsOn === true)) return;
    if (how === "unsure") {
      // Whoever talks must not make it call on and on.
      if (this.reminders < MOST_REMINDERS) this.planAgain(REPEATS_AFTER);
      this.reminders++;
      return;
    }
    this.reminders = 0;
    this.planAgain(AGAIN_AFTER_WRONG);
  }

  /** By the same rules as the verdict itself. */
  private timeOf(verdict: NoteVerdict): HeardTime | undefined {
    const { result, timing } = verdict;
    if (result === "hesitated") return "waited";
    if (timing === undefined || timing === "in time") return timing;
    return this.options.rules.isExcused({ ...verdict, result: timing }) ? "unsure" : timing;
  }

  private tell(event: GameEvent): void {
    for (const game of this.options.games) game.hear?.(event);
  }

  /** The beat has come so far. */
  private follow(beat: number): void {
    const { current, at } = this;
    if (current.is !== "playing" || this.beat === undefined) return;
    const { notes } = current.part.passage;
    const last = notes.filter(({ start }) => start <= beat + NEAR).at(-1);
    if (last !== undefined && last !== at) this.arrive(last);
  }

  private arrive(note: Expected): void {
    this.at = note;
    this.tell({ what: "at", note });
  }

  private onNews(news: News): void {
    const { rules, air, keeper, written, sound, games, onChange } = this.options;
    if (news.what === "verdict" || news.what === "wait" || news.what === "end") this.open = undefined;
    air.hear(news);
    this.options.along?.band.hear(news);
    // NOTE: Before the rules hear of it, as they then know it already.
    if (news.what === "play") {
      this.beat = news.beat;
      this.strikes = strikesOf(news.passage, news.beat);
      const band = this.current.is === "playing" ? this.current.part.band : undefined;
      this.sounding = sound(news.passage, news.beat, band);
      air.add(this.sounding, rules.kind === "ear" ? this.strikes : []);
      this.awaitsQuiet = true;
      this.tell({ what: "sounds", passage: news.passage, beat: news.beat, band });
    }
    // Playing freely has no "same again": a pause is only a pause, and what was played stays.
    const change = this.isHalting && rules.kind === "free" ? undefined : rules.hear(news);
    if (news.what === "beat") {
      this.beat = news.beat;
      // The game may have played it first; now one reads from the start.
      const first = this.current.is === "playing" ? this.current.part.passage.notes.at(0) : undefined;
      if (news.countIn > 0 && first !== undefined && first !== this.at) this.arrive(first);
      this.tell({ what: "beat", beat: news.beat, countIn: news.countIn });
    }
    if (news.what === "wait") this.tell({ what: "wait", note: news.note });
    if (news.what === "ask") {
      this.asked = news.note;
      // The child compares what it heard with all of the notes, so the first line of them is back, and stays.
      if (this.current.is === "playing" && this.current.part.sounds !== undefined && this.current.part.do === "find") {
        this.beat = undefined;
        this.arrive(this.current.part.playsOn === true ? news.note : this.current.part.passage.notes[0]);
      }
      // After the game has sounded without a beat for the answer, the first one is asked for whenever the child likes.
      const isInTime = this.current.is === "playing" && this.current.part.do === "play";
      this.tell({ what: "ask", note: news.note, due: isInTime ? this.beat?.secondsAt(news.note.start) : undefined });
    }
    if (news.what === "played") this.tell({ what: "played", played: news.played });
    if (news.what === "verdict") {
      const { verdict } = news;
      const { result, note } = verdict;
      const isRight = result === "right" || result === "hesitated";
      const how = isRight ? "right" : rules.isExcused(verdict) ? "unsure" : "mistake";
      const distance = distanceOf(verdict, this.current.is === "playing" ? (this.current.part.song?.written ?? written) : written);
      if (rules.kind === "ear") this.answerForEar(how);
      // Whoever has lost the beat in the fog hears it again.
      if (how === "mistake") air.pulse.silentFrom = Infinity;
      this.tell({ what: "verdict", how, note, verdict, distance, time: this.timeOf(verdict) });
      if (isRight && note !== undefined && this.current.is === "playing" && this.current.part.do === "find") this.arrive(note);
    }
    if (news.what === "end") {
      this.beat = undefined;
      keeper.learn(news.ending);
      if (!this.isHalting) {
        const seen = Math.max(0, ...games.map((game) => game.over?.(change, news.ending) ?? 0));
        this.nextAt = this.options.now() + Math.min(LONGEST_BREAK, Math.max(SHORTEST_BREAK, seen));
        this.become({ is: "between" });
      }
    } else if (change !== undefined && this.current.is === "playing" && rules.next.do !== "offer" && rules.next.do !== "done") {
      const { showKeys, trouble, clues, tempo, sounds } = rules.next;
      const part = { ...this.current.part, showKeys, trouble, clues, ...(rules.kind === "ear" ? { tempo, sounds } : {}) };
      // The page has to tell of the help, too.
      this.become({ is: "playing", part });
      this.tell({ what: "changed", part, change });
    }
    if (change !== undefined) onChange?.(change);
  }
}

/** Each key of a chord comes alone here, but together they shall be about as loud as one tone, as in `planStrikes`. */
const softer = (notes: Expected["notes"], keys: number) => notes.map((note) => ({ ...note, loudness: (note.loudness ?? 1) / Math.sqrt(keys) }));

const strikesOf = ({ notes }: Passage, beat: Beat) => notes.map(({ start }) => beat.secondsAt(start));
