// How a child reads each note, for the page for the parents: which key it struck first, and how long it needed. Listened to in the reading games, where each
// note is asked for until it is right, without a beat. Plain data, kept with the child (docs/LEVEL.md, "What is kept"). Knows no browser. Why so:
// docs/PARENTS.md.

import type { GameKind } from "../game/game.ts";
import type { RulesChoice } from "../game/rules.ts";
import type { Day } from "../game/stars.ts";

export interface NoteRecord {
  /** The note which was to be read, as a MIDI number. */
  key: number;
  /** When it was read last. */
  day: Day;
  /** Which key was struck first, the last times; the same as `key` if it was right at once. */
  first: number[];
  /** How long it took, in seconds, the last times it was right at once. */
  seconds: number[];
}

/** One note was read. */
export interface Reading {
  key: number;
  first: number;
  seconds?: number;
}

/** So many of the last times are kept, so that what was learnt since then soon hides what was wrong before. */
const LAST = 8;
/** In seconds: whoever needs longer has done something else. */
const LONGEST = 60;

const isKey = (value: unknown): value is number => typeof value === "number" && Number.isInteger(value) && value >= 21 && value <= 108;
const isTime = (value: unknown): value is number => typeof value === "number" && value >= 0 && value <= LONGEST;
const isListOf = (value: unknown, isOne: (one: unknown) => boolean): value is number[] => Array.isArray(value) && value.length <= LAST && value.every(isOne);

const isRecord = (value: unknown): value is NoteRecord => {
  const { key, day, first, seconds } = (typeof value === "object" && value !== null ? value : {}) as Partial<Record<keyof NoteRecord, unknown>>;
  return isKey(key) && typeof day === "string" && /^\d{4}-\d\d-\d\d$/.test(day) && isListOf(first, isKey) && isListOf(seconds, isTime);
};

/** Those which are whole. */
export const readNotes = (data: unknown): NoteRecord[] =>
  Array.isArray(data) ? mergeNotes(data.filter(isRecord).map(({ key, day, first, seconds }) => ({ key, day, first: [...first], seconds: [...seconds] })), []) : [];

/** Of each note the side which has read it later; on the same day, the one which knows more. The order makes no difference. */
export function mergeNotes(some: readonly NoteRecord[], others: readonly NoteRecord[]): NoteRecord[] {
  const all = new Map<number, NoteRecord>();
  for (const one of [...some, ...others]) {
    const other = all.get(one.key);
    if (other === undefined || isLater(one, other)) all.set(one.key, one);
  }
  return [...all.values()].sort((a, b) => a.key - b.key);
}

function isLater(one: NoteRecord, other: NoteRecord): boolean {
  if (one.day !== other.day) return one.day > other.day;
  if (one.first.length !== other.first.length) return one.first.length > other.first.length;
  return JSON.stringify([one.first, one.seconds]) > JSON.stringify([other.first, other.seconds]);
}

export function withReading(records: readonly NoteRecord[], { key, first, seconds }: Reading, today: Day): NoteRecord[] {
  const before = records.find((one) => one.key === key);
  const now: NoteRecord = {
    key, day: today,
    first: [...(before?.first ?? []), first].slice(-LAST),
    seconds: [...(before?.seconds ?? []), ...(seconds === undefined ? [] : [Math.round(10 * Math.min(LONGEST, seconds)) / 10])].slice(-LAST),
  };
  return [...records.filter((one) => one !== before), now].sort((a, b) => a.key - b.key);
}

/** Whether notes are read in it. In "Snowed tracks", they are gone when they are to be played. */
export const isRead = (rules: RulesChoice): boolean => rules.kind === "reading" && !("snowed" in rules);

/**
 * The same game, and `add` hears of the notes which were read in a try, when it is over. What does not count: a note which is the same as the one before, as
 * nobody has to read it; one whose key is shown; one at which we were not sure; and chords.
 */
export function noted(kind: GameKind, add: (readings: Reading[]) => void): GameKind {
  return {
    ...kind,
    make(stage) {
      const game = kind.make(stage);
      let readings: Reading[] = [];
      let isShown = false;
      /** The last note which was right, and when. */
      let last: { key: number; seconds: number } | undefined;
      /** What was struck first for the present note; "unclear": nobody knows. */
      let first: number | "unclear" | undefined;
      const flush = () => {
        if (readings.length > 0) add(readings);
        readings = [];
      };
      return {
        ...game,
        begin(part) {
          isShown = part.showKeys;
          last = first = undefined;
          game.begin?.(part);
        },
        hear(event) {
          if (event.what === "changed") isShown = event.part.showKeys;
          if (event.what === "verdict" && event.note !== undefined) {
            const { result, played, seconds } = event.verdict;
            const keys = event.note.keys === "clap" ? [] : event.note.keys;
            const [key] = keys;
            const struck = [...new Set(played.flatMap(({ what }) => (what === "clap" ? [] : [what])))];
            if (isShown || event.how === "unsure") first ??= "unclear";
            else if (result === "wrong") first ??= struck.length === 1 ? struck[0] : "unclear";
            if (result === "right") {
              if (keys.length === 1 && first !== "unclear" && !isShown && last?.key !== key) {
                const isAtOnce = first === undefined;
                readings.push({ key, first: first ?? key, ...(isAtOnce && last !== undefined ? { seconds: Math.max(0, seconds - last.seconds) } : {}) });
              }
              last = keys.length === 1 && first !== "unclear" ? { key, seconds } : undefined;
              first = undefined;
            }
          }
          game.hear?.(event);
        },
        over(change, ending) {
          flush();
          return game.over?.(change, ending);
        },
        end() {
          flush();
          game.end?.();
        },
      };
    },
  };
}
