// The pictures of the clues, as they are seen through the magnifying glass: painted things of the game, and the rest drawn here. What each may tell:
// docs/NOTEBOOK.md. Knows no browser.

import type { Picture } from "../level/offers.ts";
import type { ClueName } from "./notebook.ts";

const INK = "#4a3222";
const line = (d: string, more = "") => `<path d="${d}" fill="none" stroke="${INK}" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" ${more}/>`;
const area = (d: string, fill: string) => `<path d="${d}" fill="${fill}" stroke="none"/>`;
const all = (fill: string) => `<rect width="100" height="100" fill="${fill}" stroke="none"/>`;
const at = (x: number, y: number, size: number, turn: number, inner: string) => `<g transform="translate(${x} ${y}) rotate(${turn}) scale(${size})">${inner}</g>`;

/** Its middle is at 0, its tip at the top; 80 high. */
const FEATHER =
  `<path d="M0 40V24C-15 20 -20 -8 -4 -36Q0 -42 4 -36C20 -8 15 20 0 24" fill="#fffdf6" stroke="${INK}" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"/>` +
  line("M0 24V-28M0 12L-9 3M0 12L9 3M0 -2L-10 -11M0 -2L10 -11M0 -16L-7 -23M0 -16L7 -23", 'stroke-opacity="0.6"');
/** That of the goose: three toes with a web between them, and a broad heel, as in the sledge ride. It goes to the top. */
const footprint = (fill: string) => `<path d="M-9 34L-34 -12Q-32 -20 -25 -16L-12 -8L-4 -34Q0 -40 4 -34L12 -8L25 -16Q32 -20 34 -12L9 34Q0 40 -9 34Z" fill="${fill}" stroke="none"/>`;
/** From one place to the next, left and right in turn. */
const tracks = (fill: string, ...places: readonly (readonly [x: number, y: number, size: number, turn: number])[]) => places.map(([x, y, size, turn]) => at(x, y, size, turn, footprint(fill))).join("");
const head = (x: number, y: number) => `<ellipse cx="${x}" cy="${y}" rx="6" ry="4.500" transform="rotate(-20 ${x} ${y})" fill="${INK}" stroke="none"/>`;
const note = (x: number, y: number) => head(x, y) + line(`M${x + 5} ${y - 1}V${y - 25}`);
const mask = (x: number, y: number, turn: number) =>
  at(x, y, 1, turn, `<path d="M-17 -7Q0 -13 17 -7Q18 8 8 8Q3 8 0 2Q-3 8 -8 8Q-18 8 -17 -7Z" fill="#3b3350" stroke="none"/><ellipse cx="-8" cy="-1" rx="4" ry="3" fill="#fffdf6" stroke="none"/><ellipse cx="8" cy="-1" rx="4" ry="3" fill="#fffdf6" stroke="none"/>`);
const star = (x: number, y: number) => `<circle cx="${x}" cy="${y}" r="1.500" fill="#fffdf6" stroke="none"/>`;
const NIGHT = "#39427a";
const SNOW = "#f4f8ff";
const MOUNTAIN = "M4 88L50 22L96 88Z";
const SUMMIT = "M50 22L35 43L43 40L50 47L58 40L65 43Z";

export const CLUE_PICTURES: Readonly<Record<ClueName, Picture>> = {
  feather: { things: [], notes: "", ground: all("#cfe0a8") + line("M14 84L18 70M20 86L26 74M78 86L80 72M86 84L92 74", 'stroke="#7da05a"') + at(50, 50, 0.95, 32, FEATHER) },
  // Its nest is empty.
  gone: {
    things: [], notes: "",
    ground:
      all("#dcebf5") + area("M0 66Q50 56 100 66V100H0Z", "#cfe0a8") +
      `<path d="M32 24Q34 10 46 12Q57 15 53 33Q50 44 55 49Q72 42 94 48Q90 70 62 72Q32 72 32 58Q38 44 38 34Q32 32 32 24Z" transform="translate(-6 0)" fill="none" stroke="${INK}" stroke-width="2.500" stroke-dasharray="4 5" stroke-linecap="round"/>` +
      `<path d="M10 66Q50 78 90 66Q88 88 50 90Q12 88 10 66Z" fill="#e2b783" stroke="${INK}" stroke-width="2.500" stroke-linejoin="round"/>` + line("M16 72L30 80M26 72L46 86M44 74L64 86M60 74L78 82M84 71L66 82M66 74L40 86M40 74L22 82", 'stroke-opacity="0.6"'),
  },
  footprint: { things: [], notes: "", ground: all("#d8b48a") + area("M8 80Q30 70 50 82T94 78V100H0V84Z", "#c79c6d") + at(50, 50, 0.95, 14, footprint("#7a4b28")) },
  // Whoever walks in his sleep has stolen nobody.
  asleep: { things: [["badger", 0.46, 0.9, 0.62]], notes: "", ground: all("#cdbfe0") + area("M0 74Q50 66 100 74V100H0Z", "#b08a62") + area("M80 12A15 15 0 1 0 92 34A12 12 0 0 1 80 12Z", "#fff2b0") + line("M52 26H62L52 38H62M38 14H45L38 23H45") },
  "strange tune": { things: [], notes: "", ground: all("#d5eaf3") + [0, 1, 2, 3, 4].map((i) => line(`M0 ${36 + 9 * i}Q25 ${24 + 9 * i} 50 ${36 + 9 * i}T100 ${36 + 9 * i}`, 'stroke-width="1.500" stroke-opacity="0.6"')).join("") + note(20, 58) + at(47, 44, 1, 28, note(0, 14)) + note(76, 72) },
  // To the snowy mountain.
  trail: {
    things: [], notes: "",
    ground:
      all("#dcebf5") + `<g transform="translate(34 -6) scale(0.68)">${area(MOUNTAIN, "#93a3bd")}${area(SUMMIT, SNOW)}</g>` + area("M0 54Q50 46 100 54V100H0Z", "#cfe0a8") + area("M0 76Q26 68 50 78T100 76V100H0Z", "#7fb2d3") +
      at(22, 70, 0.34, 48, FEATHER) + at(45, 62, 0.28, 60, FEATHER) + at(64, 51, 0.23, 40, FEATHER),
  },
  "in the snow": {
    things: [], notes: "",
    ground:
      all("#c3d4ea") + area("M0 52Q50 44 100 52V100H0Z", SNOW) + `<path d="M18 52V32H48V52Z" fill="#cf8f5b" stroke="${INK}" stroke-width="2.500"/><path d="M12 34L33 15L54 34Q48 38 43 34Q38 39 33 34Q28 39 23 34Q17 38 12 34Z" fill="#fff" stroke="${INK}" stroke-width="2.500" stroke-linejoin="round"/><rect x="28" y="38" width="10" height="9" fill="#ffd34d" stroke="${INK}" stroke-width="2"/>` +
      tracks("#7f93b5", [14, 86, 0.2, 70], [33, 74, 0.19, 74], [49, 81, 0.18, 74], [66, 67, 0.17, 70], [80, 72, 0.16, 66]),
  },
  // Nobody has carried her.
  "to the top": {
    things: [], notes: "",
    ground: all(NIGHT) + star(12, 20) + star(24, 40) + star(88, 34) + `<path d="M22 24Q38 4 52 14T86 10" fill="none" stroke="#7fe0b0" stroke-width="9" stroke-linecap="round" stroke-opacity="0.75"/>` + area(MOUNTAIN, "#b9c7e2") + area(SUMMIT, SNOW) + area("M0 86H100V100H0Z", SNOW) +
      tracks("#46557f", [32, 86, 0.18, 30], [48, 78, 0.16, 20], [42, 67, 0.14, -20], [53, 58, 0.12, 10], [48, 48, 0.1, -10], [51, 39, 0.09, 0]),
  },
  // The thieves were only tones.
  masks: { things: [], notes: "", ground: all("#f7e3c0") + line("M0 22Q50 40 100 22") + line("M25 29V38M75 29V38") + mask(25, 46, -8) + mask(75, 46, 8) + note(36, 84) + note(60, 78) + line("M41 59L65 53", 'stroke-width="5"') },
  found: {
    things: [["goose", 0.5, 0.9, 0.72]], notes: "",
    ground: all(NIGHT) + star(12, 14) + star(90, 20) + [["M8 56Q26 8 50 24T94 12V40Q66 34 50 48T8 74Z", "#7fe0b0"], ["M4 40Q30 6 56 14T98 4V18Q70 18 52 28T4 56Z", "#c79be8"]].map(([d, fill]) => `<path d="${d}" fill="${fill}" fill-opacity="0.7" stroke="none"/>`).join("") + area("M0 82Q50 72 100 82V100H0Z", SNOW),
  },
};
