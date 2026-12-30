// Decides how the notes fit on a screen: how large, how many lines, which bars on each, and
// which line stands where while one plays on. Knows no browser: `sheet.ts` draws what is
// decided here. The reasons for all numbers are in docs/ENGRAVING.md, "On each screen".

import type { Hand, WrittenItem, WrittenSong } from "./abc.ts";
import { barsOf, heightOf, linesOf, type MusicLine } from "./notation.ts";
import type { Song } from "./song.ts";

/**
 * The smallest distance of the lines, in CSS pixels. About 2.2 mm on the Galaxy A15, 1.9 mm on
 * the phones with the smallest pixels.
 *
 * At 60 cm, 2.1 mm are 0.2 degrees: below that, reading letters becomes slower (Legge and
 * Bigelow, 2011). And it is the staff of 8.5 mm which orchestras find the most readable, while
 * they do not accept less than 7 mm (MOLA, 2006).
 */
export const SMALLEST = 12;
/** Children read larger print, so we would rather have at least this. */
export const COMFORTABLE = 15;
/** Where nothing else helps, the notes get smaller than that, but never less than this. */
const LEAST = 9;
/** Larger notes would only take space from the landscape and from the bars to come. */
const LARGEST = 24;

/** A screen on which the shorter side is less than this is a phone, in CSS pixels. */
const PHONE = 500;
/** For the buttons and the tone heard last. A finger needs 44, as `button` in style.css. */
const BAR = 48;

export type Device = "wide" | "tall" | "phone";

/** How the screen is shared, in CSS pixels, from top to bottom: bar, music, hands. */
export interface ScreenPlan {
  device: Device;
  /** A phone held upright: the staff does not fit, please turn it. */
  turn: boolean;
  bar: number;
  music: { width: number; height: number };
  /** The picture of the hands. 0 on a phone, where it is behind a button, and when one claps. */
  hands: number;
}

/**
 * `width` and `height` are without what the notch and the bars of the browser cover. A rhythm on
 * one line is low and narrow, so clapping games also work on a phone held upright. `mayBeUpright`: other
 * notes shall be tried there as well, over several lines.
 */
export function planScreen(width: number, height: number, onlyRhythm = false, mayBeUpright = onlyRhythm): ScreenPlan {
  const upright = width < height;
  const phone = Math.min(width, height) < PHONE;
  const device = phone && !(upright && mayBeUpright) ? "phone" : upright ? "tall" : "wide";
  const hands = phone || onlyRhythm ? 0 : Math.round(Math.min(200, Math.max(96, 0.17 * height)));
  return {
    device,
    turn: device === "phone" && upright,
    bar: BAR,
    music: { width, height: Math.max(0, height - BAR - hands) },
    hands,
  };
}

/** How much a line of music needs at least, in distances of the lines. */
export interface Extent {
  width: number;
  /** Above the upper line of the first staff. */
  above: number;
  /** Below the lower line of the last staff. */
  below: number;
  /** Between the staffs of both hands. */
  gap: number;
}

/** The reader arrives at a line of music. */
export interface Step {
  /** Which of `song.phrases`, and where in it, in beats. */
  phrase: number;
  start: number;
  /** Which of `Layout.lines`. */
  line: number;
}

export interface Layout {
  lineDistance: number;
  /** All lines to be shown, each one once, also if it is played twice. */
  lines: MusicLine[];
  /** In the order in which they are read. */
  steps: Step[];
  /** The places on the screen, next to each other or below each other. */
  slots: { x: number; y: number }[];
  /** Of each slot: from its top to the upper line of the first staff, and all of it. */
  above: number;
  slotWidth: number;
  slotHeight: number;
  /** Between the staffs, in distances of the lines. */
  gap: number;
  /** For each step, which line is in which slot. */
  views: (number | undefined)[][];
  /** Whether the fingers are shown: they are left out if that is the only way to fit. */
  fingers: boolean;
  /**
   * Whether the reader always sees the following line before the present one ends. If
   * not, the music has to wait at the end of a line until the next one has been looked at.
   */
  ahead: boolean;
  /** Even at the smallest size, it needs more than there is. */
  tooLarge: boolean;
}

/**
 * What a game needs above and below the music, in distances of the lines. Along the line of a rhythm, with the notes themselves;
 * on a staff, `below` comes below all notes and fingers, and `above` is not used, as there is room for the fox anyway. With two
 * staffs there is no more room: there is some between them.
 */
export interface Room {
  above: number;
  below: number;
}

export interface LayoutOptions {
  /** What is played without a stop, as indices of `song.phrases`. */
  phrases: readonly number[];
  fingers: boolean;
  /** Only the rhythm of this hand, on one line. */
  rhythm?: Hand;
  /** What the game draws along the music. */
  room?: Room;
  device: Device;
  width: number;
  height: number;
  /**
   * There are keys to be tapped below, so little is left for two staffs: they get no more than what is drawn needs. The fox stands lower, and
   * the notes stay as large as without the keys, or nearly so.
   */
  tight?: boolean;
}

/** The fox stands on the upper notes, and jumps. */
const FOX = 4;
/** Between two lines next to each other, in pixels. */
const COLUMN_GAP = 16;

/** Tries all sizes and arrangements, and takes the one which `worthOf` likes best. */
export function planLayout(song: Song, options: LayoutOptions): Layout {
  const { phrases, device, rhythm, room, tight = false } = options;
  const { written } = song;
  const both = rhythm === undefined && written.hands.length === 2;
  const rows = device === "tall" ? (both ? 3 : 4) : both ? 1 : 2;
  const shown = [...new Set(phrases.map((phrase) => song.phrases[phrase].written))];

  const planWith = (fingers: boolean, fox = true, smallest = SMALLEST): Layout | undefined => {
    const needs = { fingers, rhythm, room, fox: fox && !tight, tight };
    // For each phrase, how it can be broken: from the fewest lines to one for each bar.
    const breaks = shown.map((phrase) => waysOf(written, phrase, needs));
    let best: { layout: Layout; worth: number } | undefined;
    for (let lineDistance = LARGEST; lineDistance >= smallest; lineDistance--) {
      for (const [across, down] of [...Array.from({ length: rows }, (_, i) => [1, i + 1]), [2, 1]]) {
        const slotWidth = (options.width - (across - 1) * COLUMN_GAP) / across;
        const fitting = breaks.map((ways) => ways.find(({ need }) => need.width * lineDistance <= slotWidth));
        if (fitting.includes(undefined)) continue;
        const parts = fitting as { lines: MusicLine[]; need: Extent }[];
        const need = extentOfAll(parts.map((part) => part.need));
        const lines = parts.flatMap((part) => part.lines);
        // An empty slot is wasted.
        if (lines.length < across * down || down * heightFor(need) * lineDistance > options.height) continue;
        const layout = place(lines, need, { lineDistance, across, down, fingers });
        if (layout.tooLarge) continue;
        const worth = worthOf(layout, shown.length, across, device === "tall" ? down : 1, (down * layout.slotHeight) / options.height);
        if (best === undefined || worth > best.worth) best = { layout, worth };
      }
    }
    return best?.layout;
  };

  /** Of one line, in distances of the lines. */
  const heightFor = (need: Extent) => need.above + (both ? 8 + need.gap : rhythm === undefined ? 4 : 0) + need.below;

  const place = (lines: MusicLine[], need: Extent, how: { lineDistance: number; across: number; down: number; fingers: boolean }): Layout => {
    const { lineDistance, across, down, fingers } = how;
    const slotWidth = (options.width - (across - 1) * COLUMN_GAP) / across;
    const slotHeight = heightFor(need) * lineDistance;
    const free = Math.max(0, options.height - down * slotHeight) / down;
    const slots = Array.from({ length: across * down }, (_, i) => ({
      x: (i % across) * (slotWidth + COLUMN_GAP),
      y: Math.floor(i / across) * (slotHeight + free) + free / 2,
    }));
    const steps = stepsOf(song, phrases, lines);
    return {
      lineDistance, lines, steps, slots, slotWidth, slotHeight, fingers,
      gap: need.gap,
      above: need.above * lineDistance,
      ...viewsOf(steps, slots.length),
      tooLarge: down * slotHeight > options.height || need.width * lineDistance > slotWidth,
    };
  };

  // If need be, first the fingers go, then the room above for the fox. The notes stay large.
  const layout = planWith(options.fingers) ?? (options.fingers ? planWith(false) : undefined) ?? planWith(false, false) ??
    // Above the keys, whole lines which are a little small are easier than single bars.
    (tight ? (planWith(false, false, LEAST + 1) ?? planWith(false, false, LEAST)) : undefined);
  if (layout !== undefined) return layout;
  const lines = linesOf(written, shown, 1);
  const need = extentOfAll(lines.map((line) => extentOf(written, line, { fingers: false, rhythm, fox: false, tight })));
  // NOTE: Rather a little too small than cut off: some bars of world 5, on a phone sideways below the bars of the browser.
  const lineDistance = Math.max(LEAST, Math.min(SMALLEST, options.height / heightFor(need), options.width / need.width));
  return { ...place(lines, need, { lineDistance, across: 1, down: 1, fingers: false }), tooLarge: true };
}

/** How a phrase can be broken into lines, with what these need. It is asked for at each size of the screen, and takes long. */
type Way = { lines: MusicLine[]; need: Extent };
const known = new WeakMap<WrittenSong, Map<string, Way[]>>();

function waysOf(written: WrittenSong, phrase: number, needs: Needs): Way[] {
  const ways = known.get(written) ?? new Map<string, Way[]>();
  known.set(written, ways);
  const name = JSON.stringify([phrase, needs]);
  let own = ways.get(name);
  if (own === undefined) {
    const bars = barsOf(written, phrase).length;
    own = Array.from({ length: bars }, (_, n) => linesOf(written, [phrase], bars - n))
      .filter((lines, n, all) => lines.length !== all[n - 1]?.length)
      .map((lines) => ({ lines, need: extentOfAll(lines.map((line) => extentOf(written, line, needs))) }));
    ways.set(name, own);
  }
  return own;
}

/** Our taste, in points: how good it is to read, and what is left for the landscape. */
function worthOf({ lineDistance, lines, ahead }: Layout, phrases: number, across: number, down: number, filled: number): number {
  let worth = 0;
  // Seeing the next line in time matters more than all the rest.
  if (!ahead) worth -= 100;
  worth += lineDistance < COMFORTABLE ? 3 * (lineDistance - COMFORTABLE) : 0.5 * (lineDistance - COMFORTABLE);
  // A phrase is best seen as a whole, and a single bar tells little.
  worth -= 4 * (lines.length / phrases - 1);
  const barsPerLine = lines.reduce((sum, { from, to }) => sum + to - from, 0) / lines.length;
  worth -= 6 * Math.max(0, 2 - barsPerLine);
  // Lines below each other are what one knows from paper.
  if (across > 1) worth -= 3;
  // Upright, there is room for a page, as on paper.
  worth += 2 * (down - 1);
  if (filled > 0.8) worth -= 4;
  return worth;
}

/** When the reader gets to which line, with the repeats. */
function stepsOf(song: Song, phrases: readonly number[], lines: readonly MusicLine[]): Step[] {
  const lineAt = new Map<number, number>();
  lines.forEach(({ phrase, from, to }, line) => {
    for (const { hand } of song.written.hands) {
      for (const item of barsOf(song.written, phrase, hand).slice(from, to).flat()) {
        if (item.kind === "rest") lineAt.set(item.place.from, line);
        else if (item.kind === "notes") for (const { place } of item.notes) lineAt.set(place.from, line);
      }
    }
  });
  return phrases.flatMap((phrase) => {
    const { notes, rests } = song.phrases[phrase];
    const all = [...notes.map(({ start, places }) => ({ start, place: places[0] })), ...rests].sort((a, b) => a.start - b.start);
    const steps: Step[] = [];
    for (const { start, place } of all) {
      const line = lineAt.get(place.from);
      if (line === undefined) throw new Error("A note stands on no line.");
      if (line !== steps[steps.length - 1]?.line) steps.push({ phrase, start: steps.length === 0 ? 0 : start, line });
    }
    return steps;
  });
}

/**
 * Which line is in which slot, at each step. A line never moves: when the reader has left one,
 * the next one which is not yet seen takes its place, as when half a page is turned. So the
 * following line is always there before it is needed; beginners look about a second ahead
 * (Furneaux and Land, 1999), and replacing works better than scrolling (Bell et al., 2005).
 */
export function viewsOf(steps: readonly Step[], slots: number): { views: (number | undefined)[][]; ahead: boolean } {
  let view: (number | undefined)[] = Array.from({ length: slots }, () => undefined);
  let last = slots - 1;
  let ahead = true;
  const views = steps.map((_, i) => {
    // The next lines to be read, as many as there is room for.
    const wanted: number[] = [];
    for (let k = i; k < steps.length && wanted.length < slots; k++) {
      if (!wanted.includes(steps[k].line)) wanted.push(steps[k].line);
    }
    view = [...view];
    for (const line of wanted) {
      if (view.includes(line)) continue;
      // The first free slot after the one which was filled last.
      let slot = (last + 1) % slots;
      while (view[slot] !== undefined && wanted.includes(view[slot] as number)) slot = (slot + 1) % slots;
      view[slot] = line;
      last = slot;
    }
    if (i + 1 < steps.length && !view.includes(steps[i + 1].line)) ahead = false;
    return view;
  });
  return { views, ahead };
}

/** The step at which the reader is, at this beat of this one of the shown phrases. */
export function stepAt({ steps }: Layout, phrase: number, beat: number): number {
  let found = steps.findIndex((step) => step.phrase === phrase);
  if (found < 0) return 0;
  while (steps[found + 1]?.phrase === phrase && steps[found + 1].start <= beat) found++;
  return found;
}

interface Needs {
  fingers: boolean;
  rhythm?: Hand;
  room?: Room;
  /** Whether there shall be room for the fox above the staff, and for `room`. Default: yes. */
  fox?: boolean;
  /** As in `LayoutOptions`. */
  tight?: boolean;
}

function extentOfAll(extents: readonly Extent[]): Extent {
  const most = (key: keyof Extent) => Math.max(...extents.map((extent) => extent[key]));
  return { width: most("width"), above: most("above"), below: most("below"), gap: most("gap") };
}

// What abcjs needs, in distances of the lines: measured in Chrome, and rounded up.
const PADDING = 1.6;
const CLEF = 3.2;
const BRACE = 1.2;
const METER = 2.4;
const SIGN = 1.25;
const STEM = 3.5;
/** A quarter; others by the root of their length, as abcjs does by itself. */
const QUARTER = 3.2;
const HEAD = 2;
const DYNAMICS = 4;
/** An accidental, and a note next to its neighbour in a chord. */
const ACCIDENTAL = 1.9;
const SECOND = 1.8;
/** So much less the fingers above and below the notes really take than we leave for them. */
const SPARE = 0.8;
/** From the middle of a head to the farthest part of its tie. */
const TIE = 2;
/** Where an ending begins, with its bracket. */
const ENDING = 5.5;

/**
 * How much space a line needs so that it is easy to read: more than abcjs would put up with.
 * Estimated, as it can be measured only after drawing. Above all, it must not be too little.
 */
export function extentOf(written: WrittenSong, line: MusicLine, { fingers, rhythm, room, fox = true, tight = false }: Needs): Extent {
  const hands = rhythm === undefined ? written.hands : written.hands.filter(({ hand }) => hand === rhythm);
  const parts = hands.map(({ hand }) => barsOf(written, line.phrase, hand).slice(line.from, line.to).flat());
  let width = PADDING + CLEF + METER;
  if (rhythm === undefined) width += Math.abs(written.sharps) * SIGN;
  if (parts.length === 2) width += BRACE;
  width += widthOf(parts, rhythm !== undefined);
  if (rhythm !== undefined) {
    const [above, below] = [parts[0].some(({ kind }) => kind === "ending") ? 5.6 : 4.2, 2];
    return { width, above: Math.max(above, fox ? (room?.above ?? 0) : 0), below: Math.max(below, fox ? (room?.below ?? 0) : 0), gap: 0 };
  }

  const [first, second] = hands.map(({ hand, clef }, i) => heightsOf(parts[i], hand, clef === "treble" ? 30 : 18, fingers, tight));
  return {
    width,
    above: fox ? Math.max(FOX, first.above) : first.above,
    below: (second ?? first).below + (fox && second === undefined ? (room?.below ?? 0) : 0),
    gap: second === undefined ? 0 : Math.max(5, first.below + second.above + 0.5),
  };
}

function widthOf(parts: readonly WrittenItem[][], rhythm: boolean): number {
  /** How much the notes need which are struck at a moment. */
  const heads = new Map<number, number>();
  let width = 0;
  let end = 0;
  parts.forEach((items, part) => {
    let time = 0;
    for (const item of items) {
      if (item.kind === "bar" && part === 0) width += item.sign === "|" ? 1.6 : 2.6;
      if (item.kind === "ending" && part === 0) width += ENDING;
      if (item.kind !== "notes" && item.kind !== "rest") continue;
      let head = HEAD;
      if (item.kind === "notes" && !rhythm) {
        const heights = item.notes.map(heightOf).sort((a, b) => a - b);
        if (heights.some((height, i) => height - heights[i - 1] === 1)) head += SECOND;
        head += ACCIDENTAL * item.notes.filter(({ accidental }) => accidental !== undefined).length;
      }
      heads.set(time, Math.max(heads.get(time) ?? 0, head));
      time += item.length;
    }
    end = Math.max(end, time);
  });
  const times = [...heads.keys()].sort((a, b) => a - b);
  times.forEach((time, i) => {
    const length = (times[i + 1] ?? end) - time;
    width += Math.max(heads.get(time) as number, QUARTER * Math.sqrt(4 * length));
  });
  return width;
}

/** `bottom` is the height of the lowest line of the staff, as in `heightOf`. */
function heightsOf(items: readonly WrittenItem[], hand: Hand, bottom: number, fingers: boolean, tight: boolean): { above: number; below: number } {
  let above = 0;
  let below = 0;
  let mostFingers = 0;
  let marks = 0;
  let endings = false;
  let dynamics = false;
  /** The notes under one beam, from their lowest and their highest head. */
  let beam: { low: number; high: number }[] = [];
  for (const item of items) {
    if (item.kind === "ending") endings = true;
    if (item.marks.includes("fermata")) marks = 2.5;
    if (item.marks.some((mark) => mark !== "fermata" && mark !== "staccato")) dynamics = true;
    if (item.kind !== "notes") continue;
    mostFingers = Math.max(mostFingers, item.notes.filter(({ finger }) => finger !== undefined).length);
    // In distances of the lines from the lowest one.
    const heights = item.notes.map((note) => (heightOf(note) - bottom) / 2);
    const [low, high] = [Math.min(...heights), Math.max(...heights)];
    above = Math.max(above, high + 0.5 - 4);
    below = Math.max(below, 0.5 - low);
    if (item.notes.some(({ tied }) => tied)) [above, below] = [Math.max(above, high + TIE - 4), Math.max(below, TIE - low)];
    beam.push({ low, high });
    if (item.beamed) continue;
    // The stems of a beam all go the same way, up if the notes are low. Near the middle, we
    // cannot tell which.
    if (item.length < 1) {
      const slope = beam.length > 1 ? 0.5 : 0;
      const middle = beam.reduce((sum, each) => sum + each.low + each.high, 0) / beam.length / 2;
      if (middle < 2.3) above = Math.max(above, ...beam.map((each) => each.high + STEM + slope - 4));
      if (middle > 1.7) below = Math.max(below, ...beam.map((each) => STEM + slope - each.low));
    }
    beam = [];
  }
  if (endings) marks = Math.max(marks, 3.2);
  const fingerHeight = fingers && mostFingers > 0 ? 1.2 + 2.4 * mostFingers - (tight ? SPARE : 0) : 0;
  // Fingers of the right hand are above, those of the left one below.
  above += Math.max(marks, hand === "right" ? fingerHeight : 0);
  if (hand === "left") below += fingerHeight;
  // The treble clef is taller than its staff.
  if (hand === "right" || bottom === 30) [above, below] = [Math.max(above, 1.8), Math.max(below, 1.5)];
  return { above, below: below + (dynamics ? DYNAMICS : 0) };
}
