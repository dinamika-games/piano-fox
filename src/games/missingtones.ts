// Which tone is stolen in "The missing tone" (DESIGN.md, section 3): one of the tune, with others before and after it, so that the ear knows what
// belongs there. Why so: docs/GAMES.md, "The missing tone". Knows no browser.

import type { CasesOptions, Riddle } from "../judge/cases.ts";
import type { Expected, Passage } from "../judge/passage.ts";
import type { Song } from "../music/song.ts";
import { type Scene, scenesOf, strikesOf, type Suspect, THIEVES } from "./falsetones.ts";

/** In beats: what is shorter goes by before a child has noticed that it is missing. */
const SHORTEST = 0.5;
/** In whole notes: from so long on, a note has no beam, which would tell something of its height. */
const WITHOUT_BEAM = 0.25;
/** In semitones: a step of the scale, and a third. */
const STEP = 2;
const THIRD = 4;
/** Less than this, in strikes and in beats, does not tell which tune it is. Only where a phrase has no more, as in "Frère Jacques", some less will do. */
const LEAST = { usual: { strikes: 5, beats: 6 }, short: { strikes: 4, beats: 0 } };
/** So many wrong keys cost nothing: whoever looks for a tone by the ear has to hear first where the hand is. After them, the tone sounds once more. */
const TRIES = 2;

/**
 * How the tones beside it lead to it:
 * - "led": by a step from the one, and by a step on to the other. Nothing else fits there
 * - "near": no further than a third from each
 * - "leap": only who knows the tune knows it
 */
export type Way = "led" | "near" | "leap";
export interface Hole extends Suspect {
  way: Way;
}

/** The scenes of the song which have such a tone, each once, also if it is played twice from the same notes. */
export function robbedScenesOf(song: Song): Scene[] {
  const scenes = known.get(song) ?? findScenes(song);
  known.set(song, scenes);
  return scenes;
}
/** The screen of the level asks for them again and again. */
const known = new WeakMap<Song, Scene[]>();

function findScenes(song: Song): Scene[] {
  const [usual, short] = [LEAST.usual, LEAST.short].map(({ strikes, beats }) => scenesOf(song, (passage) => passage.notes.length >= strikes && passage.length >= beats - 1e-6 && holesOf(song, passage).length > 0));
  const seen = new Set<number>();
  return song.phrases.flatMap(({ written }, phrase) => {
    if (seen.has(written)) return [];
    seen.add(written);
    // The last bars of a phrase were added to a scene only afterwards, and may have changed it.
    const own = (scenes: readonly Scene[]) => scenes.filter((scene) => scene.phrase === phrase && holesOf(song, scene.passage).length > 0);
    return own(usual).length > 0 ? own(usual) : own(short);
  });
}

/** The tones of a scene which may be stolen, in their order. */
export function holesOf(song: Song, { notes }: Passage): Hole[] {
  // The hand which mostly has the highest tone plays the tune.
  const highest = notes.map(({ notes: struck }) => struck.at(-1)!);
  const tune = 2 * highest.filter(({ hand }) => hand === "right").length >= notes.length ? "right" : "left";
  const all = notes.flatMap(({ index, notes: struck }): Hole[] => {
    const note = highest[index];
    if (note.hand !== tune) return [];
    // A chord would keep its stem, and a tie its bow.
    if (note.length < SHORTEST - 1e-6 || note.places.length > 1 || struck.some((other) => other !== note && other.hand === note.hand)) return [];
    // Below a tone of the tune which is still held, nobody would miss it.
    if (notes.slice(0, index).some((one) => one.notes.some(({ key, length }) => key > note.key && one.start + length > notes[index].start + 1e-6))) return [];
    const beside = (others: readonly Expected[]) => others.flatMap((one) => one.notes.filter(({ hand }) => hand === note.hand).at(-1) ?? []).at(0) ?? others.at(0)?.notes.at(-1);
    const [before, after] = [beside(notes.slice(0, index).reverse()), beside(notes.slice(index + 1))];
    if (before === undefined || after === undefined || isOtherElsewhere(song, notes, index, note.key)) return [];
    const [up, on] = [note.key - before.key, after.key - note.key];
    // The same key three times is not looked for, only repeated.
    if (up === 0 && on === 0) return [];
    const farthest = Math.max(Math.abs(up), Math.abs(on));
    return [{ index, note, way: farthest <= STEP && up * on > 0 ? "led" : farthest <= THIRD ? "near" : "leap" }];
  });
  const open = all.filter(({ note }) => note.length * song.written.beat >= WITHOUT_BEAM - 1e-6);
  return open.length > 0 ? open : all;
}

/** The song has the same bars once more, but with another tone in this place: then that one would be right as well. */
function isOtherElsewhere(song: Song, notes: readonly Expected[], index: number, key: number): boolean {
  const isSame = (one: number, other: number) => Math.abs(one - other) < 1e-6;
  return song.phrases.some((phrase) => {
    const strikes = strikesOf(phrase);
    return strikes.some((first, at) => {
      if (at + notes.length > strikes.length || strikes[at + index].at(-1)!.key === key) return false;
      return notes.every((one, i) => {
        const other = strikes[at + i];
        const count = i === index ? one.notes.length - 1 : one.notes.length;
        return other.length === one.notes.length && isSame(other[0].start - first[0].start, one.start - notes[0].start) && one.notes.every((note, n) => n >= count || note.key === other[n].key);
      });
    });
  });
}

/** What sounds instead of the tone is a knock, so that the rhythm stays, and one hears where it is missing. */
export function riddleOf({ phrase, passage }: Scene, { index, note }: Suspect): Riddle {
  const strike = passage.notes[index];
  const others = strike.notes.filter((other) => other !== note).map(({ key }) => key);
  return {
    phrase, passage,
    sounds: { ...passage, notes: passage.notes.map((one) => (one === strike ? { ...one, keys: others } : one)), knocks: [strike.start] },
    // Whoever does not find it by thinking hears it.
    told: passage,
    answer: { ...passage, together: undefined, notes: [{ ...strike, index: 0, keys: [note.key], notes: [note] }] },
  };
}

/** The first ones follow from the tones beside them; for the last ones, one has to know the tune. Whoever needed help gets an easier one. */
export function wayFor({ number, helped, world }: { number: number; helped: number; world: number }): Way {
  const hard = number + (world > 3 ? 1 : 0) - 2 * helped;
  return hard < 2 ? "led" : hard < 4 ? "near" : "leap";
}
const EASIER: Readonly<Record<Way, readonly Way[]>> = { led: ["led", "near", "leap"], near: ["near", "led", "leap"], leap: ["leap", "near", "led"] };

/** For the rules. A riddle is told by its scene and its strike, so that the same one comes again after a break. */
export function missingTones(song: Song): CasesOptions {
  const scenes = robbedScenesOf(song);
  const holes = scenes.map(({ passage }) => holesOf(song, passage));
  return {
    count: THIEVES,
    tries: TRIES,
    draw({ number, helped, last }, random) {
      const pick = <Item>(all: readonly Item[]): Item => all[Math.floor(random() * all.length)];
      // As in `falseTones`: from the beginning of the song to its end, and whoever comes again gets any other scene.
      const share = scenes.length / THIEVES;
      const from = Math.floor(number * share);
      const own = scenes.map((_, i) => i).slice(from, Math.max(from + 1, Math.floor((number + 1) * share)));
      const others = scenes.map((_, i) => i).filter((i) => !last?.startsWith(`${i} `));
      const newIn = (i: number) => holes[i].filter(({ index }) => `${i} ${index}` !== last);
      const at = pick(helped > 0 || !own.some((i) => newIn(i).length > 0) ? others : own.filter((i) => newIn(i).length > 0));
      const all = newIn(at);
      const wanted = EASIER[wayFor({ number, helped, world: song.written.world })];
      const way = wanted.find((one) => all.some((hole) => hole.way === one));
      return `${at} ${pick(all.filter((hole) => hole.way === way)).index}`;
    },
    riddleOf(id) {
      const [at, index] = id.split(" ").map(Number);
      const hole = holes[at]?.find((one) => one.index === index);
      return hole && riddleOf(scenes[at], hole);
    },
  };
}

/** Whether there is enough to steal: for each thief another tone, and not all in one place. */
export function hasMissingTones(song: Song): boolean {
  const scenes = robbedScenesOf(song);
  return scenes.length >= 2 && scenes.reduce((sum, { passage }) => sum + holesOf(song, passage).length, 0) >= THIEVES;
}
