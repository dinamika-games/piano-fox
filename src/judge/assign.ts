// Which note a strike belongs to, where that is not plain: with quick notes, a strike may be in
// time for two of them, and one missing or too many must not shift all which follow.
//
// It compares all ways to give the strikes to the notes in their order, as Needleman and Wunsch
// (1970) compare two sequences, and takes the one with the least mistakes and the smallest offsets.

/** For one missing note, or one strike too many. */
const MISTAKE = 1;
/** For a note struck at the wrong moment: worse than either, better than both together. */
const OUTSIDE = 1.5;

export interface Due {
  /** With the constant delay, on the clock of the strikes. */
  due: number;
  /** What is struck further away does not belong to it, in seconds. */
  reach: number;
}

/**
 * What the first strike is: the first note, too many, or neither, as that note is missing and
 * the strike is one for a later note.
 *
 * `strikes` and `notes` are in the order of time. All strikes until `known` are given; a note
 * which may still be struck after that costs nothing if it is open.
 */
export function assign(strikes: readonly number[], notes: readonly Due[], tolerance: number, known: number): "this note" | "too many" | "missing" {
  const best = (i: number, j: number): number => {
    if (i === strikes.length) return notes.slice(j).reduce((sum, note) => sum + missing(note), 0);
    if (j === notes.length) return (strikes.length - i) * MISTAKE;
    return Math.min(match(i, j) + best(i + 1, j + 1), missing(notes[j]) + best(i, j + 1), MISTAKE + best(i + 1, j));
  };
  const missing = ({ due }: Due) => (due + tolerance <= known + 1e-9 ? MISTAKE : 0);
  const match = (i: number, j: number) => {
    const offset = Math.abs(strikes[i] - notes[j].due);
    if (offset <= tolerance) return (offset / tolerance) ** 2;
    return offset <= notes[j].reach ? OUTSIDE : Infinity;
  };
  const asThis = match(0, 0) + best(1, 1);
  const asMissing = missing(notes[0]) + best(0, 1);
  const asTooMany = MISTAKE + best(1, 0);
  if (asThis <= Math.min(asMissing, asTooMany)) return "this note";
  return asMissing <= asTooMany ? "missing" : "too many";
}
