// Draws phrases of a song as notes on the staff, and tells where everything is, so that the
// games can put the fox on a note head, colour it or let it snow. Why with abcjs, and what it
// does not do well: docs/ENGRAVING.md.

import abcjs from "abcjs";
import type { Hand, Place, WrittenNote, WrittenSong } from "./abc.ts";
import { heightOf, type NotationOptions, notate } from "./notation.ts";

export interface StaffOptions extends NotationOptions {
  /** Of the whole picture, in CSS pixels. */
  width: number;
  /** From one line of the staff to the next, in CSS pixels: the size of everything. */
  lineDistance: number;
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
}

export interface DrawnBarLine {
  line: number;
  x: number;
}

/** One staff in one line of music. */
export interface DrawnStaff {
  hand: Hand;
  line: number;
  /** Which of `written.phrases` it shows. */
  phrase: number;
  left: number;
  right: number;
  /** The heights of its five lines, from the top. */
  lines: number[];
}

export interface DrawnMusic {
  svg: SVGSVGElement;
  width: number;
  height: number;
  /** By where they are written: `places[…].from` of a note in the song. */
  notes: ReadonlyMap<number, DrawnNote>;
  barLines: DrawnBarLine[];
  staves: DrawnStaff[];
  /** The music needs more than the width, and got it. Draw it smaller, or fewer bars in a line. */
  tooWide: boolean;
}

/** A note of the song, or anything else with places. */
type Placed = { places: readonly Place[] };

/** The distance of the lines in the units of abcjs. */
const LINE_DISTANCE = 7.75;
/** Around the music, in the units of abcjs. */
const PADDING = 6;

/** The notes on the screen. What was marked or moved stays so when they are drawn again. */
export class Staff {
  /** As it was drawn last. */
  music: DrawnMusic | undefined;

  private readonly parent: HTMLElement;
  private readonly written: WrittenSong;
  private scale = 1;
  private readonly marks = new Map<number, Set<string>>();
  /** In distances of the lines, so that it fits each size. */
  private readonly moves = new Map<number, { x: number; y: number }>();

  /** `parent` must be on the page, as abcjs measures there, and must contain nothing else. */
  constructor(parent: HTMLElement, written: WrittenSong) {
    this.parent = parent;
    this.written = written;
  }

  /** Draws the notes, again if need be, e.g., after the phone was turned. */
  draw(options: StaffOptions): DrawnMusic {
    this.scale = options.lineDistance / LINE_DISTANCE;
    this.music = draw(this.parent, this.written, options, this.scale);
    for (const from of this.marks.keys()) this.showMarks(from);
    for (const from of this.moves.keys()) this.showMove(from);
    return this.music;
  }

  /**
   * Gives a note a CSS class, or takes it away: on its `parts`, and on the `group` when all
   * notes of the chord have it. With its ties, all its heads get it.
   */
  mark({ places }: Placed, name: string, on = true): void {
    for (const { from } of places) {
      const names = this.marks.get(from) ?? new Set();
      if (on) names.add(name);
      else names.delete(name);
      this.marks.set(from, names);
      this.showMarks(from, on ? undefined : name);
    }
  }

  /** Shifts a note head with its accidental and dots, in distances of the lines. */
  move({ places }: Placed, x: number, y: number): void {
    for (const { from } of places) {
      this.moves.set(from, { x, y });
      this.showMove(from);
    }
  }

  private showMarks(from: number, removed?: string): void {
    const drawn = this.music?.notes.get(from);
    if (this.music === undefined || drawn === undefined) return;
    const names = [...(this.marks.get(from) ?? [])];
    for (const part of drawn.parts) {
      part.classList.add(...names);
      if (removed !== undefined) part.classList.remove(removed);
    }
    const chord = [...this.music.notes].filter(([, { group }]) => group === drawn.group);
    for (const name of names) {
      if (chord.every(([place]) => this.marks.get(place)?.has(name))) drawn.group.classList.add(name);
    }
    if (removed !== undefined) drawn.group.classList.remove(removed);
  }

  private showMove(from: number): void {
    const { x, y } = this.moves.get(from) ?? { x: 0, y: 0 };
    for (const part of this.music?.notes.get(from)?.parts ?? []) {
      // As a style and not as an attribute, so that CSS can animate it. In the units of abcjs.
      part.style.transform = x === 0 && y === 0 ? "" : `translate(${x * LINE_DISTANCE}px, ${y * LINE_DISTANCE}px)`;
    }
  }
}

/** What abcjs adds to a note, rest or bar line when it draws it. */
interface Drawn {
  startChar: number;
  endChar: number;
  abselem: { elemset: SVGGraphicsElement[] };
}

function draw(parent: HTMLElement, written: WrittenSong, options: StaffOptions, scale: number): DrawnMusic {
  const notation = notate(written, options);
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

  // NOTE: `abselem`, with what was drawn, is missing in the types of abcjs. Its list of what
  // can be selected has the same, but would make each bar line a stop of the Tab key.
  const drawn = tune.lines
    .flatMap(({ staff = [] }) => staff.flatMap(({ voices = [] }) => voices.flat()))
    .filter((item): item is typeof item & Drawn => "startChar" in item && "abselem" in item);
  const elementAt = (at: number) => drawn.find(({ startChar, endChar }) => startChar <= at && at < endChar)?.abselem.elemset[0];

  const notes = new Map<number, DrawnNote>();
  const barLines: DrawnBarLine[] = [];
  for (const { item, hand, line, at } of notation.items) {
    if (item.kind === "rest" || item.kind === "ending") continue;
    const group = elementAt(at);
    if (group === undefined) throw new Error(`Not drawn: "${notation.text.slice(at, at + 8)}".`);
    if (item.kind === "bar") {
      // Both hands have the same ones.
      if (hand === written.hands[0].hand) barLines.push({ line, x: boxOf(group).x });
      continue;
    }
    const children = [...group.children] as SVGGraphicsElement[];
    const byHeight = (a: { y: number }, b: { y: number }) => b.y - a.y;
    const heads = children.filter((child) => child.classList.contains("abcjs-notehead"));
    const ordered = heads.map((head) => ({ head, ...boxOf(head) })).sort(byHeight);
    if (ordered.length !== item.notes.length) throw new Error(`${ordered.length} heads for ${item.notes.length} notes.`);
    [...item.notes]
      .sort((a, b) => heightOf(a) - heightOf(b))
      .forEach((note, n) => {
        notes.set(note.place.from, { note, hand, line, ...ordered[n], parts: [ordered[n].head], group });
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
  notation.lines.forEach((phrase, line) => {
    for (const { hand } of written.hands) {
      const lines = [...staffs[staves.length].children] as SVGGraphicsElement[];
      const box = boxOf(lines[0]);
      staves.push({
        hand, line, phrase,
        left: box.x - box.width / 2,
        right: box.x + box.width / 2,
        lines: lines.map((each) => boxOf(each).y).sort((a, b) => a - b),
      });
    }
  });
  // NOTE: abcjs forgets the space on the right if a line becomes wider than asked for.
  const right = Math.max(...staves.map((staff) => staff.right));
  const tooWide = right > options.width;
  const width = tooWide ? right + PADDING * scale : options.width;
  svg.setAttribute("width", String(width));
  return { svg, width, height, notes, barLines, staves, tooWide };
}
