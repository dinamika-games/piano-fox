// What the game plays on its piano, in seconds; made of a phrase of a song at a tempo. Knows
// no browser.

import type { Phrase } from "../music/song.ts";

/** One key, struck once. */
export interface Strike {
  /** As a MIDI number, as in `Note` and `Played`. */
  key: number;
  /** From the start of what is played. */
  seconds: number;
  /** How long the key is held. */
  length: number;
  /** By how much louder or softer than usual, which is 1. */
  loudness?: number;
}

/** What the piano is asked to do for one strike. */
export interface PlannedStrike extends Strike {
  /** By how much to multiply the tone. */
  gain: number;
}

/** The range of the songs with all five worlds, E2 to A5. */
export const LOWEST_SOUNDED = 40;
export const HIGHEST_SOUNDED = 81;

export const isSounded = (key: number) => Number.isInteger(key) && key >= LOWEST_SOUNDED && key <= HIGHEST_SOUNDED;

/** Strikes no further apart are one chord. */
const TOGETHER = 0.05;
/** For so long, a key is let go before it is struck again, but for a third of the time between at most. */
const LET_GO = 0.06;

/** `tempo` in beats a minute, such as `phrase.tempo.slow`. */
export function strikesOf({ notes }: Pick<Phrase, "notes">, tempo: number): Strike[] {
  if (!(tempo > 0)) throw new RangeError(`Not a tempo: ${tempo}`);
  const beat = 60 / tempo;
  return notes.map(({ key, start, length, loudness }) => ({ key, seconds: start * beat, length: length * beat, loudness }));
}

/**
 * Lets go each key before it is struck again, and makes the tones of a chord softer: by the
 * square root of their number, so that it is about as loud as a single tone, and fits.
 */
export function planStrikes(strikes: readonly Strike[]): PlannedStrike[] {
  for (const { key, seconds, length } of strikes) {
    if (!isSounded(key)) throw new RangeError(`The game does not play the key ${key}.`);
    if (!(seconds >= 0 && length > 0 && Number.isFinite(seconds + length))) throw new RangeError(`Not a strike: at ${seconds} s for ${length} s`);
  }
  const sorted = [...strikes].sort((a, b) => a.seconds - b.seconds || a.key - b.key);
  return sorted.map((strike, i) => {
    const { key, seconds, loudness = 1 } = strike;
    const again = sorted.slice(i + 1).find((other) => other.key === key && other.seconds > seconds);
    const free = again === undefined ? Infinity : again.seconds - seconds;
    const together = sorted.filter((other) => Math.abs(other.seconds - seconds) <= TOGETHER).length;
    return { key, seconds, length: Math.min(strike.length, free - Math.min(LET_GO, free / 3)), gain: loudness / Math.sqrt(together) };
  });
}
