// How far the piano is out of tune (DESIGN.md, section 9), from single keys
// which the child plays when asked, so that we know which key it should be.
//
// The partials of a stiff string are sharper than the multiples of the lowest
// one, by the formula of Fletcher (1964). So we fit its two numbers, the pitch
// and the inharmonicity, to the peaks of the spectrum: first by trying all
// pitches, which adds up what lies at the partials (as Hermes, 1988, adds
// subharmonics), then exactly, by least squares over the peaks (as Rauhala,
// Lehtonen and Välimäki, 2007, by making the deviations small). No partial has to be
// there, not even the lowest one, which small microphones hardly hear.
//
// Several keys are combined by the mean of those near their median, so that a wrong key
// or a bad string cannot move it (Hampel, 1974), and the others all count. See `docs/TUNING.md` and `docs/REFERENCES.md`.

import { Spectrum } from "./spectrum.ts";

/** What one struck key says. */
export interface KeyTuning {
  /** The key which was asked for, as a MIDI number. */
  key: number;
  /**
   * How far the lowest partial is above (or below 0: below) that of the key in a
   * tuned piano, with A4 at 440 Hz, in hundredths of a semitone. It may be more than
   * a semitone, if another key was played.
   */
  cents: number;
  /** From 0 to 1: how well the partials of one string explain the sound. */
  certainty: number;
  /** Fletcher's B, for a look at the strings; typically 0.0004 for the middle C. */
  inharmonicity: number;
  /** How loud the first moments of the tone are, in dB as in `Level`. */
  level: number;
}

/** Why a sound says nothing about the tuning. */
export type KeyProblem = "soft" | "unclear";

/** After the strike, in seconds: the noise of the hammer and the key has to be gone. */
export const MEASURED_FROM = 0.05;
// The window, rounded to a power of two samples: 0.68 s at 48 kHz.
const MEASURED_LENGTH = 0.7;
// If the tone fades by more than this over the window, in dB, the key was let go
// early, and half of the window is taken.
const LET_GO = 25;

/** How far we look, in cents: an octave and a semitone. */
const WIDEST = 1300;
const PITCH_STEP = 4;
/** Tried first; then it is fitted. */
const INHARMONICITIES = [0.00005, 0.0003, 0.0007, 0.0015, 0.003];
const MOST_INHARMONIC = 0.005;
const PARTIALS = 12;
// The low partials say most: they are strong, and hardly touched by the
// inharmonicity. Where many are missing, it was another key.
const HIGHEST_FREQUENCY = 5000;
const LOWEST_FREQUENCY = 70;

// A peak counts from so many dB above the noise around it, and down to so many
// dB below the strongest one.
const LEAST_PEAK = 13;
const PEAK_RANGE = 45;
/** How far a peak may be from its partial, in cents: in the search, and in the fit. */
const SEARCH_WIDTH = 12;
const FIT_WIDTH = 25;
/** Below this, it is not one clear tone. */
const LEAST_CERTAINTY = 0.5;

interface Peak {
  frequency: number;
  /**
   * How much it counts: its level in dB above the noise around it, or above what
   * is too far below the strongest peak, whichever is less.
   */
  weight: number;
}

/** How many samples `measureKey` needs from the strike on. */
export function samplesNeeded(sampleRate: number): number {
  return Math.round(MEASURED_FROM * sampleRate) + windowSize(sampleRate);
}

const windowSize = (sampleRate: number) => 2 ** Math.round(Math.log2(MEASURED_LENGTH * sampleRate));

/** The frequency of a key in a tuned piano. */
export const frequencyOfKey = (key: number) => 440 * 2 ** ((key - 69) / 12);

/**
 * Measures one key; `samples` starts with the strike and has `samplesNeeded`
 * samples, at the original rate, not at the corrected one.
 */
export function measureKey(samples: Float32Array, sampleRate: number, key: number): KeyTuning | KeyProblem {
  const from = Math.round(MEASURED_FROM * sampleRate);
  let size = windowSize(sampleRate);
  if (samples.length < from + size) throw new RangeError(`Too short: ${samples.length} samples`);
  const levelOf = (at: number, length: number) => {
    let sum = 0;
    for (let i = at; i < at + length; i++) sum += samples[i] ** 2;
    return 10 * Math.log10(sum / length + 1e-12);
  };
  const eighth = size >> 3;
  if (levelOf(from, eighth) - levelOf(from + size - 2 * eighth, eighth) > LET_GO) size >>= 1;

  const power = new Spectrum(size).compute(samples.subarray(from, from + size));
  const peaks = findPeaks(power, sampleRate / size, frequencyOfKey(key));
  if (peaks.length === 0) return "soft";

  const expected = frequencyOfKey(key);
  let best = { score: 0, cents: 0, inharmonicity: 0 };
  for (let cents = -WIDEST; cents <= WIDEST; cents += PITCH_STEP) {
    for (const inharmonicity of INHARMONICITIES) {
      const score = scoreOf(peaks, expected * 2 ** (cents / 1200), inharmonicity, SEARCH_WIDTH);
      if (score > best.score) best = { score, cents, inharmonicity };
    }
  }
  if (best.score === 0) return "unclear";
  const fitted = fit(peaks, expected * 2 ** (best.cents / 1200), best.inharmonicity, key + best.cents / 100);
  const certainty = scoreOf(peaks, fitted.pitch, fitted.inharmonicity, SEARCH_WIDTH);
  if (!(certainty >= LEAST_CERTAINTY)) return "unclear";
  return {
    key,
    cents: 1200 * Math.log2(partial(fitted.pitch, fitted.inharmonicity, 1) / expected),
    certainty,
    inharmonicity: fitted.inharmonicity,
    level: levelOf(0, Math.round(0.2 * sampleRate)),
  };
}

/** Fletcher's formula; `pitch` is that of the same string if it were not stiff. */
const partial = (pitch: number, inharmonicity: number, n: number) => pitch * n * Math.sqrt(1 + inharmonicity * n * n);

const centsBetween = (a: number, b: number) => 1200 * Math.log2(a / b);

function findPeaks(power: Float32Array, step: number, expected: number): Peak[] {
  const from = Math.max(3, Math.round(LOWEST_FREQUENCY / step));
  const to = Math.min(power.length - 3, Math.round(HIGHEST_FREQUENCY / step));
  // Wide enough that the partials themselves are only a small part of it.
  const around = Math.max(8, Math.round(expected / 3 / step));
  const noise = floorOf(power, around);
  const found: Peak[] = [];
  const levels: number[] = [];
  for (let i = from; i < to; i++) {
    const here = power[i];
    if (!(here > power[i - 1] && here >= power[i + 1] && here > power[i - 2] && here > power[i + 2])) continue;
    const height = 10 * Math.log10(here / noise(i));
    if (height < LEAST_PEAK) continue;
    // The vertex of the parabola through the three levels in dB, which for Hann's
    // window is exact to some hundredths of a step (Jacobsen and Kootsookos, 2007).
    const [a, b, c] = [power[i - 1], here, power[i + 1]].map(Math.log);
    const frequency = (i + (a - c) / (2 * (a - 2 * b + c))) * step;
    found.push({ frequency, weight: height });
    levels.push(10 * Math.log10(here));
  }
  const least = levels.reduce((a, b) => Math.max(a, b), -Infinity) - PEAK_RANGE;
  found.forEach((peak, i) => (peak.weight = Math.min(peak.weight, levels[i] - least)));
  return found.filter(({ weight }) => weight > 0);
}

/** The median of the power around each place, computed at some places only. */
function floorOf(power: Float32Array, around: number): (i: number) => number {
  const hop = Math.max(1, around >> 1);
  const medians: number[] = [];
  for (let at = 0; at < power.length + hop; at += hop) {
    const part = power.slice(Math.max(0, at - around), at + around + 1).sort();
    medians.push(part.length === 0 ? medians[medians.length - 1] : part[part.length >> 1] + 1e-16);
  }
  return (i) => medians[Math.round(i / hop)];
}

/**
 * From 0 to 1: the part of the peaks which are partials, times the part of the
 * low partials which are there. The octave above leaves out half of the peaks,
 * and the one below lacks half of its partials, so both lose.
 */
function scoreOf(peaks: Peak[], pitch: number, inharmonicity: number, width: number): number {
  let all = 0;
  for (const { weight } of peaks) all += weight;
  let explained = 0;
  let present = 0;
  let wanted = 0;
  let at = 0;
  for (let n = 1; n <= PARTIALS; n++) {
    const frequency = partial(pitch, inharmonicity, n);
    if (frequency > HIGHEST_FREQUENCY) break;
    while (at < peaks.length - 1 && Math.abs(peaks[at + 1].frequency - frequency) <= Math.abs(peaks[at].frequency - frequency)) at++;
    // Cents as a straight line, which is close enough here, as this runs very often.
    const off = ((peaks[at].frequency / frequency - 1) * (1200 / Math.LN2)) / width;
    const near = Math.abs(off) > 4 ? 0 : Math.exp(-0.5 * off * off);
    explained += near * peaks[at].weight;
    if (frequency < LOWEST_FREQUENCY) continue;
    // The first one is often lost, and the high ones fade.
    const importance = n === 1 ? 0.5 : 1 / n;
    present += near * importance;
    wanted += importance;
  }
  return wanted === 0 ? 0 : Math.sqrt((explained / all) * (present / wanted));
}

/** Least squares over the peaks near the partials; each round uses the last result. */
function fit(peaks: Peak[], pitch: number, inharmonicity: number, key: number): { pitch: number; inharmonicity: number } {
  for (let round = 0; round < 6; round++) {
    // cents(n) = offset + slope * n^2, as the logarithm of Fletcher's formula is
    // nearly straight in B n^2 when that is small.
    let [w, x, y, xx, xy] = [0, 0, 0, 0, 0];
    const perUnit = 600 / Math.LN2;
    for (let n = 1; n <= PARTIALS; n++) {
      const frequency = partial(pitch, inharmonicity, n);
      for (const peak of peaks) {
        const off = centsBetween(peak.frequency, frequency);
        if (Math.abs(off) > FIT_WIDTH) continue;
        // Tukey's biweight (Beaton and Tukey, 1974): what lies far away counts less.
        const weight = peak.weight * (1 - (off / FIT_WIDTH) ** 2) ** 2;
        const square = n * n;
        w += weight;
        x += weight * square;
        y += weight * off;
        xx += weight * square * square;
        xy += weight * square * off;
      }
    }
    if (w === 0) break;
    // With few partials, the inharmonicity stays near what is usual.
    const usual = usualInharmonicity(key);
    const pull = 20 / (perUnit * usual) ** 2;
    xx += pull;
    xy += pull * perUnit * (usual - inharmonicity);
    const determinant = w * xx - x * x;
    const slope = (w * xy - x * y) / determinant;
    const next = Math.min(MOST_INHARMONIC, Math.max(0, inharmonicity + slope / perUnit));
    const offset = (y - (next - inharmonicity) * perUnit * x) / w;
    pitch *= 2 ** (offset / 1200);
    inharmonicity = next;
  }
  return { pitch, inharmonicity };
}

// NOTE: Rough, from our recordings of an upright piano; see docs/TUNING.md.
const usualInharmonicity = (key: number) => Math.max(0.0002, 0.00036 * 2 ** ((key - 60) / 9));

/** Why the keys together do not give an answer. */
export type TuningProblem =
  /** Not enough of them were heard well. */
  | "too few"
  /** They are off by different amounts: wrong keys, or a piano with bad strings. */
  | "disagree"
  /** They agree, but on so much that other keys must have been played. */
  | "other keys";

export interface PianoTuning {
  /** Below 0: the piano is flat. In hundredths of a semitone. */
  cents: number;
  /** From 0 to 1. */
  certainty: number;
  /** How far a typical key is from `cents`. */
  spread: number;
  /** How loud a typical key is, in dB as in `Level`. */
  level: number;
  /**
   * The piano is off by half a semitone or more, so without the correction, it
   * would be taken for its neighbouring keys. An adult should confirm it, as
   * playing each asked key one too low sounds just the same.
   */
  needsConfirmation: boolean;
}

/**
 * The keys for "Hello, piano!": the five of the first songs, under one hand.
 *
 * NOTE: Their distances are not all the same, and that matters: with the hand
 * one white key further, they are off by 2, 2, 1, 2 and 2 semitones.
 */
export const ASKED_KEYS = [60, 62, 64, 65, 67] as const;
/** So many keys have to agree. */
const LEAST_KEYS = 4;
/** How far apart keys may be from the median to agree, in cents. */
export const AGREEING = 20;
/** A key further from the others than this was probably another one: less than half a semitone. */
const NOT_ANOTHER_KEY = 40;
/** Beyond, it was not the asked key. */
export const MOST_CENTS = 150;
export const HALF_SEMITONE = 50;

export const median = (values: readonly number[]): number => {
  const sorted = [...values].sort((a, b) => a - b);
  const middle = sorted.length >> 1;
  return sorted.length % 2 === 1 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
};

/** Combines the keys, each measured once. */
export function combineKeys(keys: readonly KeyTuning[]): PianoTuning | TuningProblem {
  if (keys.length < LEAST_KEYS) return "too few";
  const middle = median(keys.map(({ cents }) => cents));
  const agreeing = keys.filter(({ cents }) => Math.abs(cents - middle) <= AGREEING);
  if (agreeing.length < Math.max(LEAST_KEYS, 0.75 * keys.length)) return "disagree";
  const cents = agreeing.reduce((sum, key) => sum + key.cents, 0) / agreeing.length;
  if (Math.abs(cents) > MOST_CENTS) return "other keys";
  // NOTE: On a flat piano with the hand one white key too high, four of five keys
  // agree on less than MOST_CENTS. Only the fifth one gives it away.
  const isFar = Math.abs(cents) >= HALF_SEMITONE;
  const isAlone = (key: KeyTuning) => Math.abs(key.cents - middle) > NOT_ANOTHER_KEY;
  if (isFar && (keys.length < ASKED_KEYS.length || keys.some(isAlone))) return "disagree";
  const spread = median(keys.map((key) => Math.abs(key.cents - cents)));
  const clear = median(agreeing.map((key) => key.certainty));
  return {
    cents,
    // Keys which disagree by as much as we allow halve it.
    certainty: clear * (agreeing.length / keys.length) * (1 - spread / (2 * AGREEING)),
    spread,
    level: median(agreeing.map((key) => key.level)),
    needsConfirmation: isFar,
  };
}

/**
 * How much faster to play the sound, so that the piano sounds in tune to the
 * network: `Resampler.setSpeed`.
 */
export const correctionOf = (cents: number) => 2 ** (-cents / 1200);

/**
 * How much faster the game has to play its own, tuned piano tones, so that they
 * fit the child's piano (DESIGN.md, section 8): `AudioBufferSourceNode.playbackRate`.
 */
export const playbackRateFor = (cents: number) => 2 ** (cents / 1200);

// How loud a typical key should be for the network, in dB as in `Level`. When it is
// softer, the network misses more; when it is louder, it invents more. See docs/TUNING.md.
const SOFTEST = -35;
const LOUDEST = -30;
// Not more, as the noise of the microphone is amplified, too.
const MOST_GAIN = 30;

/**
 * By how much to multiply the sound for the network when a typical key has this level.
 *
 * NOTE: One fixed gain, not one which follows the sound: that would rise while
 * nobody plays, until the silence is as loud as the playing.
 */
export function gainFor(level: number): number {
  const wanted = Math.min(LOUDEST, Math.max(SOFTEST, level));
  return 10 ** (Math.min(MOST_GAIN, wanted - level) / 20);
}
