// What all cases of "Fox detective" have in common (DESIGN.md, section 3): the witness, who plays, and whom one taps to hear it again; the
// magnifying glass, which goes along the notes as they sound; the signs at the notes; and the thieves, who sit at the top once they are caught.
// It only draws. What is looked for, and what the fox does, is up to each case. How to use it: docs/GAMES.md, "Fox detective".

import { wantsLessMotion } from "../game/foxpictures.ts";
import { shape } from "../game/shape.ts";
import type { Stage } from "../game/stage.ts";
import { createThing, type ThingName, THINGS } from "../game/things.ts";
import type { Beat } from "../judge/beat.ts";
import type { Expected } from "../judge/passage.ts";
import type { Song } from "../music/song.ts";
import { HIDE_TEXTS } from "../texts.ts";
import { laneOf } from "./therun.ts";
import "./detective.css";

/** Each case has another one. Name them in `things` of the game. */
export const WITNESSES = ["mouse", "hedgehog", "rabbit"] as const satisfies readonly ThingName[];
/** For `room` of the game: here are the ticks. */
export const CASE_ROOM = { above: 0, below: 2.2 } as const;

/** In CSS pixels. */
const BUTTON = 44;
const LARGEST_WITNESS = 132;
const CORNER = 52;
const SEAT = { usual: 32, narrow: 23 };
const NARROW = 500;
/** On the meadow beside the keys: so much of the width is free there, as `MIDDLE` in `helpplan.ts` leaves it, and less ground is too little. */
const SIDE = 0.17;
const LEAST_GROUND = 100;
/** In distances of the lines: the glass, the ring where a tone sounded, a tick, and a thief beside the notes. */
const GLASS = 1.35;
const RING = 1.05;
const TICK = 1.3;
const THIEF = 3.2;
/** While nobody plays, the glass goes on from note to note, as if the fox was thinking; in seconds. */
const LOOKS = 1.1;
/** With less motion it only turns to the lines which are not to be seen, if there are any; in seconds. */
const LOOKS_CALMLY = 5;
/** In seconds: how long a thief is to be seen before it goes. */
const SEEN = 1.3;

export interface Place {
  x: number;
  y: number;
}

export class Detective {
  private readonly stage: Stage;
  private readonly placeOf: (note: Expected) => Place | undefined;
  private readonly glass = glass();
  private readonly rings = layer("case-rings");
  private readonly ticks = layer("case-ticks");
  private readonly thieves = layer("case-thieves");
  private readonly seats = layer("case-seats");
  private readonly witness = document.createElement("button");
  private later: { at: number; act: () => void }[] = [];
  /** Of what the witness plays. */
  private testimony: { at: number; act: () => void }[] = [];
  private now: number;
  private progress = { won: 0, of: 0 };
  private notes: readonly Expected[] = [];
  private cleared: readonly Expected[] = [];
  /** What the glass is over. */
  private at: (() => Place | undefined) | undefined;
  /** The heights which are shown, from the first note on. */
  private sounded: (() => readonly Place[])[] = [];
  private looksAt = Infinity;
  /** As an index of the notes. */
  private wandered = -1;
  private readonly isAlone: boolean;

  /** `placeOf`: where the glass looks for a note, if the case must not tell its height. `isAlone`: there is one witness; else the case shows them itself. */
  constructor(stage: Stage, placeOf: Detective["placeOf"] = (note) => stage.placeOf(note), isAlone = true) {
    this.stage = stage;
    this.placeOf = placeOf;
    this.isAlone = isAlone;
    this.now = stage.now;
    stage.element.classList.add("case");
    this.witness.className = "case-witness";
    this.witness.setAttribute("aria-label", HIDE_TEXTS.again);
    this.witness.addEventListener("click", () => stage.again());
    // Behind the notes, so that they are as easy to read within the glass.
    stage.behind.append(this.glass, this.rings);
    stage.before.append(this.ticks, this.seats, ...(isAlone ? [this.witness] : []), this.thieves);
  }

  /** At the beginning of each try. `song`: on a large screen all of it is to be seen, so what is not looked at now steps back. */
  begin(notes: readonly Expected[], song: Song, progress = this.progress): void {
    const { stage } = this;
    const inScene = new Set(notes.flatMap((note) => note.notes));
    const [first] = notes;
    for (const { notes: all } of song.phrases) for (const note of all) stage.mark({ ...first, notes: [note] }, "case-rests", !inScene.has(note));
    // Of a repeated phrase, each time has notes of its own, but they are written only once.
    for (const note of inScene) stage.mark({ ...first, notes: [note] }, "case-rests", false);
    this.notes = notes;
    this.progress = progress;
    this.later = [];
    this.cleared = [];
    this.sounded = [];
    this.at = undefined;
    this.thieves.replaceChildren();
    this.hush();
    this.looksAt = Infinity;
    this.place();
  }

  after(seconds: number, act: () => void): void {
    this.later.push({ at: this.now + seconds, act });
  }

  /**
   * The witness plays: the glass goes along. `heights`: only as a help, where each tone sounds, for each note all which is struck with it; the rings
   * then stay there. `then`: when all was played, but not if the child has answered before.
   */
  testify(notes: readonly Expected[], beat: Beat, length: number, { heights, then }: { heights?(note: Expected): readonly Place[]; then?(): void } = {}): void {
    this.hush();
    this.stage.element.classList.add("case-sounds");
    this.sounded = [];
    this.show();
    this.testimony = notes.map((note) => ({
      at: beat.secondsAt(note.start),
      act: () => {
        this.lookAt(note);
        if (heights === undefined) return;
        this.sounded.push(() => heights(note));
        this.at = () => heights(note).at(-1);
        this.show();
      },
    }));
    this.testimony.push({
      at: beat.secondsAt(length),
      act: () => {
        this.hush();
        then?.();
      },
    });
  }

  /** The witness is silent, e.g., as the child has answered. The glass now wanders by itself, until it gets something to look at. */
  hush(): void {
    // Also what was still to come: else the fox would, e.g., go back in the midst of its next way.
    // NOTE: Two lists, or `after` would put its act into both.
    this.testimony = [];
    this.later = [];
    this.stage.element.classList.remove("case-sounds");
    this.looksAt = this.now + LOOKS;
    this.wandered = -1;
  }

  /** The glass is over this note, and stays there. Where there is room for one line only, its line comes. */
  lookAt(note: Expected): void {
    this.stage.turnTo(note);
    this.looksAt = Infinity;
    this.at = () => this.placeOf(note);
    this.showGlass();
  }

  /** The glass turns to and fro, as one shakes the head: here is no thief. The ticks stay at these notes until the next try. */
  clear(notes: readonly Expected[]): void {
    this.cleared = [...new Set([...this.cleared, ...notes])];
    this.show();
    this.glass.classList.remove("case-no");
    // NOTE: Asked for its size, the browser begins the movement anew.
    this.glass.getBoundingClientRect();
    this.glass.classList.add("case-no");
  }

  /** A thief comes out here, or as near to it as the screen allows. It goes to its seat, or, if `isCaught` is false, slips away. All of it takes 2.2 seconds. */
  showThief(where: Place, d: number, isCaught: boolean): void {
    this.looksAt = Infinity;
    this.sounded = [];
    this.cleared = [];
    this.show();
    const size = THIEF * d;
    const thief = shape("svg", { class: "case-thief", viewBox: THIEF_BOX, width: size, height: size });
    thief.innerHTML = THIEF_PICTURE;
    const goTo = ({ x, y }: Place, scale: number) => (thief.style.transform = `translate(${x - size / 2}px, ${y - size / 2}px) scale(${scale})`);
    const x = Math.min(where.x, this.stage.size.width - size / 2);
    goTo({ ...where, x }, 1);
    this.thieves.append(thief);
    this.after(SEEN, () => {
      thief.classList.add("case-goes");
      if (isCaught) {
        const { width } = this.seatSize;
        goTo(this.seatAt(this.progress.won), width / size);
      } else goTo({ x: this.stage.size.width + size, y: where.y }, 1);
    });
    this.after(SEEN + 0.7, () => {
      thief.remove();
      if (!isCaught) return;
      this.progress = { ...this.progress, won: this.progress.won + 1 };
      this.showSeats();
    });
  }

  /** All places are other ones now. */
  place(): void {
    if (this.isAlone) this.placeWitness();
    this.showSeats();
    this.show();
  }

  /** In CSS pixels: here the seats at the top begin. */
  get seatsFrom(): number {
    return this.seatAt(0).x - this.seatSize.width / 2;
  }

  private placeWitness(): void {
    const { stage, witness, seatsFrom: seats } = this;
    const { width, height } = stage.size;
    const { helpPlan, plan } = stage;
    const ground = plan?.ground ?? 0;
    const side = Math.min(SIDE * width, helpPlan.keys?.x ?? width);
    const isOnMeadow = ground >= LEAST_GROUND && side > 1.5 * BUTTON;
    const size = isOnMeadow ? Math.min(LARGEST_WITNESS, 0.85 * ground, side - 12) : BUTTON;
    const at = isOnMeadow ? { x: 4, y: height - size - 4 } : { x: seats - size - 6, y: 2 };
    Object.assign(witness.style, { left: `${at.x}px`, top: `${at.y}px`, width: `${size}px`, height: `${size}px` });
    drawWitness(witness, WITNESSES[this.progress.won % WITNESSES.length], size, stage.foxSize);
    stage.element.style.setProperty("--case-right", `${width - (isOnMeadow ? seats : at.x) + 6}px`);
  }

  draw(now: number): void {
    this.now = now;
    for (const name of ["testimony", "later"] as const) {
      const due = this[name].filter((one) => one.at <= now);
      if (due.length === 0) continue;
      this[name] = this[name].filter((one) => one.at > now);
      for (const { act } of due) act();
    }
    if (now < this.looksAt || this.notes.length === 0) return;
    const { notes, stage } = this;
    const isCalm = wantsLessMotion();
    this.looksAt = now + (isCalm ? LOOKS_CALMLY : LOOKS);
    const others = [...notes.slice(this.wandered + 1), ...notes.slice(0, this.wandered + 1)];
    const note = isCalm ? others.find((one) => stage.placeOf(one) === undefined) : others[0];
    if (note === undefined) return;
    this.wandered = notes.indexOf(note);
    stage.turnTo(note);
    this.at = () => this.placeOf(note);
    this.showGlass();
  }

  end(): void {
    this.stage.element.classList.remove("case", "case-sounds");
  }

  private get seatSize(): { width: number } {
    return { width: this.stage.size.width < NARROW ? SEAT.narrow : SEAT.usual };
  }

  /** At the top, left of the corner with the tone heard last. */
  private seatAt(i: number): Place {
    const { width } = this.seatSize;
    return { x: this.stage.size.width - CORNER - (this.progress.of - i - 0.5) * width, y: 24 };
  }

  private showSeats(): void {
    const { won, of } = this.progress;
    const { width } = this.seatSize;
    this.seats.replaceChildren(
      ...Array.from({ length: of }, (_, i) => {
        const { x, y } = this.seatAt(i);
        const seat = shape("svg", { viewBox: THIEF_BOX, width, height: width, class: i < won ? "case-caught" : "case-free" });
        seat.innerHTML = i < won ? THIEF_PICTURE : `<circle cx="0" cy="0" r="0.95"/>`;
        Object.assign(seat.style, { left: `${x - width / 2}px`, top: `${y - width / 2}px` });
        return seat;
      }),
    );
  }

  private show(): void {
    const d = this.distance;
    this.ticks.replaceChildren(
      ...this.cleared.flatMap((note) => {
        const [head, line] = [this.stage.placeOf(note), this.stage.lineOf(note)];
        if (head === undefined || line === undefined) return [];
        const heads = note.notes.flatMap((one) => this.stage.placeOf({ ...note, notes: [one] }) ?? []);
        const svg = shape("svg", { class: "case-tick", viewBox: "-1 -1 2 2", width: TICK * d, height: TICK * d });
        svg.innerHTML = `<path d="M-0.7 0.05L-0.2 0.6L0.75 -0.6"/>`;
        return [at(svg, { x: head.x, y: laneOf(line, heads) }, TICK * d)];
      }),
    );
    this.rings.replaceChildren(...this.sounded.flatMap((places) => places().map((place) => at(shape("svg", { class: "case-ring", viewBox: "-1 -1 2 2", width: 2 * RING * d, height: 2 * RING * d }), place, 2 * RING * d))));
    for (const ring of this.rings.children) ring.innerHTML = `<circle r="0.9"/>`;
    this.showGlass();
  }

  private showGlass(): void {
    const place = this.at?.();
    const d = this.distance;
    this.glass.classList.toggle("case-hidden", place === undefined);
    if (place === undefined) return;
    this.glass.style.setProperty("--size", `${2 * GLASS * d}px`);
    this.glass.style.transform = `translate(${place.x}px, ${place.y}px)`;
  }

  private get distance(): number {
    // Where not all lines fit, the first note may be away.
    for (const note of this.notes) {
      const place = this.stage.placeOf(note);
      if (place !== undefined) return place.lineDistance;
    }
    return 0;
  }
}

/** The animal in its round button of this size, with the sign that it can be heard again. */
export function drawWitness(button: HTMLButtonElement, name: ThingName, size: number, foxSize: number): void {
  const [wide, high] = THINGS[name].size;
  const measure = (0.78 * size) / Math.max(wide, high);
  button.innerHTML = BADGE;
  button.prepend(createThing(name, { x: 0.46 * size, y: 0.93 * size }, measure, "case-animal", foxSize));
}

/** The middle of the lens is its place; the inner part shakes. */
function glass(): HTMLDivElement {
  const element = layer("case-glass case-hidden");
  element.innerHTML = `<svg viewBox="-1 -1 2 2"><path class="case-handle" d="M-0.72 0.72L-1.45 1.45"/><circle r="0.95"/></svg>`;
  return element;
}

function at(element: SVGSVGElement, { x, y }: Place, size: number): SVGSVGElement {
  Object.assign(element.style, { left: `${x - size / 2}px`, top: `${y - size / 2}px` });
  return element;
}

export function layer(name: string): HTMLDivElement {
  const element = document.createElement("div");
  element.className = name;
  return element;
}

/** A false tone on two legs, with a mask: it grins. */
export const THIEF_BOX = "-1.15 -1.25 2.3 2.4";
export const THIEF_PICTURE =
  '<path class="thief-line" d="M0.78 0.1V-1.1Q0.85 -0.8 1.08 -0.62M-0.3 0.6L-0.42 1.02H-0.68M0.25 0.62L0.32 1.02H0.06"/>' +
  '<ellipse class="thief-body" cx="0" cy="0.18" rx="0.86" ry="0.6" transform="rotate(-14 0 0.18)"/>' +
  '<path class="thief-mask" d="M-0.76 0.02Q-0.35 -0.32 0.02 -0.1Q0.4 -0.36 0.74 -0.16Q0.72 0.22 0.36 0.2Q0.14 0.18 0.02 0.08Q-0.12 0.3 -0.4 0.32Q-0.72 0.32 -0.76 0.02Z"/>' +
  '<circle class="thief-eye" cx="-0.38" cy="0.04" r="0.13"/><circle class="thief-eye" cx="0.38" cy="-0.06" r="0.13"/>' +
  '<path class="thief-mouth" d="M-0.22 0.48Q0.06 0.62 0.32 0.4"/>';

/** At the witness: an arrow which goes round, to hear it again; while it plays, the sound. */
export const BADGE =
  '<svg class="case-again" viewBox="0 0 32 32" aria-hidden="true"><circle cx="16" cy="16" r="15"/><path d="M9 12.500A8.500 8.500 0 1 1 7.500 18"/><path class="case-full" d="M6.500 6.500L8 15L15 11Z"/></svg>' +
  '<svg class="case-waves" viewBox="0 0 32 32" aria-hidden="true"><circle cx="16" cy="16" r="15"/><path class="case-full" d="M7 13H11L16.500 8V24L11 19H7Z"/><path d="M20 12Q23 16 20 20M23.500 9Q28 16 23.500 23"/></svg>';
