// Which tone is false in "The false tone" (DESIGN.md, section 3): the song is cut into scenes of a few bars, and in each hearing one tone of one
// scene sounds as another one. Why so: docs/GAMES.md, "Fox detective: the false tone". Knows no browser.

import type { CasesOptions, Riddle } from "../judge/cases.ts";
import { type Expected, type Passage, partOf, passageOf } from "../judge/passage.ts";
import { type Note, type Phrase, type Song, struckTogether } from "../music/song.ts";

/** So many thieves are to be caught. */
export const THIEVES = 5;
/** A scene is as many bars as it needs for so many strikes, and so many different keys: with fewer, a guess would be right too often. */
const LEAST_STRIKES = 5;
const LEAST_KEYS = 3;
/** In beats: what is shorter goes by too quickly for a child. */
const SHORTEST = 0.5;
/** In semitones: so far beyond what this hand plays in the song a false tone may lie. */
const BEYOND = 4;
/** How far off a false tone is, in steps of the scale. */
const STEPS = { far: [4, 5, 3], near: [2, 3], next: [1] } as const;
/** In semitones: "far" also sticks out from the tones beside it by so much. */
const STICKS_OUT = 3;
/** The white keys, and how the signs of a key change them. */
const MAJOR = [0, 2, 4, 5, 7, 9, 11];

type HowFar = keyof typeof STEPS;

export interface Scene {
  /** As an index of `song.phrases`. */
  phrase: number;
  passage: Passage;
}
export interface Suspect {
  /** Which strike of the passage, and which note of it. */
  index: number;
  note: Note;
}

/** In the order of the song. Nowhere is a phrase left out but where nobody could hear or find a false tone. `isEnough`: another case needs something else of a scene. */
export function scenesOf(song: Song, isEnough: (passage: Passage) => boolean = hasEnough): Scene[] {
  return song.phrases.flatMap((phrase, number) => {
    const whole = passageOf(song, [phrase]);
    const { beatsPerBar } = song;
    const lines: number[] = [];
    for (let at = phrase.upbeat > 0 ? phrase.upbeat : beatsPerBar; at < phrase.length - 1e-6; at += beatsPerBar) lines.push(at);
    const parts: Passage[] = [];
    let from = 0;
    for (const to of [...lines, phrase.length]) {
      if (!isEnough(partOf(whole, from, to))) continue;
      parts.push(partOf(whole, from, to));
      from = to;
    }
    // What is left at the end belongs to the scene before it.
    const last = parts.pop();
    if (last === undefined) return [];
    return [...parts, from < phrase.length ? partOf(whole, from - last.length, phrase.length) : last].map((passage) => ({ phrase: number, passage }));
  });
}

const hasEnough = (passage: Passage) => passage.notes.length >= LEAST_STRIKES && new Set(allKeys(passage)).size >= LEAST_KEYS && suspectsOf(passage).length >= 2;

const allKeys = ({ notes }: Passage) => notes.flatMap(({ notes }) => notes.map(({ key }) => key));

/**
 * Which notes may sound false: long enough, and the highest of all which is struck with it, as one follows the highest tone. Mostly only a note whose
 * key comes nowhere else in the scene, as then its key tells which note was meant.
 */
export function suspectsOf(passage: Passage): Suspect[] {
  const all = passage.notes.flatMap(({ index, notes }) => {
    const note = notes.at(-1);
    return note === undefined || note.length < SHORTEST - 1e-6 ? [] : [{ index, note }];
  });
  const keys = allKeys(passage);
  const single = all.filter(({ note }) => keys.filter((key) => key === note.key).length === 1);
  // With only one, a child would soon know it without listening.
  return single.length >= 2 ? single : all;
}

/** The keys as which this note may sound: of the scale of the song, never like a tone beside it, and never so that it is another place of the song. */
export function falseKeysFor(song: Song, { passage }: Scene, { index, note }: Suspect, howFar: HowFar): number[] {
  const scale = scaleOf(song.written.sharps);
  const own = song.phrases.flatMap(({ notes }) => notes.filter(({ hand }) => hand === note.hand).map(({ key }) => key));
  const [low, high] = [Math.min(...own) - BEYOND, Math.max(...own) + BEYOND];
  const together = passage.notes[index].notes.filter((other) => other !== note);
  const beside = [index - 1, index + 1].flatMap((i) => passage.notes[i]?.notes ?? []).map(({ key }) => key);
  const isGood = (key: number) =>
    key !== undefined && key >= low && key <= high && Math.abs(key - note.key) % 12 !== 0 && !beside.includes(key) && together.every((other) => other.key < key) && !isElsewhere(song, passage, index, note, key);
  // From a black key which is not of the scale, from the tone below it.
  const at = scale.filter((key) => key <= note.key).length - 1;
  const keys = STEPS[howFar].flatMap((steps) => [scale[at - steps], scale[at + steps]]).filter(isGood);
  if (howFar !== "far") return keys;
  const clear = keys.filter((key) => beside.every((other) => Math.abs(other - key) >= STICKS_OUT));
  return clear.length > 0 ? clear : keys;
}

/** All keys of the piano which belong to it. */
function scaleOf(sharps: number): number[] {
  // Each sharp moves the keynote by a fifth.
  const keynote = (((sharps * 7) % 12) + 12) % 12;
  return Array.from({ length: 88 }, (_, i) => 21 + i).filter((key) => MAJOR.includes((key - keynote + 12) % 12));
}

/** With this key, all would sound as another place of the song: then nothing would seem to be false. */
function isElsewhere(song: Song, { notes }: Passage, index: number, wrong: Note, key: number): boolean {
  const isSame = (one: number, other: number) => Math.abs(one - other) < 1e-6;
  return song.phrases.some((phrase) => {
    const strikes = strikesOf(phrase);
    return strikes.some((_, first) => {
      if (first + notes.length > strikes.length) return false;
      const from = strikes[first][0].start - notes[0].start;
      return notes.every(({ start, notes: written }, i) => {
        const other = strikes[first + i];
        const keys = written.map((note) => (i === index && note === wrong ? key : note.key));
        return other.length === keys.length && isSame(other[0].start - from, start) && other.every((note) => keys.includes(note.key));
      });
    });
  });
}

const known = new WeakMap<Phrase, Note[][]>();
export function strikesOf(phrase: Phrase): Note[][] {
  const strikes = known.get(phrase) ?? struckTogether(phrase.notes);
  known.set(phrase, strikes);
  return strikes;
}

/** What sounds, and the one note which is looked for. */
export function riddleOf({ phrase, passage }: Scene, { index, note }: Suspect, key: number): Riddle {
  const sounds = { ...passage, notes: passage.notes.map((one): Expected => (one.index !== index ? one : { ...one, keys: one.notes.map((other) => (other === note ? key : other.key)) })) };
  const answer = { ...passage, together: undefined, notes: [{ ...passage.notes[index], index: 0, keys: [note.key], notes: [note] }] };
  return { phrase, passage, sounds, answer };
}

/** The first ones are clearly false; later, and in later worlds, it is only the next tone. Whoever needed help gets an easier one. */
export function howFarFor({ number, helped, world }: { number: number; helped: number; world: number }): HowFar {
  const hard = number + (world > 1 ? 2 : 0) - 2 * helped;
  return hard < 2 ? "far" : hard < 4 ? "near" : "next";
}
const EASIER: Readonly<Record<HowFar, readonly HowFar[]>> = { far: ["far", "near", "next"], near: ["near", "far", "next"], next: ["next", "near", "far"] };

/** For the rules. A riddle is told by its scene, its strike and the false key, so that the same one comes again after a break. */
export function falseTones(song: Song): CasesOptions {
  const scenes = scenesOf(song);
  return {
    count: THIEVES,
    draw({ number, helped, last }, random) {
      const pick = <Item>(all: readonly Item[]): Item => all[Math.floor(random() * all.length)];
      // From the beginning of the song to its end, so that all of it is heard. Whoever comes again gets any other scene.
      const share = scenes.length / THIEVES;
      const from = Math.floor(number * share);
      const own = scenes.map((_, i) => i).slice(from, Math.max(from + 1, Math.floor((number + 1) * share)));
      const others = scenes.map((_, i) => i).filter((i) => !last?.startsWith(`${i} `));
      const at = helped > 0 && others.length > 0 ? pick(others) : pick(own);
      const scene = scenes[at];
      const wanted = howFarFor({ number, helped, world: song.written.world });
      for (const howFar of EASIER[wanted]) {
        const all = suspectsOf(scene.passage).map((suspect) => ({ suspect, keys: falseKeysFor(song, scene, suspect, howFar) })).filter(({ keys }) => keys.length > 0);
        if (all.length === 0) continue;
        const { suspect, keys } = pick(all);
        return `${at} ${suspect.index} ${pick(keys)}`;
      }
      throw new Error(`${song.file}: no tone of the scene ${at} can be false.`);
    },
    riddleOf(id) {
      const [at, index, key] = id.split(" ").map(Number);
      const scene = scenes[at];
      const suspect = scene && suspectsOf(scene.passage).find((one) => one.index === index);
      const isKnown = suspect !== undefined && (["far", "near", "next"] as const).some((howFar) => falseKeysFor(song, scene, suspect, howFar).includes(key));
      return isKnown ? riddleOf(scene, suspect, key) : undefined;
    },
  };
}

/** Whether there is enough to be false: in two scenes at least. */
export const hasFalseTones = (song: Song): boolean => scenesOf(song).length >= 2;

