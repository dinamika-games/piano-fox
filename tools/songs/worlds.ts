// What a song may contain in each world: the tables of DESIGN.md, section 6, as numbers.
//
// Marked with "ours" is what the tables leave open and we decided. Change it here, and in
// songs/README.md, which explains it to those who write the songs.

import type { Clef, Hand } from "../../src/music/abc.ts";
import { LARGER_CHILD, type Reach, SMALL_CHILD } from "./reach.ts";

export interface World {
  name: string;
  hands: { hand: Hand; clefs: Clef[] }[];
  /** The lowest and the highest key, as MIDI numbers. */
  range: [number, number];
  meters: string[];
  /** The lengths of notes and rests, in whole notes. A rest for a whole bar is always allowed. */
  lengths: number[];
  /** The most sharps or flats in the key signature. */
  signature: { flats: number; sharps: number };
  /** The black keys by their names as written, e.g., "F♯". `undefined`: all. */
  blackKeys?: string[];
  upbeat: boolean;
  repeats: boolean;
  ties: boolean;
  /** Notes which begin between two beats and are held over the next one. */
  syncopes: boolean;
  /** In beats per minute, of the song. */
  tempo: [number, number];
  /** How the hands go together. "simple": one of them has no more than one note on each beat. */
  together: "one hand" | "turns" | "simple" | "free";
  /** How many keys one hand strikes at the same time. */
  chord: number;
  /** Which finger plays which key, while the hand never moves; otherwise see the rest. */
  position?: Record<number, number>;
  reach: Reach;
  /** How long the hand needs to move to another place, in seconds from strike to strike. */
  moveSeconds: number;
}

const [EIGHTH, QUARTER, HALF, WHOLE] = [1 / 8, 1 / 4, 1 / 2, 1];
const dotted = (length: number): number => (length * 3) / 2;

// A half note with a dot is not in the tables, but 3/4 needs it. So is 2/4 ours, from world 3 on.
const SLOW_NOTES = [QUARTER, HALF, dotted(HALF), WHOLE];
const WITH_EIGHTHS = [EIGHTH, ...SLOW_NOTES, dotted(QUARTER)];

/** §9: the songs of the first worlds. World 3 still counts as one of them: ours. */
const CALM: [number, number] = [80, 120];
/**
 * Ours. Up to 150, as first graders tapped less steadily at 150 than at 80 and 120 (Kertész and
 * Honbolygó, 2023). In 6/8, a beat is a dotted quarter, so it may be slow.
 */
const ANY: [number, number] = [40, 150];

const RIGHT = { hand: "right", clefs: ["treble"] } satisfies World["hands"][number];
const LEFT = { hand: "left", clefs: ["bass"] } satisfies World["hands"][number];
/** Ours: in the last worlds, a hand may play in the clef of the other one. */
const FREE_CLEFS = [{ hand: "right", clefs: ["treble", "bass"] }, { hand: "left", clefs: ["bass", "treble"] }] satisfies World["hands"];

// NOTE: The times for a move are ours, as we found nothing measured with children: a quarter
// note at the fastest tempo in worlds 2 and 3, and less the longer they have played.
export const WORLDS: Readonly<Record<number, World>> = {
  1: {
    name: "The meadow",
    hands: [RIGHT],
    range: [60, 67],
    meters: ["4/4", "3/4"],
    lengths: SLOW_NOTES,
    signature: { flats: 0, sharps: 0 },
    blackKeys: [],
    upbeat: false,
    repeats: false,
    ties: false,
    syncopes: false,
    tempo: CALM,
    together: "one hand",
    chord: 1,
    // Ours: five keys, five fingers, and nothing else to think of.
    position: { 60: 1, 62: 2, 64: 3, 65: 4, 67: 5 },
    reach: SMALL_CHILD,
    moveSeconds: Infinity,
  },
  2: {
    name: "The burrow",
    hands: [LEFT],
    range: [43, 57],
    meters: ["4/4", "3/4"],
    lengths: SLOW_NOTES,
    // "F as the home note" (level 6); the B♭ itself comes in world 3.
    signature: { flats: 1, sharps: 0 },
    blackKeys: [],
    upbeat: false,
    repeats: true,
    ties: false,
    syncopes: false,
    tempo: CALM,
    together: "one hand",
    chord: 1,
    // Ours: the hand moves, but the thumb does not yet pass under the fingers.
    reach: { ...SMALL_CHILD, passing: {} },
    moveSeconds: 0.5,
  },
  3: {
    name: "The two river banks",
    hands: [RIGHT, LEFT],
    range: [43, 74],
    meters: ["4/4", "3/4", "2/4"],
    lengths: WITH_EIGHTHS,
    signature: { flats: 1, sharps: 1 },
    blackKeys: ["F♯", "B♭"],
    upbeat: true,
    repeats: true,
    ties: false,
    syncopes: false,
    tempo: CALM,
    together: "turns",
    chord: 1,
    reach: SMALL_CHILD,
    moveSeconds: 0.5,
  },
  4: {
    name: "The village in the snow",
    hands: FREE_CLEFS,
    range: [43, 74],
    meters: ["4/4", "3/4", "2/4", "6/8"],
    lengths: WITH_EIGHTHS,
    signature: { flats: 1, sharps: 1 },
    // G♯ is in the table of the songs, with Greensleeves.
    blackKeys: ["F♯", "B♭", "G♯"],
    upbeat: true,
    repeats: true,
    ties: true,
    syncopes: false,
    tempo: ANY,
    together: "simple",
    chord: 3,
    reach: SMALL_CHILD,
    moveSeconds: 0.35,
  },
  5: {
    name: "The mountain at night",
    hands: FREE_CLEFS,
    range: [40, 81],
    // Für Elise is in 3/8.
    meters: ["4/4", "3/4", "2/4", "6/8", "3/8"],
    lengths: [EIGHTH / 2, dotted(EIGHTH), ...WITH_EIGHTHS],
    // Ours: more signs than that are hard to keep in mind.
    signature: { flats: 3, sharps: 3 },
    upbeat: true,
    repeats: true,
    ties: true,
    syncopes: true,
    tempo: ANY,
    together: "free",
    chord: 4,
    reach: LARGER_CHILD,
    moveSeconds: 0.25,
  },
};
