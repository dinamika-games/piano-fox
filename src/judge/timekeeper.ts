// Learns between two tries what is constant in the time of a child on this device (DESIGN.md,
// section 9, "Timing"): the delay, for each way to play, and how steady it plays. Why it does it
// this way, and how well: docs/TIMING.md.
//
// The delay is that of the loudspeaker, of the microphone or the keys, and of the child: many
// people tap ahead of a beat (Repp, 2005), children on average only a little, and each differently
// (Nave et al., 2024). We cannot tell these parts from each other, and need not.

import { type TimeRule, toleranceOf, type Way, WAYS, WIDE } from "./timing.ts";
import type { Ending, Strike } from "./try.ts";

/** What is known of one strike: how late it was, in seconds, only the delay of the device taken out; and its beat. */
interface Known {
  late: number;
  beat: number;
}

/** Plain data, to be kept with the session of the child, for this device. */
export interface TimekeeperState {
  /** The tolerance in beats, from `STEADIEST` to `WIDE`. */
  share: number;
  /** From 1 on: what an adult has set. */
  wider: number;
  /** The last strikes of each way, the oldest first. */
  strikes: Partial<Record<Way, Known[]>>;
  /** What was taken out of the strikes, as far as it was measured. */
  device?: Partial<DeviceDelay>;
}

/** How late the device itself is, in seconds, as `Air` measured it from its own ticks. */
export interface DeviceDelay {
  /** From the clock of the game to what the microphone hears of it: `Air.measuredDelay`. */
  microphone: number;
  /** From the clock of the game to the ear, for MIDI, the keys and the screen: `Air.output`. */
  output: number;
}

/**
 * In seconds: what we assume before we know anything.
 * NOTE: A guess, to be replaced once the recordings of the Galaxy A15 are there. Phones took 35 to 140 ms
 * for the touch and the picture together (Nicosia et al., 2023), and children are a little early.
 */
export const DELAY_AT_START: Readonly<Record<Way, number>> = { claps: 0.06, piano: 0.06, midi: 0.03, "computer keys": 0.03, screen: 0.05 };
/** In seconds. No delay beyond this is believed, apart from what was measured of the device: at 120 beats a minute, half a beat is 0.25 s. */
export const LEAST_DELAY = -0.1;
export const MOST_DELAY = 0.2;
/**
 * The same as long as nobody has measured the device: then it is in it. With headphones over Bluetooth, the microphone never hears the ticks, and
 * device and child together are 0.25 to 0.35 s late: with less, their right claps were too late for ever.
 */
export const MOST_UNMEASURED = 0.35;
/** Strikes a little beyond it still tell something of a delay just within it. */
const MARGIN = 0.05;
/** In beats: from about here on, somebody rather plays between the beats, which is no delay. */
const BETWEEN = 0.42;
/** In beats: from here to `BETWEEN` it may be either, so we want to see it in two tries running. */
const DOUBTFUL = 0.36;
/** So many strikes count, and so much weighs what we assumed at the start, less and less until we have them all. */
const LAST = 24;
const ASSUMED = 4;
/** With so many strikes, the delay is no guess any more: three tries of a phrase, of which we may believe only two strikes each. */
const KNOWN = 6;
/** In seconds. With another note closer than this, one cannot be sure which one was meant. */
const ALONE = 2 * MOST_DELAY - 0.01;
/** In beats: whoever is so unsteady plays something else, or between the beats. */
const LOST = 0.2;
/** Only with so many strikes, a try shows whether it gets faster or slower, and how steady it is. */
const ENOUGH = 5;
/** So clear and so large, in seconds over the try, a drift has to be. */
const CLEAR = 3;
/**
 * With so many strikes, as in a concert, a real drift is far clearer, so we ask for more. Else about one long try in twelve of an unsteady child seems to
 * run away by mere chance, and as then only its start counts, the delay gets wrong by up to 0.07 s.
 */
const LONG = 10;
const CLEARER = 4;
const DRIFT = 0.06;

/** In beats: the tolerance shrinks down to this, and to 120 ms. */
export const STEADIEST = 0.15;
/** So many times the spread has to fit: then a steady child is told "off" in few phrases. */
const ROOM = 3;
/** In beats for each try. It widens faster, so that a bad day is no punishment. */
const SHRINK = 0.0025;
const WIDEN = 0.01;

/** One for each child on each device. Give `rule()` to each try, and its end to `learn`. */
export class Timekeeper {
  private share: number;
  private wider: number;
  private strikes: Partial<Record<Way, Known[]>>;
  private device: Partial<DeviceDelay>;
  /** What was measured in an earlier sitting may be of another loudspeaker, so until it is measured again, it is a guess. */
  private isMeasuredNow = false;
  /** From the last try of each way, if we did not trust it. Not kept: it is soon seen again. */
  private doubted: Partial<Record<Way, Known[]>> = {};

  constructor(state: Partial<TimekeeperState> = {}) {
    this.share = clamp(state.share ?? WIDE, STEADIEST, WIDE);
    this.wider = Math.max(1, state.wider ?? 1);
    this.strikes = structuredClone(state.strikes ?? {});
    this.device = { ...state.device };
  }

  get state(): TimekeeperState {
    return structuredClone({ share: this.share, wider: this.wider, strikes: this.strikes, device: this.device });
  }

  /**
   * Between two tries, whenever `Air` knows it. Then we learn only what is left: the keys, and the habit of the child. So also
   * a loudspeaker over Bluetooth, which is later than what we would believe of a child, is fair from the first try on.
   */
  setDevice(device: DeviceDelay): void {
    this.take(device);
    this.isMeasuredNow = true;
  }

  /** What was measured in an earlier sitting or before the game (`src/sound/delaystore.ts`): a good guess, until `setDevice` knows it. */
  remindOfDevice(device: DeviceDelay): void {
    if (!this.isMeasuredNow) this.take(device);
  }

  private take({ microphone, output }: DeviceDelay): void {
    for (const way of WAYS) {
      const isHeard = way === "claps" || way === "piano";
      const before = isHeard ? this.device.microphone : this.device.output;
      // NOTE: If another loudspeaker was there before, what we know of the child still holds.
      if (before !== undefined) continue;
      const known = this.strikes[way]?.map(({ late, beat }) => ({ late: late - (isHeard ? microphone : output), beat }));
      if (known !== undefined) this.strikes[way] = known;
      this.doubted[way] = undefined;
    }
    this.device = { microphone, output };
  }

  /** What is measured of the device for this way, or `undefined`. */
  private measuredOf(way: Way): number | undefined {
    return way === "claps" || way === "piano" ? this.device.microphone : this.device.output;
  }

  /** From an adult: 1 is as designed, 1.5 allows for half as much again. */
  setWider(wider: number): void {
    this.wider = Math.max(1, wider);
  }

  /** For the next try. What is learned later does not change it. */
  rule(): TimeRule {
    const { share, wider } = this;
    const delay = Object.fromEntries(WAYS.map((way) => [way, this.delayOf(way)])) as Record<Way, number>;
    const isOld = (way: Way) => this.measuredOf(way) !== undefined && !this.isMeasuredNow;
    const learning = WAYS.filter((way) => (this.strikes[way]?.length ?? 0) < KNOWN || isOld(way));
    return { tolerance: (beat) => toleranceOf(beat, share, wider), delay, learning };
  }

  /** In seconds. The median forgives single mistakes (Hampel, 1974); few strikes move it only a little. */
  delayOf(way: Way): number {
    const known = this.strikes[way] ?? [];
    const device = this.measuredOf(way);
    // Children are early on average only by some hundredths of a second (Nave et al., 2024), but each differently.
    const assumed = device === undefined ? DELAY_AT_START[way] : 0;
    const fixed = device ?? 0;
    const most = this.mostOf(way);
    if (known.length === 0 || !isBelievable(known, most)) return fixed + assumed;
    const weight = ASSUMED * (1 - known.length / LAST);
    const measured = median(known.map(({ late }) => late));
    return fixed + clamp((measured * known.length + assumed * weight) / (known.length + weight), LEAST_DELAY, most);
  }

  /** No delay beyond this is believed, apart from what was measured. */
  private mostOf(way: Way): number {
    return this.measuredOf(way) === undefined ? MOST_UNMEASURED : MOST_DELAY;
  }

  /** After each try with a beat; the other kinds teach nothing. */
  learn({ verdicts: all, mistakes }: Pick<Ending, "verdicts" | "mistakes">): void {
    // From there on, the beat went with the child, and all delays seem to be what we took them for.
    const hesitated = all.findIndex(({ result }) => result === "hesitated");
    const verdicts = hesitated < 0 ? all : all.slice(0, hesitated);
    const isBroken = mistakes.length > 0 || hesitated >= 0;
    // The right one at the wrong moment tells as much. A wrong key may have been a search for the right one.
    const struck = verdicts.flatMap(({ result, strike }) =>
      strike !== undefined && result !== "wrong" ? [{ ...strike, late: strike.late - (this.measuredOf(strike.way) ?? 0) }] : [],
    );
    // Whoever misses a third of the notes, or strikes far too often, plays something else.
    if (struck.length * 3 < verdicts.length * 2) return;
    for (const way of WAYS) {
      const own = struck.filter((strike) => strike.way === way && strike.room >= ALONE);
      // Too few to see whether the beat runs away. It had no time yet to do so in the first two.
      const sure = own.length < ENOUGH && isBroken ? own.slice(0, 2) : own;
      if (sure.length > 0) this.learnFrom(way, sure);
    }
  }

  private learnFrom(way: Way, struck: readonly Strike[]): void {
    const plain = struck.map(({ late, beat }): Known => ({ late, beat }));
    let known = steady(struck).map((late, i): Known => ({ late, beat: struck[i].beat }));
    // NOTE: A song may stop at its first note. One strike tells too little to be refused, so all
    // are kept, and `delayOf` looks at them together.
    if (known.length >= ENOUGH) {
      const doubted = this.doubted[way];
      this.doubted[way] = undefined;
      if (!isBelievable(plain, this.mostOf(way)) || !isBelievable(known, this.mostOf(way)) || spreadOf(inBeats(known)) > LOST) return;
      if (Math.abs(median(inBeats(known))) > DOUBTFUL) {
        if (doubted === undefined) {
          this.doubted[way] = known;
          return;
        }
        known = [...doubted, ...known];
      }
    }
    this.strikes[way] = [...(this.strikes[way] ?? []), ...known].slice(-LAST);
    if (known.length >= ENOUGH) this.followSteadiness(this.strikes[way]);
  }

  private followSteadiness(known: readonly Known[]): void {
    const wanted = clamp(ROOM * spreadOf(inBeats(known)), STEADIEST, WIDE);
    this.share = clamp(wanted, this.share - SHRINK, this.share + WIDEN);
  }
}

const inBeats = (known: readonly Known[]) => known.map(({ late, beat }) => late / beat);

/** Otherwise it is another beat, or between the beats, and no delay of a device or a habit. */
function isBelievable(known: readonly Known[], most: number): boolean {
  const middle = median(known.map(({ late }) => late));
  if (middle < LEAST_DELAY - MARGIN || middle > most + MARGIN) return false;
  return Math.abs(median(inBeats(known))) <= BETWEEN;
}

/**
 * How late each strike was, without getting faster or slower: a beat which runs away is no delay,
 * and must not become one. After the count-in, a child begins with the beat, so the start counts.
 * The slope is the median of those between all pairs (Sen, 1968), which single mistakes hardly change.
 */
function steady(struck: readonly Strike[]): number[] {
  const late = struck.map((strike) => strike.late);
  if (struck.length < ENOUGH) return late;
  const slope = median(struck.flatMap((one, i) => struck.slice(i + 1).map((other) => (other.late - one.late) / (other.due - one.due))));
  const [first, last] = [struck[0].due, struck[struck.length - 1].due];
  const straight = struck.map((strike) => strike.late - slope * (strike.due - first));
  const mean = struck.reduce((sum, { due }) => sum + due, 0) / struck.length;
  const length = Math.sqrt(struck.reduce((sum, { due }) => sum + (due - mean) ** 2, 0));
  const isDrift = Math.abs(slope) * (last - first) > DRIFT && Math.abs(slope) * length > (struck.length < LONG ? CLEAR : CLEARER) * spreadOf(straight);
  return isDrift ? straight : late;
}

/** As the standard deviation, but from the median of the distances to the median, which single mistakes hardly change. */
function spreadOf(values: readonly number[]): number {
  const middle = median(values);
  return 1.4826 * median(values.map((value) => Math.abs(value - middle)));
}

function median(values: readonly number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const half = sorted.length >> 1;
  return sorted.length % 2 === 1 ? sorted[half] : (sorted[half - 1] + sorted[half]) / 2;
}

function clamp(value: number, least: number, most: number): number {
  return Math.min(most, Math.max(least, value));
}
