// Turns the blocks from the audio thread into what the recognition needs: the
// sound at its original rate for onsets and claps, and steps of 32 ms at 16 kHz
// for the network. It notices when sound was lost.
//
// All times are frames: samples at the original rate since the AudioContext
// started (see `Block`). Divided by the sample rate, they are seconds.

import type { Block } from "./blocks.ts";
import { Resampler } from "./resampler.ts";

export const NETWORK_RATE = 16000;
/** The network works in steps of 32 ms (Kwon, Jeong and Nam, 2020). */
export const STEP_SIZE = 512;

/**
 * When Chrome gets the sound too late, it puts in 10 ms of zeros, and tells nobody. In a ringing tone, the network takes the
 * end of them for a new strike. A microphone never gives so many zeros in a row right after something audible, so these
 * samples count as lost. Silence which comes gradually, as from a noise gate, does not.
 */
const ZEROS = 64;
/** The peak of the last samples before the zeros; -60 dB. */
const AUDIBLE = 0.001;
const JUST_BEFORE = 128;

export interface SoundHandlers {
  /**
   * The sound at the original rate, without gaps between two calls unless
   * `onGap` came between.
   *
   * NOTE: `samples` goes back to the audio thread afterwards, so copy what you
   * want to keep.
   */
  onSound(samples: Float32Array, frame: number): void;
  /** The next 512 samples at 16 kHz; `frame` of the first one is not a whole number. */
  onStep(samples: Float32Array, frame: number): void;
  /**
   * So many frames were lost. What comes next does not continue what came
   * before, so whoever keeps a state has to start again.
   *
   * NOTE: Chrome often leaves out some hundredths of a second right after the
   * start, so one early gap is no sign of a slow device.
   */
  onGap(lostFrames: number): void;
}

export class SoundStream {
  /** For the network only; see `setSpeed` for a piano which is out of tune. */
  readonly resampler: Resampler;

  private readonly handlers: SoundHandlers;
  private expected: number | undefined;
  /** Of the last block, also if its end was no sound. */
  private end: number | undefined;
  private step = new Float32Array(STEP_SIZE);
  private stepFrame = 0;
  private filled = 0;
  /** So many zeros in a row until now. */
  private zeros = 0;
  /** How long ago something was audible, without these zeros. */
  private sinceAudible = Infinity;

  constructor(sampleRate: number, handlers: SoundHandlers) {
    this.resampler = new Resampler(sampleRate, NETWORK_RATE);
    this.handlers = handlers;
  }

  accept({ frame, length, samples }: Block): void {
    if (frame !== this.end) this.sinceAudible = Infinity;
    this.end = frame + length;
    let from = 0;
    for (let i = 0; i < length; i++) {
      if (samples[i] === 0) {
        this.zeros++;
        // NOTE: Zeros at the end of the last block have been passed on already, which does no harm.
        if (this.zeros === ZEROS && this.sinceAudible < JUST_BEFORE) this.take(frame + from, samples.subarray(from, Math.max(from, i + 1 - ZEROS)));
      } else {
        if (this.isCut) from = i;
        this.sinceAudible = Math.abs(samples[i]) >= AUDIBLE ? 0 : this.sinceAudible + 1;
        this.zeros = 0;
      }
    }
    if (!this.isCut) this.take(frame + from, samples.subarray(from, length));
  }

  private get isCut(): boolean {
    return this.zeros >= ZEROS && this.sinceAudible < JUST_BEFORE;
  }

  private take(frame: number, sound: Float32Array): void {
    if (sound.length === 0) return;
    if (frame !== this.expected) {
      // NOTE: We do not fill the gap with silence: that would only be another
      // sudden end and start, and the time is right without it.
      this.resampler.reset(frame);
      this.filled = 0;
      if (this.expected !== undefined) this.handlers.onGap(frame - this.expected);
    }
    this.expected = frame + sound.length;
    this.handlers.onSound(sound, frame);

    const first = this.resampler.nextFrame;
    const resampled = this.resampler.process(sound);
    for (let i = 0; i < resampled.length; i++) {
      if (this.filled === 0) this.stepFrame = first + i * this.resampler.framesPerSample;
      this.step[this.filled++] = resampled[i];
      if (this.filled === STEP_SIZE) {
        const step = this.step;
        this.step = new Float32Array(STEP_SIZE);
        this.filled = 0;
        this.handlers.onStep(step, this.stepFrame);
      }
    }
  }
}
