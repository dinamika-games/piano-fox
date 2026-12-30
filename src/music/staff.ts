// Draws phrases of a song as notes on the staff, and tells where everything is, so that the
// games can put the fox on a note head, colour it or let it snow. Why with abcjs, and what it
// does not do well: docs/ENGRAVING.md.

import abcjs from "abcjs";
import type { Hand, Place, WrittenNote, WrittenSong } from "./abc.ts";
import { heightOf, LINE_DISTANCE, type MusicLine, type NotationOptions, notate } from "./notation.ts";

export interface StaffOptions extends NotationOptions {
  /** Of the whole picture, in CSS pixels. */
  width: number;
  /** From one line of the staff to the next, in CSS pixels: the size of everything. */
  lineDistance: number;
  /** Whether the first line shows the meter. In print, only that of a song does. Default: yes. */
  meter?: boolean;
  /** In CSS pixels: so much is free above the staff. Then the fingers may go higher, for the fox. */
  above?: number;
}

/** NOTE: All places are in CSS pixels from the upper left corner of the picture. */
export interface DrawnNote {
  note: WrittenNote;
  hand: Hand;
  /** Counts the lines of music, from 0. Both hands together are one. */
  line: number;
  /** The middle of the note head, and its size. */
  x: number;
  y: number;
  width: number;
  height: number;
  /** Only the note head. */
  head: SVGGraphicsElement;
  /** The head and what belongs to it alone: its accidental and its dots. */
  parts: SVGGraphicsElement[];
  /** The whole note or chord, with its stem and fingers. Beams, ties and slurs are apart. */
  group: SVGGraphicsElement;
  /** Where the digits of its fingers are; with a chord, those of all its notes. */
  fingers: Box[];
}

/** From its upper left corner. */
export interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** Between which notes of its line it stands, by where these are written; empty at the ends of the line. */
export interface DrawnRest extends Box {
  hand: Hand;
  line: number;
  /** Where it is written, as `places[…].from` of a note. */
  from: number;
  /** All of its sign. */
  group: SVGGraphicsElement;
  /** NOTE: `x` and `y` are its middle, as of a note head. */
  after: readonly number[];
  before: readonly number[];
}

export interface DrawnBarLine {
  line: number;
  x: number;
}

/** One staff in one line of music. */
export interface DrawnStaff {
  hand: Hand;
  line: number;
  /** The bars which it shows. */
  bars: MusicLine;
  left: number;
  right: number;
  /** The heights of its five lines, from the top; for a rhythm, of its one. */
  lines: number[];
}

export interface DrawnMusic {
  svg: SVGSVGElement;
  width: number;
  height: number;
  /** By where they are written: `places[…].from` of a note in the song. */
  notes: ReadonlyMap<number, DrawnNote>;
  rests: readonly DrawnRest[];
  barLines: DrawnBarLine[];
  staves: DrawnStaff[];
  /** The music needs more than the width, and got it. Draw it smaller, or fewer bars in a line. */
  tooWide: boolean;
}

/** A note of the song, or anything else with places. */
type Placed = { places: readonly Place[] };

/** Around the music, in the units of abcjs. */
const PADDING = 6;
/** Of the box of a letter, so much is empty above and below a digit. */
const EMPTY = 0.18;
/** So far above the head of its note a finger stays free of the smallest fox which stands there, in distances of the lines. */
const OVER_FOX = 2.3;

/**
 * In CSS pixels: so much higher the fingers of the right hand go, all of a line alike, as otherwise the fox covers the finger of a high note on
 * which it stands. No finger gets higher than `highest`. All is measured from the top, as it was drawn.
 */
export function liftOf(notes: readonly Pick<DrawnNote, "y" | "height" | "fingers">[], lineDistance: number, highest: number): number {
  const boxes = notes.flatMap(({ fingers }) => fingers);
  const wanted = notes.filter(({ fingers }) => fingers.length > 0).map(({ y, height, fingers }) => Math.max(...fingers.map((box) => box.y + box.height)) - (y - height / 2 - OVER_FOX * lineDistance));
  return Math.max(0, Math.min(Math.max(0, ...wanted), Math.min(...boxes.map(({ y }) => y)) - highest));
}

/** How single notes look differently from how they were drawn, by where they are written. */
export class Looks {
  readonly names = new Map<number, Set<string>>();
  /** In distances of the lines, so that it fits each size. */
  readonly moves = new Map<number, { x: number; y: number }>();

  mark(places: readonly Place[], name: string, on: boolean): void {
    for (const { from } of places) {
      const names = this.names.get(from) ?? new Set();
      if (on) names.add(name);
      else names.delete(name);
      this.names.set(from, names);
    }
  }

  move(places: readonly Place[], x: number, y: number): void {
    for (const { from } of places) this.moves.set(from, { x, y });
  }
}

/** The notes on the screen. What was marked or moved stays so when they are drawn again. */
export class Staff {
  /** As it was drawn last. */
  music: DrawnMusic | undefined;

  private readonly parent: HTMLElement;
  private readonly written: WrittenSong;
  private readonly looks: Looks;
  /** The classes which are on each note now, and on each group. */
  private readonly shown = new Map<SVGGraphicsElement, Set<string>>();

  /**
   * `parent` must be on the page, as abcjs measures there, and must contain nothing else.
   * Several staffs of one song can share their `looks`.
   */
  constructor(parent: HTMLElement, written: WrittenSong, looks = new Looks()) {
    this.parent = parent;
    this.written = written;
    this.looks = looks;
  }

  /** Draws the notes, again if need be, e.g., after the phone was turned. */
  draw(options: StaffOptions): DrawnMusic {
    this.music = draw(this.parent, this.written, options, options.lineDistance / LINE_DISTANCE);
    this.shown.clear();
    for (const from of new Set([...this.looks.names.keys(), ...this.looks.moves.keys()])) this.showLook(from);
    return this.music;
  }

  /**
   * Gives a note a CSS class, or takes it away: on its `parts`, and on the `group` when all
   * notes of the chord have it. With its ties, all its heads get it.
   */
  mark(note: Placed, name: string, on = true): void {
    this.looks.mark(note.places, name, on);
    this.showLooks(note);
  }

  /** Shifts a note head with its accidental and dots, in distances of the lines. */
  move(note: Placed, x: number, y: number): void {
    this.looks.move(note.places, x, y);
    this.showLooks(note);
  }

  /** After the shared `looks` of a note were changed. */
  showLooks({ places }: Placed): void {
    for (const { from } of places) this.showLook(from);
  }

  private showLook(from: number): void {
    const drawn = this.music?.notes.get(from);
    if (this.music === undefined) return;
    if (drawn === undefined) {
      // Only where rests are clapped, they are marked as notes are.
      const rest = this.music.rests.find((one) => one.from === from);
      if (rest !== undefined) this.setClasses(rest.group, this.looks.names.get(from) ?? new Set());
      return;
    }
    // In a rhythm, a chord has only one head.
    const same = [...this.music.notes].filter(([, { head }]) => head === drawn.head);
    const names = new Set(same.flatMap(([place]) => [...(this.looks.names.get(place) ?? [])]));
    for (const part of drawn.parts) this.setClasses(part, names);
    const chord = [...this.music.notes].filter(([, { group }]) => group === drawn.group);
    this.setClasses(drawn.group, new Set([...names].filter((name) => chord.every(([place]) => this.looks.names.get(place)?.has(name)))));
    const { x, y } = this.looks.moves.get(from) ?? { x: 0, y: 0 };
    for (const part of drawn.parts) {
      // As a style and not as an attribute, so that CSS can animate it. In the units of abcjs.
      part.style.transform = x === 0 && y === 0 ? "" : `translate(${x * LINE_DISTANCE}px, ${y * LINE_DISTANCE}px)`;
    }
  }

  private setClasses(element: SVGGraphicsElement, names: ReadonlySet<string>): void {
    for (const name of this.shown.get(element) ?? []) if (!names.has(name)) element.classList.remove(name);
    element.classList.add(...names);
    this.shown.set(element, new Set(names));
  }
}

/** What abcjs adds to a note, rest or bar line when it draws it. */
interface Drawn {
  startChar: number;
  endChar: number;
  abselem: { elemset: SVGGraphicsElement[] };
}

/**
 * NOTE: "M:none" would do it too, but then abcjs draws the rest of a bar as long as it is,
 * e.g., in 3/4 as a dotted half, and not as the one which stands for each full bar.
 */
function leaveOutMeter({ lines }: abcjs.TuneObject, bar: number): void {
  for (const staff of lines.flatMap((line) => line.staff ?? [])) {
    delete staff.meter;
    for (const item of (staff.voices ?? []).flat() as { rest?: { type: string }; duration?: number }[]) {
      if (item.rest?.type === "rest" && item.duration === bar) item.rest.type = "whole";
    }
  }
}

/** The fingers of a note, as they were drawn. */
const digitsOf = (group: SVGGraphicsElement) =>
  ([...group.children] as SVGGraphicsElement[]).filter(({ tagName, textContent }) => tagName === "text" && /^[1-5]$/.test(textContent ?? ""));

function draw(parent: HTMLElement, written: WrittenSong, options: StaffOptions, scale: number): DrawnMusic {
  const notation = notate(written, options);
  const hands = written.hands.filter(({ hand }) => options.rhythm === undefined || hand === options.rhythm);
  const [tune] = abcjs.renderAbc(parent, notation.text, {
    add_classes: true,
    ariaLabel: "",
    paddingleft: PADDING,
    paddingright: PADDING,
    paddingtop: PADDING,
    paddingbottom: PADDING,
    selectTypes: false,
    staffwidth: options.width / scale - 2 * PADDING,
    stretchlast: 1,
    afterParsing: (tune: abcjs.TuneObject) => {
      if (options.meter === false) leaveOutMeter(tune, written.meter.count / written.meter.unit);
      return tune;
    },
  } as abcjs.AbcVisualParams);
  if (tune.warnings !== undefined) throw new Error(`abcjs does not understand: ${tune.warnings.join("; ")}`);
  const svg = parent.querySelector("svg");
  if (svg === null) throw new Error("abcjs drew nothing.");

  // Scaled inside, so that whatever the game draws into the same picture is in CSS pixels.
  const height = Number(svg.getAttribute("height")) * scale;
  const music = document.createElementNS("http://www.w3.org/2000/svg", "g");
  music.setAttribute("transform", `scale(${scale})`);
  music.append(...svg.children);
  svg.append(music);
  svg.setAttribute("height", String(height));
  parent.style.height = "";

  const boxOf = (element: SVGGraphicsElement) => {
    const { x, y, width, height } = element.getBBox();
    return { x: (x + width / 2) * scale, y: (y + height / 2) * scale, width: width * scale, height: height * scale };
  };

  const digitOf = (element: SVGGraphicsElement): Box => {
    const { x, y, width, height } = boxOf(element);
    const tall = height * (1 - 2 * EMPTY);
    return { x: x - width / 2, y: y - tall / 2, width, height: tall };
  };

  // NOTE: `abselem`, with what was drawn, is missing in the types of abcjs. Its list of what
  // can be selected has the same, but would make each bar line a stop of the Tab key.
  const drawn = tune.lines
    .flatMap(({ staff = [] }) => staff.flatMap(({ voices = [] }) => voices.flat()))
    .filter((item): item is typeof item & Drawn => "startChar" in item && "abselem" in item);
  const elementAt = (at: number) => drawn.find(({ startChar, endChar }) => startChar <= at && at < endChar)?.abselem.elemset[0];

  const notes = new Map<number, DrawnNote>();
  const rests: DrawnRest[] = [];
  const barLines: DrawnBarLine[] = [];
  /** The notes written last, and where. */
  let last: { hand: Hand; line: number; places: number[] } | undefined;
  for (const { item, hand, line, at } of notation.items) {
    if (item.kind === "ending") continue;
    const group = elementAt(at);
    if (item.kind === "rest") {
      if (group !== undefined) rests.push({ ...boxOf(group), hand, line, from: item.place.from, group, after: last?.hand === hand && last.line === line ? last.places : [], before: [] });
      continue;
    }
    if (group === undefined) throw new Error(`Not drawn: "${notation.text.slice(at, at + 8)}".`);
    if (item.kind === "bar") {
      // Both hands have the same ones.
      if (hand === hands[0].hand) barLines.push({ line, x: boxOf(group).x });
      continue;
    }
    const places = item.notes.map(({ place }) => place.from);
    for (const rest of rests) if (rest.hand === hand && rest.line === line && rest.before.length === 0) rest.before = places;
    last = { hand, line, places };
    const children = [...group.children] as SVGGraphicsElement[];
    const fingers = item.notes.some(({ finger }) => finger !== undefined)
      ? digitsOf(group).map(digitOf)
      : [];
    const byHeight = (a: { y: number }, b: { y: number }) => b.y - a.y;
    const heads = children.filter((child) => child.classList.contains("abcjs-notehead"));
    const ordered = heads.map((head) => ({ head, ...boxOf(head) })).sort(byHeight);
    if (options.rhythm !== undefined) {
      for (const note of item.notes) notes.set(note.place.from, { note, hand, line, ...ordered[0], parts: [ordered[0].head], group, fingers });
      continue;
    }
    if (ordered.length !== item.notes.length) throw new Error(`${ordered.length} heads for ${item.notes.length} notes.`);
    [...item.notes]
      .sort((a, b) => heightOf(a) - heightOf(b))
      .forEach((note, n) => {
        notes.set(note.place.from, { note, hand, line, ...ordered[n], parts: [ordered[n].head], group, fingers });
      });
    const own = item.notes.map(({ place }) => notes.get(place.from) as DrawnNote);
    for (const child of children) {
      if (!/^(accidentals|dots)\./.test(child.dataset.name ?? "")) continue;
      const { y } = boxOf(child);
      own.reduce((a, b) => (Math.abs(b.y - y) < Math.abs(a.y - y) ? b : a)).parts.push(child);
    }
  }

  const staves: DrawnStaff[] = [];
  const staffs = [...svg.querySelectorAll<SVGGElement>(".abcjs-staff")];
  notation.lines.forEach((bars, line) => {
    for (const { hand } of hands) {
      const lines = [...staffs[staves.length].children] as SVGGraphicsElement[];
      const box = boxOf(lines[0]);
      staves.push({
        hand, line, bars,
        left: box.x - box.width / 2,
        right: box.x + box.width / 2,
        lines: lines.map((each) => boxOf(each).y).sort((a, b) => a - b),
      });
    }
  });
  // A fermata or a bracket is above the fingers, and would be in their way.
  const isFree = !notation.items.some(({ item, hand }) => hand === "right" && (item.kind === "ending" || item.marks.includes("fermata")));
  if (options.above !== undefined && options.rhythm === undefined && isFree) {
    staves.forEach((staff) => {
      if (staff.hand !== "right") return;
      const own = [...notes.values()].filter(({ hand, line }) => hand === "right" && line === staff.line);
      const lift = liftOf(own, options.lineDistance, staff.lines[0] - options.above!);
      if (lift === 0) return;
      for (const box of new Set(own.flatMap(({ fingers }) => fingers))) box.y -= lift;
      for (const group of new Set(own.map(({ group }) => group))) for (const digit of digitsOf(group)) digit.style.transform = `translate(0, ${-lift / scale}px)`;
    });
  }

  // NOTE: abcjs forgets the space on the right if a line becomes wider than asked for.
  const right = Math.max(...staves.map((staff) => staff.right));
  const tooWide = right > options.width;
  const width = tooWide ? right + PADDING * scale : options.width;
  svg.setAttribute("width", String(width));
  return { svg, width, height, notes, rests, barLines, staves, tooWide };
}
