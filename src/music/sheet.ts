// The notes on the screen while one plays: as many lines as fit, as `layout.ts` decides. When
// the reader gets to the next line, only the one which was left is exchanged for a later one.
// So nothing moves under the eyes, and the next line is there before it is needed.

import "./sheet.css";
import { type Device, type Layout, planLayout, type Room, stepAt } from "./layout.ts";
import type { Hand } from "./abc.ts";
import type { Note, Song } from "./song.ts";
import { type Box, type DrawnMusic, type DrawnNote, type DrawnRest, Looks, Staff } from "./staff.ts";

export interface SheetOptions {
  /** What is played without a stop, as indices of `song.phrases`. */
  phrases: readonly number[];
  fingers: boolean;
  /** Only the rhythm of this hand, on one line. */
  rhythm?: Hand;
  /** As in `LayoutOptions`. */
  room?: Room;
  /** As in `LayoutOptions`. */
  tight?: boolean;
}

/** Where a note head is now, in CSS pixels from the upper left corner of the sheet. */
export interface HeadPlace {
  x: number;
  y: number;
  width: number;
  height: number;
  /** From one line of the staff to the next. */
  lineDistance: number;
}

/** A note head and its fingers. */
export interface SeenNote extends HeadPlace {
  /** The middle of the head, as in `HeadPlace`. */
  hand: Hand;
  fingers: readonly Box[];
}

/** The line of music where a note is now, in the same pixels. */
export interface LinePlace {
  left: number;
  right: number;
  /** The upper line of its first staff, and the lower one of its last. */
  top: number;
  bottom: number;
  /** The top of its first clef, which may be higher than the staff. */
  clef: number;
  /** With two staffs: the upper line of the lower one. */
  second?: number;
  /** Here ends its place on the screen, with the `room` below it. */
  end: number;
  lineDistance: number;
}

/** So much higher than its staff the treble clef is, in distances of the lines. */
const TREBLE_CLEF = 1.7;

/** The head of the note, or the sign of the rest which stands for a clap. */
const signOf = (music: DrawnMusic | undefined, { places: [{ from }] }: Note): DrawnNote | DrawnRest | undefined => music?.notes.get(from) ?? music?.rests.find((rest) => rest.from === from);

interface Line {
  element: HTMLElement;
  staff: Staff;
}

export class Sheet {
  layout: Layout | undefined;

  private readonly parent: HTMLElement;
  private readonly song: Song;
  private options: SheetOptions;
  private space: { device: Device; width: number; height: number } | undefined;
  /** Where the reader is: a place in the music and not a line, as those change with the size. */
  private at: { phrase: number; beat: number };
  private readonly looks = new Looks();
  /** Those drawn so far. */
  private readonly lines = new Map<number, Line>();
  private timer = 0;

  /** `parent` must be on the page and contain nothing else. */
  constructor(parent: HTMLElement, song: Song, options: SheetOptions) {
    this.parent = parent;
    this.song = song;
    this.options = options;
    this.at = { phrase: options.phrases[0], beat: 0 };
    parent.classList.add("sheet");
  }

  /** Draws all again for this space, e.g., after the phone was turned, or with other `options`, too. Marks and the place stay. */
  fit(device: Device, width: number, height: number, options: Partial<SheetOptions> = {}): Layout {
    this.options = { ...this.options, ...options };
    if (!this.options.phrases.includes(this.at.phrase)) this.at = { phrase: this.options.phrases[0], beat: 0 };
    this.space = { device, width, height };
    this.parent.classList.toggle("sheet-rhythm", this.options.rhythm !== undefined);
    this.parent.replaceChildren();
    this.lines.clear();
    this.layout = planLayout(this.song, { ...this.options, device, width, height });
    this.show(false);
    return this.layout;
  }

  /** Shows other phrases, or the same ones with or without the fingers. */
  change(options: Partial<SheetOptions>): void {
    if (this.space !== undefined) this.fit(this.space.device, this.space.width, this.space.height, options);
    else this.options = { ...this.options, ...options };
  }

  /**
   * The reader plays this beat of this one of `song.phrases`, or goes back to it after a
   * mistake. Call it when a note has been struck: then the eyes have left the line before.
   */
  goTo(phrase: number, beat: number): void {
    this.at = { phrase, beat };
    this.show(true);
  }

  /** As `Staff.mark`. */
  mark(note: Note, name: string, on = true): void {
    this.looks.mark(note.places, name, on);
    for (const { staff } of this.lines.values()) staff.showLooks(note);
  }

  /** As `Staff.move`. */
  move(note: Note, x: number, y: number): void {
    this.looks.move(note.places, x, y);
    for (const { staff } of this.lines.values()) staff.showLooks(note);
  }

  /** Where the head of a note is, or undefined if its line is not to be seen now. */
  placeOf(note: Note): HeadPlace | undefined {
    if (this.layout === undefined) return undefined;
    for (const line of this.visible()) {
      const drawn = line === undefined ? undefined : this.lines.get(line);
      const head = signOf(drawn?.staff.music, note);
      if (drawn === undefined || head === undefined) continue;
      const { offsetLeft, offsetTop } = drawn.element;
      const { x, y, width, height } = head;
      return { x: offsetLeft + x, y: offsetTop + y, width, height, lineDistance: this.layout.lineDistance };
    }
    return undefined;
  }

  /** The line of music on which a note is, or undefined if it is not to be seen now. */
  lineOf(note: Note): LinePlace | undefined {
    const { layout } = this;
    if (layout === undefined) return undefined;
    const slot = this.visible().findIndex((line) => line !== undefined && signOf(this.lines.get(line)?.staff.music, note) !== undefined);
    return this.placeOfSlot(slot);
  }

  /** The lines of this one of `song.phrases` which are to be seen now, from the first to the last: also those without any note. */
  linesOf(phrase: number): LinePlace[] {
    const { layout, song } = this;
    if (layout === undefined) return [];
    const { written } = song.phrases[phrase];
    const slots = this.visible().flatMap((line, slot) => (line !== undefined && layout.lines[line].phrase === written ? [{ line, slot }] : []));
    return slots.sort((a, b) => a.line - b.line).flatMap(({ slot }) => this.placeOfSlot(slot) ?? []);
  }

  private placeOfSlot(slot: number): LinePlace | undefined {
    const { layout } = this;
    const drawn = this.lines.get(this.visible()[slot] ?? -1);
    const staves = drawn?.staff.music?.staves ?? [];
    if (layout === undefined || drawn === undefined || staves.length === 0) return undefined;
    const { offsetLeft, offsetTop } = drawn.element;
    const heights = staves.flatMap(({ lines }) => lines);
    return {
      left: offsetLeft + Math.min(...staves.map(({ left }) => left)),
      right: offsetLeft + Math.max(...staves.map(({ right }) => right)),
      top: offsetTop + Math.min(...heights),
      bottom: offsetTop + Math.max(...heights),
      clef: offsetTop + Math.min(...heights) - (this.song.written.hands[0].clef === "treble" ? TREBLE_CLEF : 0) * layout.lineDistance,
      second: staves.length < 2 ? undefined : offsetTop + Math.max(...staves.map(({ lines }) => Math.min(...lines))),
      end: layout.slots[slot].y + layout.slotHeight,
      lineDistance: layout.lineDistance,
    };
  }

  /** The signs of the rests right before and after this note, on the lines which are to be seen now. */
  restsBeside({ places }: Note): { before: HeadPlace[]; after: HeadPlace[] } {
    const { layout } = this;
    const found: { before: HeadPlace[]; after: HeadPlace[] } = { before: [], after: [] };
    for (const line of this.visible()) {
      const drawn = line === undefined ? undefined : this.lines.get(line);
      if (layout === undefined || drawn === undefined) continue;
      const { offsetLeft, offsetTop } = drawn.element;
      for (const { x, y, width, height, before, after } of drawn.staff.music?.rests ?? []) {
        const place = { x: offsetLeft + x, y: offsetTop + y, width, height, lineDistance: layout.lineDistance };
        if (before.includes(places[0].from)) found.before.push(place);
        // A tied note is over only after its last head.
        if (after.includes(places[places.length - 1].from)) found.after.push(place);
      }
    }
    return found;
  }

  /** All notes which are to be seen now, for whoever must not cover them. */
  get seen(): SeenNote[] {
    const { layout } = this;
    if (layout === undefined) return [];
    return this.visible().flatMap((line) => {
      const drawn = line === undefined ? undefined : this.lines.get(line);
      if (drawn?.staff.music === undefined) return [];
      const { offsetLeft, offsetTop } = drawn.element;
      return [...drawn.staff.music.notes.values()].map(({ x, y, width, height, hand, fingers }) => ({
        x: offsetLeft + x, y: offsetTop + y, width, height, hand,
        lineDistance: layout.lineDistance,
        fingers: fingers.map((box) => ({ ...box, x: offsetLeft + box.x, y: offsetTop + box.y })),
      }));
    });
  }

  /** Another sheet comes to its place. */
  end(): void {
    clearTimeout(this.timer);
    this.parent.replaceChildren();
  }

  private step(): number {
    return this.layout === undefined ? 0 : stepAt(this.layout, this.at.phrase, this.at.beat);
  }

  /** For each slot, its line. */
  private visible(): readonly (number | undefined)[] {
    return this.layout?.views[this.step()] ?? [];
  }

  private show(softly: boolean): void {
    const { layout } = this;
    if (layout === undefined) return;
    const visible = this.visible();
    visible.forEach((line, slot) => {
      if (line === undefined) return;
      const { element, staff } = this.drawn(line);
      const { x, y } = layout.slots[slot];
      element.style.left = `${x}px`;
      element.style.top = `${y + layout.above - (staff.music?.staves[0].lines[0] ?? 0)}px`;
      const appears = !element.classList.contains("sheet-line-shown");
      element.classList.toggle("sheet-line-turned", softly && appears);
      element.classList.add("sheet-line-shown");
    });
    for (const [line, { element }] of this.lines) if (!visible.includes(line)) element.classList.remove("sheet-line-shown");
    this.prepare();
  }

  /** Draws the next line to come while there is time, as that takes longer than one picture. */
  private prepare(): void {
    clearTimeout(this.timer);
    this.timer = window.setTimeout(() => {
      const next = this.layout?.views[this.step() + 1]?.find((line) => line !== undefined && !this.lines.has(line));
      if (next !== undefined) this.drawn(next);
    }, 100);
  }

  private drawn(line: number): Line {
    const known = this.lines.get(line);
    if (known !== undefined) return known;
    const layout = this.layout as Layout;
    const element = document.createElement("div");
    element.className = "sheet-line";
    this.parent.append(element);
    const staff = new Staff(element, this.song.written, this.looks);
    staff.draw({
      lines: [layout.lines[line]],
      fingers: layout.fingers,
      rhythm: this.options.rhythm,
      meter: line === 0,
      gap: layout.gap,
      width: layout.slotWidth,
      lineDistance: layout.lineDistance,
      above: layout.above,
    });
    const made = { element, staff };
    this.lines.set(line, made);
    return made;
  }
}
