// A few numbers which tell a clap from a key, a voice or a knock (DESIGN.md,
// section 9), measured in the 50 ms after an onset of the range "claps", and in what comes
// before and goes on until 110 ms. `clapclassifier.ts` decides what to make of them.
//
// * All but `level` and `highest` are ratios, so they do not depend on the loudness, as long as it
//   stands out from what was there before.
// * All are computed at 16 kHz, thus from what lies below about 7 kHz, so they are
//   the same at each sample rate.
// * What was heard right before the onset, such as a ringing key or a voice, is taken
//   out: its energy, or its spectrum, is subtracted from that after the onset. That is
//   the spectral subtraction of Boll (1979).
//
// That a clap is known by how sudden, how bright and how quickly gone it is, we took
// from esp32-clap-detection (MartynU, 2026); `docs/CLAPS.md` tells why we measure just
// these, and how well each of them works, `docs/REFERENCES.md` has the works.

import { HighPass } from "./highpass.ts";
import type { SoundHistory } from "./history.ts";
import { withoutTone } from "./notch.ts";
import type { Onset } from "./onsets.ts";
import { Resampler } from "./resampler.ts";
import { Spectrum } from "./spectrum.ts";

export interface ClapFeatures {
  /** How suddenly it starts: by how many dB the level jumps within some ms, 0 to 20. */
  jump: number;
  /** Which part of the sound comes in the first 3 ms of the attack, 0 to 1. */
  early: number;
  /** How quickly it is gone: the level after the first 10 ms of the attack against that in them, in dB, -30 to 20. */
  fade: number;
  /** Which part lies between 1 and 4 kHz, 0 to 1. */
  middle: number;
  /** Where the middle of the spectrum lies, in octaves above 1 kHz, about -2 to 2.8. */
  brightness: number;
  /** How far the strongest frequency from 300 Hz to 3 kHz stands out, in dB: little for noise, 0 to 17. */
  peak: number;
  /** How much of a pitch is left from 18 to 50 ms after the onset, 0 (none, or silence) to 1. */
  pitch: number;
  /** The level from 150 to 10 ms before the onset, against that in the first 10 ms of the attack, in dB, -40 to 20. */
  before: number;
  /** The same from 60 to 110 ms after the onset: a word goes on, a clap does not. */
  after: number;
  /** As `before`, but only what lies above 2 kHz. */
  brightBefore: number;
  /** How loud it is: the level in the first 10 ms of the attack in dB; 0 is a sound at full scale. Not a ratio. */
  level: number;
  /** The highest sample of the first 30 ms, 0 to 1, as the microphone gave it: at 1, it was at its limit. */
  highest: number;
}

const RATE = 16000;
const ms = (milliseconds: number) => (milliseconds * RATE) / 1000;

// All in samples at 16 kHz.
const BEFORE = ms(40);
// Before that, for the filters to settle.
const SETTLING = ms(10);
const AFTER = ms(50);
// The onset may be off by some ms, so what is close to it counts as neither.
const EDGE = ms(4);
// What comes before and goes on after it. NOTE: The fastest claps are 125 ms apart, so more
// than this may be the next clap.
const LONG_BEFORE = ms(150);
const BEFORE_EDGE = ms(10);
const LONG_AFTER = ms(110);
const GOES_ON = ms(60);
const AROUND_RANGE = [-40, 20]; // dB
const WINDOW = 256;
// The window starts a little before the onset, as it fades in.
const WINDOW_LEAD = ms(2);
const JUMP_BEFORE = ms(6);
const JUMP_EDGE = ms(2);
const JUMP_AFTER = ms(4);
const BRIGHT_FROM = 2000; // Hz
const MOST_JUMP = 20; // dB
const EARLY = ms(3);
const BODY = ms(10);
const FADE_RANGE = [-30, 20]; // dB
// The attack is where the level first comes within 10 dB of its peak. A faint sound may come
// before, such as that of the fingers, and only its loudness decides whether it is the onset.
const ATTACK_FROM = -ms(2);
const ATTACK_TO = ms(30);
const ATTACK_LEVEL = 0.1;
const RUMBLE = 200; // Hz
const PITCH_START = ms(18);
const PITCH_LENGTH = AFTER - PITCH_START;
// From 1 kHz down to 80 Hz.
const SHORTEST_PERIOD = ms(1);
const LONGEST_PERIOD = ms(12.5);
/** What is left has to be more than this part of all, or the difference is only chance. */
const LEAST_LEFT = 0.3;
/** How narrow the tick is taken out: with 2, about 480 Hz of 960. What is left of a clap still looks like one. */
const TICK_QUALITY = 2;
/** In dB: if less is left, it was the tick alone. */
const LEFT_OF_TICK = -15;
// Far below any microphone, so that nothing is divided by 0.
const SILENCE = 1e-12;

const decibels = (ratio: number) => 10 * Math.log10(ratio);

/** Gives the features of each onset as soon as the 110 ms after it were heard. */
export class ClapListener {
  private readonly sampleRate: number;
  private readonly sound: SoundHistory;
  private readonly onFeatures: (features: ClapFeatures, onset: Onset) => void;
  private readonly resampler: Resampler;
  private readonly spectrum = new Spectrum(WINDOW);
  private readonly piece: Float32Array;
  private readonly lead: number;
  private waiting: Onset[] = [];
  private tick: number | undefined;

  /** `sound` is what the onset detector heard. */
  constructor(sampleRate: number, sound: SoundHistory, onFeatures: (features: ClapFeatures, onset: Onset) => void) {
    this.sampleRate = sampleRate;
    this.sound = sound;
    this.onFeatures = onFeatures;
    this.resampler = new Resampler(sampleRate, RATE);
    // NOTE: These are whole numbers for all usual rates; for others, it is off by
    // less than a sample.
    this.lead = Math.round(((SETTLING + LONG_BEFORE) / RATE) * sampleRate);
    // The filter of the resampler needs some more sound at the end.
    this.piece = new Float32Array(this.lead + Math.ceil((LONG_AFTER / RATE) * sampleRate) + this.resampler.delayFrames + 2);
  }

  /** While the game ticks, the frequency of its tick in Hz: under a loud one, a clap would not look like a clap. */
  setTick(hertz: number | undefined): void {
    this.tick = hertz;
  }

  /** An onset of the range "claps". */
  addOnset(onset: Onset): void {
    this.waiting.push(onset);
  }

  /** To be called whenever new sound has arrived in `sound`. */
  update(): void {
    const { waiting, piece, sound, lead, resampler } = this;
    while (waiting.length > 0) {
      const from = Math.round(waiting[0].seconds * this.sampleRate) - lead;
      const known = sound.read(from, piece);
      if (!known && from + piece.length > sound.endFrame) return;
      const onset = waiting.shift()!;
      // Without the sound before, right after the start or a gap, there are no features.
      if (!known) continue;
      resampler.reset(0);
      const highest = this.highestIn(piece);
      this.onFeatures({ ...this.measure(this.withoutTick(resampler.process(piece))), highest }, onset);
    }
  }

  private withoutTick(long: Float32Array): Float32Array {
    if (this.tick === undefined) return long;
    const left = withoutTone(long, this.tick, TICK_QUALITY, RATE);
    const at = SETTLING + LONG_BEFORE;
    const part = decibels(power(left, at, at + ATTACK_TO) / power(long, at, at + ATTACK_TO));
    // NOTE: What is left of the tick itself is its sudden start, which looks like a very soft clap.
    return part < LEFT_OF_TICK ? long : left;
  }

  private highestIn(piece: Float32Array): number {
    const samples = (length: number) => Math.round((length / RATE) * this.sampleRate);
    let highest = 0;
    for (let i = this.lead - samples(EDGE); i < this.lead + samples(ATTACK_TO); i++) highest = Math.max(highest, Math.abs(piece[i]));
    return highest;
  }

  /** `long` is at 16 kHz, with the onset after `SETTLING + LONG_BEFORE` samples. */
  private measure(long: Float32Array): Omit<ClapFeatures, "highest"> {
    const settling = long.subarray(LONG_BEFORE - BEFORE, LONG_BEFORE + SETTLING + AFTER);
    const filtered = (frequency: number) => new HighPass(frequency, RATE).process(settling).subarray(SETTLING);
    const high = filtered(BRIGHT_FROM);
    const jump = power(high, BEFORE, BEFORE + JUMP_AFTER) / power(high, BEFORE - JUMP_BEFORE, BEFORE - JUMP_EDGE);

    const all = filtered(RUMBLE);
    const background = power(all, EDGE, BEFORE - EDGE);
    const left = (from: number, to: number) => {
      const whole = power(all, BEFORE + from, BEFORE + to);
      return Math.max(whole - background, 0.001 * whole);
    };
    const attack = attackOf(all, background);
    const body = left(attack, attack + BODY) * BODY;
    const rest = left(attack + BODY, AFTER) * (AFTER - attack - BODY);

    return {
      jump: Math.min(MOST_JUMP, Math.max(0, decibels(jump))),
      early: Math.min(1, (left(attack, attack + EARLY) * EARLY) / (body + rest)),
      fade: Math.min(FADE_RANGE[1], Math.max(FADE_RANGE[0], decibels(rest / (AFTER - attack - BODY) / (body / BODY)))),
      ...this.measureSpectrum(settling.subarray(SETTLING)),
      pitch: pitchLeft(all),
      ...measureAround(long, attack),
    };
  }

  private measureSpectrum(samples: Float32Array): Pick<ClapFeatures, "middle" | "brightness" | "peak"> {
    const { spectrum } = this;
    const powerAt = (start: number) => spectrum.compute(samples.subarray(start, start + WINDOW)).slice();
    const last = BEFORE - EDGE - WINDOW;
    const before = [0, last / 2, last].map(powerAt);
    const after = powerAt(BEFORE - WINDOW_LEAD);

    const step = RATE / WINDOW;
    let whole = 0;
    let middle = 0;
    let octaves = 0;
    let highest = 0;
    let voiced = 0;
    let count = 0;
    for (let i = Math.ceil(RUMBLE / step); i * step < 7000; i++) {
      const background = (before[0][i] + before[1][i] + before[2][i]) / 3;
      // What is left of a band is never less than a small part, as the background changes by chance.
      const value = Math.max(after[i] - background, 0.02 * after[i]) + SILENCE;
      const frequency = i * step;
      whole += value;
      octaves += value * Math.log2(frequency / 1000);
      if (frequency >= 1000 && frequency < 4000) middle += value;
      if (frequency >= 300 && frequency < 3000) {
        highest = Math.max(highest, value);
        voiced += value;
        count++;
      }
    }
    return { middle: middle / whole, brightness: octaves / whole, peak: decibels((highest * count) / voiced) };
  }
}

/** What is around the attack, which begins `attack` samples after the onset. `long` as in `measure`. */
function measureAround(long: Float32Array, attack: number): Pick<ClapFeatures, "before" | "after" | "brightBefore" | "level"> {
  const onset = SETTLING + LONG_BEFORE;
  const levels = (frequency: number) => {
    const filtered = new HighPass(frequency, RATE).process(long);
    const body = power(filtered, onset + attack, onset + attack + BODY);
    const against = (from: number, to: number) =>
      Math.min(AROUND_RANGE[1], Math.max(AROUND_RANGE[0], decibels(power(filtered, from, to) / body)));
    return {
      before: against(SETTLING, onset - BEFORE_EDGE),
      after: against(onset + GOES_ON, onset + LONG_AFTER),
      level: decibels(body),
    };
  };
  return { ...levels(RUMBLE), brightBefore: levels(BRIGHT_FROM).before };
}

/** How many samples after the onset the attack begins. */
function attackOf(samples: Float32Array, background: number): number {
  // NOTE: Within 1 ms, a low tone has up to twice its mean power, as it swings.
  const left = (at: number) => Math.max(0, power(samples, BEFORE + at, BEFORE + at + ms(1)) - 2 * background);
  let highest = 0;
  for (let at = ATTACK_FROM; at < ATTACK_TO; at += ms(1)) highest = Math.max(highest, left(at));
  let at = ATTACK_FROM;
  while (left(at) < ATTACK_LEVEL * highest) at += ms(1);
  // Nothing stands out: then the onset itself counts.
  return highest === 0 ? 0 : at;
}

/** On average for each sample. */
function power(samples: Float32Array, from: number, to: number): number {
  let sum = 0;
  for (let i = from; i < to; i++) sum += samples[i] * samples[i];
  return sum / (to - from) + SILENCE;
}

/**
 * The highest peak of the autocorrelation from 18 to 50 ms after the onset, without that
 * of the sound before it.
 */
function pitchLeft(samples: Float32Array): number {
  // For each period the mean of the products, as they get fewer for longer ones.
  const correlation = (from: number, period: number) => {
    let sum = 0;
    for (let i = from; i < from + PITCH_LENGTH - period; i++) sum += samples[i] * samples[i + period];
    return sum / (PITCH_LENGTH - period);
  };
  const before = BEFORE - EDGE - PITCH_LENGTH;
  const after = BEFORE + PITCH_START;
  const whole = correlation(after, 0);
  const energy = whole - correlation(before, 0);
  if (energy <= LEAST_LEFT * whole + SILENCE) return 0;
  let best = 0;
  for (let period = SHORTEST_PERIOD; period <= LONGEST_PERIOD; period++) {
    best = Math.max(best, correlation(after, period) - correlation(before, period));
  }
  return Math.min(1, best / energy);
}
