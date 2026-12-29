// How much of the help is shown at each step. When help is due, only the rules say (`Part.showKeys`, `Part.soundsFirst`); here is only
// what it looks like, and that it gets less step by step. Knows no browser.
//
// Why it gets less: Winstein, Pohl and Lewthwaite (1994) found that movements practised with physical guidance most of the time were
// remembered worst. That was another task than ours, but it fits that the help comes late and fades, and that a phrase is only won without it.

import type { Expected } from "../judge/passage.ts";
import type { Song } from "../music/song.ts";
import type { Part, RulesChoice } from "./rules.ts";

/** Which help a game may need, by its rules. */
export interface HelpKind {
  /** The picture of the keys, when it is due. */
  piano: boolean;
  hands: boolean;
}

/**
 * NOTE: In ear games, the keys are the game itself, so it draws them (`src/games/hideandseek.ts`). Who claps or listens
 * needs no keys. In the concert, the hands have faded out, and come back only with the keys.
 */
export function helpFor(kind: RulesChoice["kind"], song: Song | undefined, fingers: boolean): HelpKind {
  const isPlayed = kind === "song" || kind === "concert" || kind === "reading";
  const hasFingers = song?.phrases.some(({ notes }) => notes.some(({ finger }) => finger !== undefined)) ?? false;
  return { piano: isPlayed, hands: isPlayed && fingers && hasFingers };
}

/**
 * - "next": the key to be played now is shown, and its finger
 * - "all": only which keys the phrase needs; the child finds out which one is next
 */
export function keysShown({ do: does, showKeys, soundsFirst }: Pick<Part, "do" | "showKeys" | "soundsFirst">): "next" | "all" | "none" {
  if (!showKeys || does === "hear") return "none";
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

export const keysOf = (notes: readonly Expected[]): number[] => [...new Set(notes.flatMap(({ keys }) => (keys === "clap" ? [] : keys)))].sort((a, b) => a - b);
