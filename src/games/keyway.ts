// The way on the keys for "Climbing tree": from the key on which the fox stands, one hop to each next key of the scale, up to the asked one. And
// where a climb begins: the first key. It stands where the picture of the keys always stands (`helpplan.ts`), and looks the same; when that is
// due, this one goes.

import { layKeys } from "../game/pianokeys.ts";
import { PianoPicture } from "../game/pianopicture.ts";
import { shape } from "../game/shape.ts";
import type { Stage } from "../game/stage.ts";

export type KeyWay =
  /** Here it begins. */
  | { start: number }
  /** All keys on which one hops, with the first and the last; one alone: the same again. */
  | { hops: readonly number[] };

/** Of the height of the large keys: where the paw stands on a white key and on a black one, and how high a hop is. */
const ON_WHITE = 0.76;
const ON_BLACK = 0.3;
const HOP = 0.3;

export class KeyWayView {
  private readonly stage: Stage;
  private readonly element = document.createElement("div");
  private readonly picture = new PianoPicture();
  private readonly hops = shape("svg", { class: "climbing-hops", "aria-hidden": "true" });
  private way: KeyWay | undefined;

  constructor(stage: Stage) {
    this.stage = stage;
    this.element.className = "climbing-keys";
    this.element.append(this.picture.element, this.hops);
    stage.help.append(this.element);
    this.place();
  }

  place(): void {
    const { helpPlan, helpRange } = this.stage;
    if (helpRange !== undefined) this.picture.draw({ ...helpPlan, ...helpRange });
    this.show(this.way);
  }

  show(way: KeyWay | undefined): void {
    this.way = way;
    this.element.hidden = way === undefined;
    this.hops.replaceChildren();
    if (way === undefined) return;
    const isStart = "start" in way;
    this.picture.show({ now: isStart ? [{ key: way.start }] : [], others: isStart ? [] : [way.hops[0]] });
    const { helpPlan: { keys }, helpRange } = this.stage;
    if (isStart || keys === undefined || helpRange === undefined) return;
    const laid = layKeys(helpRange.from, helpRange.to);
    const one = keys.width / laid.whites;
    const points = way.hops.flatMap((key) => {
      const at = laid.keys.find((each) => each.key === key);
      return at === undefined ? [] : [{ x: keys.x + (at.left + at.width / 2) * one, y: keys.y + (at.black ? ON_BLACK : ON_WHITE) * keys.height }];
    });
    const [first] = points;
    if (first === undefined) return;
    const up = HOP * keys.height;
    // The same again: up, and back to the same key.
    const legs = points.length === 1 ? [[{ x: first.x - 0.3 * one, y: first.y }, { x: first.x + 0.3 * one, y: first.y }]] : points.slice(1).map((to, i) => [points[i], to]);
    const line = legs.map(([from, to]) => `M${from.x} ${from.y}Q${(from.x + to.x) / 2} ${Math.min(from.y, to.y) - 2 * up} ${to.x} ${to.y}`).join("");
    const [from, to] = legs[legs.length - 1];
    const [size, side] = [Math.min(0.24 * one, 9), Math.sign(to.x - from.x)];
    const tip = `M${to.x - side * 1.5 * size} ${to.y - 0.9 * size}L${to.x} ${to.y}L${to.x + side * 0.4 * size} ${to.y - 1.6 * size}`;
    // Twice: a pale edge, so that one sees it on black keys as well.
    this.hops.append(shape("path", { class: "climbing-hop-edge", d: line + tip }), shape("path", { class: "climbing-hop", d: line }), shape("path", { class: "climbing-hop-tip", d: tip }));
  }
}
