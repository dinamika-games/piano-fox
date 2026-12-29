// The game and the child share the air (DESIGN.md, section 8). This is the one place which knows who has it:
//
// * While the game sounds (piano, voice, woodpecker, effects), the microphone does not count. `spans` tells
//   from when until when, by the clock of what it hears.
// * While the child plays, there is only the tick. It is told to the recognition with the time at which
//   the microphone hears it.
// * What one sees belongs to what one hears, so `audible` tells which moment comes out of the loudspeaker now.
//
// Knows no browser, so a test can play all of it. How to use it, and how long we do not listen: docs/BEAT.md.

import type { Tick as HeardTick } from "../hearing/evidence.ts";
import type { Span } from "../hearing/deaf.ts";
import type { Onset } from "../hearing/onsets.ts";
import { Pulse } from "../judge/pulse.ts";
import type { News } from "../judge/try.ts";
import { RoundTrip } from "./roundtrip.ts";
import { TICK_HZ, TICK_KEY } from "./tick.ts";
import { type PlayTick, Ticker } from "./ticker.ts";

/** Whatever the game sounds, as `Playing` of the piano. The times may still change, as when it is stopped. */
export interface Sounding {
  /** On the clock of the AudioContext. */
  readonly start: number;
  /** After this, nothing begins any more which could be taken for a strike. It may still fade. */
  readonly end: number;
}

/** What sounds, and whether it is the voice. */
type Told = { readonly sounding: Sounding; readonly isVoice: boolean };

/** What we need of an AudioContext. */
export type SoundClock = Pick<AudioContext, "currentTime" | "state"> & Partial<Pick<AudioContext, "outputLatency" | "baseLatency">>;

/** An onset may seem so much too early, in seconds. */
const EARLY = 0.03;
/** So long, in seconds, the room and the damper of the piano may still make something which looks like a strike. */
export const RINGS = 0.1;
/** Until we have heard our own ticks: so much later than the loudspeaker the microphone may be, in seconds. */
export const UNKNOWN = 0.15;
/** About as late it mostly is, we guess. */
const USUAL = 0.04;
/** What a browser tells of its delay is not believed beyond this, in seconds. */
const LONGEST_TOLD = 1;
/** For so long, what is over is still known, as the recognition tells of it later; in seconds. */
const KEPT = 5;

export interface AirHandlers {
  /** Whenever they change: for `Evidence.setDeaf` and `Hearing.setDeaf`. */
  onDeaf(spans: readonly Span[]): void;
  /** For `Evidence.addTick`. */
  onTick(tick: HeardTick): void;
  /** Whenever the ticks are switched on or off; for `Hearing.setTick`. `undefined`: it does not tick. */
  onTicking(hertz: number | undefined): void;
}

export class Air {
  /** The beat, for the picture. */
  readonly pulse = new Pulse();
  /** Whether the ticks sound; the beat is seen either way. */
  ticks = true;
  private readonly clock: SoundClock;
  private readonly handlers: AirHandlers;
  private readonly ticker: Ticker;
  private readonly roundTrip = new RoundTrip();
  private soundings: Told[] = [];
  private told: readonly Span[] = [];
  private isPaused = false;
  private hertz: number | undefined;

  constructor(clock: SoundClock, playTick: PlayTick, handlers: AirHandlers) {
    this.clock = clock;
    this.handlers = handlers;
    this.ticker = new Ticker(playTick, (seconds) => {
      if (!this.isSpoken(seconds)) this.roundTrip.addTick(seconds);
      handlers.onTick({ seconds: seconds + this.delay, key: TICK_KEY });
    });
  }

  /**
   * The game sounds this, now or soon. To be told before it starts. `strikes`: when its tones begin. In a game without ticks, the delay is
   * learned from them.
   */
  add(sounding: Sounding, strikes: readonly number[] = []): void {
    this.soundings.push({ sounding, isVoice: false });
    for (const seconds of strikes) this.roundTrip.addTick(seconds);
    this.update();
  }

  /** The same for the voice: also over it, a clear strike of the child is heard, and the game then stops it. To be told as soon as it begins. */
  addVoice(sounding: Sounding): void {
    this.soundings.push({ sounding, isVoice: true });
    this.update();
  }

  /** All news of `Judge`. */
  hear(news: News): void {
    this.pulse.hear(news);
    // At once, as a tick may be planned which is no longer wanted.
    this.update();
  }

  /** All onsets of the microphone: from our own ticks, we learn the delay. */
  addOnset({ range, seconds }: Pick<Onset, "range" | "seconds">): void {
    // A syllable near a tick is not the tick.
    if (range === "keys" && !this.isSpoken(seconds)) this.roundTrip.addOnset(seconds);
  }

  /** Takes back all ticks, and plans none until `resume`. What else sounds has to be stopped where it was started. */
  pause(): void {
    this.isPaused = true;
    this.update();
  }

  resume(): void {
    this.isPaused = false;
    this.update();
  }

  /** Many times a second, best with each picture. */
  update(): void {
    const { currentTime: now, state } = this.clock;
    // NOTE: While the browser holds the sound, as during a call, what is planned would come afterwards.
    const isTicking = this.ticks && !this.isPaused && state === "running";
    this.ticker.update(now, isTicking ? (from, to) => this.pulse.ticks(from, to) : undefined);
    const hertz = this.ticks ? TICK_HZ : undefined;
    if (hertz !== this.hertz) this.handlers.onTicking((this.hertz = hertz));
    this.roundTrip.update(now);
    this.soundings = this.soundings.filter(({ sounding: { end } }) => end > now - KEPT);
    const spans = this.spans;
    if (isSame(spans, this.told)) return;
    this.told = spans;
    this.handlers.onDeaf(spans);
  }

  /** When the microphone hears the game itself, so that nothing of it counts. */
  get spans(): readonly Span[] {
    const { latest } = this;
    return this.soundings.filter(({ sounding: { start, end } }) => end > start).map(({ sounding: { start, end }, isVoice }) => ({ from: start - EARLY, until: end + latest + RINGS, ...(isVoice ? { isVoice } : {}) }));
  }

  /** At most so much later than the clock of the sound the microphone hears the game, in seconds. */
  get latest(): number {
    return this.roundTrip.seconds ?? this.output + UNKNOWN;
  }

  private isSpoken(seconds: number): boolean {
    return this.soundings.some(({ sounding: { start, end }, isVoice }) => isVoice && seconds >= start - EARLY && seconds <= end + this.latest);
  }

  /** The game sounds, or will: the child has to wait. */
  get isSounding(): boolean {
    const quietAt = this.quietAt;
    return quietAt !== undefined && this.clock.currentTime < quietAt;
  }

  /**
   * When the last tone has left the loudspeaker: for `Judge.setQuiet`, once this moment has come. From then on, keys
   * and the screen count; the microphone a little later, which `spans` takes care of.
   */
  get quietAt(): number | undefined {
    const last = this.soundings.reduce((latest, { sounding: { end } }) => Math.max(latest, end), -Infinity);
    return last === -Infinity ? undefined : last + this.output;
  }

  /** How much later than the clock of the sound the microphone hears the game, in seconds. */
  get delay(): number {
    return this.roundTrip.seconds ?? this.output + USUAL;
  }

  /** The same, only if we have heard our own ticks. */
  get measuredDelay(): number | undefined {
    return this.roundTrip.seconds;
  }

  /** How late the loudspeaker is, in seconds: as the browser tells, as far as this fits what we heard. */
  get output(): number {
    const { outputLatency, baseLatency } = this.clock;
    // NOTE: Not every browser tells the first one, and Chrome says 0 before anything sounded.
    const told = [outputLatency, baseLatency].find((value) => value !== undefined && value > 0 && value <= LONGEST_TOLD) ?? 0;
    const measured = this.roundTrip.seconds;
    // Over Bluetooth, browsers often do not know how late it is. The microphone alone is hardly later than this.
    return measured === undefined ? told : Math.min(measured, Math.max(told, measured - UNKNOWN));
  }

  /** Which moment of the clock one hears now: for `Pulse.shownAt`. */
  audible(now: number): number {
    return now - this.output;
  }
}

/** Within a millisecond, as the measured delay wavers a little. */
function isSame(some: readonly Span[], others: readonly Span[]): boolean {
  return some.length === others.length && some.every(({ from, until, isVoice }, i) => isVoice === others[i].isVoice && Math.abs(from - others[i].from) < 1e-3 && Math.abs(until - others[i].until) < 1e-3);
}
