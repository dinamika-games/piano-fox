// The frame for all games: it drives the rules, the judge, the beat and the sound, and tells the game what
// there is to draw. So a game needs not know how one hears, judges or repeats. Knows no browser: the page
// (`gamepage.ts`) opens the microphone and calls `update` with each picture. See docs/GAMES.md.

import type { Played } from "../input/played.ts";
import type { Beat } from "../judge/beat.ts";
import { distanceOf } from "../judge/distance.ts";
import { Judge } from "../judge/judge.ts";
import type { Expected, Passage } from "../judge/passage.ts";
import type { Timekeeper } from "../judge/timekeeper.ts";
import type { News } from "../judge/try.ts";
import { Waiting } from "../judge/waiting.ts";
import type { WrittenSong } from "../music/abc.ts";
import type { Air, Sounding } from "../sound/air.ts";
import type { Game, GameEvent, Moment } from "./game.ts";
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

export interface FrameOptions {
  rules: Rules;
  /** Each gets all, in this order: the stage first, then the game. */
  games: readonly Game[];
  /** Of the child on this device. */
  keeper: Timekeeper;
  air: Air;
  /** The clock of all which is played, e.g., `PageClock.now`. */
  now(): number;
  /** Sounds the passage from `beat.secondsAt(0)` on: tones, or knocks for claps. */
  sound(passage: Passage, beat: Beat): Sounding & { stop(): void };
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
    this.judge.add(played);
  }

  addUnclear(seconds: number): void {
    this.judge.addUnclear(seconds);
  }

  /** From `Evidence.onLost`: the device was too slow. */
  addLost(from: number, to: number): void {
    this.judge.addLost(from, to);
  }

  /** As in `Judge.setTime`; `undefined`: there is no microphone. */
  setHeardUntil(seconds: number | undefined): void {
    this.heardUntil = seconds;
  }

  /** Nothing counts, and the same comes again at `resume`. Also when the page goes to the background, or the phone is turned upright. */
  pause(): void {
    const { is } = this.current;
    if (is === "paused" || is === "waiting" || is === "done" || is === "stopped") return;
    this.before = this.current;
    this.halt();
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

  /** For good. */
  stop(): void {
    if (this.current.is === "stopped") return;
    this.halt();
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
    if (is === "playing" && this.isLate()) {
      this.halt();
      this.become({ is: "late" });
      return this.draw();
    }
    if (this.awaitsQuiet && !air.isSounding) {
      this.awaitsQuiet = false;
      judge.setQuiet(air.quietAt ?? now());
    }
    judge.setTime(now(), this.heardUntil);
    if (this.current.is === "between" && now() >= this.nextAt && !air.isSounding) this.begin();
    const { beat } = this.moment();
    if (beat !== undefined) this.follow(beat);
    this.draw();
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

  private begin(): void {
    const { rules, keeper, air, games, now } = this.options;
    const { next } = rules;
    if (next.do === "offer") return this.become({ is: "offer", offer: next });
    if (next.do === "done") return this.become({ is: "done" });
    this.lateSince = undefined;
    // Also at the start: while the network was loaded, nobody could listen.
    if (this.behind > LATE) return this.current.is === "late" ? undefined : this.become({ is: "late" });
    const { measuredDelay } = air;
    if (measuredDelay !== undefined) keeper.setDevice({ microphone: measuredDelay, output: air.output });
    const one = rules.newTry(keeper.rule());
    if (one === undefined) throw new Error(`Nothing to play at "${next.do}"`);
    // The child may not have noticed that we begin again, and simply plays on; or it began while the game was still loading.
    if ((this.current.is === "late" || this.at === undefined) && one instanceof Waiting) one.mayBeAnywhere();
    this.beat = undefined;
    this.at = undefined;
    this.become({ is: "playing", part: next });
    for (const game of games) game.begin?.(next);
    const [first] = next.passage.notes;
    if (first !== undefined) this.arrive(first);
    // NOTE: What was struck before does not count: after a mistake, the child may still go on for a while.
    this.judge.begin(one, now() + (next.tempo === undefined ? 0 : SOON));
  }

  /** Ends the try and all which sounds. */
  private halt(): void {
    this.isHalting = true;
    this.sounding?.stop();
    this.sounding = undefined;
    this.awaitsQuiet = false;
    this.judge.stop();
    this.isHalting = false;
    this.options.air.update();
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
    air.hear(news);
    // NOTE: Before the rules hear of it, as they then know it already.
    if (news.what === "play") {
      this.beat = news.beat;
      this.sounding = sound(news.passage, news.beat);
      air.add(this.sounding);
      this.awaitsQuiet = true;
      this.tell({ what: "sounds", passage: news.passage, beat: news.beat });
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
      this.tell({ what: "verdict", how, note, verdict, distance: distanceOf(verdict, this.current.is === "playing" ? (this.current.part.song?.written ?? written) : written) });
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
      const { showKeys, trouble } = rules.next;
      const part = { ...this.current.part, showKeys, trouble };
      // The page has to tell of the help, too.
      this.become({ is: "playing", part });
      this.tell({ what: "changed", part, change });
    }
    if (change !== undefined) onChange?.(change);
  }
}
