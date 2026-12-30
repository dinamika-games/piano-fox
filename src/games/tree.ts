// The tree of "Climbing tree", drawn by us in code as the hands and the keys are: a trunk at the right edge, its crown, a bough on which the fox
// gets when it is up, and at the top a twig with a flower for each climb, which becomes an apple. All behind the notes is pale. Knows no
// browser but for `shape`.

import type { Point } from "../game/foxactor.ts";
import { shape } from "../game/shape.ts";
import { randomNumbers } from "./seed.ts";

export interface TreePlan {
  width: number;
  height: number;
  /** The trunk goes down to here. */
  foot: number;
  /** Where the fox stands on the bough. */
  perch: Point;
  /** The flowers and apples, in one row, and how large each is. */
  fruits: readonly Point[];
  fruit: number;
}

/** Wavy, as drawn by hand: a closed line around a middle. */
function cloud({ x, y }: Point, wide: number, tall: number, bumps: number, random: () => number): string {
  const at = (i: number) => {
    const angle = (2 * Math.PI * i) / bumps;
    const far = 0.9 + 0.2 * random();
    return { x: x + Math.cos(angle) * wide * far, y: y + Math.sin(angle) * tall * far };
  };
  const points = Array.from({ length: bumps }, (_, i) => at(i));
  const round = (value: number) => value.toFixed(1);
  return `M${round(points[0].x)} ${round(points[0].y)}${points
    .map((from, i) => {
      const to = points[(i + 1) % bumps];
      const radius = 0.56 * Math.hypot(to.x - from.x, to.y - from.y);
      return `A${round(radius)} ${round(radius)} 0 0 1 ${round(to.x)} ${round(to.y)}`;
    })
    .join("")}Z`;
}

export function treePicture({ width, height, foot, perch, fruits, fruit }: TreePlan): SVGSVGElement {
  const random = randomNumbers(7);
  const svg = shape("svg", { class: "climbing-tree", viewBox: `0 0 ${width} ${height}`, width, height, "aria-hidden": "true" });
  const thick = Math.min(0.075 * width, 90);
  const leaf = Math.max(26, 0.1 * Math.min(width, height));
  const left = width - thick;
  const leaves = (name: string, x: number, y: number, size: number) => svg.append(shape("path", { class: name, d: cloud({ x, y }, 1.5 * size, size, 11, random) }));
  leaves("climbing-leaves-far", width - 1.6 * leaf, perch.y - 0.8 * leaf, 1.5 * leaf);
  svg.append(
    shape("path", { class: "climbing-bark", d: `M${left - 0.5 * thick} ${foot + 6}Q${left + 0.1 * thick} ${foot - 0.8 * thick} ${left + 0.1 * thick} ${foot - 2.4 * thick}L${left + 0.3 * thick} -10H${width + 20}V${foot + 6}Z` }),
    shape("path", { class: "climbing-grain", d: `M${left + 0.5 * thick} ${foot - 0.7 * thick}q${0.1 * thick} ${-thick} 0 ${-2 * thick}M${left + 0.72 * thick} ${foot - 2.2 * thick}q${-0.1 * thick} ${-thick} 0 ${-1.6 * thick}` }),
  );
  const [from, thin] = [fruits[0].x - 1.2 * fruit, Math.max(4, 0.13 * thick)];
  // The twig with the flowers, and the bough for the fox.
  const twig = fruits[0].y + 0.62 * fruit;
  svg.append(shape("path", { class: "climbing-bark", d: `M${left + 0.4 * thick} ${twig + 2.4 * thin}Q${(from + left) / 2} ${twig + 0.3 * thin} ${from} ${twig}Q${(from + left) / 2} ${twig - 0.8 * thin} ${left + 0.4 * thick} ${twig - 0.4 * thin}Z` }));
  const end = perch.x - 1.1 * leaf;
  svg.append(shape("path", { class: "climbing-bark", d: `M${left + 0.4 * thick} ${perch.y + 3.2 * thin}Q${perch.x} ${perch.y + 1.5 * thin} ${end} ${perch.y + 0.6 * thin}Q${perch.x} ${perch.y - 0.4 * thin} ${left + 0.4 * thick} ${perch.y - 0.6 * thin}Z` }));
  leaves("climbing-leaves", end, perch.y + 0.5 * thin, 0.3 * leaf);
  leaves("climbing-leaves", from, twig, 0.24 * leaf);
  leaves("climbing-leaves", width - 0.2 * leaf, perch.y - 0.7 * leaf, 0.7 * leaf);
  leaves("climbing-leaves", width - 0.1 * leaf, perch.y + 0.9 * leaf, 0.55 * leaf);
  return svg;
}

/** 20 wide and high; their middle is that of the picture. */
const FLOWER = `<g class="climbing-flower">${[0, 72, 144, 216, 288].map((turn) => `<ellipse cx="0" cy="-5" rx="3.3" ry="4.3" transform="rotate(${turn})"/>`).join("")}<circle class="climbing-flower-middle" r="2.300"/></g>`;
const APPLE = '<path class="climbing-apple" d="M0 -5C-3 -8 -9 -6.500 -9 0C-9 5.500 -4.500 9.500 -1.500 9C-0.500 8.700 0.500 8.700 1.500 9C4.500 9.500 9 5.500 9 0C9 -6.500 3 -8 0 -5Z"/><path class="climbing-stalk" d="M0 -5Q0 -8 1.500 -10"/><path class="climbing-leaf" d="M1 -7.500Q4 -12 9 -9.500Q6 -5.500 1 -7.500Z"/><path class="climbing-shine" d="M-5.800 -1.500Q-5.500 -4 -3.500 -4.600"/>';

export function fruitPicture(isRipe: boolean, { x, y }: Point, size: number): SVGSVGElement {
  const svg = shape("svg", { class: "climbing-fruit", viewBox: "-11 -12 22 23", width: 1.1 * size, height: 1.15 * size, "aria-hidden": "true" });
  svg.innerHTML = isRipe ? APPLE : FLOWER;
  Object.assign(svg.style, { left: `${x - 0.55 * size}px`, top: `${y - 0.6 * size}px` });
  return svg;
}
