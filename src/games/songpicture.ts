// A small picture of a song which the child has made: its own two bars as they stand on the staff, so that it finds the song again without
// reading. For "The fox's own song", and for whoever else shows the kept songs.

import { shape } from "../game/shape.ts";
import { lineOf } from "../judge/distance.ts";
import { BARS, type OwnSong } from "../progress/ownsongs.ts";
import "./songpicture.css";

const WIDTH = 100;
const HEIGHT = 74;
const DISTANCE = 8;
/** The middle line of the staff, which is the B4, or the D3 for the left hand alone. */
const MIDDLE = { treble: 34, bass: 22 } as const;
const LEFT = 9;
const STEM = 21;

/** As wide as its parent. */
export function pictureOf({ answer, beatsPerBar }: Pick<OwnSong, "answer"> & { beatsPerBar: number }): SVGSVGElement {
  const svg = shape("svg", { class: "song-picture", viewBox: `0 0 ${WIDTH} ${HEIGHT}`, "aria-hidden": "true" });
  const usual = answer.reduce((sum, { key }) => sum + key, 0) / answer.length;
  const middle = MIDDLE[usual >= 60 ? "treble" : "bass"];
  const y = (line: number) => HEIGHT / 2 - (line * DISTANCE) / 2;
  for (const line of [-4, -2, 0, 2, 4]) svg.append(shape("path", { class: "song-picture-line", d: `M0 ${y(line)}H${WIDTH}` }));
  const beats = BARS * beatsPerBar;
  const xOf = (start: number) => LEFT + (start / beats) * (WIDTH - LEFT);
  svg.append(shape("path", { class: "song-picture-line", d: `M${xOf(beatsPerBar) - 7} ${y(4)}V${y(-4)}` }));
  for (const { key, start, length } of answer) {
    // Very low and very high ones stay in the picture.
    const line = Math.min(8, Math.max(-8, lineOf(key) - middle));
    const [x, height] = [xOf(start), y(line)];
    const side = line < 0 ? 1 : -1;
    svg.append(shape("ellipse", { class: length >= 2 ? "song-picture-open" : "song-picture-head", cx: x, cy: height, rx: 5, ry: 3.7, transform: `rotate(-20 ${x} ${height})` }));
    if (length < 4) svg.append(shape("path", { class: "song-picture-stem", d: `M${x + 4.7 * side} ${height}v${-STEM * side}` }));
  }
  return svg;
}
