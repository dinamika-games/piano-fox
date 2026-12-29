// Waits for the key which was asked for, and measures its tuning (`tuning.ts`).
// It takes the original sound: the correction for the network must not change what we measure.

import { SoundHistory } from "./history.ts";
import type { Onset } from "./onsets.ts";
import { type KeyProblem, type KeyTuning, measureKey, samplesNeeded } from "./tuning.ts";

/**
 * What came of one strike after a key was asked for. "nothing": it only seemed one, as when the browser leaves out some
 * hundredths of a second of a quiet room. Nobody played, so it must not count as a try.
 */
export type KeyMeasured = KeyTuning | { key: number; problem: KeyProblem | "nothing" };

// The onset detector tells of a strike late, about 60 ms after it.
const KEPT_LONGER = 0.4; // seconds
/** Before the strike, in seconds: as much of it as was heard, or not at all if it is less than the last one. */
const BEFORE = [0.3, 0.15, 0.05];
/** After it. */
const AFTER = 0.2;
/** In dB: what is not at least so much louder than before says nothing if no clear tone was found in it. */
const LEAST_RISE = 3;

export class KeyListener {
  private readonly sampleRate: number;
  private readonly onMeasured: (measured: KeyMeasured) => void;
  private readonly sound: SoundHistory;
  private readonly tone: Float32Array;
  private key: number | undefined;
  /** The frame of the strike whose tone is still being heard. */
  private strike: number | undefined;

  constructor(sampleRate: number, onMeasured: (measured: KeyMeasured) => void) {
    this.sampleRate = sampleRate;
    this.onMeasured = onMeasured;
    this.tone = new Float32Array(samplesNeeded(sampleRate));
    this.sound = new SoundHistory(this.tone.length + Math.round(KEPT_LONGER * sampleRate));
  }

  /** From now on, this key is expected; `undefined`: none. */
  expect(key: number | undefined): void {
    this.key = key;
    this.strike = undefined;
  }

  /**
   * NOTE: What is struck while the tone of the last strike is measured does not
   * count. If it is another key, the two do not look like one tone.
   */
  addOnset({ range, seconds }: Onset): void {
    if (this.key === undefined || range !== "keys") return;
    this.strike ??= Math.round(seconds * this.sampleRate);
  }

  /** The next sound at the original rate; for each piece, call this after the onsets in it. */
  addSound(samples: Float32Array, frame: number): void {
    this.sound.add(samples, frame);
    const { key, strike } = this;
    if (key === undefined || strike === undefined || strike + this.tone.length > this.sound.endFrame) return;
    this.strike = undefined;
    // Some of it was lost in a gap: we wait for the next strike.
    if (!this.sound.read(strike, this.tone)) return;
    const measured = measureKey(this.tone, this.sampleRate, key);
    this.onMeasured(typeof measured !== "string" ? measured : { key, problem: this.isLouder(strike) ? measured : "nothing" });
  }

  /** Something began with the strike, and it is not only the same noise after a gap. */
  private isLouder(strike: number): boolean {
    for (const seconds of BEFORE) {
      const before = new Float32Array(Math.round(seconds * this.sampleRate));
      if (!this.sound.read(strike - before.length, before)) continue;
      // NOTE: The zeros are those which the browser puts in for lost sound, or a noise gate: they do not tell how loud the room is.
      const heard = before.filter((value) => value !== 0);
      const after = this.tone.subarray(0, Math.round(AFTER * this.sampleRate));
      return heard.length === 0 || powerOf(after) >= 10 ** (LEAST_RISE / 10) * powerOf(heard);
    }
    return false;
  }
}

function powerOf(samples: Float32Array): number {
  let sum = 0;
  for (const value of samples) sum += value * value;
  return sum / samples.length;
}
