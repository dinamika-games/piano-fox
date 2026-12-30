// "The raft" without a browser: the four rides of a song, and where all is on the river. Why so: docs/GAMES.md, "The raft".

import type { Fog } from "../judge/rhythm.ts";
import { readSong, type Song } from "../music/song.ts";

/** In beats: so long is a ride at least, and the last one, always in whole bars. */
const RIDE = 8;
const LAST_RIDE = 12;
/** In beats: so long one hears the beat at least, before the fog. */
const CLEAR = 3;
/** In beats a minute. Slower, nobody keeps a beat easily, so a slow song goes a little faster here, but never faster than it is meant. */
const LEAST_TEMPO = 60;
/** The beats and bars of a song are not exact. */
const NEAR = 1e-6;

/** Only even beats, in the metre and near the tempo of the song: a song of its own, with a phrase for each ride, and the fog of each. */
export function ridesOf({ file, beatsPerBar, phrases, written: { meter, world, level, beat } }: Song): { song: Song; fogs: (Fog | undefined)[] } {
  const slow = Math.min(...phrases.map(({ tempo }) => tempo.slow));
  const own = Math.min(...phrases.map(({ tempo }) => tempo.song));
  const tempo = Math.min(own, Math.max(slow, LEAST_TEMPO));
  const barsFor = (beats: number) => Math.ceil(beats / beatsPerBar - NEAR);
  const from = beatsPerBar * barsFor(CLEAR);
  const bar = ` B${Math.round(16 * beat)}`.repeat(Math.round(beatsPerBar)).trim();
  const lineOf = (bars: number) => `[V:RH] ${Array.from({ length: bars }, () => bar).join(" | ")} |`;
  const [short, long] = [lineOf(barsFor(RIDE)), lineOf(barsFor(LAST_RIDE))];
  const eighths = Math.round(8 * beat);
  const song = readSong(file, [
    "%abc-2.1", `X:${100 * world + level}`, "T:The raft", "C:Trad.", "O:Nowhere", "B:Nothing", "Z:abc-copyright CC0 1.0",
    `%%piano-fox:world ${world}`, `%%piano-fox:level ${level}`, `%%piano-fox:slow-tempo ${tempo}`,
    `M:${meter.count}/${meter.unit}`, "L:1/16", `Q:${eighths === 2 ? "1/4" : `${eighths}/8`}=${tempo}`, "V:RH clef=treble", "K:C", short, short, short, long, "",
  ].join("\n"));
  // First without fog, then one still sees the beat, then one is alone with it, and at last for longer.
  return { song, fogs: [undefined, { from, hides: false }, { from, hides: true }, { from, hides: true }] };
}

export interface Point {
  readonly x: number;
  readonly y: number;
}

/** All in CSS pixels. */
export interface River {
  /** How high the fox is. */
  fox: number;
  /** Where the water begins, below the far bank. */
  bank: number;
  /** For each beat a float: when it is due, the raft is just above it. */
  floats: readonly Point[];
  /** From one float to the next. */
  gap: number;
  /** For the answers below the floats, as the distance of the lines in other games; and how far below. */
  sign: number;
  below: number;
  /** Where the middle of the deck is: before the ride, and after it. */
  start: Point;
  end: Point;
}

/** In parts of the width and the height, and at most in pixels: how high the fox is. */
const FOX = { wide: 0.155, high: 0.2, most: 150 };
/** Below the visible beat, which hangs down from the top. */
const LEAST_BANK = 150;
const BANK = 0.42;
/** In parts of the water: how far below the bank the deck is. */
const DECK = 0.43;
/** In heights of the fox: from the edge of the screen to the middle of the raft on its landing, and from the deck to the floats. */
const LANDING = 0.95;
const FLOATS = 0.62;

export const foxHeightOn = ({ width, height }: { width: number; height: number }) => Math.min(FOX.wide * width, FOX.high * height, FOX.most);

/** The raft needs one beat from its landing to the first float, and one from the last float to the other landing. So all is evenly apart, as the beats are. */
export function planRiver({ width, height }: { width: number; height: number }, beats: number): River {
  const fox = foxHeightOn({ width, height });
  const bank = Math.max(LEAST_BANK, BANK * height);
  const deck = bank + DECK * (height - bank);
  const gap = (width - 2 * LANDING * fox) / (beats + 1);
  const at = (beat: number): Point => ({ x: LANDING * fox + (beat + 1) * gap, y: deck });
  const sign = Math.min(14, 0.48 * gap);
  return {
    fox, bank, gap, sign,
    floats: Array.from({ length: beats }, (_, i) => ({ x: at(i).x, y: deck + FLOATS * fox })),
    below: 2 * sign,
    start: at(-1),
    end: at(beats),
  };
}

/** Where the raft is at this beat. */
export function raftAt({ start, end, gap }: River, beat: number): Point {
  return { x: Math.min(end.x, Math.max(start.x, start.x + (beat + 1) * gap)), y: start.y };
}

/** So much of the beat, the paddle pulls; then it comes back through the air, and one sees the next stroke coming. */
const PULLS = 0.45;

/** Where the paddle is: from -1, far in front, to 1, far behind; and how high above the water, from 0 to 1. Before the first beat it rests, and then comes. */
export function paddleAt(beat: number): { swing: number; lift: number } {
  const part = beat < PULLS - 1 ? PULLS : beat - Math.floor(beat);
  if (part <= PULLS) return { swing: -Math.cos((Math.PI * part) / PULLS), lift: 0 };
  const back = (part - PULLS) / (1 - PULLS);
  return { swing: Math.cos(Math.PI * back), lift: Math.sin(Math.PI * back) };
}

/** In degrees: how far the raft leans, forward if a clap came early. A right clap leans it only a little, and not at all if it was close. */
export function leanOf(offset: number, tolerance: number): number {
  const share = offset / tolerance;
  const size = Math.abs(share);
  const degrees = size <= 0.5 ? 0 : size <= 1 ? 8 * (size - 0.5) : 10;
  return -Math.sign(share) * degrees;
}
