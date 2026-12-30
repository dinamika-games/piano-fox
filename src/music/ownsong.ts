// "The fox's own song" as notes on the staff: writes down what the child has played, and makes a song of it, which is engraved and played as any
// other. Knows no browser. How it writes, and why: docs/GAMES.md, "The fox's own song".

import type { Played } from "../input/played.ts";
import { BARS, type OwnNote, type OwnSong } from "../progress/ownsongs.ts";
import { readSong, type Song } from "./song.ts";
import { abcOf, KEYS, type Spelling } from "./songofkeys.ts";

/**
 * What is less certain may be another sound in the room. Lower than where a wrong key counts as a mistake: here a tone too many hurts nobody, but
 * a child misses each one which it has played. Measured in docs/GAMES.md. Keys on a cable and on the screen have 1.
 */
export const SURE = 0.5;
/** The microphone often hears an overtone as another key, just as the key itself is struck: so many semitones above it. It has to be surer. */
const OVERTONES = [12, 19, 24, 28, 31];
const SURE_OVERTONE = 0.9;
/** In seconds: the same key again so soon was heard twice. */
const SAME = 0.12;
/** In seconds: what begins so close together is one chord. */
const TOGETHER = 0.08;
/** So many keys of one hand are written at once. More of them, as with a whole palm, nobody could read. */
const MOST_AT_ONCE = 3;
/** From here on it is the right hand, if there are two. */
const MIDDLE_C = 60;
/** On one staff alone, so much is still easy to read: from A3 up in the treble, and up to E4 in the bass. */
const LOWEST_TREBLE = 57;
const HIGHEST_BASS = 64;

/** Struck at the same time. */
export interface Stroke {
  /** On the clock of `Played`. */
  seconds: number;
  /** From the lowest up. */
  keys: number[];
}

/** What was really struck, by all we know. */
export function strokesOf(played: readonly Played[]): Stroke[] {
  const tones = played
    .flatMap(({ what, seconds, certainty }) => (what === "clap" || certainty < SURE ? [] : [{ key: what, seconds, certainty }]))
    .sort((a, b) => a.seconds - b.seconds || a.key - b.key);
  const isOvertone = ({ key, seconds, certainty }: (typeof tones)[number]) =>
    certainty < SURE_OVERTONE && tones.some((other) => Math.abs(other.seconds - seconds) <= TOGETHER && other.certainty > certainty && OVERTONES.includes(key - other.key));
  const strokes: Stroke[] = [];
  const last = new Map<number, number>();
  for (const tone of tones) {
    const { key, seconds } = tone;
    if (isOvertone(tone) || seconds - (last.get(key) ?? -Infinity) < SAME) continue;
    last.set(key, seconds);
    const stroke = strokes.at(-1);
    if (stroke !== undefined && seconds - stroke.seconds <= TOGETHER) stroke.keys.push(key);
    else strokes.push({ seconds, keys: [key] });
  }
  return strokes.map(({ seconds, keys }) => ({ seconds, keys: [...thinned(keys.filter((key) => key < MIDDLE_C)), ...thinned(keys.filter((key) => key >= MIDDLE_C))] }));
}

/** The lowest, the highest, and what is nearest to the middle of both. */
function thinned(keys: readonly number[]): number[] {
  const sorted = [...keys].sort((a, b) => a - b);
  if (sorted.length <= MOST_AT_ONCE) return sorted;
  const [low, high] = [sorted[0], sorted[sorted.length - 1]];
  const inner = sorted.slice(1, -1);
  const middle = inner.reduce((one, other) => (Math.abs(other - (low + high) / 2) < Math.abs(one - (low + high) / 2) ? other : one));
  return [low, middle, high];
}

export interface WritingOptions {
  beatsPerBar: 3 | 4;
  /** The shortest note which this child can read already, in beats: a quarter or an eighth. */
  finest: 1 | 0.5;
  /** That of the fox, in beats a minute. */
  tempo: number;
  /** Its question: both stand on the same staffs. */
  question?: readonly OwnNote[];
}

/** So many strokes fit into the two bars. */
export const placesIn = ({ beatsPerBar, finest }: Pick<WritingOptions, "beatsPerBar" | "finest">): number => (BARS * beatsPerBar) / finest;

/** In beats a minute: whoever looks for each key plays slowly, and no child plays quarters faster. */
const [SLOWEST, FASTEST] = [24, 200];
const TEMPOS = 90;
/** A pause to think is no long note: it counts at most so many times as much as the usual step. */
const LONGEST_STEP = 3;
/** What counts against a tempo: that it is twice as fast or slow as that of the fox, and that a tone comes between two beats. The rest is how far the tones are off, in beats. */
const OTHER_TEMPO = 0.02;
const OFF_BEAT = 0.004;

/**
 * Two bars of simple notes for what was played, whenever it was played: nobody was counting. So the beat is not that of the fox, but the one in
 * which these tones are simplest. No tone is left out, unless there are more than fit.
 */
export function writeDown(played: readonly Played[], options: WritingOptions): OwnNote[] {
  const { beatsPerBar, finest, question = [] } = options;
  const strokes = strokesOf(played).slice(0, placesIn(options));
  const starts = startsOf(timesOf(strokes), options);
  const all = strokes.flatMap(({ keys }, i) => keys.map((key) => ({ key, start: starts[i] })));
  const isOnTwo = handsFor(question, all).length === 2;
  const isLeft = (key: number) => isOnTwo && key < MIDDLE_C;
  return all.map(({ key, start }) => {
    const next = Math.min(...all.filter((other) => other.start > start && isLeft(other.key) === isLeft(key)).map((other) => other.start));
    // The last one sounds on, but no note goes over a bar line, as a tie is hard to read.
    return { key, start, length: lengthIn(Math.min(next, barAfter(start, beatsPerBar)) - start, start, finest) };
  });
}

const barAfter = (start: number, beatsPerBar: number) => (Math.floor(start / beatsPerBar) + 1) * beatsPerBar;

/** The longest single note which fits: between two beats, only up to the next one. */
function lengthIn(room: number, start: number, finest: number): number {
  if (!Number.isInteger(start)) return 0.5;
  return [4, 3, 2, ...(finest < 1 ? [1.5] : []), 1].find((length) => length <= room) ?? 0.5;
}

/** In seconds after the first one, without the pauses to think. */
function timesOf(strokes: readonly Stroke[]): number[] {
  const steps = strokes.slice(1).map(({ seconds }, i) => seconds - strokes[i].seconds);
  const usual = [...steps].sort((a, b) => a - b)[Math.floor(steps.length / 2)] ?? 0;
  const times = strokes.length === 0 ? [] : [0];
  for (const step of steps) times.push(times[times.length - 1] + Math.min(step, LONGEST_STEP * usual));
  return times;
}

function startsOf(times: readonly number[], options: WritingOptions): number[] {
  const { finest, tempo } = options;
  const count = placesIn(options);
  let best: { cost: number; starts: number[] } | undefined;
  for (let i = 0; i <= TEMPOS; i++) {
    const beat = 60 / (SLOWEST * (FASTEST / SLOWEST) ** (i / TEMPOS));
    const places = times.map((time) => Math.round(time / beat / finest));
    if (places.some((place, i) => place >= count || (i > 0 && place <= places[i - 1]))) continue;
    const off = times.reduce((sum, time, i) => sum + (time / beat - places[i] * finest) ** 2, 0) / times.length;
    const between = places.filter((place) => !Number.isInteger(place * finest)).length / times.length;
    const cost = off + OTHER_TEMPO * Math.log2((beat * tempo) / 60) ** 2 + OFF_BEAT * between;
    if (best === undefined || cost < best.cost) best = { cost, starts: places.map((place) => place * finest) };
  }
  if (best !== undefined) return best.starts;
  // No beat fits, as with quick and slow ones in turn: then in about the same distances, but each at a place of its own.
  const scale = (count - 1) / (times.at(-1) || 1);
  const places: number[] = [];
  times.forEach((time, i) => places.push(Math.min(count - times.length + i, Math.max((places[i - 1] ?? -1) + 1, Math.round(time * scale)))));
  return places.map((place) => place * finest);
}

type Voice = "RH" | "LH";
/** One staff if it is easy to read there, otherwise both. The question never goes over to another clef because of the answer. */
function handsFor(question: readonly Pick<OwnNote, "key">[], answer: readonly Pick<OwnNote, "key">[]): readonly Voice[] {
  const all = [...question, ...answer];
  const isLow = ({ key }: Pick<OwnNote, "key">) => key < LOWEST_TREBLE;
  if (!all.some(isLow)) return ["RH"];
  if (all.every(({ key }) => key <= HIGHEST_BASS) && (question.length === 0 || question.some(isLow))) return ["LH"];
  return ["RH", "LH"];
}

/** The black keys as children read them first; with a key signature, all in its way. */
const BLACK = { sharp: { 1: "C", 3: "D", 6: "F", 8: "G", 10: "A" }, flat: { 1: "D", 3: "E", 6: "G", 8: "A", 10: "B" } } as const;
function spellingsIn(sharps: number): Map<number, Spelling> {
  const usual = { ...BLACK.sharp, 3: BLACK.flat[3], 10: BLACK.flat[10] };
  // One flat more than the signature has is as common as an F sharp.
  const letters: Record<number, string> = sharps === 0 ? usual : sharps > 0 ? BLACK.sharp : sharps > -5 ? { ...BLACK.flat, 6: "F" } : BLACK.flat;
  return new Map(Array.from({ length: 128 }, (_, key) => key).flatMap((key) => (letters[key % 12] === undefined ? [] : [[key, { letter: letters[key % 12], octave: Math.floor(key / 12) - 1 }]])));
}

/** What `songOf` needs. */
export type Music = Pick<OwnSong, "sharps" | "beatsPerBar" | "tempo" | "question" | "answer">;

/**
 * Two phrases: that of the fox, and that of the child; without an answer yet, its bars are empty. Whatever is not too long for its bar or
 * its next note is written as it is, so any kept song can be drawn.
 */
export function songOf({ sharps, beatsPerBar, tempo, question, answer }: Music): Song {
  const hands = handsFor(question, answer);
  const spellings = spellingsIn(sharps);
  const lineOf = (notes: readonly OwnNote[], hand: Voice) => {
    const own = hands.length === 1 ? notes : notes.filter(({ key }) => key < MIDDLE_C === (hand === "LH"));
    // NOTE: With two rests in each bar: with one, the empty bars would be too narrow for what is to come, and with more, a phone breaks the line.
    if (notes.length === 0) return `[V:${hand}] ${Array<string>(BARS).fill(beatsPerBar === 4 ? "z2 z2 |" : "z2 z |").join(" ")}`;
    return `[V:${hand}] ${barsOf(own, beatsPerBar).map((bar) => `${abcOfBar(bar, beatsPerBar, sharps, spellings)} |`).join(" ")}`;
  };
  const text = [
    "%abc-2.1", "X:101", "T:The fox's own song", "C:Trad.", "B:None, as the child has made it", "Z:abc-copyright CC0 1.0",
    "%%piano-fox:world 1", "%%piano-fox:level 1", `%%piano-fox:slow-tempo ${tempo}`, `M:${beatsPerBar}/4`, "L:1/4", `Q:1/4=${tempo}`,
    ...(hands.length === 2 ? ["%%score {RH | LH}"] : []),
    ...hands.map((hand) => `V:${hand} clef=${hand === "RH" ? "treble" : "bass"}`),
    `K:${KEYS[sharps + 7]}`,
    ...[question, answer].flatMap((notes) => hands.map((hand) => lineOf(notes, hand))), "",
  ];
  return readSong("own song", text.join("\n"));
}

interface Sound {
  start: number;
  length: number;
  keys: number[];
}

/** What is struck together has one length, and is over before the next one. */
function barsOf(notes: readonly OwnNote[], beatsPerBar: number): Sound[][] {
  const starts = [...new Set(notes.map(({ start }) => start))].sort((a, b) => a - b);
  const bars: Sound[][] = Array.from({ length: BARS }, () => []);
  starts.forEach((start, i) => {
    const together = notes.filter((note) => note.start === start);
    const room = Math.min(starts[i + 1] ?? Infinity, barAfter(start, beatsPerBar), start + Math.min(...together.map(({ length }) => length))) - start;
    const length = [4, 3, 2, 1.5, 1].find((one) => one <= room) ?? 0.5;
    bars[Math.floor(start / beatsPerBar)].push({ start: start % beatsPerBar, length, keys: [...new Set(together.map(({ key }) => key))].sort((a, b) => a - b) });
  });
  return bars;
}

function abcOfBar(sounds: readonly Sound[], beatsPerBar: number, sharps: number, spellings: ReadonlyMap<number, Spelling>): string {
  if (sounds.length === 0) return "Z";
  const signs = new Map<string, number>();
  let text = "";
  let at = 0;
  const rest = (until: number) => {
    for (; at < until; ) {
      // On the beats where one counts them; a half rest only in the halves of a bar.
      const length = !Number.isInteger(at) || until - at < 1 ? 0.5 : beatsPerBar === 4 && at % 2 === 0 && until - at >= 2 ? 2 : 1;
      text += ` z${lengthOf(length)}`;
      at += length;
    }
  };
  for (const [i, { start, length, keys }] of sounds.entries()) {
    rest(start);
    const heads = keys.map((key) => abcOf(key, spellings, sharps, signs));
    const last = sounds[i - 1];
    // Two eighths of one beat are joined by a beam.
    const isJoined = last !== undefined && length === 0.5 && last.length === 0.5 && start === last.start + 0.5 && Number.isInteger(last.start);
    text += `${isJoined ? "" : " "}${heads.length === 1 ? heads[0] : `[${heads.join("")}]`}${lengthOf(length)}`;
    at = start + length;
  }
  rest(beatsPerBar);
  return text.trim();
}

const lengthOf = (beats: number) => (beats === 0.5 ? "/2" : beats === 1.5 ? "3/2" : beats === 1 ? "" : String(beats));
