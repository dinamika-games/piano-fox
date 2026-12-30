// "The sledge ride" (DESIGN.md, section 3, "The big adventures"): the last concert of the village. The mother of the fox and the mouse ride down through the
// village at night, on the snow between the two staffs, and follow the tracks of the goose. With each phrase somebody wakes up, and in the light of
// all the windows one sees at the end where the tracks lead. Why so, and why all dance the can-can then: docs/GAMES.md.

import { wantsLessMotion } from "../game/foxpictures.ts";
import type { Game, GameKind } from "../game/game.ts";
import type { Part } from "../game/rules.ts";
import { shape } from "../game/shape.ts";
import type { Stage } from "../game/stage.ts";
import { createThing, placeThing, type ThingName, THINGS } from "../game/things.ts";
import type { Song } from "../music/song.ts";
import { adventureOver, type End, type Scene, STANDS, type Stretch } from "./adventure.ts";
import { concert, type Front } from "./concert.ts";
import { rowInFront } from "./friends.ts";
import { MOTHER, RISES, riseAt, SEAT, type Slope, slopeOf, startsOf } from "./slope.ts";
import { gapsBetween, type Lane } from "./stretches.ts";
import "./sledge.css";

/** In units of the lane. */
const MOUSE = 0.8;
/** On the sledge, from its middle. */
const SITS = { mother: -0.4, mouse: 0.82 } as const;
/** After a mistake, the sledge slides so far into a heap of snow. */
const SLIDES = 1.2;
/** How far from the right end of the lane the sledge has to stop, and where the house stands. */
const FROM_END = 1.1;
/** In distances of the lines: what a sign of the time needs. */
const SIGN = 1.2;
/** Between two tracks of the goose. */
const STEP = 0.85;
/** Of the height of the screen: from where on the village is shown at the end, if the words stand above it. */
const VILLAGE_UPRIGHT = 0.42;
/** The row in front, as in `friends.ts` and `concert.ts`; the mother looks over the rabbit, and is a little smaller, or she would not fit in. `kicks`: to which side the leg flies, so that it hides no face. */
const ROW = [
  { name: "mouse", at: 0.1, kicks: 1 },
  { name: "hare", at: 0.27, kicks: 1 },
  { name: "fox-mother", at: 0.625, kicks: 1 },
  { name: "fox", at: 0.5, kicks: 1 },
  { name: "rabbit", at: 0.75, kicks: 1 },
  { name: "hedgehog", at: 0.91, kicks: -1 },
] as const;
const MOTHER_IN_FRONT = 0.8;

const THINGS_HERE: readonly ThingName[] = ["fox-mother", "mouse"];

export const sledgeIn = (song: Song): GameKind => {
  const kind = concert(song.phrases.length);
  return {
    ...kind,
    things: THINGS_HERE,
    large: { movements: kind.large!.movements, things: [...kind.large!.things, "fox-mother"] },
    make: (stage) => sledgeOver(stage, song),
  };
};

type Name = "fir" | "snowman" | "fence" | "lantern" | "cottage" | "wheel" | "sacks";
/** In the order of the song. `name`: no class of another adventure, nor `lane`. `bumps`: how high, in units. `stands`: what stands beside the way, in turn. */
const SCENES: readonly { name: string; bumps: number; stands: readonly Name[]; hasBrook?: true }[] = [
  { name: "hill", bumps: 0.08, stands: ["fir", "snowman"] },
  { name: "bumps", bumps: 0.26, stands: ["fence", "fir"] },
  { name: "cottages", bumps: 0.12, stands: ["cottage", "lantern"] },
  { name: "mill", bumps: 0.16, stands: ["wheel", "sacks"] },
  { name: "leap", bumps: 0.08, stands: ["fir", "lantern"], hasBrook: true },
];

/** In units of the lane, from the foot; `size`: how wide and how high. */
const PICTURES: Readonly<Record<Name, { size: readonly [number, number]; svg: string }>> = {
  fir: { size: [1.1, 1.6], svg: '<path class="sledge-wood" d="M-.1 0V-.3H.1V0Z"/><path class="sledge-fir" d="M-.55 -.2L-.2 -.75H-.4L-.12 -1.15H-.27L0 -1.6L.27 -1.15H.12L.4 -.75H.2L.55 -.2Z"/><path class="sledge-cap" d="M-.17 -1.32L0 -1.6L.17 -1.32Q.05 -1.24 0 -1.3Q-.08 -1.22 -.17 -1.32ZM-.4 -.75L-.2 -.98Q0 -.86 .2 -.98L.4 -.75Q.2 -.66 0 -.76Q-.2 -.66 -.4 -.75Z"/>' },
  snowman: { size: [1, 1.5], svg: '<circle class="sledge-cap" cy="-.36" r=".38"/><circle class="sledge-cap" cy="-.94" r=".27"/><path class="sledge-line" d="M.3 -.55L.5 -.8M-.3 -.55L-.5 -.7"/><path class="sledge-dots" d="M-.09 -1h.01M.1 -1h.01M0 -.5h.01M0 -.28h.01"/><path class="sledge-carrot" d="M.02 -.94L.3 -.88L.02 -.85Z"/><g class="sledge-hops"><path class="sledge-hat" d="M-.3 -1.16H.3M-.19 -1.16V-1.48H.19V-1.16Z"/></g>' },
  fence: { size: [1.2, 0.8], svg: '<path class="sledge-wood" d="M-.55 -.5H.55V-.38H-.55ZM-.45 0V-.7H-.29V0ZM-.08 0V-.7H.08V0ZM.29 0V-.7H.45V0Z"/><path class="sledge-cap" d="M-.5 -.68Q-.37 -.88 -.24 -.68ZM-.13 -.68Q0 -.88 .13 -.68ZM.24 -.68Q.37 -.88 .5 -.68Z"/>' },
  lantern: { size: [0.7, 1.6], svg: '<path class="sledge-line" d="M0 0V-1.05"/><path class="sledge-light" d="M-.2 -1.4H.2L.14 -1H-.14Z"/><path class="sledge-cap" d="M-.27 -1.38Q0 -1.72 .27 -1.38Z"/><path class="sledge-rays" d="M-.27 -1.2H-.38M.27 -1.2H.38"/>' },
  cottage: { size: [1.3, 1.5], svg: '<path class="sledge-wall" d="M-.5 0V-.8H.5V0Z"/><path class="sledge-roof" d="M-.65 -.75L0 -1.35L.65 -.75Z"/><path class="sledge-cap" d="M-.65 -.75L0 -1.42L.65 -.75Q.5 -.72 .42 -.86L0 -1.2L-.42 -.86Q-.5 -.72 -.65 -.75Z"/><path class="sledge-light" d="M-.32 -.6H-.06V-.32H-.32Z"/><path class="sledge-wood" d="M.12 0V-.55H.36V0Z"/>' },
  wheel: { size: [1.4, 1.5], svg: '<g class="sledge-turns"><circle class="sledge-rim" cy="-.75" r=".56"/><path class="sledge-line" d="M0 -.19V-1.31M-.56 -.75H.56M-.4 -.35L.4 -1.15M-.4 -1.15L.4 -.35"/></g><path class="sledge-cap" d="M-.5 -1.08Q-.3 -1.5 0 -1.42Q.32 -1.5 .5 -1.08Q.3 -1.34 0 -1.26Q-.3 -1.34 -.5 -1.08ZM-.5 -.46L-.44 -.12L-.36 -.36L-.28 -.05L-.2 -.28ZM.5 -.46L.44 -.16L.36 -.36L.28 -.08L.2 -.28Z"/>' },
  sacks: { size: [1.2, 1], svg: '<path class="sledge-sack" d="M-.55 0Q-.66 -.4 -.36 -.6L-.42 -.76H-.14L-.2 -.6Q.08 -.4 -.02 0ZM.02 0Q-.06 -.36 .2 -.5L.15 -.65H.42L.36 -.5Q.64 -.36 .56 0Z"/><path class="sledge-line" d="M-.36 -.6H-.2M.2 -.5H.36"/>' },
};

/** The sledge itself: from its middle, on the snow. */
const SLEDGE = `<path class="sledge-runner" d="M-1.3 -.04H1.15Q1.55 -.06 1.45 -.5M-.95 -.04V-${SEAT}M.05 -.04V-${SEAT}M.95 -.04V-${SEAT}"/><path class="sledge-seat" d="M-1.3 -${SEAT + 0.08}H1.2V-${SEAT - 0.06}H-1.3Z"/>`;
/** What flies up behind it when the mother pushes. */
const PUFF = '<path class="sledge-puff" d="M-1.45 -.1Q-1.75 -.2 -1.6 -.32M-1.55 -.02Q-2 -.05 -1.95 -.25"/>';
const CAPS = `<path class="sledge-cap" d="M-.44 -${SEAT + 1.06}Q-.44 -${SEAT + 1.42} -.05 -${SEAT + 1.46}Q.34 -${SEAT + 1.42} .3 -${SEAT + 1.02}Q-.06 -${SEAT + 1.18} -.44 -${SEAT + 1.06}Z"/><path class="sledge-cap" d="M.58 -${SEAT + 0.6}Q.6 -${SEAT + 0.9} .86 -${SEAT + 0.9}Q1.1 -${SEAT + 0.88} 1.1 -${SEAT + 0.56}Q.86 -${SEAT + 0.7} .58 -${SEAT + 0.6}Z"/>`;
const HEAP = '<path class="sledge-cap" d="M-1.9 .06Q-1.75 -.7 -1.2 -.85Q-1 -1.6 -.35 -1.5Q.1 -1.95 .55 -1.4Q1.2 -1.45 1.3 -.75Q1.85 -.6 1.95 .06Z"/><path class="sledge-shade" d="M-1.1 -.45Q-.8 -.75 -.4 -.6M.3 -.95Q.6 -1.15 .9 -.85"/>';

function sledgeOver(stage: Stage, song: Song): Game {
  const { element: screen } = stage;
  screen.classList.add("sledge");
  const mouse = createThing("mouse", { x: 0, y: 0 }, stage.foxSize);
  const wears = document.createElement("div");
  wears.className = "sledge-wears";
  const svgOf = (className: string, inner: string) => {
    const svg = shape("svg", { class: className, viewBox: "0 0 1 1" });
    svg.innerHTML = inner;
    return svg;
  };
  // The heap is before them all, and they come out of it.
  wears.append(svgOf("sledge-under", `${SLEDGE}${PUFF}`), mouse, svgOf("sledge-caps", CAPS), svgOf("sledge-buries", HEAP));
  const slopes = new WeakMap<Stretch, Slope>();
  /** The starts of the notes of each hand in this try. */
  let starts: Record<"left" | "right", readonly number[]> = { left: [], right: [] };
  let part: Part | undefined;
  let shown = "";

  const stopOf = (x: number, { left, right, unit }: Lane) => Math.max(left, Math.min(x + SLIDES * unit, right - (FROM_END + 1) * unit));

  const scenes = SCENES.map(({ name, bumps, stands, hasBrook }): Scene => {
    const slopeOn = (stretch: Stretch) => {
      const slope = slopes.get(stretch) ?? slopeOf(stretch.lane, stretch.notes, bumps, hasBrook);
      slopes.set(stretch, slope);
      return slope;
    };
    /** Of the lane where the last mistake was. */
    let slopeAt: (x: number) => number = () => 0;
    return {
      name: `night adventure-${name}`,
      hop: 0,
      way: (stretch) => slopeOn(stretch).way,
      // It slides on, as the snow is smooth, and is stopped there.
      astray: (x, stretch) => ({ x: stopOf(x, stretch.lane), way: slopeOn(stretch).way }),
      draw(stretch) {
        const { lane, notes, isEnd } = stretch;
        const { right, bottom, unit, d } = lane;
        const slope = slopeOn(stretch);
        slopeAt = slope.snow;
        placeThing(mouse, "mouse", { x: SITS.mouse * unit, y: 0 }, (MOUSE * unit) / THINGS.mouse.size[1]);
        const ends = isEnd ? right - 2 * FROM_END * unit : right;
        const tall = (x: number) => (bottom - lane.top) / unit - STANDS - slope.snow(x);
        const widest = Math.max(...stands.map((one) => PICTURES[one].size[0]));
        const places = gapsBetween(notes, widest * unit, SIGN * d).filter((x) => x < ends - 0.5 * widest * unit && (slope.brook === undefined || x < slope.brook.from - 0.5 * unit || x > slope.brook.to + 0.5 * unit));
        const picture = shape("svg", { class: "sledge-svg", width: 1, height: 1 });
        picture.append(
          ...places.map((x, i) => {
            const { size: [, high], svg } = PICTURES[stands[i % stands.length]];
            return placed(x, bottom - (STANDS + slope.snow(x) - 0.06) * unit, Math.min(1, tall(x) / high) * unit, svg);
          }),
          snowOf(lane, slope), tracksOf(lane, slope, ends),
        );
        return [picture];
      },
      startle(x, lane, [picture]) {
        screen.classList.add("sledge-stuck", "sledge-capped");
        picture.classList.add("sledge-jolts");
        const stop = stopOf(x, lane);
        // It stays there when they have come out of it.
        const heap = shape("svg", { class: "sledge-svg sledge-heap", width: 1, height: 1 });
        heap.append(placed(stop, lane.bottom - (STANDS + slopeAt(stop)) * lane.unit, 0.8 * lane.unit, HEAP));
        return [heap];
      },
    };
  });

  function front(): Front {
    const { width, height } = stage.size;
    const { y, size } = rowInFront(stage.size);
    const top = width < height ? VILLAGE_UPRIGHT * height : (stage.plan?.bar ?? 0) + 0.02 * height;
    const free = { width: 0.92 * width, height: y - 1.08 * size - top };
    const scale = Math.min(free.width / 300, free.height / 100);
    const picture = village();
    Object.assign(picture.style, { left: `${(width - 300 * scale) / 2}px`, top: `${top + (free.height - 100 * scale) / 2}px`, width: `${300 * scale}px`, height: `${100 * scale}px` });
    const mother = createThing("fox-mother", { x: ROW[2].at * width, y }, MOTHER_IN_FRONT * size, "sledge-dances");
    const skirts = ROW.map(({ name, at, kicks }) => {
      const tall = (name === "fox" ? 1 : THINGS[name].size[1] * (name === "fox-mother" ? MOTHER_IN_FRONT : 1)) * size;
      return dress(at * width, y, tall, kicks, name === "fox");
    });
    return { on: [picture, skirts[2], mother, ...skirts.filter((_, i) => i !== 2)], higher: {} };
  }

  const adventure = adventureOver(stage, song, { guest: "fox-mother", along: "mouse", tall: MOTHER, between: true, tilts: true, scenes, wears, front, end: houseOf });
  return {
    ...adventure,
    begin(next) {
      part = next;
      const { notes } = next.passage;
      starts = { left: startsOf(notes, "left"), right: startsOf(notes, "right") };
      screen.classList.remove("sledge-stuck");
      if (next.do === "hear") screen.classList.remove("sledge-capped");
      adventure.begin?.(next);
    },
    hear(event) {
      // The cap falls off with the first right note.
      if (event.what === "verdict" && event.how === "right") screen.classList.remove("sledge-capped");
      adventure.hear?.(event);
    },
    draw(moment) {
      adventure.draw?.(moment);
      const { beat, isWaiting } = moment;
      const isResting = part === undefined || beat === undefined || isWaiting || screen.classList.contains("sledge-stuck") || wantsLessMotion();
      const [left, right] = isResting ? [0, 0] : [riseAt(starts.left, beat), riseAt(starts.right, beat)];
      const now = `${left.toFixed(1)} ${right.toFixed(1)}`;
      if (now === shown) return;
      shown = now;
      const guest = wears.parentElement;
      guest?.style.setProperty("--mother", `${(-RISES * left).toFixed(3)}em`);
      guest?.style.setProperty("--mouse", `${(-2 * RISES * right).toFixed(3)}em`);
      guest?.classList.toggle("sledge-pushes", left > 0.3);
    },
  };
}

function placed(x: number, y: number, size: number, inner: string): SVGGElement {
  const group = shape("g", { class: "sledge-drawing", transform: `translate(${x.toFixed(1)} ${y.toFixed(1)}) scale(${size.toFixed(2)})` });
  group.innerHTML = inner;
  return group;
}

/** The snow below the way, with a hole where the brook is. */
function snowOf({ left, right, bottom, unit }: Lane, { snow, brook }: Slope): SVGGElement {
  const group = shape("g", {});
  const at = (x: number) => `${x.toFixed(1)} ${(bottom - (STANDS + snow(x)) * unit).toFixed(1)}`;
  const bank = (from: number, to: number) => {
    const steps = Math.max(1, Math.round((to - from) / (0.25 * unit)));
    const points = Array.from({ length: steps + 1 }, (_, i) => at(from + ((to - from) * i) / steps));
    group.append(shape("path", { class: "sledge-snow", d: `M${from.toFixed(1)} ${bottom}L${points.join("L")}L${to.toFixed(1)} ${bottom}Z` }), shape("path", { class: "sledge-edge", d: `M${points.join("L")}` }));
  };
  if (brook !== undefined) {
    const water = bottom - 0.02 * unit;
    group.append(shape("rect", { class: "sledge-water", x: brook.from, y: water - 0.3 * unit, width: brook.to - brook.from, height: 0.3 * unit }));
    bank(left, brook.from);
    bank(brook.to, right);
  } else bank(left, right);
  return group;
}

/** Three toes with a web between them. The heel is broad: with a pointed one, it looked like an arrow back. */
const TRACK = "M.02 -.1Q-.1 0 .02 .1L.17 .17Q.28 .18 .23 .09Q.38 .07 .38 0T.23 -.09Q.28 -.18 .17 -.17Z";
/** Those of the goose, beside the way: she has gone here alone. */
function tracksOf({ left, bottom, unit }: Lane, { snow, brook }: Slope, end: number): SVGGElement {
  const group = shape("g", { class: "sledge-tracks" });
  for (let x = left + 0.5 * unit, i = 0; x < end; x += STEP * unit, i += 1) {
    if (brook !== undefined && x > brook.from - 0.3 * unit && x < brook.to + 0.1 * unit) continue;
    const y = Math.min(bottom - 0.08 * unit, bottom - (STANDS + snow(x) - (i % 2 === 0 ? 0.18 : 0.36)) * unit);
    group.append(shape("path", { d: TRACK, transform: `translate(${x.toFixed(1)} ${y.toFixed(1)}) scale(${unit.toFixed(1)})` }));
  }
  return group;
}

/** At the end of a phrase: a house with closed shutters. Once the phrase is won, somebody has woken up there. At the last one is the barn where they dance. */
function houseOf({ lane: { right, top, bottom, unit } }: Stretch, what: End): Element {
  const svg = shape("svg", { class: `sledge-svg sledge-${what}`, width: 1, height: 1 });
  const size = unit * Math.min(1, (bottom - top) / unit / 2.3);
  const walls = '<path class="sledge-wall" d="M-.7 0V-1.15H.7V0Z"/><path class="sledge-roof" d="M-.95 -1.05L0 -1.95L.95 -1.05Z"/><path class="sledge-cap" d="M-.95 -1.05L0 -2.02L.95 -1.05Q.75 -1 .65 -1.18L0 -1.75L-.65 -1.18Q-.75 -1 -.95 -1.05Z"/>';
  const inside = {
    open: '<path class="sledge-wood" d="M-.32 -.95H.32V-.3H-.32ZM0 -.95V-.3"/><path class="sledge-line" d="M-.22 -.8V-.45M.22 -.8V-.45"/>',
    won: '<path class="sledge-light" d="M-.3 -.95H.3V-.3H-.3Z"/><path class="sledge-wood" d="M-.32 -.95L-.6 -1V-.28L-.32 -.3ZM.32 -.95L.6 -1V-.28L.32 -.3Z"/><path class="sledge-face" d="M-.2 -.3Q-.24 -.62 0 -.64Q.24 -.62 .2 -.3ZM-.17 -.55L-.14 -.85L-.02 -.63M.17 -.55L.14 -.85L.02 -.63"/><path class="sledge-dots" d="M-.07 -.5h.01M.08 -.5h.01"/>',
    finish: '<path class="sledge-light" d="M-.45 0V-.6Q-.45 -.95 0 -.95T.45 -.6V0Z"/><path class="sledge-line" d="M-.8 -1.1Q0 -.75 .8 -1.1"/><path class="sledge-bunting" d="M-.55 -1.02L-.42 -.72L-.28 -.94ZM-.13 -.92L0 -.62L.13 -.92ZM.28 -.94L.42 -.72L.55 -1.02Z"/>',
  }[what];
  svg.append(placed(right - FROM_END * unit, bottom - STANDS * unit, size, walls + inside));
  return svg;
}

/** What each of the row wears for the can-can: the skirt is lifted, so its frills are behind them, and one leg flies up. */
function dress(x: number, y: number, tall: number, kicks: 1 | -1, comesLater: boolean): SVGSVGElement {
  const svg = shape("svg", { class: `sledge-dress${comesLater ? " sledge-late" : ""}`, viewBox: "-1 -1.5 2 1.5" });
  Object.assign(svg.style, { left: `${x - tall}px`, top: `${y - 1.5 * tall}px`, width: `${2 * tall}px`, height: `${1.5 * tall}px`, transform: kicks < 0 ? "scaleX(-1)" : "" });
  const frill = (radius: number, className: string) => {
    const all = Array.from({ length: 10 }, (_, i) => {
      const [a, b] = [i, i + 1].map((one) => Math.PI * (1.08 - (1.16 * one) / 10));
      const [px, py] = [radius * Math.cos(b), -radius * Math.sin(b)];
      return `${i === 0 ? `M0 0L${(radius * Math.cos(a)).toFixed(3)} ${(-radius * Math.sin(a)).toFixed(3)}` : ""}A${(0.2 * radius).toFixed(3)} ${(0.2 * radius).toFixed(3)} 0 0 1 ${px.toFixed(3)} ${py.toFixed(3)}`;
    });
    return `<path class="${className}" d="${all.join("")}Z"/>`;
  };
  // From the hip up; `sledge.css` swings it.
  const leg = '<g class="sledge-leg"><path class="sledge-stocking" d="M-.075 0L-.045 -.82H.045L.075 0Z"/><path class="sledge-stripes" d="M-.07 -.2H.07M-.065 -.34H.065M-.06 -.48H.06M-.055 -.62H.055M-.05 -.75H.05"/><path class="sledge-boot" d="M-.06 -.8H.07L.075 -.93Q.17 -.97 .21 -1.06Q.1 -1.09 -.06 -1.02Z"/></g>';
  svg.innerHTML = `<g transform="translate(0 -.34)">${frill(0.62, "sledge-red")}${frill(0.52, "sledge-white")}${frill(0.42, "sledge-pink")}<g transform="translate(.12 0)">${leg}</g></g>`;
  return svg;
}

/** The village at night, 300 by 100. One window after the other gets light, and then one sees the tracks: only those of the goose, up to the top. */
function village(): SVGSVGElement {
  const picture = shape("svg", { class: "sledge-village", viewBox: "0 0 300 100" });
  const house = (x: number, y: number, size: number, i: number) =>
    `<g class="sledge-drawing" transform="translate(${x} ${y}) scale(${size})"><path class="sledge-wall" d="M-.7 0V-.8H.7V0Z"/><path class="sledge-cap" d="M-.95 -.7L0 -1.5L.95 -.7Z"/><path class="sledge-dark" d="M-.4 -.6H-.05V-.25H-.4ZM.1 -.6H.45V-.25H.1Z"/><path class="sledge-light sledge-appears" style="--waits:${(0.4 + 0.25 * i).toFixed(2)}s" d="M-.4 -.6H-.05V-.25H-.4ZM.1 -.6H.45V-.25H.1Z"/></g>`;
  const way = [[122, 90, 5], [138, 85, -5], [154, 87, 0], [170, 80, -10], [185, 79, -20], [197, 69, -30], [210, 65, -40], [218, 53, -50], [229, 45, -50], [237, 34, -45]];
  picture.innerHTML = [
    '<path class="sledge-sky" d="M8 0H292Q300 0 300 8V92Q300 100 292 100H8Q0 100 0 92V8Q0 0 8 0Z"/>',
    `<path class="sledge-shimmer sledge-appears" style="--waits:4s" d="M188 32Q212 4 230 12T262 8T298 20Q268 18 252 27T224 26T188 32Z"/>`,
    '<path class="sledge-stars" d="M22 14h.01M58 22h.01M92 10h.01M128 20h.01M160 9h.01M178 30h.01M38 34h.01"/>',
    '<path class="sledge-moon" d="M106 22A9 9 0 1 0 117 35A8 8 0 0 1 106 22Z"/>',
    '<path class="sledge-mountain" d="M170 84Q214 66 246 24Q276 50 299 82V92Q299 99 292 99H170Z"/><path class="sledge-snowfield" d="M1 74Q60 62 130 76T299 80V92Q299 99 292 99H8Q1 99 1 92Z"/>',
    house(24, 80, 17, 0), house(62, 76, 15, 1), house(96, 80, 13, 2), house(44, 95, 16, 3), house(84, 96, 15, 4),
    ...way.map(([x, y, turn], i) => `<path class="sledge-track sledge-appears" style="--waits:${(1.8 + 0.2 * i).toFixed(1)}s" d="${TRACK}" transform="translate(${x} ${y}) rotate(${turn}) scale(24)"/>`),
  ].join("");
  return picture;
}
