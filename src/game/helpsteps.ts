// How much of the help is shown at each step. When help is due, only the rules say (`Part.showKeys`, `Part.soundsFirst`); here is only
// what it looks like, and that it gets less step by step. Knows no browser.
//
// Why it gets less: Winstein, Pohl and Lewthwaite (1994) found that movements practised with physical guidance most of the time were
// remembered worst. That was another task than ours, but it fits that the help comes late and fades, and that a phrase is only won without it.

import type { Expected } from "../judge/passage.ts";
import type { Song } from "../music/song.ts";
import type { Signs } from "./pianopicture.ts";
import type { Part, RulesChoice } from "./rules.ts";

/** Which help a game may need, by its rules. */
export interface HelpKind {
  /** The picture of the keys, when it is due. */
  piano: boolean;
  hands: boolean;
}

/**
 * NOTE: In ear games without notes, the keys are the game itself, so it draws them (`src/games/hideandseek.ts`). Who claps or listens
 * needs no keys. In the concert, the hands have faded out, and come back only with the keys.
 */
export function helpFor(kind: RulesChoice["kind"], song: Song | undefined, fingers: boolean): HelpKind {
  const isPlayed = kind === "song" || kind === "concert" || kind === "reading" || kind === "morning";
  /** *Fox detective*: there are notes, too. */
  const isCompared = kind === "ear" && song !== undefined;
  const hasFingers = song?.phrases.some(({ notes }) => notes.some(({ finger }) => finger !== undefined)) ?? false;
  return { piano: isPlayed || isCompared, hands: isPlayed && fingers && hasFingers };
}

/**
 * - "first": where the child begins, all the time; with `clues` 2, also which other keys it needs
 * - "next": the key to be played now is shown, and its finger
 * - "all": only which keys the phrase needs; the child finds out which one is next
 */
export function keysShown({ do: does, showKeys, soundsFirst, fromStart }: Pick<Part, "do" | "showKeys" | "soundsFirst" | "fromStart">): "first" | "next" | "all" | "none" {
  if (does === "hear") return "none";
  if (!showKeys) return fromStart === true ? "first" : "none";
  return does === "play" && !soundsFirst ? "all" : "next";
}

/** The hands fade out from phrase to phrase, and are back when the child gets stuck. In the concert, they are gone from the start. */
export function handsShown({ do: does, phrase, showKeys }: Pick<Part, "do" | "phrase" | "showKeys">, phrases: number, isConcert: boolean): "clear" | "pale" | "gone" {
  if (does === "hear" || does === "free") return "gone";
  if (showKeys) return "clear";
  if (isConcert) return "gone";
  const share = phrase / Math.max(1, phrases);
  return share < 1 / 3 ? "clear" : share < 2 / 3 ? "pale" : "gone";
}

/** The fingers for all which is struck together, for each hand; and the keys with their fingers. */
export function fingersOf(note: Expected | undefined): { left: number[]; right: number[]; keys: { key: number; finger?: number }[] } {
  const of = (hand: "left" | "right") => (note?.notes ?? []).flatMap((one) => (one.hand === hand && one.finger !== undefined ? [one.finger] : []));
  const keys = note === undefined || note.keys === "clap" ? [] : note.keys.map((key) => ({ key, finger: note.notes.find((one) => one.key === key)?.finger }));
  return { left: of("left"), right: of("right"), keys };
}

/** What lies on the keys. `at`: the note to be played now, or which sounds now. */
export function signsFor(part: Part, at: Expected | undefined): Signs {
  const { notes } = part.passage;
  const shown = keysShown(part);
  if (shown === "first") {
    const others = part.clues === 2 ? keysOf(notes) : [];
    return { now: keysOf(notes.slice(0, 1)).map((key) => ({ key })), others };
  }
  return { now: shown === "next" ? fingersOf(at).keys : [], others: keysOf(notes) };
}

export const keysOf = (notes: readonly Expected[]): number[] => [...new Set(notes.flatMap(({ keys }) => (keys === "clap" ? [] : keys)))].sort((a, b) => a - b);
