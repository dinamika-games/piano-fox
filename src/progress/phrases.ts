// How well each phrase went and when, for the morning round (`morning.ts`), and later for the page for the parents. Plain data, kept in each level
// (docs/LEVEL.md, "What is kept"). Knows no browser. Why so: docs/SESSIONS.md, "The morning round".

import type { Day } from "../game/stars.ts";

export interface PhraseRecord {
  /** Which of `written.phrases` of the song it is. */
  phrase: number;
  /** When it was played last. */
  day: Day;
  /** So many mistakes on the way then. */
  mistakes: number;
  /** On so many days in a row it went well, from 0, shaky, to `STEADIEST`. The higher, the longer it rests: `RESTS`. */
  steady: number;
}

/** In days, by `steady`: so long a phrase rests until it is due. NOTE: Our choice; that it gets longer each time is the common idea of such lists. */
export const RESTS = [1, 2, 4, 8, 16, 32] as const;
const STEADIEST = RESTS.length - 1;
/** With so many mistakes, a phrase is shaky. A single one is a slip. */
const SHAKY = 2;
/** More tells nothing new. */
const MOST_MISTAKES = 99;
const MOST_PHRASES = 100;

const isCount = (value: unknown, most: number): value is number => typeof value === "number" && Number.isInteger(value) && value >= 0 && value <= most;

const isRecord = (value: unknown): value is PhraseRecord => {
  const { phrase, day, mistakes, steady } = (typeof value === "object" && value !== null ? value : {}) as Partial<Record<keyof PhraseRecord, unknown>>;
  return isCount(phrase, MOST_PHRASES - 1) && typeof day === "string" && /^\d{4}-\d\d-\d\d$/.test(day) && isCount(mistakes, MOST_MISTAKES) && isCount(steady, STEADIEST);
};

/** Those which are whole. */
export const readPhrases = (data: unknown): PhraseRecord[] =>
  Array.isArray(data) ? mergePhrases(data.filter(isRecord).map(({ phrase, day, mistakes, steady }) => ({ phrase, day, mistakes, steady })), []) : [];

/** Of each phrase the later day; of the same day the shakier one, so that it comes back sooner. The order makes no difference. */
export function mergePhrases(some: readonly PhraseRecord[], others: readonly PhraseRecord[]): PhraseRecord[] {
  const all = new Map<number, PhraseRecord>();
  for (const one of [...some, ...others]) {
    const other = all.get(one.phrase);
    if (other === undefined || isLater(one, other)) all.set(one.phrase, one);
  }
  return [...all.values()].sort((a, b) => a.phrase - b.phrase);
}

const isLater = (one: PhraseRecord, other: PhraseRecord): boolean =>
  one.day !== other.day ? one.day > other.day : one.steady !== other.steady ? one.steady < other.steady : one.mistakes > other.mistakes;

/** A phrase was played to its end. `isLetGo`: it was not won. The same day, it can only get shakier: what counts is what is still there on another day. */
export function withPlayed(records: readonly PhraseRecord[], phrase: number, { mistakes, isLetGo = false }: { mistakes: number; isLetGo?: boolean }, today: Day): PhraseRecord[] {
  const before = records.find((one) => one.phrase === phrase);
  const isAnew = before?.day !== today;
  const last = before?.steady ?? 0;
  const grown = isLetGo || mistakes >= SHAKY ? 0 : !isAnew ? last : mistakes === 0 ? Math.min(STEADIEST, last + 1) : Math.max(1, last);
  const now: PhraseRecord = { phrase, day: today, mistakes: Math.min(MOST_MISTAKES, isAnew ? mistakes : Math.max(mistakes, before.mistakes)), steady: grown };
  return [...records.filter((one) => one !== before), now].sort((a, b) => a.phrase - b.phrase);
}

/**
 * Of a game with all phrases of a song: those which were finished since `known`. `phrases`: as its rules have them, where the same one may come several times,
 * as each hand alone. `state`: of these rules.
 */
export function withFinished(records: readonly PhraseRecord[], phrases: readonly { written: number }[], known: number, state: unknown, today: Day): PhraseRecord[] {
  return finishedIn(state).slice(known, phrases.length).reduce<PhraseRecord[]>(
    (all, { mistakes, skipped }, i) => withPlayed(all, phrases[known + i].written, { mistakes, isLetGo: skipped === true }, today),
    [...records],
  );
}

/** What `RepetitionState` tells of the finished phrases; nothing for other rules. */
export function finishedIn(state: unknown): { mistakes: number; skipped?: boolean }[] {
  const { finished } = (typeof state === "object" && state !== null ? state : {}) as { finished?: unknown };
  if (!Array.isArray(finished)) return [];
  return finished.map((one: unknown) => {
    const { mistakes, skipped } = (typeof one === "object" && one !== null ? one : {}) as { mistakes?: unknown; skipped?: unknown };
    return { mistakes: isCount(mistakes, Infinity) ? mistakes : 0, ...(skipped === true ? { skipped } : {}) };
  });
}
