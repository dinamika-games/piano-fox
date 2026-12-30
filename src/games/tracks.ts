// "Snowed tracks": which piece of the song the child reads, and how much snow falls on it. A piece is one to four whole bars of a phrase, for
// one hand on its own staff, or for both. It is a song of its own, so that nothing else is on the screen. Knows no browser. Why so: docs/GAMES.md.

import { type Passage, passageOf } from "../judge/passage.ts";
import type { Snow, SnowOptions, SnowedPiece } from "../judge/snow.ts";
import type { BarLine, Hand, WrittenItem } from "../music/abc.ts";
import { barsOf } from "../music/notation.ts";
import type { Song } from "../music/song.ts";

export type Hands = Hand | "both";

/** The pieces of a game, one after the other: who plays, and how much snow falls. */
const PIECES: readonly { hands: Hands; snow: Snow }[] = [{ hands: "right", snow: 0 }, { hands: "left", snow: 1 }, { hands: "right", snow: 2 }, { hands: "both", snow: 2 }, { hands: "both", snow: 2 }];
/** The same from world 5 on. NOTE: Two at once are only for one hand, as one keeps two keys in mind, but not two chords. */
const LATER: typeof PIECES = [{ hands: "right", snow: 1 }, { hands: "left", snow: 2 }, { hands: "both", snow: 2 }, { hands: "both", snow: 2 }, { hands: "right", snow: 3 }];
const LATER_FROM = 5;

/** How many strikes a piece has. Both hands need more thought. */
const STRIKES = { alone: { least: 6, best: 8, most: 10 }, both: { least: 5, best: 7, most: 9 } } as const;
const MOST_BARS = 4;
/** With both hands, so many strikes of each. */
const EACH = 2;
/** Where the same comes again and again, there is nothing to look ahead for: so many different strikes there are, and so often it changes. */
const DIFFERENT = 3;
const CHANGES = 0.6;
/** So many different pieces a song must have at least. */
const LEAST_PIECES = 4;
/** Beats are not exact. */
const NEAR = 1e-6;

export interface Piece extends SnowedPiece {
  /** By this it is kept: the hands, the written phrase, and its bars from the first to the one after the last. */
  name: string;
  hands: Hands;
}

const lengthOf = (item: WrittenItem) => (item.kind === "notes" || item.kind === "rest" ? item.length : 0);
const keysOf = ({ notes }: Passage) => notes.map(({ keys }) => String(keys));

/**
 * These bars of a phrase as a song. Without fingers, as in all reading games: they would tell the keys. Without dynamics, slurs and repeats, as
 * they may begin or end outside. Without beams, as these belong to several notes and would stay when one of them is gone. `undefined`: a tie goes in or out, or there is nothing to play.
 */
export function pieceOf(song: Song, hands: Hands, written: number, from: number, to: number): Piece | undefined {
  const phrase = song.phrases.find((one) => one.written === written);
  const playing = song.written.hands.filter(({ hand }) => hands === "both" || hand === hands);
  if (phrase === undefined || playing.length === 0) return undefined;
  const { beat } = song.written;
  const kept = new Set<number>();
  let [start, length] = [0, 0];
  const items = Object.fromEntries(playing.map(({ hand }) => {
    const bars = barsOf(song.written, written, hand);
    const sum = (some: WrittenItem[][]) => some.flat().reduce((all, item) => all + lengthOf(item), 0) / beat;
    [start, length] = [sum(bars.slice(0, from)), sum(bars.slice(from, to))];
    const own = bars.slice(from, to).flat().flatMap((item): WrittenItem[] => {
      if (item.kind === "ending") return [];
      if (item.kind === "bar") return [{ ...item, sign: "|", marks: [] }];
      if (item.kind === "rest") {
        kept.add(item.place.from);
        return [{ ...item, marks: [] }];
      }
      for (const { place } of item.notes) kept.add(place.from);
      return [{ ...item, marks: [], beamed: false, slursOpened: 0, slursClosed: 0, notes: item.notes.map((note) => ({ ...note, finger: undefined })) }];
    });
    const end: BarLine = { kind: "bar", sign: "|", marks: [], place: { from: -1, to: -1 } };
    return [hand, own.at(-1)?.kind === "bar" ? own : [...own, end]];
  }));
  const isKept = ({ from: at }: { from: number }) => kept.has(at);
  const touched = phrase.notes.filter(({ places }) => places.some(isKept));
  if (touched.length === 0 || touched.some(({ places }) => !places.every(isKept))) return undefined;
  const own = {
    ...phrase, written: 0, start: 0, length, upbeat: from === 0 ? phrase.upbeat : 0,
    notes: touched.map((note) => ({ ...note, finger: undefined, start: note.start - start })),
    rests: phrase.rests.filter(({ place }) => isKept(place)).map((rest) => ({ ...rest, start: rest.start - start })),
  };
  const piece: Song = { ...song, phrases: [own], written: { ...song.written, hands: playing, phrases: [{ ...song.written.phrases[written], items }] } };
  return { name: `${hands} ${written} ${from} ${to}`, hands, song: piece, passage: passageOf(piece, piece.phrases) };
}

function isGood({ hands, passage: { notes }, song }: Piece): boolean {
  const { least, most } = STRIKES[hands === "both" ? "both" : "alone"];
  if (notes.length < least || notes.length > most) return false;
  // The snow goes on over the heads to which a note is tied, so the same hand must have nothing else to read there.
  const all = song.phrases[0].notes;
  if (all.some((note) => note.places.length > 1 && all.some(({ hand, start }) => hand === note.hand && start > note.start + NEAR && start < note.start + note.length - NEAR))) return false;
  if (hands === "both" && !song.written.hands.every(({ hand }) => notes.filter((note) => note.notes.some((one) => one.hand === hand)).length >= EACH)) return false;
  const keys = notes.map((note) => String(note.keys));
  const changes = keys.filter((one, i) => i > 0 && one !== keys[i - 1]).length;
  return new Set(keys).size >= DIFFERENT && changes >= CHANGES * (keys.length - 1) - NEAR;
}

/** All which are worth it: from each bar of the song on, the one with the best length. */
export function piecesOf(song: Song): Piece[] {
  const both = song.written.hands.length > 1 ? (["both"] as const) : [];
  const found = [...song.written.hands.map(({ hand }) => hand), ...both].flatMap((hands: Hands) =>
    song.written.phrases.flatMap((_, written) => {
      const bars = barsOf(song.written, written).length;
      const { best } = STRIKES[hands === "both" ? "both" : "alone"];
      const farOff = ({ passage }: Piece) => Math.abs(passage.notes.length - best);
      return Array.from({ length: bars }, (_, from) => {
        const all = Array.from({ length: Math.min(MOST_BARS, bars - from) }, (_, i) => pieceOf(song, hands, written, from, from + i + 1));
        return all.filter((one) => one !== undefined).filter(isGood).sort((a, b) => farOff(a) - farOff(b)).slice(0, 1);
      }).flat();
    }),
  );
  // What comes again in the song is there once.
  const known = new Set<string>();
  return found.filter(({ passage }) => {
    const keys = keysOf(passage).join(" ");
    if (known.has(keys)) return false;
    known.add(keys);
    return true;
  });
}

export const hasTracks = (song: Song): boolean => piecesOf(song).length >= LEAST_PIECES;

/** For the rules. The pieces are drawn by lot, so that the next game has others. */
export function tracksOf(song: Song): SnowOptions {
  const pieces = piecesOf(song);
  const byName = new Map(pieces.map((piece) => [piece.name, piece]));
  const wanted = song.written.world >= LATER_FROM ? LATER : PIECES;
  /** Whether they share a bar. */
  const overlap = (a: Piece, b: Piece) => {
    const [[, phrase, from, to], [, other, start, end]] = [a, b].map(({ name }) => name.split(" ").map(Number));
    return phrase === other && from < end && start < to;
  };
  return {
    snow: wanted.map(({ snow }) => snow),
    keys: [...new Set(song.phrases.flatMap(({ notes }) => notes.map(({ key }) => key)))].sort((a, b) => a - b),
    draw(random) {
      const drawn: Piece[] = [];
      for (const { hands } of wanted) {
        // The bass of some songs is always the same: then the tune takes its place.
        const own = [hands, "right", "left"].map((one) => pieces.filter((piece) => piece.hands === one)).find(({ length }) => length > 0) ?? [];
        const free = own.filter((piece) => !drawn.includes(piece));
        const apart = free.filter((piece) => !drawn.some((other) => overlap(piece, other)));
        const from = [apart, free, pieces.filter((piece) => !drawn.includes(piece)), pieces].find(({ length }) => length > 0)!;
        drawn.push(from[Math.min(from.length - 1, Math.floor(random() * from.length))]);
      }
      return drawn.map(({ name }) => name);
    },
    pieceOf: (name) => byName.get(name),
  };
}
