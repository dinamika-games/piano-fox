// Finds when something was struck, a key or two hands (DESIGN.md, section 9),
// without the network: that one knows which key it was, but only to 32 ms.
//
// The time of a strike is the moment when its sound arrives: where what was
// heard before ends and the attack begins. For a piano that is about when the
// hammer meets the string, not when the finger meets the key, which is earlier
// and hardly heard. The way through the air (3 ms for each meter) and the delay
// of the device are in it, as in all that the microphone hears.
//
// It works in two steps, as the spectrum needs a long piece of sound to be sure,
// and only a short one tells the time:
//
// 1. Is there an onset? Every 5 ms, by how many dB did the sound rise, on average
//    over narrow bands? This is the spectral flux with bands and logarithm of
//    Böck, Krebs and Schedl (2012), and an onset is a peak of it, far enough
//    above its mean, as there. Bello et al. (2005) compare it with other methods.
//    As the dB are relative, a soft piano is found as well as a loud one.
// 2. When? The 32 ms around the peak are cut in two so that each part is as even
//    in itself as possible: before and after the strike. This is how the arrival
//    of an earthquake is found (Maeda, 1985). It needs no threshold, so it does
//    not matter how loud the strike is, and what else rings on.
//
// See `docs/REFERENCES.md`, and `docs/ONSETS.md` for what we measured.

import { HighPass } from "./highpass.ts";
import { SoundHistory } from "./history.ts";
import { Spectrum } from "./spectrum.ts";

/**
 * Where to look: for keys in all frequencies of the piano; for claps only from
 * 2 kHz on, above the tick of the game and most of a voice.
 */
export type OnsetRange = "keys" | "claps";

export interface Onset {
  range: OnsetRange;
  /** The time of the strike, on the clock of the AudioContext. */
  seconds: number;
  /** By how many dB the sound rose, on average over the bands of the range. */
  strength: number;
}

interface RangeSettings {
  /** In Hz. */
  from: number;
  to: number;
  /** Below this frequency, nothing counts for the exact time. */
  timedFrom: number;
  /** An onset rises by so many dB more than usual. */
  threshold: number;
  /** Two onsets are at least so many seconds apart; what is closer counts as one. */
  shortestGap: number;
}

/** For keys, two onsets are at least so far apart, in seconds. */
export const SHORTEST_GAP = 0.05;

// NOTE: An onset too many does little harm for keys, since the network has to
// hear a strike, too. For claps it does, so the threshold is higher.
// They end at 7.6 kHz, as far as a rate of 16 kHz goes, so that `strength` is the same at
// each rate: the classifier of the claps was trained at 16 kHz. And they may come
// closer, or the "t" of a counted number right before a clap would hide it.
const RANGES: Readonly<Record<OnsetRange, RangeSettings>> = {
  keys: { from: 80, to: 10000, timedFrom: 300, threshold: 0.7, shortestGap: SHORTEST_GAP },
  claps: { from: 2000, to: 7600, timedFrom: 2000, threshold: 4, shortestGap: 0.03 },
};

// All in seconds. The window is rounded to the next power of two samples.
const WINDOW = 0.043;
const HOP = 0.005;
const TIMED_BEFORE = 0.02;
const TIMED_AFTER = 0.012;
/** At least so much on each side of the strike. */
const TIMED_EDGE = 0.002;
const KEPT = 0.5;

const BANDS_PER_OCTAVE = 12;
// In hops: how far back the sound is compared, how far a peak has to be the
// highest one, and how much before it counts for the mean.
const LAG = 4;
const PEAK = 6;
const MEAN = 20;
// Right after the start, the mean is not known yet.
const LEAST_MEAN = 6;
/** How far above the mean; noise alone goes up and down. */
const MEAN_FACTOR = 1.2;
// The power of a band which counts as silence, so that nothing becomes -Infinity.
const SILENCE = 1e-9;
// What is so far below the loudest frequency of late counts as silence, too.
// Without it, a voice or a falling damper in a quiet room rises from nothing, and
// so by many dB. The loudest one fades by 6 dB a second, so that one bang does not make
// deaf. The idea is that of adaptive whitening (Stowell and Plumbley, 2007).
const FAR_BELOW = 1e-5;
const FADING = 10 ** (-0.6 * HOP);

export class OnsetDetector {
  /**
   * The last half second, e.g., for the features of a clap.
   *
   * NOTE: An onset is told about 60 ms after it happened. Whoever needs more
   * sound after it has to wait for the next calls of `add`.
   */
  readonly sound: SoundHistory;

  private readonly spectrum: Spectrum;
  private readonly piece: Float32Array;
  private readonly hop: number;
  private readonly finders: RangeFinder[];
  // Where the next piece ends.
  private next: number | undefined;
  // The power of the loudest frequency of late, and the first one which counts.
  private loudest = 0;
  private readonly lowest: number;

  constructor(sampleRate: number, onOnset: (onset: Onset) => void) {
    const size = 2 ** Math.round(Math.log2(WINDOW * sampleRate));
    this.spectrum = new Spectrum(size);
    this.piece = new Float32Array(size);
    this.lowest = Math.round((RANGES.keys.from * size) / sampleRate);
    this.hop = Math.round(HOP * sampleRate);
    this.sound = new SoundHistory(Math.round(KEPT * sampleRate));
    this.finders = (Object.keys(RANGES) as OnsetRange[]).map(
      (range) => new RangeFinder(range, sampleRate, size, this.hop, onOnset),
    );
  }

  /**
   * Takes the next sound, of any length, which starts at `frame`. If it does not
   * continue the last one, all starts again; for 0.1 s then nothing is found.
   */
  add(samples: Float32Array, frame: number): void {
    // Not more than the history keeps, at once.
    const most = this.piece.length;
    for (let at = 0; at < samples.length; at += most) this.addPart(samples.subarray(at, at + most), frame + at);
  }

  private addPart(samples: Float32Array, frame: number): void {
    const { sound, piece, finders } = this;
    if (this.next === undefined || frame !== sound.endFrame) {
      this.next = frame + piece.length;
      for (const finder of finders) finder.reset();
    }
    sound.add(samples, frame);
    for (const finder of finders) finder.add(samples, frame);
    for (; this.next <= sound.endFrame; this.next += this.hop) {
      sound.read(this.next - piece.length, piece);
      const power = this.spectrum.compute(piece);
      this.loudest *= FADING;
      for (let i = this.lowest; i < power.length; i++) this.loudest = Math.max(this.loudest, power[i]);
      const silence = SILENCE + FAR_BELOW * this.loudest;
      for (const finder of finders) finder.find(power, this.next - piece.length / 2, silence);
    }
  }
}

class RangeFinder {
  private readonly range: OnsetRange;
  private readonly threshold: number;
  private readonly shortestGap: number;
  private readonly sampleRate: number;
  private readonly hop: number;
  private readonly onOnset: (onset: Onset) => void;
  /** Where each band starts in the spectrum; the last one is the end. */
  private readonly edges: number[];

  private readonly highPass: HighPass;
  private readonly filtered: SoundHistory;
  private readonly timed: Float32Array;

  // The last levels of all bands, and the last rises, the newest one at the end.
  private levels: Float32Array[] = [];
  private rises: number[] = [];
  private last = -Infinity;

  constructor(range: OnsetRange, sampleRate: number, size: number, hop: number, onOnset: (onset: Onset) => void) {
    const { from, to, timedFrom, threshold, shortestGap } = RANGES[range];
    this.range = range;
    this.threshold = threshold;
    this.shortestGap = shortestGap;
    this.sampleRate = sampleRate;
    this.hop = hop;
    this.onOnset = onOnset;
    this.edges = bandEdges(from, Math.min(to, 0.475 * sampleRate), sampleRate / size);
    this.highPass = new HighPass(timedFrom, sampleRate);
    this.filtered = new SoundHistory(Math.round(KEPT * sampleRate));
    this.timed = new Float32Array(Math.round((TIMED_BEFORE + TIMED_AFTER) * sampleRate));
  }

  reset(): void {
    this.levels = [];
    this.rises = [];
    this.last = -Infinity;
    this.highPass.reset();
  }

  add(samples: Float32Array, frame: number): void {
    this.filtered.add(this.highPass.process(samples), frame);
  }

  /** `middle` is the frame in the middle of the sound with this spectrum; `silence` is a power. */
  find(power: Float32Array, middle: number, silence: number): void {
    const { levels, rises } = this;
    const oldest = levels.length === LAG ? levels.shift() : undefined;
    const now = this.levelsOf(power, silence);
    levels.push(now);
    if (oldest === undefined) return;

    let sum = 0;
    for (let i = 0; i < now.length; i++) sum += Math.max(0, now[i] - oldest[i]);
    rises.push(sum / now.length);
    if (rises.length > MEAN + PEAK + 1) rises.shift();
    const peak = rises.length - 1 - PEAK;
    if (peak < LEAST_MEAN || !this.isOnset(peak)) return;

    const frame = this.timeOf(Math.round(middle - PEAK * this.hop));
    if (frame - this.last < this.shortestGap * this.sampleRate) return;
    this.last = frame;
    this.onOnset({ range: this.range, seconds: frame / this.sampleRate, strength: rises[peak] });
  }

  private levelsOf(power: Float32Array, silence: number): Float32Array {
    const { edges } = this;
    const levels = new Float32Array(edges.length - 1);
    for (let band = 0; band < levels.length; band++) {
      let sum = silence;
      for (let i = edges[band]; i < edges[band + 1]; i++) sum += power[i];
      levels[band] = 10 * Math.log10(sum);
    }
    return levels;
  }

  private isOnset(peak: number): boolean {
    const { rises } = this;
    const height = rises[peak];
    for (let i = Math.max(0, peak - PEAK); i < rises.length; i++) {
      // Of two equal ones, the first counts.
      if (i < peak ? rises[i] >= height : rises[i] > height) return false;
    }
    // Without the rise itself, which takes some hops.
    const count = Math.max(1, peak - LAG - 2);
    let sum = 0;
    for (let i = 0; i < count; i++) sum += rises[i];
    return height >= (MEAN_FACTOR * sum) / count + this.threshold;
  }

  /** The exact frame of the strike, given about where it is. */
  private timeOf(about: number): number {
    const from = about - Math.round(TIMED_BEFORE * this.sampleRate);
    // Too close after a gap.
    if (!this.filtered.read(from, this.timed)) return about;
    return from + changePoint(this.timed, Math.round(TIMED_EDGE * this.sampleRate));
  }
}

/**
 * Where the samples change from one level to another, as noise of one variance
 * and then of another: the index of the first one after the change, which has at
 * least `edge` samples on both sides. It is where Akaike's information criterion
 * (AIC) of the two parts is the lowest, computed from the samples (Maeda, 1985).
 */
export function changePoint(samples: Float32Array, edge: number): number {
  const count = samples.length;
  let total = 0;
  for (let i = 0; i < count; i++) total += samples[i] * samples[i];
  let before = 0;
  let best = edge;
  let lowest = Infinity;
  for (let i = 0; i <= count - edge; i++) {
    if (i >= edge) {
      // NOTE: A tiny amount more, as the logarithm of digital silence is -Infinity.
      const left = Math.log(before / i + 1e-15);
      const right = Math.log(Math.max(0, total - before) / (count - i) + 1e-15);
      const criterion = i * left + (count - i) * right;
      if (criterion < lowest) {
        lowest = criterion;
        best = i;
      }
    }
    before += samples[i] * samples[i];
  }
  return best;
}

/** Bands of equal width in tones, but each at least one step of the spectrum wide. */
function bandEdges(from: number, to: number, stepHz: number): number[] {
  const edges = [Math.max(1, Math.round(from / stepHz))];
  const last = Math.round(to / stepHz);
  for (let n = 1; edges[edges.length - 1] < last; n++) {
    const edge = Math.min(last, Math.round((from * 2 ** (n / BANDS_PER_OCTAVE)) / stepHz));
    if (edge > edges[edges.length - 1]) edges.push(edge);
  }
  return edges;
}
