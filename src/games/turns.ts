// "Mother and cub": which hand plays when. First the hands take turns within a phrase, then both play it; and from what is to be played,
// when each fox runs, waits, and is called. Knows no browser. Why so: docs/GAMES.md, "Mother and cub".

import type { Expected, Passage } from "../judge/passage.ts";
import type { Hand } from "../music/abc.ts";
import { isTogether } from "../music/parts.ts";
import { type Phrase, playedIn, type Song } from "../music/song.ts";

export const HANDS: readonly Hand[] = ["right", "left"];
export const otherOf = (hand: Hand): Hand => (hand === "right" ? "left" : "right");

/** Beats are not exact. */
const NEAR = 1e-6;
/** In beats: so early the next hand is called, at least and at most. In between, as soon as the other one strikes its last note. */
const CALLED = { least: 1, most: 2 } as const;

/**
 * Each phrase in which the hands play together comes twice: first they take turns, one half each, then both play all of it. The hand which
 * begins is another one from phrase to phrase, so that each plays about the same. What was there before, or has turns already, comes once.
 */
export function turnsFirst(song: Song): Song {
  const known = new Set<number>();
  let count = 0;
  const phrases = song.phrases.flatMap((phrase): Phrase[] => {
    const isNew = !known.has(phrase.written);
    known.add(phrase.written);
    if (!isNew || !isTogether(phrase)) return [phrase];
    // NOTE: The rules tell the notes apart by the objects, so each time has its own.
    const own = { ...phrase, notes: phrase.notes.map((note) => ({ ...note })) };
    return [{ ...own, ...turnIn(own, song.beatsPerBar, HANDS[count++ % 2]) }, phrase];
  });
  return { ...song, phrases };
}

/** At the bar line closest to the middle at which both have something to play. If there is none, the right hand plays all of it. */
function turnIn(phrase: Phrase, beatsPerBar: number, wanted: Hand): Pick<Phrase, "plays" | "turnsAt"> {
  const { length, upbeat, notes } = phrase;
  const turns: { plays: Hand; turnsAt: number }[] = [];
  for (let turnsAt = upbeat > NEAR ? upbeat : beatsPerBar; turnsAt < length - NEAR; turnsAt += beatsPerBar) {
    for (const plays of [wanted, otherOf(wanted)]) turns.push({ plays, turnsAt });
  }
  const fromMiddle = ({ turnsAt }: { turnsAt: number }) => Math.abs(turnsAt - length / 2);
  const possible = turns.filter((turn) => HANDS.every((hand) => playedIn({ notes, ...turn }).some((note) => note.hand === hand)));
  // `sort` keeps the order of those which are equal, so the wanted hand begins if it can.
  return possible.sort((a, b) => fromMiddle(a) - fromMiddle(b)).at(0) ?? { plays: "right" };
}

/** What one hand has of this note: the same strike with fewer keys; `undefined`: nothing. */
export function ownOf(note: Expected, hand: Hand): Expected | undefined {
  const notes = note.notes.filter((one) => one.hand === hand);
  if (notes.length === 0) return undefined;
  return { ...note, notes, keys: notes.map(({ key }) => key), length: Math.max(...notes.map(({ length }) => length)) };
}

/** From one beat to another, this hand has to play. */
export interface Turn {
  hand: Hand;
  /** The first strike of it. */
  from: number;
  /** The next one, so that the other fox can already get ready; -Infinity: from the start. */
  called: number;
  /** Its last tone is over, or the other hand was called; Infinity: until the end. */
  until: number;
}

/**
 * When each hand plays. A short rest while the other one goes on ends no turn: with both hands together, up to a bar, as in the bass of a waltz.
 * There is always at least one.
 */
export function turnsOf({ notes, beatsPerBar }: Pick<Passage, "notes" | "beatsPerBar">): Turn[] {
  const strikes = HANDS.map((hand) => ({ hand, own: notes.flatMap((note) => ownOf(note, hand) ?? []) }));
  const [right, left] = strikes.map(({ own }) => own);
  const areTogether = right.some((one) => left.some((other) => one.start < other.start + other.length - NEAR && other.start < one.start + one.length - NEAR));
  const shortest = areTogether ? beatsPerBar : 0;
  const spans = strikes.flatMap(({ hand, own }, i) => {
    const others = strikes[1 - i].own;
    const all: { hand: Hand; from: number; end: number }[] = [];
    for (const { start, length } of own) {
      const last = all.at(-1);
      const end = start + length;
      if (last !== undefined && (start - last.end <= shortest + NEAR || !others.some((other) => other.start > last.end - NEAR && other.start < start - NEAR))) last.end = Math.max(last.end, end);
      else all.push({ hand, from: start, end });
    }
    return all;
  });
  const first = notes.at(0)?.start ?? 0;
  const turns = spans.map(({ hand, from, end }): Turn & { end: number } => {
    const before = notes.filter(({ start }) => start < from - NEAR).at(-1)?.start ?? from;
    return { hand, from, end, called: from <= first + NEAR ? -Infinity : Math.min(from - CALLED.least, Math.max(from - CALLED.most, before)), until: end };
  });
  // Where all rest, the last one stays until somebody is called.
  for (const turn of turns) {
    const others = turns.filter((other) => other !== turn);
    if (others.some(({ called, end }) => called <= turn.end + NEAR && end > turn.end + NEAR)) continue;
    turn.until = Math.min(...others.filter(({ called }) => called > turn.end).map(({ called }) => called), Infinity);
  }
  return turns.map(({ hand, from, called, until }) => ({ hand, from, called, until })).sort((a, b) => a.from - b.from);
}

/** Which hands play at this beat, or are called. */
export const handsAt = (turns: readonly Turn[], beat: number): Hand[] => HANDS.filter((hand) => turns.some((turn) => turn.hand === hand && turn.called <= beat + NEAR && beat < turn.until - NEAR));

/** Which hands a mistake is about: those of the keys which were not struck; if all were, of the key which was meant; otherwise of all. */
export function missedBy({ notes }: Pick<Expected, "notes">, struck: readonly number[], wanted?: number): Hand[] {
  const missing = notes.filter(({ key }) => (wanted === undefined ? !struck.includes(key) : key === wanted));
  return HANDS.filter((hand) => (missing.length > 0 ? missing : notes).some((note) => note.hand === hand));
}
