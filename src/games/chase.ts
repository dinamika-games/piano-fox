// "Goose chase" without a browser: which notes it asks for, how the two geese run at the end, and its daisies. Why so: docs/GAMES.md, "Goose chase".

import type { DrawnNotesOptions } from "../judge/drawnnotes.ts";
import type { Compared, PaceBook } from "../judge/pace.ts";
import { tonesOf } from "../level/songparts.ts";
import type { Hand } from "../music/abc.ts";
import type { Song } from "../music/song.ts";
import { keyOn } from "./climb.ts";

/** What each hand has read before 3-07, as numbers of lines and spaces: from middle C to the D above the next one, and from the low G to the D above middle C. A test looks whether it is so. */
export const KNOWN: Readonly<Record<Hand, readonly [lowest: number, highest: number]>> = { right: [28, 36], left: [18, 29] };

/**
 * The tones of the song, and those which the hand knows from before: mixed notes, as fluent reading is about all of them. Of the known ones, only
 * those without any sign, also none at the clef, as there it would be a new key.
 */
export function mixedTonesOf(song: Song, pace: PaceBook): DrawnNotesOptions {
  const own = tonesOf(song);
  const all = own.hands ?? [{ hand: song.written.hands[0].hand, tones: own.tones }];
  const hands = all.map(({ hand, tones }) => {
    const [lowest, highest] = KNOWN[hand];
    const known = Array.from({ length: highest - lowest + 1 }, (_, i) => lowest + i).filter((line) => keyOn(line, song.written.sharps) === keyOn(line, 0)).map((line) => keyOn(line, 0));
    return { hand, tones: [...new Set([...tones, ...known])].sort((a, b) => a - b) };
  });
  // NOTE: One hand has its clef, too, as a low right hand would else be written for the left one.
  return { ...own, tones: [...new Set(hands.flatMap(({ tones }) => tones))].sort((a, b) => a - b), hands, pace };
}

/**
 * Two paces which are closer than this are the same: even of a child who always reads equally well, two days differ by so much, by chance alone.
 * `test/goosechase.test.ts` computes it.
 */
export const SAME = 0.2;
/** In seconds: how long the faster goose runs, and the slower one at most, however slow it was. */
const RUNS = 1.6;
const SLOWEST = 1.7 * RUNS;

/** In seconds, how long each goose runs at the end: today's, and that of the earlier day, if there is one. */
export function runsOf(compared: Compared | undefined): { today: number; earlier?: number } {
  const { today = 1, earlier } = compared ?? {};
  if (earlier === undefined) return { today: RUNS };
  const share = Math.max(today, 0.01) / Math.max(earlier, 0.01);
  if (share < 1 + SAME && share > 1 / (1 + SAME)) return { today: RUNS, earlier: RUNS };
  return { today: Math.min(SLOWEST, RUNS * Math.max(1, share)), earlier: Math.min(SLOWEST, RUNS * Math.max(1, 1 / share)) };
}
