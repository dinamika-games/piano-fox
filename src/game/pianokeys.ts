// Where the keys of a piano lie side by side, for every picture of them. Knows no browser.

const BLACK = [1, 3, 6, 8, 10];
export const isBlack = (key: number): boolean => BLACK.includes(key % 12);

/** The ends of a real piano, A0 and C8, as MIDI numbers. */
export const LOWEST_KEY = 21;
export const HIGHEST_KEY = 108;

/** A black key is so wide, in widths of a white one. */
export const BLACK_WIDTH = 0.56;

export interface LaidKey {
  key: number;
  black: boolean;
  /** In widths of a white key from the left end. */
  left: number;
  width: number;
}

/** All keys from the lowest to the highest one, white ones at both ends. */
export function layKeys(from: number, to: number): { keys: LaidKey[]; whites: number } {
  let whites = 0;
  const keys = Array.from({ length: Math.max(0, to - from + 1) }, (_, i): LaidKey => {
    const key = from + i;
    if (isBlack(key)) return { key, black: true, left: whites - BLACK_WIDTH / 2, width: BLACK_WIDTH };
    return { key, black: false, left: whites++, width: 1 };
  });
  return { keys, whites };
}

/**
 * The part of the piano which is shown large: all keys around these, from the beginning of a group of black keys (C or F) to the end of
 * one (E or B), as a child finds its way by these groups. A single octave looks like any other one, so it gets a group more on each side.
 */
export function groupsAround(keys: readonly number[]): { from: number; to: number } {
  let [from, to] = [Math.min(...keys), Math.max(...keys)];
  while (![0, 5].includes(from % 12)) from--;
  while (![4, 11].includes(to % 12)) to++;
  if (to - from < 12) {
    from -= from % 12 === 0 ? 7 : 5;
    to += to % 12 === 4 ? 7 : 5;
  }
  return { from: Math.max(LOWEST_KEY, from), to: Math.min(HIGHEST_KEY, to) };
}
