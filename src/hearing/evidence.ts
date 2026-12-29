// Turns what the network and the onset detector tell into strikes with an exact time
// and one certainty, for the decision (`decision.ts`).
//
// Unlike `StrikeFinder`, it also tells of what is unlikely, since a key which is
// expected needs less than one which is not (DESIGN.md, section 9).

import type { Played } from "../input/played.ts";
import { isOnlyVoice, isWithin, type Span } from "./deaf.ts";
import { KEY_COUNT, LOWEST_KEY } from "./keys.ts";
import type { KeysHeard } from "./listener.ts";
import { MATCH_TOLERANCE, matchStrikes } from "./matching.ts";
import type { Onset } from "./onsets.ts";
import type { Strike } from "./strikes.ts";

/** What is less likely than this is not told at all. */
export const LEAST_CERTAINTY = 0.1;

/**
 * A strike counts by how surely the key still sounds in the steps after it: about 0.1 s.
 * A tone of the piano rings on, while a voice, a tick or a bang which looks like a strike
 * is mostly gone by then.
 */
export const LASTING_STEPS = 3;

/**
 * Without an onset at the same time, a strike has only half of its certainty; from this
 * strength of the onset on, in dB, all of it. Nearly all recorded tones were above.
 */
const CLEAR_ONSET = 3;

/** An onset without a key is worth a question only from this strength on: noise alone reaches 3.4 dB. */
const UNCLEAR_ONSET = 4;

/**
 * A voice glides, so the network takes it for several neighbouring keys, one soon after
 * the other. A strike loses up to half of its certainty if another one is so near: at least
 * and at most so many seconds away, and so many semitones.
 *
 * NOTE: At the same moment, it is different: two keys struck together are both certain. But the pitch
 * of a voice may lie between two keys, and then the network is sure of neither.
 */
const GLIDING_FROM = 0.05;
const GLIDING_TO = 0.2;
const GLIDING_KEYS = 2;

/**
 * The network takes the tick of the game for the key of its pitch, with a certainty of up
 * to 0.8 in our measurement. When it ticks, only what is above this counts for that key.
 */
const TICK_CERTAINTY = 0.8;

/**
 * While the fox speaks, a strike has to be at least so certain. In the 2.7 minutes of its voice which we measured, it was taken once for one of
 * the five keys of world 1 with that; a key as loud as the voice was mostly above it (docs/VOICE.md).
 */
export const OVER_VOICE = 0.7;

/**
 * So long after a gap, in seconds, what rings on looks like a new strike to the
 * network, see `Network.reset`. The onset detector does not take it for one, as it needs 0.1 s
 * of sound first. So a strike with a clear onset counts even then.
 */
export const DEAF_AFTER_GAP = 0.25;
// Steps are 32 ms apart, and with the tuning corrected a little more or less.
const LONGEST_STEP = 0.05;

const KEPT_SECONDS = 1;

export interface EvidenceHandlers {
  /** A key was struck, perhaps; about 0.3 s after it. */
  onPlayed(played: Played): void;
  /** Something sounded, but no key was recognized. */
  onUnclear(seconds: number): void;
  /** Sound was lost, so nobody knows what was struck between these moments: for `Judge.addLost`. */
  onLost?(from: number, to: number): void;
  /** All which was struck until this moment has been told now. */
  onComplete(seconds: number): void;
}

/** A sound which the game itself makes while the child plays. */
export interface Tick {
  seconds: number;
  /** The key with its pitch, as a MIDI number. The two neighbours count as well. */
  key: number;
}

interface Candidate {
  strike: Strike;
  /** How many steps came after the strike, and how likely the key sounded in them, added up. */
  steps: number;
  sounding: number;
}

export class Evidence {
  private readonly handlers: EvidenceHandlers;
  // For each key, the strike which is just being heard, from its beginning until it fades.
  private readonly current: (Candidate | undefined)[] = new Array(KEY_COUNT);
  private waiting: Candidate[] = [];
  private onsets: Onset[] = [];
  /** The first one of them for which we do not know yet whether a strike belongs to it. */
  private nextOnset = 0;
  /** Those told of lately, so that no other strike of the same key takes their onset. */
  private strikes: Strike[] = [];
  /** When something was told, a key or something unclear. */
  private told: number[] = [];
  private ticks: Tick[] = [];
  private deaf: readonly Span[] = [];
  private last: number | undefined;
  private deafUntil = -Infinity;

  constructor(handlers: EvidenceHandlers) {
    this.handlers = handlers;
  }

  /** An onset comes before the network tells of the same moment. */
  addOnset(onset: Onset): void {
    if (onset.range === "keys") this.onsets.push(onset);
  }

  /** The game itself makes a tick at this moment: that something sounds then is no answer. */
  addTick(tick: Tick): void {
    this.ticks.push(tick);
  }

  /**
   * When the game itself sounds, from `Air` (`src/sound/air.ts`): nothing which was struck then is told; if it is only the voice, what is clear, as `isOverVoice`.
   *
   * NOTE: The network goes on listening. If it started anew afterwards, it would take all that still rings for struck.
   */
  setDeaf(spans: readonly Span[]): void {
    this.deaf = spans;
  }

  add(heard: KeysHeard): void {
    const { struck, sounding, seconds } = heard;
    // NOTE: Also a loss of some milliseconds, which the times alone would not tell, as the network began anew.
    if (this.last === undefined || heard.isAfterGap === true || seconds - this.last > LONGEST_STEP) {
      // What was struck just before the loss cannot be told any more, either.
      const from = this.waiting.reduce((first, { strike }) => Math.min(first, strike.seconds), this.last ?? Infinity);
      if (this.last !== undefined) this.handlers.onLost?.(from - MATCH_TOLERANCE, seconds + DEAF_AFTER_GAP);
      this.current.fill(undefined);
      this.waiting = [];
      this.deafUntil = seconds + DEAF_AFTER_GAP;
    }
    this.last = seconds;

    for (const candidate of this.waiting) {
      candidate.steps++;
      candidate.sounding += sounding[candidate.strike.key - LOWEST_KEY];
    }
    for (let i = 0; i < KEY_COUNT; i++) {
      const certainty = struck[i];
      let candidate = this.current[i];
      if (candidate === undefined) {
        if (certainty < LEAST_CERTAINTY) continue;
        candidate = { strike: { key: LOWEST_KEY + i, seconds, certainty }, steps: 0, sounding: 0 };
        this.current[i] = candidate;
        this.waiting.push(candidate);
      } else if (certainty > candidate.strike.certainty && this.waiting.includes(candidate)) {
        candidate.strike = { key: LOWEST_KEY + i, seconds, certainty };
        candidate.steps = candidate.sounding = 0;
      } else if (certainty < Math.max(LEAST_CERTAINTY, candidate.strike.certainty / 2)) this.current[i] = undefined;
    }

    const ready = this.waiting.filter(({ steps }) => steps === LASTING_STEPS);
    this.waiting = this.waiting.filter(({ steps }) => steps < LASTING_STEPS);
    if (ready.length > 0) this.tell(ready);
    this.tellUnclear(seconds);
    // NOTE: The onset may be a little earlier than the step in which the network hears the strike.
    const open = this.waiting.reduce((first, { strike }) => Math.min(first, strike.seconds), seconds);
    this.handlers.onComplete(open - MATCH_TOLERANCE);
  }

  private tell(ready: Candidate[]): void {
    this.strikes.push(...ready.map(({ strike }) => strike));
    const { onsets } = matchStrikes(this.strikes, this.onsets);
    const exact = onsets.slice(-ready.length);
    ready.forEach(({ strike, sounding }, i) => {
      const seconds = exact[i]?.seconds ?? strike.seconds;
      const strength = exact[i]?.strength ?? 0;
      const isDeaf = isWithin(this.deaf, seconds);
      if (isDeaf && !isOnlyVoice(this.deaf, seconds)) return;
      if (!isDeaf && strike.seconds < this.deafUntil && strength < CLEAR_ONSET) {
        // Right after the gap, the network hears many keys at once.
        if (!this.told.includes(seconds)) this.handlers.onUnclear(seconds);
        this.told.push(seconds);
        return;
      }
      const sudden = 0.5 + 0.5 * Math.min(1, strength / CLEAR_ONSET);
      const single = 1 - 0.5 * this.neighbourOf(strike);
      let certainty = strike.certainty * (sounding / LASTING_STEPS) * sudden * single;
      if (this.ticks.some((tick) => Math.abs(tick.seconds - seconds) <= MATCH_TOLERANCE && Math.abs(tick.key - strike.key) <= 1)) {
        certainty = Math.max(0, certainty - TICK_CERTAINTY) / (1 - TICK_CERTAINTY);
      }
      if (certainty < (isDeaf ? OVER_VOICE : LEAST_CERTAINTY)) return;
      this.told.push(seconds);
      this.handlers.onPlayed({ what: strike.key, seconds, certainty, source: "microphone", ...(isDeaf ? { isOverVoice: true } : {}) });
    });
  }

  /** From 0 to 1, how much the neighbouring keys look like a voice, see `GLIDING_FROM`. */
  private neighbourOf({ key, seconds }: Strike): number {
    let most = 0;
    for (const other of [...this.strikes, ...this.waiting.map(({ strike }) => strike)]) {
      const distance = Math.abs(other.key - key);
      const apart = Math.abs(other.seconds - seconds);
      if (distance === 0 || distance > GLIDING_KEYS || apart > GLIDING_TO) continue;
      const { certainty } = other;
      most = Math.max(most, apart < GLIDING_FROM ? 4 * certainty * (1 - certainty) : certainty);
    }
    return most;
  }

  /** The onsets for which all strikes are known by now, and none belongs to them. */
  private tellUnclear(now: number): void {
    const known = now - MATCH_TOLERANCE - (LASTING_STEPS + 2) * LONGEST_STEP;
    while (this.nextOnset < this.onsets.length && this.onsets[this.nextOnset].seconds < known) {
      const { seconds, strength } = this.onsets[this.nextOnset++];
      if (strength < UNCLEAR_ONSET || isWithin(this.deaf, seconds)) continue;
      const isNear = (other: number) => Math.abs(other - seconds) <= MATCH_TOLERANCE;
      if (!this.told.some(isNear) && !this.ticks.some((tick) => isNear(tick.seconds))) this.handlers.onUnclear(seconds);
    }
    const isRecent = (seconds: number) => seconds > now - KEPT_SECONDS;
    const kept = this.onsets.findIndex(({ seconds }) => isRecent(seconds));
    const forgotten = Math.min(kept < 0 ? this.onsets.length : kept, this.nextOnset);
    this.onsets = this.onsets.slice(forgotten);
    this.nextOnset -= forgotten;
    this.strikes = this.strikes.filter(({ seconds }) => isRecent(seconds));
    this.told = this.told.filter(isRecent);
    this.ticks = this.ticks.filter((tick) => isRecent(tick.seconds));
  }
}
