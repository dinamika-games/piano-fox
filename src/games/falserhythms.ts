// Which length is false in "The false rhythm" (DESIGN.md, section 3): the bars of the song are cut into scenes, and in each hearing one tone of one
// scene comes too early or too late. So the tone before it is too short or too long, and the bar stays full. Why so: docs/GAMES.md, "The false
// rhythm". Knows no browser.

import type { ClappedCasesOptions, ClappedRiddle } from "../judge/clappedcases.ts";
import { type Expected, type Passage, partOf, passageOf } from "../judge/passage.ts";
import { type Song, struckTogether } from "../music/song.ts";
import type { Scene } from "./falsetones.ts";

/** So many thieves are to be caught. */
export const THIEVES = 5;
/** Of a scene: so many claps, and at most so many beats, so that one can keep all of it in mind. */
const LEAST_CLAPS = 4;
const MOST_CLAPS = 9;
const LONGEST = 8;
/** In seconds, at the slow tempo: closer together, a child cannot clap. */
const CLOSEST = 0.3;
/** In beats: so far a tone is moved at least. A clap at its false place is then never in time at the right one (`timing.ts`). */
const LEAST_MOVED = 0.5;
/** In beats: from here on, it is clear to everybody. */
const CLEAR = 1;
/** So many times longer, or shorter, the tone before it becomes at least: 4 beats instead of 3.5, nobody would notice. */
const LEAST_CHANGE = 1.5;
/** In parts of a beat: halves, thirds and quarters are all whole numbers of it, so the name of a riddle is exact. */
const GRID = 12;
const NEAR = 1e-6;

/** The strike of this number comes at this moment of the scene instead. */
export interface Moved {
  index: number;
  start: number;
}

/** Only the hand with the tune, on one staff: nobody can clap two rhythms at once. */
export function tuneOf(song: Song): Song {
  const { written } = song;
  if (written.hands.length < 2) return song;
  const [first] = written.hands;
  const { hand } = first;
  return {
    ...song,
    phrases: song.phrases.map((phrase) => ({ ...phrase, notes: phrase.notes.filter((note) => note.hand === hand), rests: phrase.rests.filter((rest) => rest.hand === hand) })),
    written: { ...written, hands: [first], phrases: written.phrases.map((phrase) => ({ ...phrase, items: { [hand]: phrase.items[hand] } })) },
  };
}

/** Whole bars, in the order of the song, each with a length which can be false. `tune`: from `tuneOf`. */
export function rhythmScenesOf(tune: Song): Scene[] {
  return tune.phrases.flatMap((phrase, number) => {
    const whole = passageOf(tune, [phrase]);
    const { beatsPerBar } = tune;
    const cuts = [0];
    for (let at = phrase.upbeat > 0 ? phrase.upbeat : beatsPerBar; at < phrase.length - NEAR; at += beatsPerBar) cuts.push(at);
    cuts.push(phrase.length);
    const scenes: Scene[] = [];
    for (let i = 0; i < cuts.length - 1; ) {
      // As few bars as have enough claps; an upbeat never stands alone.
      const to = cuts.findIndex((cut, n) => n > i && isGood(tune, number, partOf(whole, cuts[i], cut), whole, cuts[i]));
      if (to < 0) i++;
      else {
        scenes.push({ phrase: number, passage: partOf(whole, cuts[i], cuts[to]) });
        i = to;
      }
    }
    return scenes;
  });
}

function isGood(tune: Song, phrase: number, passage: Passage, whole: Passage, from: number): boolean {
  const { notes, length } = passage;
  const beat = 60 / tune.phrases[phrase].tempo.slow;
  if (notes.length < LEAST_CLAPS || notes.length > MOST_CLAPS || length > LONGEST + NEAR) return false;
  // After a long rest nobody would know when to begin, and a tone which is held over the edge of the scene would be cut.
  if (notes[0].start > 1 + NEAR || notes[notes.length - 1].start + notes[notes.length - 1].length > length + NEAR) return false;
  if (whole.notes.some((note) => note.start < from - NEAR && note.start + note.length > from + NEAR)) return false;
  if (notes.some(({ start }, i) => i > 0 && (start - notes[i - 1].start) * beat < CLOSEST)) return false;
  return movesIn(tune, { phrase, passage }).length >= 2;
}

/** Where a tone of this scene may sound instead. The first one never moves, as it shows where the bar begins. */
export function movesIn(tune: Song, { phrase, passage }: Scene): Moved[] {
  const { notes } = passage;
  const beat = 60 / tune.phrases[phrase].tempo.slow;
  const parts = tune.partsPerBeat;
  const shortest = Math.max(1 / parts, CLOSEST / beat);
  return notes.slice(1).flatMap((note): Moved[] => {
    const before = notes[note.index - 1];
    const end = Math.min(note.start + note.length, notes[note.index + 1]?.start ?? Infinity);
    // After a rest, it would be the rest which is too long, and no tone.
    if (before.start + before.length < note.start - NEAR) return [];
    const old = note.start - before.start;
    const moves: Moved[] = [];
    // On the halves of a beat, or its thirds: there, all other tones may stand, too.
    for (let part = Math.ceil((before.start - passage.upbeat) * parts); part / parts + passage.upbeat < end; part++) {
      const start = Math.round((part / parts + passage.upbeat) * GRID) / GRID;
      const long = start - before.start;
      if (long < shortest - NEAR || end - start < shortest - NEAR || Math.abs(start - note.start) < LEAST_MOVED - NEAR) continue;
      if (Math.max(long / old, old / long) < LEAST_CHANGE - NEAR) continue;
      if (!isElsewhere(tune, passage, { index: note.index, start })) moves.push({ index: note.index, start });
    }
    return moves;
  });
}

/** With this change, all would sound as another place of the song: then nothing would seem to be false. */
function isElsewhere(tune: Song, { notes }: Passage, moved: Moved): boolean {
  const isSame = (one: number, other: number) => Math.abs(one - other) < NEAR;
  const startOf = ({ index, start }: Expected) => (index === moved.index ? moved.start : start);
  return tune.phrases.some((phrase) => {
    const strikes = struckTogether(phrase.notes);
    return strikes.some((_, first) => {
      if (first + notes.length > strikes.length) return false;
      const from = strikes[first][0].start - startOf(notes[0]);
      return notes.every((note, i) => {
        const other = strikes[first + i];
        return isSame(other[0].start - from, startOf(note)) && String(other.map(({ key }) => key)) === String(note.keys);
      });
    });
  });
}

/** What is written, what sounds, and which strike of it is at a false moment. */
export function riddleOf({ phrase, passage }: Scene, { index, start }: Moved): ClappedRiddle {
  const { notes } = passage;
  const sounds = notes.map((note): Expected => {
    // The tone before it is held until it comes, and the one itself ends where it should.
    if (note.index === index - 1) return { ...note, length: start - note.start };
    return note.index === index ? { ...note, start, length: Math.min(note.start + note.length, notes[index + 1]?.start ?? Infinity) - start } : note;
  });
  return { phrase, passage: { ...passage, together: undefined, notes: notes.map((note) => ({ ...note, keys: "clap" })) }, sounds: { ...passage, notes: sounds }, moved: index };
}

/** For the rules. A riddle is told by its scene, its strike and the false moment, so that the same one comes again after a break. */
export function falseRhythms(tune: Song): ClappedCasesOptions {
  const scenes = rhythmScenesOf(tune);
  return {
    count: THIEVES,
    draw({ number, last }, random) {
      const pick = <Item>(all: readonly Item[]): Item => all[Math.min(all.length - 1, Math.floor(random() * all.length))];
      // From the beginning of the song to its end.
      const share = scenes.length / THIEVES;
      const from = Math.floor(number * share);
      const at = pick(scenes.map((_, i) => i).slice(from, Math.max(from + 1, Math.floor((number + 1) * share))));
      const all = movesIn(tune, scenes[at]);
      const isFar = ({ index, start }: Moved) => Math.abs(start - scenes[at].passage.notes[index].start) >= CLEAR - NEAR;
      // The first two are clear, the others mostly less so, and not the same as before.
      const some = all.filter((one) => isFar(one) === number < 2);
      const nameOf = ({ index, start }: Moved) => `${at} ${index} ${Math.round(start * GRID)}`;
      const isNew = (one: Moved) => nameOf(one) !== last;
      return nameOf(pick([some.filter(isNew), all.filter(isNew), all].find(({ length }) => length > 0)!));
    },
    riddleOf(name) {
      const [at, index, grid] = name.split(" ").map(Number);
      const scene = scenes[at];
      const moved = scene && movesIn(tune, scene).find((one) => one.index === index && Math.round(one.start * GRID) === grid);
      return moved && riddleOf(scene, moved);
    },
  };
}

/** Whether there is enough to be false: in two scenes at least. */
export const hasFalseRhythms = (song: Song): boolean => rhythmScenesOf(tuneOf(song)).length >= 2;
