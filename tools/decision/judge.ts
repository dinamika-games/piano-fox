// What the decision of the game (src/hearing/decision.ts) makes of what was heard, for each answer
// and for any expected keys: for measure.mjs, and for `npm run evaluate`.

import { Decision, THRESHOLDS, type Thresholds, type Verdict } from "../../src/hearing/decision.ts";
import type { Played } from "../../src/input/played.ts";

/** One thing which the decision is told, in order: a strike, something unclear, or that all until a moment is known. */
export interface Told {
  /** When it was told, in seconds. */
  now: number;
  played?: Played;
  unclear?: number;
  complete?: number;
}

/** The verdicts on what was told of the time from `since` to `end`. */
export function judge(told: readonly Told[], keys: readonly number[], since: number, end: number, thresholds: Thresholds = THRESHOLDS): (Verdict & { now: number })[] {
  const verdicts: (Verdict & { now: number })[] = [];
  let now = 0;
  const decision = new Decision((verdict) => verdicts.push({ ...verdict, now }), thresholds);
  decision.ask({ keys, since });
  // A strike is told after it happened, so all before this index is too old.
  let first = 0;
  for (let step = 2 ** Math.floor(Math.log2(told.length)); step >= 1; step /= 2) {
    if (told[first + step]?.now < since) first += step;
  }
  for (let i = first; i < told.length; i++) {
    const { played, unclear, complete, now: when } = told[i];
    now = when;
    const seconds = played?.seconds ?? unclear ?? complete!;
    if (seconds < since) continue;
    if (complete !== undefined) decision.setComplete(complete);
    else if (seconds >= end) continue;
    else if (played) decision.addPlayed(played);
    else decision.addUnclear(unclear!);
    if (complete !== undefined && complete > end + 1) break;
  }
  decision.setComplete(end + 3);
  return verdicts;
}

/** What an answer comes to: the first "right" or "wrong", and otherwise "not sure", also if nothing was said. */
export const resultOf = <V extends { result: Verdict["result"] }>(verdicts: readonly V[]): V | { result: "not sure" } =>
  verdicts.find(({ result }) => result !== "not sure") ?? { result: "not sure" };

/**
 * The mistakes of children, as we guess them: mostly a key next to the right one. In semitones, how
 * far the key which is expected lies from the one which was played.
 */
export const MISTAKES = [1, -1, 1, -1, 2, -2, 2, -2, 2, -2, 3, -3, 4, -4, 5, -5, 7, -7, 12, -12];
/** How far from a key of the chord another one lies which is expected, too. */
export const FURTHER = [3, 4, 5, 7];
export const pick = <T>(random: () => number, items: readonly T[]): T => items[Math.floor(random() * items.length)];

/** The same chord with other keys expected; `undefined`: that would be no other chord. */
export function otherChords(keys: readonly number[], random: () => number) {
  const at = Math.floor(random() * keys.length);
  const changed = keys.map((key, i) => (i === at ? key + pick(random, MISTAKES) : key));
  const more = [...keys, pick(random, keys) + pick(random, FURTHER)];
  return {
    /** One key is another one. */
    other: new Set(changed).size === keys.length ? changed : undefined,
    /** One key more is expected, so one is missing. */
    missing: new Set(more).size > keys.length ? more : undefined,
    /** One key less is expected, so one is too many. */
    extra: keys.filter((_, i) => i !== at),
  };
}

/** The range of the songs. */
const EXPECTED_KEYS = Array.from({ length: 39 }, (_, i) => 43 + i);

/** Nobody plays: how often each result comes in a minute, over all keys which may be expected. */
export function measureAlone({ told, seconds }: { told: readonly Told[]; seconds: number }, thresholds: Thresholds = THRESHOLDS) {
  const counts = { right: 0, wrong: 0, "not sure": 0 };
  let mostRight = 0;
  for (const key of EXPECTED_KEYS) {
    let right = 0;
    const decision = new Decision((verdict) => {
      counts[verdict.result]++;
      if (verdict.result === "right") right++;
      if (verdict.result !== "not sure") decision.ask({ keys: [key], since: verdict.until });
    }, thresholds);
    decision.ask({ keys: [key], since: 0 });
    for (const { played, unclear, complete } of told) {
      if (played) decision.addPlayed(played);
      else if (unclear !== undefined) decision.addUnclear(unclear);
      else decision.setComplete(complete!);
    }
    mostRight = Math.max(mostRight, right);
  }
  const minutes = seconds / 60;
  for (const result of ["right", "wrong", "not sure"] as const) counts[result] /= minutes * EXPECTED_KEYS.length;
  return { ...counts, mostRight: mostRight / minutes, minutes };
}
