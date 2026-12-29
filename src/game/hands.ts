// The two hands of the child as it sees them on the keys: from above, the thumbs inside. The finger to use is painted like the
// fox, stretched out, and carries its number (DESIGN.md, section 7). Our own drawing, in the ink and the washes of the fox.

import { addTo } from "../dom.ts";
import type { Hand } from "../music/abc.ts";
import "./hands.css";

type Dot = readonly [x: number, y: number];
interface Limb {
  from: Dot;
  to: Dot;
  /** How thick it is at both ends. */
  thick: readonly [from: number, to: number];
}

/** The right hand, in a picture of 100 by 124; the left one is its mirror. Short and round, as those of a child. From the thumb on. */
const FINGERS: readonly Limb[] = [
  { from: [40, 87], to: [14.5, 62], thick: [10, 7.2] },
  { from: [39.5, 68], to: [32, 33], thick: [8.2, 6.9] },
  { from: [53, 65], to: [51.5, 23.5], thick: [8.4, 7.1] },
  { from: [66, 67], to: [70, 30.5], thick: [8.2, 6.8] },
  { from: [77, 74], to: [87, 45.5], thick: [7.3, 6] },
];
/** So much longer the finger is which plays. */
const STRETCHED = 5;
const PALM = "M31 72C32 62 46 58 58 58C72 58 84 64 84.500 75C85 87 78 97 74.500 104V114H41V105C35 98 30 86 31 72Z";
const CUFF = "M36.500 107C48 103.500 68 103.500 79 107L80.500 122C66 125.500 49 125.500 35 122Z";
const STRIPES = ["M48 104.700L47 124L56 124.600L56.300 104.300Z", "M66 104.500L67.500 124.300L76.500 123L74.500 105.700Z"];

/** Around both ends, with straight sides. */
function outline({ from: [ax, ay], to: [bx, by], thick: [a, b] }: Limb, less = 0): string {
  const [dx, dy] = [bx - ax, by - ay];
  const length = Math.hypot(dx, dy);
  const lean = Math.asin((a - b) / length);
  const along = Math.atan2(dy, dx);
  const at = ([x, y]: Dot, radius: number, turn: number) => `${(x + (radius - less) * Math.cos(along + turn)).toFixed(1)} ${(y + (radius - less) * Math.sin(along + turn)).toFixed(1)}`;
  const side = Math.PI / 2 - lean;
  return `M${at([ax, ay], a, side)}L${at([bx, by], b, side)}A${b - less} ${b - less} 0 0 0 ${at([bx, by], b, -side)}L${at([ax, ay], a, -side)}A${a - less} ${a - less} 0 0 0 ${at([ax, ay], a, side)}Z`;
}

const stretched = ({ from, to, thick }: Limb): Limb => {
  const length = Math.hypot(to[0] - from[0], to[1] - from[1]);
  return { from, to: [to[0] + ((to[0] - from[0]) / length) * STRETCHED, to[1] + ((to[1] - from[1]) / length) * STRETCHED], thick };
};

function nail({ from, to, thick: [, r] }: Limb): string {
  const turn = (Math.atan2(to[1] - from[1], to[0] - from[0]) * 180) / Math.PI + 90;
  return `<path class="hand-nail" transform="translate(${to[0]} ${to[1]}) rotate(${turn.toFixed(0)}) scale(${(r / 7).toFixed(2)})" d="M-3.200 2.500C-3.600 -1.500 -2.500 -4.600 0 -4.600C2.500 -4.600 3.600 -1.500 3.200 2.500C1.500 3.600 -1.500 3.600 -3.200 2.500Z"/>`;
}

/** Two short lines over the joint in the middle. */
function joint({ from, to }: Limb): string {
  const at = (part: number) => [from[0] + part * (to[0] - from[0]), from[1] + part * (to[1] - from[1])];
  const turn = (Math.atan2(to[1] - from[1], to[0] - from[0]) * 180) / Math.PI + 90;
  const [x, y] = at(0.5);
  return `<path class="hand-line" transform="translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${turn.toFixed(0)})" d="M-3 0Q0 -1.700 3 0M-2 2.600Q0 1.400 2 2.600"/>`;
}

let count = 0;

export interface HandPicture {
  element: HTMLElement;
  /** Which fingers are to be used now, as numbers from 1, the thumb. */
  point(fingers: readonly number[]): void;
}

/** `rests`: the song has nothing for this hand. */
export function createHand(hand: Hand, rests = false): HandPicture {
  const element = document.createElement("div");
  element.className = `hand hand-${hand}${rests ? " hand-rests" : ""}`;
  element.setAttribute("aria-hidden", "true");
  let shown = "";

  function point(fingers: readonly number[]): void {
    const now = fingers.join();
    if (shown === now && element.childElementCount > 0) return;
    shown = now;
    const limbs = FINGERS.map((limb, i) => (fingers.includes(i + 1) ? stretched(limb) : limb));
    const isUsed = (i: number) => fingers.includes(i + 1);
    const id = count++;
    const [blur, paper] = [`hand-blur-${id}`, `hand-paper-${id}`];
    // The filters: a wash has soft edges, the line of a pen is a little uneven, and the paint has spots on grainy paper.
    // First all the ink, then the paint over it: so there are no lines where the fingers grow out of the hand.
    const shapes = [PALM, ...limbs.map((limb) => outline(limb))];
    const badges = limbs.flatMap(({ to: [x, y] }, i) =>
      isUsed(i) ? [`<circle class="hand-badge" cx="${x}" cy="${y}" r="11.500"/><text class="hand-number" x="${hand === "left" ? -x : x}" y="${y + 5.9}"${hand === "left" ? ' transform="scale(-1 1)"' : ""}>${i + 1}</text>`] : []);
    element.innerHTML = `<svg viewBox="0 0 100 126"><defs><filter id="${blur}" x="-10%" y="-10%" width="120%" height="120%"><feGaussianBlur stdDeviation="1.300"/></filter>
<filter id="${paper}" x="-5%" y="-5%" width="110%" height="110%"><feTurbulence type="fractalNoise" baseFrequency="0.06" numOctaves="2" seed="4" result="grain"/><feDisplacementMap in="SourceGraphic" in2="grain" scale="2.200" xChannelSelector="R" yChannelSelector="G" result="drawn"/><feColorMatrix in="grain" type="matrix" values="0 0 0 0 0.85 0 0 0 0 0.45 0 0 0 0 0.28 0.9 0 0 0 -0.4" result="spots"/><feComposite in="spots" in2="drawn" operator="in" result="stains"/><feMerge><feMergeNode in="drawn"/><feMergeNode in="stains"/></feMerge></filter></defs>
<g filter="url(#${paper})"><g class="hand-ink">${shapes.map((d) => `<path d="${d}"/>`).join("")}</g>
<g class="hand-edge">${shapes.map((d, i) => `<path${i > 0 && isUsed(i - 1) ? ' class="hand-used"' : ""} d="${d}"/>`).join("")}</g>
<g class="hand-wash" filter="url(#${blur})"><ellipse cx="57" cy="79" rx="20" ry="16"/>${limbs.map((limb, i) => `<path${isUsed(i) ? ' class="hand-used"' : ""} d="${outline(limb, 2.6)}"/>`).join("")}</g>
${limbs.map((limb, i) => joint(limb) + (isUsed(i) ? "" : nail(limb))).join("")}
<path class="hand-line" d="M44 72Q46.500 69.500 49 72M57 70.500Q59.500 68 62 70.500M69 73.500Q71.500 71 74 74M37 92Q42 90 44 84"/>
<path class="hand-cuff" d="${CUFF}"/>${STRIPES.map((d) => `<path class="hand-stripe" d="${d}"/>`).join("")}<path class="hand-hem" d="${CUFF}"/></g>
${badges.join("")}</svg>`;
  }
  point([]);
  return { element, point };
}

/** For whoever cannot see which side it is. */
export function addHands(parent: HTMLElement, resting: readonly Hand[] = []): Record<Hand, HandPicture> {
  const both = addTo(parent, "div", "", "hands");
  const hands = { left: createHand("left", resting.includes("left")), right: createHand("right", resting.includes("right")) };
  both.append(hands.left.element, hands.right.element);
  return hands;
}
