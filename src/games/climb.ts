// Which notes "Climbing tree" asks for. What counts is the distance from one note to the next: the same again, a step, a skip, or one of the
// larger leaps of the song. So not the tones are drawn by lot, but the way from tone to tone, and a distance which was wrong comes more often.
// Why so: docs/GAMES.md, "Climbing tree". Knows no browser.

import type { Hand } from "../music/abc.ts";
import type { Song } from "../music/song.ts";
import { type Spelling, spellingsOf } from "../music/songofkeys.ts";
import type { DrawnNotesOptions, Way } from "../judge/drawnnotes.ts";

const LETTERS = "CDEFGAB";
const PITCHES = [0, 2, 4, 5, 7, 9, 11];
/** In this order they come into the signature; the flats the other way round. */
const SHARPS = "FCGDAEB";

/** With both hands there is an even number of phrases, as they take turns. */
const PHRASES = 5;
const PHRASES_FOR_BOTH = 6;

/** All in steps of the staff: from a line to the next space is 1. A hand has at least a fifth, and at most an octave in one phrase. */
const NARROWEST = 4;
const WIDEST = 7;
/** The largest leap in each world, however far the song leaps. */
const LARGEST: Readonly<Record<number, number>> = { 1: 4, 2: 4, 3: 5, 4: 5, 5: 7 };
/** In one phrase there are not more of the larger leaps, or its few notes would have no room for the small ones. */
const LEAPS_AT_ONCE = 2;
/** From this world on, skips are there from the first phrase on. */
const SKIPS_AT_ONCE = 4;

/** What a distance weighs more for each time it was missed, against 1; and one which has not come yet in this phrase. */
const MISSED = 2;
const NEW = 3;
/** The fox wants to get up: a way up weighs so much more than one down. */
const UPWARDS = 1.5;
const LEAST_DOWN = 2;
const MOST_SAME = 2;
/** So many ways are tried until one has all which it should have. */
const TRIES = 200;

/** The number of the line or space, as `lineOf` counts. */
const placeOf = ({ letter, octave }: Spelling) => 7 * octave + LETTERS.indexOf(letter.toUpperCase());

/** The key on this line or space, with the key signature. */
export function keyOn(place: number, sharps: number): number {
  const letter = LETTERS[place % 7];
  const at = SHARPS.indexOf(letter);
  return 12 * (Math.floor(place / 7) + 1) + PITCHES[place % 7] + (at < sharps ? 1 : 6 - at < -sharps ? -1 : 0);
}

/**
 * Where one hand climbs: each line and space from the lowest to the highest note which it has in the song. All of them, also those which the
 * song leaves out, as a step has to lead somewhere, and nobody has to know their names. No note needs a sign of its own.
 */
function trellisOf(song: Song, hand: Hand): number[] {
  const spellings = spellingsOf(song);
  const places = song.phrases.flatMap(({ notes }) => notes.flatMap((note) => (note.hand === hand ? [placeOf(spellings.get(note.key)!)] : [])));
  const lowest = Math.min(...places);
  const highest = Math.max(...places, lowest + NARROWEST);
  return Array.from({ length: highest - lowest + 1 }, (_, i) => lowest + i);
}

/** The leaps of the song which are larger than a skip, the smallest first. Of notes struck together, the highest counts. */
export function leapsOf(song: Song): number[] {
  const spellings = spellingsOf(song);
  const sizes = new Set<number>();
  for (const { hand } of song.written.hands) {
    const tops = new Map<string, number>();
    song.phrases.forEach(({ notes }, phrase) => {
      for (const note of notes.filter((one) => one.hand === hand)) {
        const at = `${phrase} ${note.start}`;
        tops.set(at, Math.max(tops.get(at) ?? 0, placeOf(spellings.get(note.key)!)));
      }
    });
    const line = [...tops.values()];
    line.slice(1).forEach((place, i) => sizes.add(Math.abs(place - line[i])));
  }
  const largest = LARGEST[song.written.world] ?? WIDEST;
  return [...sizes].filter((size) => size > 2 && size <= largest).sort((a, b) => a - b);
}

/** Which distances may come when so many phrases are won: first only steps, then skips, then one leap after the other, and the smaller leaps go again. */
export function sizesAfter(won: number, phrases: number, leaps: readonly number[], world: number): number[] {
  const skipsFrom = world >= SKIPS_AT_ONCE ? 0 : 1;
  const count = won <= skipsFrom ? 0 : Math.ceil((leaps.length * (won - skipsFrom)) / (phrases - 1 - skipsFrom));
  return [0, 1, ...(won >= skipsFrom ? [2] : []), ...leaps.slice(Math.max(0, count - LEAPS_AT_ONCE), count)];
}

/** Of all distances: the same again, 1 to 7 up, and 1 to 7 down. */
export const DISTANCES = 1 + 2 * WIDEST;
export const numberOf = (steps: number): number => (steps >= 0 ? steps : WIDEST - steps);

const sizeOf = (number: number): number => (number > WIDEST ? number - WIDEST : number);

/** What is not as it should be; 0: all is. */
function flawsOf(way: readonly number[], sizes: readonly number[], missed: readonly number[]): number {
  const steps = way.slice(1).map((place, i) => place - way[i]);
  const count = (is: (step: number, i: number) => boolean) => steps.filter(is).length;
  const lacks = sizes.filter((size) => !steps.some((step) => Math.abs(step) === size)).length;
  const forgets = missed.filter((times, i) => times > 0 && sizes.includes(sizeOf(i)) && !steps.some((step) => numberOf(step) === i)).length;
  return (
    3 * lacks + forgets + Math.max(0, LEAST_DOWN - count((step) => step < 0)) + Math.max(0, count((step) => step === 0) - MOST_SAME) +
    count((step, i) => i > 0 && step === 0 && steps[i - 1] === 0) + (way[way.length - 1] < Math.max(...way) ? 1 : 0)
  );
}

/** A way of so many notes over these places, which lie side by side. It ends as high as it gets. */
export function drawWay(places: readonly number[], count: number, sizes: readonly number[], missed: readonly number[], random: () => number): number[] {
  const [lowest, highest] = [Math.min(...places), Math.max(...places)];
  const weightOf = (steps: number, way: readonly number[]) => {
    const isNew = !way.some((place, i) => i > 0 && Math.abs(place - way[i - 1]) === Math.abs(steps));
    return (1 + MISSED * missed[numberOf(steps)]) * (isNew ? NEW : 1) * (steps > 0 ? UPWARDS : 1);
  };
  let best: { way: number[]; flaws: number } | undefined;
  for (let i = 0; i < TRIES && best?.flaws !== 0; i++) {
    const from = lowest + Math.floor(random() * (WIDEST < highest - lowest ? highest - lowest - WIDEST + 1 : 1));
    const to = Math.min(highest, from + WIDEST);
    // In the lower half, so that there is something to climb.
    const way = [from + Math.floor(random() * (Math.floor((to - from) / 2) + 1))];
    while (way.length < count) {
      const at = way[way.length - 1];
      const open = sizes.flatMap((size) => (size === 0 ? [0] : [size, -size])).filter((steps) => at + steps >= from && at + steps <= to);
      let share = random() * open.reduce((sum, steps) => sum + weightOf(steps, way), 0);
      way.push(at + (open.find((steps) => (share -= weightOf(steps, way)) < 0) ?? open[open.length - 1]));
    }
    const flaws = flawsOf(way, sizes, missed);
    if (best === undefined || flaws < best.flaws) best = { way, flaws };
  }
  return best!.way;
}

/** For the rules of the kind "reading". */
export function climbOf(song: Song): DrawnNotesOptions {
  const { sharps, hands, world } = song.written;
  const spellings = new Map<number, Spelling>();
  const placeAt = new Map<number, number>();
  const tonesOf = (hand: Hand) =>
    trellisOf(song, hand).map((place) => {
      const key = keyOn(place, sharps);
      spellings.set(key, { letter: LETTERS[place % 7], octave: Math.floor(place / 7) });
      placeAt.set(key, place);
      return key;
    });
  const each = hands.map(({ hand }) => ({ hand, tones: tonesOf(hand) }));
  const isBoth = each.length > 1;
  const phrases = isBoth ? PHRASES_FOR_BOTH : PHRASES;
  const leaps = leapsOf(song);
  const way: Way = {
    kinds: DISTANCES,
    kindOf: (keys, index) => (index === 0 ? undefined : numberOf(placeAt.get(keys[index])! - placeAt.get(keys[index - 1])!)),
    draw(tones, { count, won, missed, last, random }) {
      const places = tones.map((key) => placeAt.get(key)!);
      // One hand may leap further in the song than the other one can reach.
      const sizes = sizesAfter(won, phrases, leaps.filter((size) => size < places.length), world);
      let keys: number[] = [];
      for (let i = 0; i < 10 && (i === 0 || keys.join() === last.join()); i++) keys = drawWay(places, count, sizes, missed, random).map((place) => keyOn(place, sharps));
      return keys;
    },
  };
  // NOTE: One hand has its clef, too, as a low right hand would else be written for the left one.
  return { tones: [...placeAt.keys()].sort((a, b) => a - b), sharps, spellings, phrases, hands: each, way };
}
