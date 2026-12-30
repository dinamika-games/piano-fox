// Phrases of a song as they stand on paper: line by line below each other, each as long as fits. For the page for the parents, and for printing.

import type { WrittenSong } from "../music/abc.ts";
import { extentOf } from "../music/layout.ts";
import { linesOf, type MusicLine } from "../music/notation.ts";
import { Staff } from "../music/staff.ts";

export interface ScoreOptions {
  /** In CSS pixels. */
  width: number;
  /** From one line of the staff to the next, in CSS pixels. */
  lineDistance: number;
  fingers: boolean;
}

/** Each phrase begins on a new line, and is broken only where it has to be. */
function linesFor(written: WrittenSong, phrase: number, { width, lineDistance, fingers }: ScoreOptions): MusicLine[] {
  let lines: MusicLine[] = [];
  for (let bars = linesOf(written, [phrase])[0].to; bars > 0; bars--) {
    lines = linesOf(written, [phrase], bars);
    if (lines.every((line) => extentOf(written, line, { fingers, fox: false }).width * lineDistance <= width)) break;
  }
  return lines;
}

/** `phrases`: which of `written.phrases`. `parent` has to be on the page, as it is measured there. */
export function drawScore(parent: HTMLElement, written: WrittenSong, phrases: readonly number[], options: ScoreOptions): void {
  const lines = phrases.flatMap((phrase) => linesFor(written, phrase, options));
  for (const [i, line] of lines.entries()) {
    const element = document.createElement("div");
    element.className = "score-line";
    parent.append(element);
    const { gap } = extentOf(written, line, { fingers: options.fingers, fox: false });
    const { svg, width, height } = new Staff(element, written).draw({ lines: [line], fingers: options.fingers, meter: i === 0, gap, width: options.width, lineDistance: options.lineDistance });
    // So that it gets smaller with its place, as when a phone is turned.
    svg.setAttribute("viewBox", `0 0 ${width} ${height}`);
  }
}
