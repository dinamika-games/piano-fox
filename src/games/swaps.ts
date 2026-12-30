// Which bars are swapped in "The swapped bars" (DESIGN.md, section 3): three bars of the tune are a scene, and three witnesses play them, one as they
// are written, and two in another order. Why so: docs/GAMES.md, "Case 4: the swapped bars". Knows no browser.

import type { LineUp, LineUpsOptions } from "../judge/lineups.ts";
import { type Expected, type Passage, partOf, passageOf } from "../judge/passage.ts";
import type { Song } from "../music/song.ts";
import { tuneOf } from "./falserhythms.ts";
import { strikesOf } from "./falsetones.ts";

/** So many thieves are to be caught. */
export const THIEVES = 3;
/** The bars of a scene; if they would be too long, it has half bars. */
const PIECES = 3;
/** In seconds, at the slow tempo: three witnesses play it, and one has to keep it in mind. */
const LONGEST = 10.5;
/** So many strikes has a scene: with fewer it is no tune, and more are too many to play. */
const LEAST_STRIKES = 6;
const MOST_STRIKES = 14;
/** Two pieces differ in so many strikes at least, and one of them by so many semitones, or in the rhythm. */
const LEAST_OTHERS = 2;
const LEAST_APART = 3;
const NEAR = 1e-6;

/** Which of the written pieces comes when. As it is written: 0, 1, 2. */
export type Order = readonly number[];
const WRITTEN: Order = [0, 1, 2];
const OTHERS: readonly Order[] = [[1, 0, 2], [1, 2, 0], [2, 0, 1], [2, 1, 0], [0, 2, 1]];

export interface SwapScene {
  /** As an index of `song.phrases`. */
  phrase: number;
  passage: Passage;
  /** In beats: how long each piece is. */
  piece: number;
  /** All orders which are clearly not what is written. */
  orders: Order[];
}

/** In the order of the song. `tune`: from `tuneOf`, only the staff of the right hand. */
export function swapScenesOf(tune: Song): SwapScene[] {
  const { beatsPerBar } = tune;
  return tune.phrases.flatMap((phrase, number) => {
    const whole = passageOf(tune, [phrase]);
    const seconds = (beats: number) => (beats * 60) / phrase.tempo.slow;
    const piece = seconds(PIECES * beatsPerBar) <= LONGEST || beatsPerBar % 2 !== 0 ? beatsPerBar : beatsPerBar / 2;
    if (seconds(PIECES * piece) > LONGEST) return [];
    const scenes: SwapScene[] = [];
    for (let from = phrase.upbeat; from + (PIECES - 1) * piece < phrase.length - NEAR; ) {
      const scene = sceneFrom(tune, number, whole, from, piece);
      if (scene !== undefined) scenes.push(scene);
      // Of the bars which belong to a scene, none comes in the next one.
      from += scene === undefined ? beatsPerBar : Math.ceil((PIECES * piece) / beatsPerBar) * beatsPerBar;
    }
    return scenes;
  });
}

function sceneFrom(tune: Song, phrase: number, whole: Passage, from: number, piece: number): SwapScene | undefined {
  const part = partOf(whole, from, from + PIECES * piece);
  // The next phrase may begin with an upbeat, so the last bar is not full; swapped, it has a rest there.
  const passage: Passage = { ...part, together: undefined };
  const { notes } = passage;
  if (notes.length < LEAST_STRIKES || notes.length > MOST_STRIKES) return undefined;
  // One listens to the tune, and a chord is often not heard well.
  if (notes.some(({ keys }) => keys.length !== 1)) return undefined;
  // A tone which is held over an edge would be cut.
  const edges = Array.from({ length: PIECES + 1 }, (_, i) => from + i * piece);
  if (whole.notes.some(({ start, length }) => edges.some((edge) => start < edge - NEAR && start + length > edge + NEAR))) return undefined;
  const scene = { phrase, passage, piece };
  const pieces = WRITTEN.map((i) => strikesIn(scene, i));
  // Each begins with a tone, so that one hears where a piece begins.
  if (pieces.some(([first]) => first === undefined || first.start > NEAR)) return undefined;
  const orders = OTHERS.filter((order) => {
    // Two pieces which are nearly the same may change their places, and nobody would hear it.
    if (order.some((one, i) => one !== i && !areClearlyOther(pieces[one], pieces[i]))) return false;
    return !isElsewhere(tune, playedIn(scene, order));
  });
  return orders.length < 2 ? undefined : { ...scene, orders };
}

/** The strikes of a piece, from its own beginning. */
function strikesIn({ passage: { notes }, piece }: Pick<SwapScene, "passage" | "piece">, i: number): Expected[] {
  // Thirds of a beat are not exact, and nothing can sound before the beginning.
  return notes.filter(({ start }) => start >= i * piece - NEAR && start < (i + 1) * piece - NEAR).map((note) => ({ ...note, start: Math.max(0, note.start - i * piece) }));
}

const isAt = (one: number, other: number) => Math.abs(one - other) < NEAR;
const topOf = ({ keys }: Expected) => Math.max(...(keys as readonly number[]));

/** Whether anybody hears that it is another one. */
function areClearlyOther(one: readonly Expected[], other: readonly Expected[]): boolean {
  const apart = one.map((note) => {
    const same = other.find(({ start }) => isAt(start, note.start));
    return same === undefined ? Infinity : Math.abs(topOf(note) - topOf(same));
  });
  const missing = other.filter(({ start }) => !one.some((note) => isAt(start, note.start))).length;
  return apart.filter((by) => by > 0).length + missing >= LEAST_OTHERS && (missing > 0 || Math.max(...apart) >= LEAST_APART);
}

/** What a witness plays. */
export function playedIn(scene: Pick<SwapScene, "passage" | "piece">, order: Order): Passage {
  const { passage, piece } = scene;
  const notes = order.flatMap((one, i) => strikesIn(scene, one).map((note) => ({ ...note, start: note.start + i * piece })));
  return { ...passage, notes: notes.map((note, index) => ({ ...note, index })) };
}

/** The song has it just so in another place: then a child would know it as right. */
function isElsewhere(tune: Song, { notes }: Passage): boolean {
  return tune.phrases.some((phrase) => {
    const strikes = strikesOf(phrase);
    return strikes.some((_, first) => {
      if (first + notes.length > strikes.length) return false;
      const from = strikes[first][0].start - notes[0].start;
      return notes.every(({ start, keys }, i) => isAt(strikes[first + i][0].start - from, start) && String(strikes[first + i].map(({ key }) => key)) === String(keys));
    });
  });
}

const nameOf = (order: Order) => order.join("");

/** The three witnesses, each with its order. */
export function lineUpOf(scene: SwapScene, orders: readonly Order[]): LineUp {
  return { phrase: scene.phrase, passage: scene.passage, versions: orders.map((order) => playedIn(scene, order)), truth: orders.findIndex((order) => nameOf(order) === nameOf(WRITTEN)) };
}

/** For the rules. A riddle is told by its scene and the order of each witness, so that the same one comes again after a break. */
export function swappedBars(tune: Song): LineUpsOptions {
  const scenes = swapScenesOf(tune);
  return {
    count: THIEVES,
    draw({ number, helped, last }, random) {
      const pick = <Item>(all: readonly Item[]): Item => all[Math.min(all.length - 1, Math.floor(random() * all.length))];
      const others = scenes.map((_, i) => i).filter((i) => !last?.startsWith(`${i} `));
      // From the beginning of the song to its end; whoever comes again gets any other scene.
      const share = scenes.length / THIEVES;
      const from = Math.floor(number * share);
      const own = others.filter((i) => i >= from && i < Math.max(from + 1, (number + 1) * share));
      const at = pick(helped === 0 && own.length > 0 ? own : others);
      const { orders } = scenes[at];
      // At first, the false ones begin with another bar, if there are two of them; at the end, one of them begins right.
      const isFalseAtOnce = ([first]: Order) => first !== 0;
      const sooner = orders.filter(isFalseAtOnce);
      const later = orders.filter((order) => !isFalseAtOnce(order));
      const isLast = number === THIEVES - 1 && helped === 0;
      const one = isLast && later.length > 0 ? pick(later) : pick(sooner);
      const rest = (isLast || sooner.length < 2 ? orders : sooner).filter((order) => order !== one);
      const all = [WRITTEN, one, pick(rest)];
      for (let i = all.length - 1; i > 0; i--) {
        const j = Math.min(i, Math.floor(random() * (i + 1)));
        [all[i], all[j]] = [all[j], all[i]];
      }
      return `${at} ${all.map(nameOf).join(" ")}`;
    },
    lineUpOf(name) {
      const [at, ...names] = name.split(" ");
      const scene = scenes[Number(at)];
      const orders = names.map((one) => [WRITTEN, ...(scene?.orders ?? [])].find((order) => nameOf(order) === one));
      const isKnown = scene !== undefined && orders.length === PIECES && new Set(names).size === names.length && names.includes(nameOf(WRITTEN));
      return isKnown && orders.every((order) => order !== undefined) ? lineUpOf(scene, orders) : undefined;
    },
  };
}

/** Whether there is enough to be swapped: in two scenes at least. */
export const hasSwappedBars = (song: Song): boolean => swapScenesOf(tuneOf(song)).length >= 2;
