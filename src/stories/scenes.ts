// The pictures of the stories: painted animals and things of the game, the fox in one of its poses, and the rest drawn here. Each is 160 wide and 100 high, and
// the ground lies at about 86. What each shows: docs/STORIES.md. Knows no browser.

import type { ThingName } from "../game/things.ts";
import type { Moment } from "./names.ts";

export interface Figure {
  /** A thing, or the fox of the child in this pose, at its most telling moment. */
  readonly what: ThingName | `fox ${"stand" | "listen" | "detective" | "cheer" | "stumble"}`;
  /** Where it stands. */
  readonly x: number;
  readonly y: number;
  /** How high the fox beside it is; so an animal is larger or smaller in its own measure. */
  readonly fox: number;
  /** It looks to the left. */
  readonly turned?: true;
  /** Only its shadow is seen. */
  readonly shadow?: true;
}

export interface Scene {
  /** SVG behind the figures. */
  readonly back: string;
  readonly figures: readonly Figure[];
  /** SVG over them. */
  readonly front?: string;
}

const INK = "#4a3222";
const area = (d: string, fill: string, more = "") => `<path d="${d}" fill="${fill}" ${more}/>`;
const line = (d: string, more = "") => `<path d="${d}" fill="none" stroke="${INK}" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" ${more}/>`;
const outlined = `stroke="${INK}" stroke-width="1.6" stroke-linejoin="round"`;
const at = (x: number, y: number, size: number, turn: number, inner: string) => `<g transform="translate(${x} ${y}) rotate(${turn}) scale(${size})">${inner}</g>`;

/** Under the ground: the wall, some roots from above, stones, and the floor. */
function earth(wall: string, floor: string, root: string): string {
  return `<rect width="160" height="100" fill="${wall}"/>` +
    `<path d="M14 0Q18 12 12 22M16 8Q24 12 25 20M58 0Q56 8 61 15M112 0Q116 9 110 17M113 7Q121 10 123 16M146 0Q143 14 149 26M146 12Q139 16 138 22" fill="none" stroke="${root}" stroke-width="2.2" stroke-linecap="round"/>` +
    area("M0 84Q30 79 62 83T120 82T160 84V100H0Z", floor) +
    [[10, 93, 5], [47, 95, 3.5], [96, 94, 4.5], [141, 93, 6]].map(([x, y, r]) => `<ellipse cx="${x}" cy="${y}" rx="${r}" ry="${0.5 * r}" fill="${root}" fill-opacity="0.45"/>`).join("");
}
const BURROW = earth("#e3c49c", "#c0956a", "#a87c54");
const DUSK = earth("#8d7480", "#6d5561", "#5a4550");
const DARK = earth("#3f3546", "#2e2634", "#574a5e");
const cave = (x: number, y: number, rx: number, ry: number) => `<path d="M${x - rx} ${y}Q${x - rx} ${y - ry} ${x} ${y - ry}T${x + rx} ${y}Z" fill="#4c3a3a"/>`;
/** Sound which comes from there, to the left or to the right. */
const calls = (x: number, y: number, way: 1 | -1, ink = INK) => [6, 12, 18].map((r) => `<path d="M${x + way * r * 0.8} ${y - r * 0.7}Q${x + way * r * 1.25} ${y} ${x + way * r * 0.8} ${y + r * 0.7}" fill="none" stroke="${ink}" stroke-width="2" stroke-linecap="round"/>`).join("");
const bee = (x: number, y: number, size: number, turn = 0) =>
  at(x, y, size, turn, `<ellipse cx="-2" cy="-7" rx="4" ry="6" transform="rotate(-20 -2 -7)" fill="#fffdf6" ${outlined}/><ellipse cx="4" cy="-7" rx="3.500" ry="5.500" transform="rotate(20 4 -7)" fill="#fffdf6" ${outlined}/><ellipse rx="9" ry="6" fill="#ffc93d" ${outlined}/>${line("M-3 -5.500V5.500M2 -5.800V5.800", 'stroke-width="2.600"')}<circle cx="6" cy="-1" r="1.100" fill="${INK}"/>${line("M8 -4L11 -8M-9 0H-12", 'stroke-width="1.200"')}`);
const hum = (d: string) => line(d, 'stroke-width="1.100" stroke-dasharray="1.500 3"');
const eyes = (x: number, y: number, size: number) => at(x, y, size, 0, '<ellipse cx="-6" rx="4.500" ry="6" fill="#fff6cf"/><ellipse cx="6" rx="4.500" ry="6" fill="#fff6cf"/><circle cx="-5" cy="1" r="2.200" fill="#2e2634"/><circle cx="7" cy="1" r="2.200" fill="#2e2634"/>');
const WATER = area("M52 88Q80 84 108 88V100H52Z", "#8fbcd6") + '<path d="M58 93Q64 91 70 93T82 93M84 97Q90 95 96 97" fill="none" stroke="#fffdf6" stroke-width="1.400" stroke-linecap="round"/>';
/** The gap in the ground, for the bridge. */
const GORGE = area("M50 82H110V100H50Z", "#5d463d") + WATER + area("M0 82H48Q56 88 52 100H0Z", "#c0956a") + area("M112 82H160V100H108Q104 88 112 82Z", "#c0956a");
const plank = (x: number, y: number, turn: number) => at(x, y, 1, turn, `<rect x="-5" y="-2" width="10" height="4" rx="1" fill="#cf9a5f" ${outlined}/>`);
const posts = line("M46 84V64M114 84V64", 'stroke-width="3"');
const zs = (x: number, y: number, size: number, ink = INK) => at(x, y, size, 0, `<path d="M0 0H8L0 9H8M13 -13H23L13 -2H23M28 -29H40L28 -15H40" fill="none" stroke="${ink}" stroke-width="2.400" stroke-linecap="round" stroke-linejoin="round"/>`);
/** That of the goose, as in the notebook. */
const footprint = (x: number, y: number, size: number, turn: number, fill: string) => at(x, y, size, turn, `<path d="M-9 34L-34 -12Q-32 -20 -25 -16L-12 -8L-4 -34Q0 -40 4 -34L12 -8L25 -16Q32 -20 34 -12L9 34Q0 40 -9 34Z" fill="${fill}"/>`);
const glass = (x: number, y: number, size: number) => at(x, y, size, 0, `<circle r="30" fill="#fffdf6" fill-opacity="0.28" stroke="${INK}" stroke-width="5"/><path d="M22 22L44 44" stroke="${INK}" stroke-width="9" stroke-linecap="round"/>`);
const DOOR = `<path d="M96 85V46Q96 24 118 24T140 46V85Z" fill="#b5793f" stroke="${INK}" stroke-width="2.400"/>${line("M110 26V84M125 26V84", 'stroke-opacity="0.5"')}<circle cx="133" cy="58" r="2.400" fill="#ffd34d" ${outlined}/><path d="M109 44A9 9 0 0 1 127 44Z" fill="#4c3a3a" ${outlined}/>`;
/** The nightcap of the maze, on the head of the badger who stands there; as high as `tall` for the whole badger. */
const nightcap = (x: number, y: number, tall: number) => {
  const size = tall / 372;
  return at(x - 0.5 * 318 * size, y - 0.992 * tall, size, 0, '<path d="M116 44C100 -2 60 -6 34 40C24 62 26 84 34 98C48 76 60 62 84 58Z" fill="#7d9fc6" stroke="#3f5775" stroke-width="6"/><path d="M112 52C110 8 176 -14 214 18L218 34C180 26 146 34 112 60Z" fill="#7d9fc6" stroke="#3f5775" stroke-width="6"/><path d="M112 58C146 32 182 24 220 34" fill="none" stroke="#fffdf6" stroke-width="15" stroke-linecap="round"/><circle cx="34" cy="106" r="17" fill="#fffdf6" stroke="#3f5775" stroke-width="6"/>');
};
const lantern = (x: number, y: number) => `<circle cx="${x}" cy="${y}" r="20" fill="#ffe9a0" fill-opacity="0.3"/><circle cx="${x}" cy="${y}" r="11" fill="#ffe9a0" fill-opacity="0.45"/>${line(`M${x} 0V${y - 6}`)}<rect x="${x - 4}" y="${y - 6}" width="8" height="11" rx="2" fill="#ffd34d" ${outlined}/>`;
const NEST = `<path d="M96 28Q98 14 110 16Q121 19 117 37Q114 48 119 53Q136 46 146 52Q142 70 126 72Q96 72 96 62Q102 48 102 38Q96 36 96 28Z" fill="none" stroke="${INK}" stroke-width="1.800" stroke-dasharray="3 4" stroke-linecap="round"/><path d="M86 70Q121 80 156 70Q154 88 121 89Q88 88 86 70Z" fill="#e2b783" ${outlined}/>${line("M92 75L104 82M101 76L118 86M116 78L134 86M130 78L146 81M151 74L136 83M136 78L114 86M114 78L98 82", 'stroke-opacity="0.6"')}`;

/** By `nameOfLevel`. A level with a sentence needs both; a test looks. */
export const SCENES: Readonly<Record<string, Readonly<Record<Moment, Scene>>>> = {
  "2-01": {
    before: {
      back: '<rect width="160" height="100" fill="#dcebf5"/>' + area("M0 78Q40 70 80 77T160 76V100H0Z", "#cfe0a8") + '<circle cx="24" cy="20" r="9" fill="#ffe08a"/>',
      figures: [{ what: "burrow", x: 110, y: 88, fox: 52 }, { what: "fox detective", x: 42, y: 90, fox: 46 }],
    },
    after: { back: BURROW, figures: [{ what: "fox stand", x: 58, y: 90, fox: 58 }], front: hum("M160 20Q140 8 128 24T108 38") + hum("M150 70Q132 78 124 62T112 52") + bee(103, 40, 1) + bee(121, 60, 0.85, -12) + bee(136, 27, 0.85, 14) + bee(144, 74, 0.7) + bee(84, 18, 0.65, 10) },
  },
  "2-02": {
    before: { back: DUSK + cave(134, 86, 28, 52), figures: [{ what: "fox listen", x: 48, y: 90, fox: 54 }], front: calls(128, 56, -1, "#fffdf6") },
    after: { back: BURROW, figures: [{ what: "mouse", x: 104, y: 90, fox: 120 }, { what: "fox stand", x: 36, y: 90, fox: 46 }], front: calls(126, 58, 1) },
  },
  "2-03": {
    before: { back: DARK, figures: [], front: eyes(74, 58, 1.1) + eyes(116, 74, 0.55) },
    after: {
      back: BURROW + '<circle cx="104" cy="28" r="44" fill="#fff2b0" fill-opacity="0.5"/><circle cx="104" cy="28" r="27" fill="#fff2b0" fill-opacity="0.7"/>' + line("M104 0V16"),
      figures: [{ what: "star", x: 104, y: 28, fox: 64 }, { what: "fox stand", x: 52, y: 90, fox: 52 }, { what: "mouse", x: 122, y: 90, fox: 52 }],
    },
  },
  "2-04": {
    before: { back: BURROW + GORGE + posts + plank(52, 82, 8) + plank(107, 84, -24) + plank(70, 93, -30) + plank(90, 95, 18), figures: [{ what: "hedgehog", x: 24, y: 84, fox: 56 }, { what: "fox stand", x: 138, y: 84, fox: 44, turned: true }] },
    after: {
      back: BURROW + GORGE + posts + [51, 61, 71, 80, 89, 99, 109].map((x) => plank(x, 82, 0)).join("") + line("M46 66Q80 78 114 66", 'stroke-width="2"'),
      figures: [{ what: "hedgehog", x: 78, y: 81, fox: 56 }, { what: "fox cheer", x: 138, y: 84, fox: 44, turned: true }],
    },
  },
  "2-05": {
    before: { back: BURROW + cave(120, 86, 38, 66), figures: [{ what: "fox listen", x: 42, y: 90, fox: 52 }], front: calls(118, 52, -1, "#fffdf6") },
    after: { back: BURROW, figures: [{ what: "fox stand", x: 108, y: 88, fox: 84, shadow: true }, { what: "fox stand", x: 44, y: 91, fox: 46 }] },
  },
  "2-06": {
    before: {
      back: '<rect width="160" height="100" fill="#dcebf5"/>' + area("M0 62Q50 52 100 60T160 58V100H0Z", "#cfe0a8") + `<path d="M12 60V40H46V60Z" fill="#d98263" ${outlined}/><path d="M7 42L29 24L51 42Z" fill="#a8583f" ${outlined}/><rect x="24" y="47" width="10" height="13" fill="#fff2dc" ${outlined}/>` + area("M46 60Q60 70 84 84L70 92Q50 74 34 60Z", "#ecd9ae"),
      figures: [{ what: "hare", x: 108, y: 90, fox: 52 }], front: line("M72 62H58M74 72H54M70 82H60"),
    },
    after: { back: '<rect width="160" height="100" fill="#dcebf5"/>' + area("M0 76Q50 68 100 76T160 74V100H0Z", "#cfe0a8") + NEST, figures: [{ what: "hare", x: 44, y: 90, fox: 50 }] },
  },
  "2-07": {
    before: { back: BURROW + [[104, 90, 0.1, 70], [120, 86, 0.09, 80], [135, 90, 0.09, 75], [149, 87, 0.08, 80]].map(([x, y, size, turn]) => footprint(x, y, size, turn, "#8a5c38")).join(""), figures: [{ what: "fox detective", x: 54, y: 90, fox: 58 }] },
    after: { back: '<rect width="160" height="100" fill="#d8b48a"/>' + area("M0 74Q40 64 80 74T160 70V100H0Z", "#c79c6d") + footprint(98, 48, 0.8, 14, "#7a4b28"), figures: [{ what: "paw-print", x: 34, y: 62, fox: 60 }], front: glass(98, 46, 1.25) },
  },
  "2-08": {
    before: { back: BURROW, figures: [{ what: "fox listen", x: 54, y: 90, fox: 54 }, { what: "rabbit", x: 108, y: 90, fox: 60, turned: true }], front: line("M84 40Q80 34 84 28M90 38Q88 33 91 29", 'stroke-width="1.800"') },
    after: { back: BURROW, figures: [{ what: "badger", x: 108, y: 86, fox: 60, shadow: true }, { what: "rabbit", x: 22, y: 91, fox: 34 }, { what: "fox stand", x: 52, y: 91, fox: 34 }], front: '<g fill="#3c2c33" fill-opacity="0.55"><ellipse cx="94" cy="87" rx="17" ry="5.500"/><ellipse cx="128" cy="87" rx="17" ry="5.500"/></g>' },
  },
  "2-09": {
    before: { back: BURROW + DOOR, figures: [{ what: "fox listen", x: 52, y: 90, fox: 52 }] },
    after: { back: BURROW + DOOR, figures: [{ what: "fox cheer", x: 46, y: 90, fox: 50 }], front: zs(119, 21, 0.5) },
  },
  "2-10": {
    before: { back: DUSK + lantern(36, 30), figures: [{ what: "badger", x: 100, y: 88, fox: 52 }, { what: "fox stand", x: 38, y: 91, fox: 40 }], front: nightcap(100, 88, 65) + zs(122, 26, 0.6, "#fffdf6") },
    after: { back: earth("#cdbfe0", "#b08a62", "#9a86b4") + `<path d="M66 10A13 13 0 1 0 76 30A11 11 0 0 1 66 10Z" fill="#fff2b0" ${outlined}/>`, figures: [{ what: "badger", x: 92, y: 90, fox: 56 }, { what: "fox cheer", x: 34, y: 91, fox: 44 }], front: nightcap(92, 90, 70) + zs(116, 30, 0.7) },
  },
};
