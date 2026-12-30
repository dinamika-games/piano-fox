// A song on paper, by the print of the browser itself: black notes on white, with its composer and its source as they stand in its file.

import { addTo } from "../dom.ts";
import type { Song } from "../music/song.ts";
import { fill, PARENTS_TEXTS } from "../texts.ts";
import { drawScore } from "./score.ts";
import "./paper.css";

const TEXTS = PARENTS_TEXTS.print;
/** In CSS pixels, of which 96 are an inch: 180 mm, which fits between the margins of A4 and of Letter. */
const WIDTH = 680;
/** 2.1 mm, so the staff is 8.5 mm high: as large as orchestras like it best (docs/ENGRAVING.md). */
const LINE_DISTANCE = 8;

/**
 * Asks the browser to print. NOTE: What is printed stays on the page, where nobody sees it, until the next one or `clearPaper`: some browsers go on at once,
 * and look at it only later.
 */
export function printSong({ written }: Song, title: string, fingers: boolean): void {
  clearPaper();
  const paper = addTo(document.body, "article", "", "paper");
  paper.setAttribute("aria-hidden", "true");
  paper.style.width = `${WIDTH}px`;
  addTo(paper, "h1", title).dir = "auto";
  // As they stand in the file.
  addTo(paper, "p", written.composers.map(({ name }) => name).join(", "), "paper-composer").dir = "auto";
  drawScore(paper, written, written.phrases.map((_, i) => i), { width: WIDTH, lineDistance: LINE_DISTANCE, fingers });
  const sources = addTo(paper, "footer");
  for (const source of written.sources) addTo(sources, "p", fill(TEXTS.source, { source })).dir = "auto";
  window.print();
}

export function clearPaper(): void {
  document.querySelector(".paper")?.remove();
}
