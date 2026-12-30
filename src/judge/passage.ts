// What is to be played in one try: a phrase, several of them, or a few tones for the ear.

import { TOGETHER_AT_FIRST } from "../hearing/decision.ts";
import { type Note, type Phrase, playedIn, type Song, struckTogether } from "../music/song.ts";

/**
 * Whether some notes are played and others clapped, as in "The mill". Then a tone does not count as a clap, and what the microphone takes for a
 * clap is any sound which is no tone: docs/JUDGE.md, "Keys and claps in one passage".
 */
export const isMixed = (notes: readonly Pick<Expected, "keys">[]): boolean => notes.some(({ keys }) => keys === "clap") && notes.some(({ keys }) => keys !== "clap");

/** What is struck at one moment: a note, several together, or a clap. */
export interface Expected {
  /** Its number in the passage, from 0. */
  index: number;
  /** As MIDI numbers, each once. A clap stands for any strike: a clap, a tap or any one key. */
  keys: readonly number[] | "clap";
  /** In beats from the start of the passage. */
  start: number;
  length: number;
  /** The notes of the song, for drawing; empty if there is no song. */
  notes: readonly Note[];
  /** Which of the phrases given to `passageOf` it belongs to. */
  phrase: number;
}

export interface Passage {
  notes: readonly Expected[];
  /** In beats, with the rests at the end. */
  length: number;
  beatsPerBar: number;
  /** The beats before the first bar line, if it begins with an upbeat; otherwise 0. */
  upbeat: number;
  /** As in `Song`; 2 if it is not given. */
  partsPerBeat?: Song["partsPerBeat"];
  /** In seconds: how far apart the keys of a chord may be struck, if it is more than usual. */
  together?: number;
  /** Only of what the game sounds, in beats: here it knocks, as a tone is missing. */
  knocks?: readonly number[];
}

/** The levels in which a child plays with both hands for the first time. */
const FIRST_TOGETHER = { world: 4, until: 3 } as const;

/** These phrases, one after the other, to be played on the keys or only clapped. */
export function passageOf({ beatsPerBar, partsPerBeat, written }: Pick<Song, "beatsPerBar"> & Partial<Pick<Song, "partsPerBeat" | "written">>, phrases: readonly Phrase[], as: "keys" | "claps" = "keys"): Passage {
  const all: Omit<Expected, "index">[] = [];
  let length = 0;
  phrases.forEach((phrase, i) => {
    for (const notes of struckTogether(playedIn(phrase))) {
      all.push({
        keys: as === "claps" ? "clap" : notes.map(({ key }) => key),
        start: length + notes[0].start,
        length: Math.max(...notes.map((note) => note.length)),
        notes,
        phrase: i,
      });
    }
    for (const clap of phrase.claps ?? []) all.push({ keys: "clap", start: length + clap.start, length: clap.length, notes: [clap], phrase: i });
    length += phrase.length;
  });
  all.sort((a, b) => a.start - b.start);
  const isFirst = as === "keys" && written?.world === FIRST_TOGETHER.world && written.level <= FIRST_TOGETHER.until;
  return {
    notes: all.map((note, index) => ({ index, ...note })), length, beatsPerBar, upbeat: phrases.at(0)?.upbeat ?? 0, partsPerBeat,
    ...(isFirst ? { together: TOGETHER_AT_FIRST } : {}),
  };
}

/** How loud the game plays this key of it, as `Note.loudness`: also where it sounds another key than the one which is written. */
export function loudnessIn({ notes }: Pick<Expected, "notes">, key: number): number {
  const own = notes.find((note) => note.key === key);
  return own === undefined ? Math.max(...notes.map(({ loudness = 1 }) => loudness), notes.length === 0 ? 1 : 0) : (own.loudness ?? 1);
}

/** Tones without a song, one beat each, e.g., for *Hide and seek*. */
export function passageOfKeys(...keys: readonly number[]): Passage {
  const notes = keys.map((key, index): Expected => ({ index, keys: [key], start: index, length: 1, notes: [], phrase: 0 }));
  return { notes, length: keys.length, beatsPerBar: 4, upbeat: 0 };
}

/** The notes which start from this beat on and before that one, as a passage of their own. */
export function partOf({ notes, beatsPerBar, upbeat, partsPerBeat, together }: Passage, from: number, to: number): Passage {
  const part = notes.filter(({ start }) => start >= from && start < to);
  // Thirds of a beat are not exact, and a bar must not seem to miss a tiny part.
  const toBarLine = Math.round((upbeat - from) * 1e6) / 1e6;
  return {
    notes: part.map((note, index) => ({ ...note, index, start: note.start - from })),
    length: to - from,
    beatsPerBar,
    upbeat: ((toBarLine % beatsPerBar) + beatsPerBar) % beatsPerBar,
    partsPerBeat,
    ...(together === undefined ? {} : { together }),
  };
}

/**
 * The passage in two halves, cut at the bar line closest to its middle. If there is none near the
 * middle, as in a single bar, it is cut before a note. `undefined`: there is only one note.
 */
export function halvesOf(passage: Passage): [Passage, Passage] | undefined {
  const { notes, length, beatsPerBar, upbeat } = passage;
  const cuts = notes.slice(1).map(({ start, index }) => {
    const barLine = upbeat + Math.floor((start - upbeat) / beatsPerBar + 1e-6) * beatsPerBar;
    const isAtBar = barLine > notes[index - 1].start && Math.abs(barLine - length / 2) <= length / 4;
    return { at: isAtBar ? Math.min(barLine, start) : start, isAtBar, uneven: Math.abs(notes.length - 2 * index) };
  });
  const fromMiddle = ({ at }: { at: number }) => Math.abs(at - length / 2);
  const [best] = cuts.sort((a, b) => Number(b.isAtBar) - Number(a.isAtBar) || fromMiddle(a) - fromMiddle(b) || a.uneven - b.uneven);
  return best && [partOf(passage, 0, best.at), partOf(passage, best.at, length)];
}
