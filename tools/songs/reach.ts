// How far the hand of a child reaches from one finger to another, in semitones.
//
// Nobody has measured what children reach on the piano with each pair of fingers, as far as we
// know. So we take the table for adults of Parncutt et al. (1997) and make it smaller by the
// size of the hand, as they propose themselves (they suggest a factor of about 0.9 for smaller
// hands of adults). For the size, we take the measurements of Boyle, Boyle and Booker (2015).
// See docs/REFERENCES.md. The result is an estimate: to be tried with real hands.

/** Two different fingers, the lower number first: "1-5". */
export type Pair = `${number}-${number}`;

export interface Reach {
  /** The most keys between two fingers, one after the other or together. */
  spans: Readonly<Record<Pair, number>>;
  /** How far a finger may go over the thumb, or the thumb under the finger. */
  passing: Readonly<Record<Pair, number>>;
}

/** "MaxPrac" in table 1 of Parncutt et al. (1997), for "an 'average' adult male pianist". */
const ADULT: Readonly<Record<Pair, number>> = {
  "1-2": 10, "1-3": 12, "1-4": 14, "1-5": 15, "2-3": 5, "2-4": 7, "2-5": 10, "3-4": 4, "3-5": 7, "4-5": 5,
};
/** "MinPrac" there, without its sign. They let the fifth finger pass by one key; we do not. */
const ADULT_PASSING: Readonly<Record<Pair, number>> = { "1-2": 5, "1-3": 4, "1-4": 3 };

// From the thumb to the fifth finger, spread out, in cm (Boyle et al., 2015).
const MEN = 22.6;
/**
 * The smallest hand in their data, a girl of six years. They found that adults need 17.0 cm to
 * just reach an octave, and 2.3 cm more for doing it with "minimal comfort". Carried on
 * downwards, 14.7 cm give a sixth with minimal comfort; our table gives a sixth for 1-5, too.
 */
const SMALL = 14.7;
/** Half of their 16 children of 8 to 10 years had more. In the same way, it is enough for a seventh. */
const LARGER = 17.8;

function scaled(table: Readonly<Record<Pair, number>>, factor: number): Record<Pair, number> {
  return Object.fromEntries(Object.entries(table).map(([pair, keys]) => [pair, Math.floor(keys * factor)]));
}

/**
 * For worlds 1 to 4.
 *
 * NOTE: Passing is 2 keys for the fourth finger, where the factor gives 1.95: the scale
 * of F major needs a whole tone there. For the second and the third finger it is 3 and 2.
 */
export const SMALL_CHILD: Reach = {
  spans: scaled(ADULT, SMALL / MEN),
  passing: { ...scaled(ADULT_PASSING, SMALL / MEN), "1-4": 2 },
};

/** For world 5: who gets there has played for a long time, and is older. Our judgement. */
export const LARGER_CHILD: Reach = {
  spans: scaled(ADULT, LARGER / MEN),
  passing: scaled(ADULT_PASSING, LARGER / MEN),
};
