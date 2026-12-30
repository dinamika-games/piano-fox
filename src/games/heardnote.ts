// The note which was heard instead of the right one, beside it on the staff (DESIGN.md, section 4).

import { type Distance, lineOf } from "../judge/distance.ts";
import type { Expected } from "../judge/passage.ts";
import type { HeadPlace } from "../music/sheet.ts";
import { shape } from "../game/shape.ts";
import "./heardnote.css";

/** So far right of the right note the heard one is shown, in distances of the lines. */
const HEARD_BESIDE = 2.1;
/** The lowest line of each staff, as `lineOf` counts: E4 and G2. */
const LOWEST_LINE = { right: 30, left: 18 } as const;

/** Of the staff on which this note stands, as `lineOf` counts. */
export const lowestLine = ({ notes }: Expected) => LOWEST_LINE[notes[0].hand];

/** Where a line or space of the staff is, counted as by `lineOf`. */
export const yOf = ({ notes: [note] }: Expected, { y, lineDistance }: HeadPlace, line: number) => y + ((lineOf(note.key) - line) * lineDistance) / 2;

/** Of all which is struck together, only the note which was missed: beside it, the heard one is drawn. */
export function meantOf(note: Expected, { wanted }: Pick<Distance, "wanted">): Expected {
  const own = note.notes.filter(({ key }) => key === wanted);
  return own.length === 0 ? note : { ...note, notes: own };
}

/**
 * The heard note as a mere outline, with its ledger lines, and an arrow up or down, the way to the right one. It has no stem, and
 * its shape differs, not only its colour, so nobody takes it for one of the notes to be played.
 */
export function heardNote(note: Expected, place: HeadPlace, { steps, heard }: Distance): SVGSVGElement | undefined {
  if (Math.abs(steps) > 9) return undefined;
  const { x, lineDistance: d } = place;
  const wanted = lineOf(note.notes[0].key);
  const line = wanted - steps;
  const lowest = lowestLine(note);
  const y = yOf(note, place, line);
  const ledgers: number[] = [];
  for (let at = lowest - 2; at >= line; at -= 2) ledgers.push(at);
  for (let at = lowest + 10; at <= line; at += 2) ledgers.push(at);
  const svg = shape("svg", { class: "heard-note", width: 6 * d, height: 14 * d, viewBox: "0 -7 6 14", role: "img" });
  svg.style.transform = `translate(${x}px, ${y - 7 * d}px)`;
  const at = HEARD_BESIDE;
  for (const one of ledgers) svg.append(shape("line", { class: "heard-ledger", x1: at - 0.95, x2: at + 0.95, y1: (line - one) / 2, y2: (line - one) / 2 }));
  svg.append(shape("ellipse", { class: "heard-head", cx: at, cy: 0, rx: 0.66, ry: 0.46, transform: `rotate(-20 ${at} 0)` }));
  // A black key: the sharp, as the words say.
  if ([1, 3, 6, 8, 10].includes(heard % 12)) {
    const sharp = shape("text", { class: "heard-sharp", x: at + 0.85, y: 0.5, "font-size": 1.6 });
    sharp.textContent = "♯";
    svg.append(sharp);
  }
  if (steps !== 0) {
    // It starts below or above the note, on the side of the right one, and never reaches the next stone.
    const down = -Math.sign(steps);
    const [from, tip, to] = [0.8 * down, 1.45 * down, 1.9 * down];
    svg.append(shape("path", { class: "heard-arrow", d: `M${at} ${from}V${to}M${at - 0.45} ${tip}L${at} ${to}L${at + 0.45} ${tip}` }));
  }
  return svg;
}
