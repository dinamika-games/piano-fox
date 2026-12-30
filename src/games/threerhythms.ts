// The three rhythms of "Woodpecker": the woodpecker knocks them, the child claps them, and then all three hang on the tree, written.
// They are cut out of the song. If it has not enough which differ clearly, its bars are put together anew, or a plain bar of the same meter
// takes the place of one. Knows no browser. Why so: docs/GAMES.md, "Woodpecker".

import { passageOf } from "../judge/passage.ts";
import type { Rhythm } from "../judge/rhythm.ts";
import { readSong, type Song } from "../music/song.ts";

/** One bar, as beats: when each note begins, and how long it is. What no note fills is a rest. */
export type Bar = readonly { start: number; length: number }[];

/** So many beats a child can keep in its ear; and at least so many, or there is too little to tell three rhythms apart. */
const MOST_BEATS = 8;
const LEAST_BEATS = 4;
/** So many claps at least and at most, in the whole rhythm. */
const FEWEST = 3;
const MOST = 9;
/** In seconds: quicker, a child cannot clap surely. Two eighths at 80 beats a minute have 0.375. */
const QUICKEST = 0.3;
/**
 * So many claps have to differ between any two of them. Then one clap which was not heard, or was one too many, still leaves the clapped rhythm
 * closer to its own card than to another.
 */
export const APART = 3;
/** The times are sums of thirds and sixteenths of a beat. */
const NEAR = 1e-3;
/** In sixteenths: the lengths which one sign can have, from the longest one. */
const SIGNS = [16, 12, 8, 6, 4, 3, 2, 1];

const round = (beat: number) => Math.round(beat * 48) / 48;

/** By the beats in a bar and what lies between two beats: plain bars, the easiest ones first. A negative length is a rest. */
const PLAIN: Readonly<Record<string, readonly (readonly number[])[]>> = {
  "4/2": [[1, 1, 1, 1], [2, 2], [1, 1, 2], [2, 1, 1], [1, 1, 1, -1], [1, -1, 1, -1], [4]],
  "3/2": [[1, 1, 1], [2, 1], [3], [1, 1, -1], [1, 2]],
  "2/2": [[1, 1], [2], [1, -1]],
  "2/3": [[1, 1], [2], [1, -1]],
};
/** The same, only for a song which has notes shorter than a beat. */
const QUICK: Readonly<Record<string, readonly (readonly number[])[]>> = {
  "4/2": [[0.5, 0.5, 1, 0.5, 0.5, 1], [1, 1, 0.5, 0.5, 1], [0.5, 0.5, 0.5, 0.5, 1, 1], [0.5, 0.5, 1, 2]],
  "3/2": [[1, 0.5, 0.5, 1], [0.5, 0.5, 1, 1], [0.5, 0.5, 0.5, 0.5, 1]],
  "2/2": [[0.5, 0.5, 1], [1, 0.5, 0.5], [0.5, 0.5, 0.5, 0.5]],
  "2/3": [[2 / 3, 1 / 3, 1], [1, 2 / 3, 1 / 3], [2 / 3, 1 / 3, 2 / 3, 1 / 3], [1 / 3, 1 / 3, 1 / 3, 1]],
};

function barOf(lengths: readonly number[]): Bar {
  let now = 0;
  return lengths.flatMap((length) => {
    const start = round(now);
    now += Math.abs(length);
    return length < 0 ? [] : [{ start, length: round(length) }];
  });
}

/** The full bars of each phrase, as often as it is played. A tied note is clapped once, so it ends with its bar. */
function barsOf({ phrases, beatsPerBar }: Song): Bar[][] {
  return phrases.map(({ notes, length, upbeat }) => {
    const starts = [...new Set(notes.map(({ start }) => start))].sort((a, b) => a - b);
    const count = Math.floor((length - upbeat) / beatsPerBar + NEAR);
    return Array.from({ length: count }, (_, i): Bar => {
      const from = upbeat + i * beatsPerBar;
      return starts.filter((start) => start >= from - NEAR && start < from + beatsPerBar - NEAR).map((start) => {
        const own = Math.max(...notes.filter((note) => note.start === start).map((note) => note.length));
        const next = starts.find((other) => other > start + NEAR) ?? Infinity;
        return { start: round(start - from), length: round(Math.min(own, next - start, from + beatsPerBar - start)) };
      });
    });
  });
}

const startsOf = (bars: readonly Bar[], beatsPerBar: number) => bars.flatMap((bar, i) => bar.map(({ start }) => i * beatsPerBar + start));

/** In beats: a clap so far off the beat is still in time (docs/TIMING.md), so a sixteenth earlier or later is no other rhythm for us. */
const IN_TIME = 0.25;

/** How many claps belong to only one of the two, if as many as possible are taken for the same, in their order. */
export function distanceBetween(one: readonly number[], other: readonly number[]): number {
  let row = Array.from({ length: other.length + 1 }, () => 0);
  for (const start of one) {
    const next = [0];
    for (const [j, also] of other.entries()) next.push(Math.max(row[j + 1], next[j], Math.abs(also - start) <= IN_TIME + NEAR ? row[j] + 1 : 0));
    row = next;
  }
  return one.length + other.length - 2 * row[other.length];
}

/** A song of three phrases, each one of the rhythms. The rests and the lengths are written as they are in the song. */
export function threeRhythmsOf(song: Song): Song {
  const { beatsPerBar } = song;
  const slow = Math.min(...song.phrases.map(({ tempo }) => tempo.slow));
  const phrases = barsOf(song);
  const most = Math.max(1, Math.floor(MOST_BEATS / beatsPerBar + NEAR));
  const least = Math.min(most, Math.max(2, Math.ceil(LEAST_BEATS / beatsPerBar)));
  // Mostly two bars. Where these do not differ enough, longer ones, and at last less different ones.
  for (const apart of [APART, APART - 1]) {
    for (let bars = least; bars <= most; bars++) {
      const candidates = candidatesOf(song, phrases, bars, (QUICKEST * slow) / 60);
      const found = choose(candidates.map((all) => startsOf(all, beatsPerBar)), apart);
      if (found !== undefined) return songOf(song, found.map((i) => candidates[i]), slow);
    }
  }
  throw new Error(`${song.file}: no three rhythms`);
}

/** For the rules. */
export const rhythmsOf = (three: Song): Rhythm[] => three.phrases.map((phrase) => ({ passage: passageOf(three, [phrase], "claps"), tempo: phrase.tempo.slow }));

/** All rhythms of so many bars, those closest to the song first. `quickest`: in beats, from one clap to the next. */
function candidatesOf({ beatsPerBar, partsPerBeat }: Song, phrases: readonly (readonly Bar[])[], bars: number, quickest: number): (readonly Bar[])[] {
  const isGood = (all: readonly Bar[]) => {
    const starts = startsOf(all, beatsPerBar);
    // Whoever hears it has to know where it begins, and a bar of silence tells nothing.
    return starts.length >= FEWEST && starts.length <= MOST && all.every((bar) => bar[0]?.start === 0) && starts.every((start, i) => i === 0 || start - starts[i - 1] >= quickest - NEAR);
  };
  // As they come in the song.
  const own = phrases.flatMap((all) => all.slice(0, Math.max(0, all.length - bars + 1)).map((_, i) => all.slice(i, i + bars)));
  // Then its bars in another order, and at last with plain ones.
  const nameOf = (bar: Bar) => JSON.stringify(bar);
  const known = new Map(phrases.flat().filter((bar) => bar[0]?.start === 0).map((bar) => [nameOf(bar), bar]));
  const meter = `${beatsPerBar}/${partsPerBeat}`;
  const isQuick = [...known.values()].some((bar) => bar.some(({ length }) => length < 1 - NEAR));
  const plain = [...(PLAIN[meter] ?? []), ...(isQuick ? (QUICK[meter] ?? []) : [])].map(barOf).filter((bar) => !known.has(nameOf(bar)));
  const sequences = (from: readonly Bar[]): Bar[][] => Array.from({ length: bars }).reduce<Bar[][]>((all) => all.flatMap((before) => from.map((bar) => [...before, bar])), [[]]);
  const strangers = (all: readonly Bar[]) => all.filter((bar) => !known.has(nameOf(bar))).length;
  const madeUp = sequences([...known.values(), ...plain]).sort((a, b) => strangers(a) - strangers(b));
  return [...own, ...madeUp].filter(isGood);
}

/** The first three, in their order, of which any two are far enough apart. */
function choose(all: readonly (readonly number[])[], apart: number): number[] | undefined {
  const isApart = (i: number, j: number) => distanceBetween(all[i], all[j]) >= apart;
  for (let i = 0; i < all.length; i++) {
    for (let j = i + 1; j < all.length; j++) {
      if (!isApart(i, j)) continue;
      for (let k = j + 1; k < all.length; k++) if (isApart(i, k) && isApart(j, k)) return [i, j, k];
    }
  }
  return undefined;
}

/** NOTE: Written anew, as a bar may come twice in a phrase now, and each note needs a place of its own. */
function songOf({ file, written: { meter, world, level, beat }, beatsPerBar }: Song, rhythms: readonly (readonly Bar[])[], slow: number): Song {
  const sixteenths = (beats: number) => Math.round(beats * beat * 16);
  const lines = rhythms.map((bars) => `[V:RH] ${bars.map((bar) => textOf(bar, beatsPerBar, sixteenths)).join(" | ")} |`);
  const quarters = Math.round(beat * 8) === 2 ? "1/4" : `${Math.round(beat * 8)}/8`;
  return readSong(file, [
    "%abc-2.1", `X:${100 * world + level}`, "T:Woodpecker", "C:Trad.", "O:Nowhere", "B:Nothing", "Z:abc-copyright CC0 1.0",
    `%%piano-fox:world ${world}`, `%%piano-fox:level ${level}`, `%%piano-fox:slow-tempo ${slow}`,
    `M:${meter.count}/${meter.unit}`, "L:1/16", `Q:${quarters}=${slow}`, "V:RH clef=treble", "K:C", ...lines, "",
  ].join("\n"));
}

function textOf(bar: Bar, length: number, sixteenths: (beats: number) => number): string {
  let text = "";
  let now = 0;
  const rest = (until: number) => {
    while (now < until - NEAR) {
      // As one writes them: first up to the next beat, then whole beats.
      const next = Math.min(until, Math.abs(now - Math.round(now)) < NEAR ? until : Math.ceil(now));
      const most = sixteenths(next - now);
      const own = SIGNS.find((one) => one <= most) ?? most;
      text += ` z${own}`;
      now += (own * (next - now)) / most;
    }
  };
  bar.forEach(({ start, length: beats }, i) => {
    rest(start);
    const [wanted, room] = [sixteenths(beats), sixteenths((bar.at(i + 1)?.start ?? length) - start)];
    // What was tied in the song has no sign of its own: then a longer one, if there is room, as the clap is the same.
    const own = SIGNS.filter((one) => one >= wanted && one <= room).at(-1) ?? SIGNS.find((one) => one <= wanted) ?? 1;
    // Under one beam is what lies within a beat.
    const isBeamed = Math.abs(start - Math.round(start)) > NEAR && beats < 1 - NEAR;
    text += `${isBeamed ? "" : " "}B${own}`;
    now = start + (beats * own) / sixteenths(beats);
  });
  rest(length);
  return text.trim();
}
