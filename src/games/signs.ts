// The signs for the time of a clap or a tone, the same ones in all games with a beat, see docs/GAMES.md.

import "./signs.css";

export type TimeSign = "too early" | "too late" | "missing" | "too many" | "unsure";

/**
 * Below the note, for a clap which was not right. Each has another shape: the clap itself is a little star, left or right of the
 * place where it should have been, with an arrow to it; an empty ring where none was heard; and the star struck through where none belongs.
 */
export function sign(what: TimeSign, { x, y }: { x: number; y: number }, d: number): SVGSVGElement {
  const svg = shape("svg", { class: `sign sign-${what.replace(" ", "-")}`, viewBox: "-2 -1 4 2", width: 4 * d, height: 2 * d });
  Object.assign(svg.style, { left: `${x - 2 * d}px`, top: `${y - d}px` });
  const star = (at: number) => shape("path", { d: Array.from({ length: 6 }, (_, i) => (i * Math.PI) / 3).map((turn) => `M${(at + 0.2 * Math.cos(turn)).toFixed(2)} ${(0.2 * Math.sin(turn)).toFixed(2)}L${(at + 0.62 * Math.cos(turn)).toFixed(2)} ${(0.62 * Math.sin(turn)).toFixed(2)}`).join("") });
  if (what === "unsure") svg.append(shape("circle", { cx: 0, cy: 0, r: 0.5, "stroke-dasharray": "0.05 0.34" }));
  if (what === "missing") svg.append(shape("circle", { cx: 0, cy: 0, r: 0.55 }));
  if (what === "too many") svg.append(star(0), shape("path", { class: "sign-strike", d: "M-0.75 0.75L0.75 -0.75" }));
  if (what === "too early" || what === "too late") {
    const side = what === "too early" ? -1 : 1;
    // From the clap towards the note.
    svg.append(star(1.25 * side), shape("path", { d: `M${0.45 * side} 0H${-0.35 * side}M${0.02 * side} -0.34L${-0.35 * side} 0L${0.02 * side} 0.34` }));
  }
  return svg;
}

export function shape<Tag extends keyof SVGElementTagNameMap>(tag: Tag, attributes: Record<string, string | number>): SVGElementTagNameMap[Tag] {
  const element = document.createElementNS("http://www.w3.org/2000/svg", tag);
  for (const [name, value] of Object.entries(attributes)) element.setAttribute(name, String(value));
  return element;
}
