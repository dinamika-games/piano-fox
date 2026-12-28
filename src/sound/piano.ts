// The piano of the game (DESIGN.md, section 8): plays keys at exact times on the clock of the
// AudioContext, tuned to the child's piano, and tells when the room is quiet again, since the
// game does not listen while it plays.
//
// The AudioContext may be the one of the microphone (`Hearing.context`), whose clock then is
// that of all inputs, see `PageClock` in `../input/clock.ts`. It has to be started by a tap, see
// `startWithTap` in `start.ts`.

import { playbackRateFor } from "../hearing/tuning.ts";
import type { PianoSound } from "./pianofile.ts";
import { LEAD, TONES } from "./pianotones.ts";
import { HIGHEST_SOUNDED, LOWEST_SOUNDED, planStrikes, type PlannedStrike, type Strike } from "./strike.ts";

/** What is asked to sound now starts so much later, so that nothing of it is late. */
const SOON = 0.03;
/** Fast enough for "at once", and slow enough not to click. */
const STOP = 0.02;
/** After so many time constants of the damper, a tone is 65 dB softer. */
const DAMPED = 7.5;
/** Up to here, the sound is passed on unchanged; louder one is bent, so that it stays below 1. */
const BENT_FROM = 0.8;
/** The loudest sum of tones which the curve knows. */
const LOUDEST = 4;

export interface Playing {
  /** When it starts, on the clock of the AudioContext: as asked, or later if that was too late. */
  readonly start: number;
  /** When the last key is let go; earlier if it is stopped. */
  readonly end: number;
  /** When the last tone has died away in the computer; the loudspeaker is later by `latencyOf`. Earlier if it is stopped. */
  readonly silentAt: number;
  /**
   * The loudspeaker is silent, also because it was stopped. While the browser holds the sound,
   * as during a call, it waits. An echo of the room may still come.
   */
  readonly quiet: Promise<void>;
  /** At once. Does nothing if it is already over. */
  stop(): void;
}

/** The damper falls on a string: the time in which the tone gets 8.7 dB softer. Low strings take longer. */
export const damperOf = (key: number) => 0.08 - (0.035 * (key - LOWEST_SOUNDED)) / (HIGHEST_SOUNDED - LOWEST_SOUNDED);

/** How long the sound takes from the clock of the AudioContext to the ear, as far as the browser tells. */
export function latencyOf(context: BaseAudioContext): number {
  // NOTE: Not every browser tells the first one, and an offline context has none.
  const { outputLatency, baseLatency } = context as Partial<AudioContext>;
  return outputLatency || baseLatency || 0;
}

export class GamePiano {
  private readonly context: BaseAudioContext;
  private readonly sound: PianoSound;
  private readonly output: AudioNode;
  private readonly playings = new Set<Playing>();
  private rate = 1;

  /** `cents` as in `setTuning`. */
  constructor(context: BaseAudioContext, sound: PianoSound, cents?: number) {
    this.context = context;
    this.sound = sound;
    this.output = limiter(context);
    this.setTuning(cents);
  }

  /** How far the child's piano is off, as in `StoredPiano`; `undefined`: in tune. Holds for what is played next. */
  setTuning(cents: number | undefined): void {
    this.rate = playbackRateFor(cents ?? 0);
  }

  get isSounding(): boolean {
    return this.playings.size > 0;
  }

  /** Waits for all that sounds or is going to, also for what is added meanwhile. */
  async quiet(): Promise<void> {
    while (this.playings.size > 0) await Promise.all([...this.playings].map(({ quiet }) => quiet));
  }

  /** Plays from the moment `at` of the AudioContext on; without it, now. */
  play(strikes: readonly Strike[], at = 0): Playing {
    const { context } = this;
    const planned = planStrikes(strikes);
    const start = Math.max(at, context.currentTime + SOON);
    const group = context.createGain();
    group.connect(this.output);
    const sources = planned.map((strike) => this.strike(strike, start, group));
    let end = planned.reduce((last, { seconds, length }) => Math.max(last, start + seconds + length), start);
    let silentAt = sources.reduce((last, { until }) => Math.max(last, until), start);

    // A silent source, which tells when it is over: on the clock of the sound, not on that of the page.
    const timer = context.createConstantSource();
    timer.offset.value = 0;
    timer.connect(group);
    const ended = new Promise<void>((resolve) => {
      timer.addEventListener("ended", () => resolve(), { once: true });
      // Then nothing sounds any more, and nothing would tell it.
      context.addEventListener("statechange", () => {
        if (context.state === "closed") resolve();
      });
    });
    timer.start();
    timer.stop(silentAt);

    const quiet = ended.then(async () => {
      group.disconnect();
      const latency = latencyOf(context);
      if (latency > 0) await new Promise((resolve) => setTimeout(resolve, 1000 * latency));
      this.playings.delete(playing);
    });
    let isStopped = false;
    const stop = () => {
      const now = context.currentTime;
      if (isStopped || now >= silentAt) return;
      isStopped = true;
      group.gain.setValueAtTime(1, now);
      group.gain.linearRampToValueAtTime(0, now + STOP);
      for (const { source } of sources) source.stop(now + STOP);
      timer.stop(now + STOP);
      silentAt = now + STOP;
      end = Math.min(end, silentAt);
    };
    const playing: Playing = {
      start,
      get end() {
        return end;
      },
      get silentAt() {
        return silentAt;
      },
      quiet,
      stop,
    };
    this.playings.add(playing);
    return playing;
  }

  /** Stops all at once, also what is still to come. */
  stop(): void {
    for (const playing of this.playings) playing.stop();
  }

  private strike({ key, seconds, length, gain }: PlannedStrike, start: number, group: AudioNode): { source: AudioScheduledSourceNode; until: number } {
    const { context, sound } = this;
    const tone = TONES.reduce((best, other) => (Math.abs(other.key - key) < Math.abs(best.key - key) ? other : best));
    const rate = this.rate * 2 ** ((key - tone.key) / 12);
    const source = context.createBufferSource();
    source.buffer = sound.buffer;
    source.playbackRate.value = rate;
    const struck = start + seconds;
    const letGo = struck + length;
    const damper = context.createGain();
    damper.gain.setValueAtTime(gain, 0);
    damper.gain.setTargetAtTime(0, letGo, damperOf(key));
    source.connect(damper).connect(group);
    source.start(struck - LEAD / rate, tone.start, tone.length);
    // The tone itself may be over before.
    const until = Math.min(letGo + DAMPED * damperOf(key), struck + (tone.length - LEAD) / rate);
    source.stop(until);
    return { source, until };
  }
}

/** Passes on all below `BENT_FROM` as it is, and bends what is louder. Without any delay, unlike a compressor. */
function limiter(context: BaseAudioContext): AudioNode {
  // The curve is defined from -1 to 1 only.
  const input = context.createGain();
  input.gain.value = 1 / LOUDEST;
  const shaper = context.createWaveShaper();
  shaper.curve = limiterCurve();
  input.connect(shaper).connect(context.destination);
  return input;
}

/** What comes out for a sum from `-LOUDEST` to `LOUDEST`. */
export function limiterCurve(): Float32Array<ArrayBuffer> {
  const size = 4001;
  return Float32Array.from({ length: size }, (_, i) => {
    const value = ((2 * i) / (size - 1) - 1) * LOUDEST;
    const loud = Math.abs(value);
    if (loud <= BENT_FROM) return value;
    const room = 1 - BENT_FROM;
    return Math.sign(value) * (BENT_FROM + room * Math.tanh((loud - BENT_FROM) / room));
  });
}
