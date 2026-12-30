// "The rapids" (DESIGN.md, section 3, "The big adventures"): the last concert of the river. The farmers sing that the fox has stolen the goose, and it answers by
// playing their song. The two staffs are the two banks. Between them the hedgehog drifts down the river on his raft, and gathers the feathers which the
// goose has lost on her way: they are the proof. Why so, and how it is there on a phone, too: docs/GAMES.md.

import { wantsLessMotion } from "../game/foxpictures.ts";
import type { Game, GameKind } from "../game/game.ts";
import type { Part } from "../game/rules.ts";
import { shape } from "../game/shape.ts";
import type { Stage } from "../game/stage.ts";
import { createThing, type ThingName, THINGS } from "../game/things.ts";
import type { Song } from "../music/song.ts";
import { adventureOver, type End, type Scene, STANDS, type Stretch } from "./adventure.ts";
import { concert, type Front } from "./concert.ts";
import { rowInFront } from "./friends.ts";
import { boatOf } from "./raft.ts";
import { paddleAt } from "./river.ts";
import { courseOf, FEATHERS, feathersAfter, HEDGEHOG, RAFT, turnsOn } from "./stream.ts";
import { gapsBetween, type Lane, sceneOf } from "./stretches.ts";
import "./rapids.css";

/** In units of the lane. */
const SPLASH = 1.5;
const STONE = 0.52;
const LILY = 1.1;
const CREATURE = 1.15;
const POST = 1.9;
/** So far from the right end of the lane the post stands. */
const FROM_END = 0.75;
const BANK = 0.34;
/** So far from the splash somebody looks out of the water, behind the raft. */
const BESIDE = 1.9;
/** In distances of the lines: what a sign of the time needs. */
const SIGN = 1.2;
/** In beats: so long the raft takes to rock to and fro. */
const ROCKS = 2;
/** In the row in front, in heights of the fox: how large the raft is there, and how high its deck. The hedgehog stands at this part of the width, see `friends.ts`. */
const RAFT_IN_FRONT = 0.5;
const DECK = 0.16;
const HEDGEHOG_STANDS = 0.91;
/** Of the height of the screen: from where on the board of the farmers is shown at the end, if the words stand above it. */
const BOARD_UPRIGHT = 0.42;

const THINGS_HERE: readonly ThingName[] = ["hedgehog", "goose", "paw-print", "stone-pale", "splash"];

export const rapidsIn = (song: Song): GameKind => {
  const kind = concert(song.phrases.length);
  return {
    ...kind,
    things: THINGS_HERE,
    large: { movements: kind.large!.movements, things: [...kind.large!.things, "goose", "paw-print"] },
    make: (stage) => rapidsOver(stage, song),
  };
};

/** In the order of the song. `rocks`: in degrees. */
const SCENES = [
  { name: "reeds", rocks: 1.5, creature: "frog" },
  { name: "stones", rocks: 4, creature: "fish" },
  { name: "mist", rocks: 1.5, creature: "duck" },
  { name: "falls", rocks: 7, creature: "fish" },
  { name: "farm", rocks: 1.5, creature: "duck" },
] as const;
type Creature = (typeof SCENES)[number]["creature"];

function rapidsOver(stage: Stage, song: Song): Game {
  const { element: screen } = stage;
  screen.classList.add("rapids");
  const boat = boatOf();
  const feathers = shape("svg", { class: "rapids-feathers", viewBox: "-1 -1 2 2" });
  const wears = document.createElement("div");
  wears.className = "rapids-wears";
  wears.append(boat.element, feathers);
  /** Where the raft drifts, for the picture of each stretch. */
  const courses = new WeakMap<Element, (x: number) => number>();
  let part: Part | undefined;
  /** The phrase which is played now. */
  let phrase = 0;
  let shown = "";

  const thing = (name: ThingName, x: number, y: number, height: number, className = "") => createThing(name, { x, y }, height / THINGS[name].size[1], className, stage.foxSize);

  const scenes = SCENES.map(({ name, creature }): Scene => ({
    name: `river adventure-${name}`,
    hop: 0,
    way: ({ lane, notes }) => courseOf(lane, notes),
    draw(stretch) {
      const { lane, notes } = stretch;
      const { left, right, bottom, unit, d, isBetween } = lane;
      boat.setSize(RAFT * unit);
      const isWild = name === "falls" || name === "stones";
      const course = courseOf(lane, notes);
      const picture = svg("", ...wavesOf(lane, course, isWild));
      courses.set(picture, course);
      const things: Element[] = [picture];
      if (isBetween !== true) return things;
      const turns = turnsOn(notes);
      turns.forEach(({ bank, from, to }, i) => {
        // The bank is green where its hand plays, from the first note to the last.
        const [start, end] = [i === 0 ? left : from - 1.1 * d, i === turns.length - 1 ? right : to + 1.1 * d];
        for (const side of ["upper", "lower"] as const) if (bank === side || bank === "both") picture.append(...bankAt(lane, side, start, end));
        if (bank === "both") return;
        // What lies in the water is on the same side, where the raft does not come, and between the notes.
        const own = notes.filter(({ x }) => x >= from && x <= to);
        const high = bank === "upper" ? (bottom - lane.top) / unit - 0.45 : 0.4;
        const wide = isWild ? (STONE * THINGS["stone-pale"].size[0]) / THINGS["stone-pale"].size[1] : LILY;
        gapsBetween(own, wide * unit, SIGN * d).filter((_, n) => n % 2 === 0).forEach((x, n) => {
          const y = bottom - high * unit;
          if (isWild) things.push(thing("stone-pale", x, y + 0.5 * STONE * unit, STONE * unit, n % 2 === 0 ? "" : "rapids-turned"));
          else picture.append(name === "mist" ? mist(x, y, unit) : name === "reeds" ? lily(x, y, unit) : reeds(x, y, unit));
        });
      });
      return things;
    },
    startle(x, { left, bottom, unit }, [picture]) {
      screen.classList.add("rapids-turns");
      const y = bottom - (STANDS + (courses.get(picture)?.(x) ?? 0) - 0.2) * unit;
      const beside = x + (x - BESIDE * unit < left ? BESIDE : -BESIDE) * unit;
      return [thing("splash", x, y, SPLASH * unit, "rapids-splash"), creatureAt(creature, beside, y, unit)];
    },
  }));

  /** The farmers have written down who did it. At the end the paw falls off, and the feathers lead to the mountain: nobody has stolen her, she has flown there. */
  function boardOfTheFarmers(): Front {
    const { width, height } = stage.size;
    const { y, size } = rowInFront(stage.size);
    const top = width < height ? BOARD_UPRIGHT * height : (stage.plan?.bar ?? 0) + 0.02 * height;
    const free = { width: 0.92 * width, height: y - 1.08 * size - top };
    const scale = Math.min(free.width / 300, free.height / 100);
    const at = (x: number, y: number) => ({ x: width / 2 + (x - 150) * scale, y: top + (free.height - 100 * scale) / 2 + y * scale });
    const corner = at(0, 0);
    const picture = landscape();
    Object.assign(picture.style, { left: `${corner.x}px`, top: `${corner.y}px`, width: `${300 * scale}px`, height: `${100 * scale}px` });
    const goose = at(92, 66);
    const paw = at(117, 48);
    const raft = boatOf();
    raft.setSize(RAFT_IN_FRONT * size);
    const deck = { x: HEDGEHOG_STANDS * width, y: y - DECK * size };
    raft.show(deck, 0, { swing: 0.6, lift: 0 }, false);
    raft.element.classList.add("rapids-moored");
    const bunch = shape("svg", { class: "rapids-feathers", viewBox: "-1 -1 2 2" });
    bunch.append(...bunchOf(FEATHERS));
    // Larger than on the way, as they are behind him here.
    const tall = THINGS.hedgehog.size[1] * size;
    const wide = 1.35 * tall;
    Object.assign(bunch.style, { left: `${deck.x - wide}px`, top: `${deck.y - wide - 0.42 * tall}px`, width: `${2 * wide}px`, height: `${2 * wide}px` });
    // He looks to the left there.
    bunch.classList.add("rapids-turned");
    return {
      on: [picture, thing("goose", goose.x, goose.y, 34 * scale), thing("paw-print", paw.x, paw.y, 13 * scale, "rapids-accused"), water(deck, size), raft.element, bunch],
      higher: { hedgehog: DECK },
    };
  }

  const adventure = adventureOver(stage, song, {
    guest: "hedgehog", tall: HEDGEHOG, between: true, scenes, wears, front: boardOfTheFarmers,
    onWon: (phrases) => feathers.replaceChildren(...bunchOf(feathersAfter(phrases, song.phrases.length))),
    end: (stretch, what) => endOf(stretch, what, thing),
  });
  return {
    ...adventure,
    begin(next) {
      part = next;
      ({ phrase } = next);
      screen.classList.remove("rapids-turns");
      adventure.begin?.(next);
    },
    hear(event) {
      if (event.what === "ask") phrase = (part?.phrase ?? 0) + event.note.phrase;
      adventure.hear?.(event);
    },
    draw(moment) {
      adventure.draw?.(moment);
      const { beat, isWaiting } = moment;
      const isResting = beat === undefined || isWaiting || screen.classList.contains("rapids-turns");
      const isStill = wantsLessMotion();
      const { swing, lift } = isResting ? { swing: 1, lift: 0 } : isStill ? { swing: beat >= 0 && beat % 1 < 0.45 ? 1 : -1, lift: 0 } : paddleAt(beat);
      const lean = isResting || isStill ? 0 : SCENES[sceneOf(phrase, song.phrases.length, SCENES.length)].rocks * Math.sin((2 * Math.PI * beat) / ROCKS);
      const now = `${swing.toFixed(2)} ${lift.toFixed(2)} ${lean.toFixed(1)}`;
      if (now === shown) return;
      shown = now;
      boat.show({ x: 0, y: 0 }, 0, { swing, lift }, !isResting && beat >= 0 && beat % 1 < 0.45);
      // The hedgehog and his feathers rock with it.
      wears.parentElement?.style.setProperty("--lean", `${lean.toFixed(1)}deg`);
    },
  };
}

type Course = (x: number) => number;

/** In its own coordinates, which are those of the stage. */
function svg(className: string, ...children: readonly Element[]): SVGSVGElement {
  const element = shape("svg", { class: `rapids-svg ${className}`, width: 1, height: 1 });
  element.append(...children);
  return element;
}

/** They follow the course of the raft. Wild water has more of them, and foam. */
function wavesOf({ left, right, bottom, unit }: Lane, course: Course, isWild: boolean): Element[] {
  const lines = isWild ? [-0.75, -0.35, 0.05, 0.45] : [-0.55, 0.15];
  const [step, long, high] = isWild ? [1.9, 1.1, 0.3] : [3.4, 1.7, 0.14];
  return lines.map((below, line) => {
    let d = "";
    for (let x = left + (0.4 + 0.37 * line * step) * unit; x + long * unit < right; x += step * unit) {
      const y = bottom - (STANDS + course(x + (long * unit) / 2) + below) * unit;
      d += `M${x.toFixed(1)} ${y.toFixed(1)}q${(0.25 * long * unit).toFixed(1)} ${(-high * unit).toFixed(1)} ${(0.5 * long * unit).toFixed(1)} 0t${(0.5 * long * unit).toFixed(1)} 0`;
    }
    return shape("path", { class: line % 2 === 0 ? "rapids-wave" : "rapids-wave rapids-foam", d, "stroke-width": 0.09 * unit });
  });
}

/** Grass along the staff of the hand which plays there. */
function bankAt({ top, bottom, unit }: Lane, side: "upper" | "lower", from: number, to: number): Element[] {
  const [edge, inward] = side === "upper" ? [top, unit] : [bottom, -unit];
  const steps = Math.max(1, Math.round((to - from) / (1.5 * unit)));
  const step = (to - from) / steps;
  const shore = `M${from} ${edge}` + Array.from({ length: steps }, () => `q${step / 2} ${2 * BANK * inward} ${step} 0`).join("") + "Z";
  const flowers = Array.from({ length: steps }, (_, i) => i).filter((i) => i % 3 === 1).map((i) => shape("circle", { class: "rapids-flower", cx: from + (i + 0.5) * step, cy: edge + 0.45 * BANK * inward, r: 0.11 * unit }));
  return [shape("path", { class: "rapids-bank", d: shore }), ...flowers];
}

function drawing(x: number, y: number, size: number, ...parts: readonly (readonly [className: string, d: string])[]): SVGGElement {
  const group = shape("g", { class: "rapids-drawing", transform: `translate(${x.toFixed(1)} ${y.toFixed(1)}) scale(${size.toFixed(2)})` });
  group.append(...parts.map(([className, d]) => shape("path", { class: `rapids-${className}`, d })));
  return group;
}
const lily = (x: number, y: number, unit: number) => drawing(x, y, 0.5 * unit, ["leaf", "M0 .1L.95 -.05A1 .42 0 1 0 .8 .3Z"], ["petals", "M-.4 -.1Q-.3 -.5 0 -.75Q.3 -.5 .4 -.1Q0 .1 -.4 -.1ZM0 0Q-.25 -.35 0 -.75Q.25 -.35 0 0"]);
const reeds = (x: number, y: number, unit: number) => drawing(x, y, 0.55 * unit, ["stalks", "M-.5 .7Q-.45 0 -.6 -.5M0 .7V-.7M.45 .7Q.4 .1 .65 -.3"], ["cobs", "M-.6 -.45L-.62 -.8M0 -.6V-1M.66 -.28L.75 -.6"]);
const mist = (x: number, y: number, unit: number) => drawing(x, y, 0.6 * unit, ["mist", "M-1.1 -.3H.5M-.6 0H1.1M-.9 .3H.7"]);

/** Who looks out of the water after a mistake. */
function creatureAt(creature: Creature, x: number, y: number, unit: number): SVGSVGElement {
  const ring = ["ring", "M-.9 .42A.9 .2 0 1 0 .9 .42A.9 .2 0 1 0 -.9 .42Z"] as const;
  const parts: Record<Creature, readonly (readonly [string, string])[]> = {
    frog: [["frog", "M-.62 .42Q-.7 -.1 -.42 -.2A.2 .2 0 0 1 -.06 -.3H.06A.2 .2 0 0 1 .42 -.2Q.7 -.1 .62 .42Z"], ["dot", "M-.24 -.24h.01M.24 -.24h.01"], ["line", "M-.32 .12Q0 .32 .32 .12"]],
    fish: [["fish", "M-.75 .1Q-.2 -.75 .6 -.35Q.4 .3 -.4 .22L-.85 .5Q-.95 .25 -.75 .1Z"], ["dot", "M.32 -.28h.01"]],
    duck: [["duck", "M-.75 .42Q-.95 0 -.8 -.15Q-.5 .12 0 .02Q.05 -.1 0 -.3A.29 .29 0 0 1 .56 -.36Q.5 0 .62 .15Q.6 .42 .4 .42Z"], ["beak", "M.54 -.38L.88 -.27L.52 -.2Z"], ["dot", "M.33 -.36h.01"]],
  };
  return svg("rapids-creature", drawing(x, y, 0.5 * CREATURE * unit, ring, ...parts[creature]));
}

const FEATHER = "M0 0C-.13 -.24 -.13 -.56 0 -.8C.13 -.56 .13 -.24 0 0ZM0 .1V-.6";
/** In degrees: the first one in the middle, and the others on both sides of it. */
const SLOTS = [-24, -38, -10, -52, 4, -66, 18, 32];
/** On the back of the hedgehog; each keeps its place when another one comes. */
const bunchOf = (count: number) => Array.from({ length: count }, (_, i) => shape("path", { class: "rapids-feather", d: FEATHER, transform: `rotate(${SLOTS[i]})` }));

/** At the end of a phrase: a post in the water, on which a feather hangs. Once the hedgehog has it, the lantern there burns, with rays. At the last one are the farmers. */
function endOf({ lane: { right, top, bottom, unit } }: Stretch, what: End, thing: (name: ThingName, x: number, y: number, height: number) => HTMLElement): Element {
  const size = POST * unit;
  const [x, y] = [right - FROM_END * unit, (top + bottom) / 2 + size / 2];
  const post = (...parts: readonly (readonly [string, string])[]) => svg(`rapids-post rapids-${what}`, drawing(x, y, size, ["pole", "M0 0V-.94"], ["ring", "M-.2 0A.2 .05 0 1 0 .2 0"], ...parts));
  if (what === "won") return post(["glass", "M-.16 -.9H.16L.12 -.56H-.12Z"], ["flame", "M0 -.84Q.08 -.7 0 -.62Q-.08 -.7 0 -.84Z"], ["rays", "M-.25 -.74H-.38M.25 -.74H.38M-.2 -.97L-.3 -1.06M.2 -.97L.3 -1.06"]);
  if (what === "open") {
    const one = post();
    one.firstElementChild!.append(shape("path", { class: "rapids-feather", d: FEATHER, transform: "translate(.02 -.86) rotate(195) scale(.62)" }));
    return one;
  }
  const board = document.createElement("div");
  const wide = 0.62 * size;
  board.append(
    svg("rapids-post", drawing(x - 0.35 * unit, y, size, ["pole", "M-.3 0V-.5M.3 0V-.5"], ["board", "M-.45 -.98H.45V-.3H-.45Z"])),
    thing("goose", x - 0.35 * unit - 0.2 * wide, y - 0.34 * size, 0.58 * size), thing("paw-print", x - 0.35 * unit + 0.42 * wide, y - 0.62 * size, 0.24 * size),
  );
  return board;
}

/** The water below the raft at the end. */
function water({ x, y }: { x: number; y: number }, size: number): SVGSVGElement {
  const across = 0.95 * RAFT_IN_FRONT * size;
  return svg("rapids-pool", shape("ellipse", { cx: x, cy: y + 0.14 * size, rx: across, ry: 0.12 * size }));
}

/** What the farmers see from their yard, 300 by 100. */
function landscape(): SVGSVGElement {
  const picture = shape("svg", { class: "rapids-landscape", viewBox: "0 0 300 100" });
  const add = (className: string, d: string) => picture.append(shape("path", { class: `rapids-${className}`, d }));
  add("sky", "M8 0H292Q300 0 300 8V92Q300 100 292 100H8Q0 100 0 92V8Q0 0 8 0Z");
  add("moon", "M196 10A9 9 0 1 0 205 24A8 8 0 0 1 196 10Z");
  add("mountain", "M196 78L226 38L236 48L257 16L298 76Q299 78 296 80H196Z");
  add("snow", "M257 16L244 36L250 34L256 41L263 34L271 37ZM226 38L217 50L224 48L229 52L233 45Z");
  add("field", "M0 74Q70 66 150 78T300 76V92Q300 100 292 100H8Q0 100 0 92Z");
  add("stream", "M118 100Q150 88 176 86T236 77L242 77Q214 88 190 91T158 100Z");
  add("house", "M10 76V52H52V76Z");
  add("roof", "M5 54L31 32L57 54Z");
  add("window", "M17 58H26V67H17ZM36 58H45V67H36Z");
  add("pole", "M76 90V66M126 90V66");
  add("board", "M68 26H134V70H68Z");
  // From the board to the mountain, one after the other.
  for (const [i, [x, y, turn]] of [[148, 70, 60], [166, 62, 100], [184, 66, 50], [201, 57, 95], [218, 60, 40], [234, 50, 80], [248, 38, 35]].entries()) {
    const feather = shape("path", { class: "rapids-feather", d: FEATHER, transform: `translate(${x} ${y}) rotate(${turn}) scale(18)` });
    const trail = shape("g", { class: "rapids-trail", style: `--waits: ${1.9 + 0.3 * i}s` });
    trail.append(feather);
    picture.append(trail);
  }
  return picture;
}
