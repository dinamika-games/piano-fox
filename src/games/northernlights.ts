// "The concert under the northern lights" (DESIGN.md, section 3, "The big adventures"): the last concert of the mountain, and the end of the game. The
// goose is found: nobody has stolen her, she has gone up to hear the northern lights, and her wing gives the beat. Each right tone lets the light grow, as
// high as the tone is, and with each phrase a friend from another world comes. At the end, the whole song is in the sky. Why so: docs/GAMES.md.

import { wantsLessMotion } from "../game/foxpictures.ts";
import type { Game, GameKind } from "../game/game.ts";
import type { Part } from "../game/rules.ts";
import { shape } from "../game/shape.ts";
import type { Stage } from "../game/stage.ts";
import { createThing, type ThingName, THINGS } from "../game/things.ts";
import type { Expected } from "../judge/passage.ts";
import type { Note, Song } from "../music/song.ts";
import { adventureOver, type Scene, STANDS, type Stretch } from "./adventure.ts";
import { concert, type Front } from "./concert.ts";
import { rowInFront } from "./friends.ts";
import { flightOf, foldOf, heightsIn, type Point, raysOf, skyOf, swayAt, whoComes, wingAt } from "./lights.ts";
import type { Lane } from "./stretches.ts";
import "./northernlights.css";

/** In units of the lane. */
export const GOOSE = 1.6;
/** Between two staffs there is always more room than below one, so she and the guests are so much larger. */
export const LARGER = 1.4;
/** In her heights: she trips along with the notes. */
export const TRIPS = 0.08;
const SNOW = 0.34;
const RAYS = 0.42;
/** From the end of the lane: where a guest stands, and where the goose stops before it. */
const FROM_END = 1;
const STOPS = 3;
/** So far from the note the shy light looks out from behind the hill, and how large it is. */
const BESIDE = 1.7;
const SHY = 1.25;
/** How high the light is at the lowest and at the highest tone, as parts of the room for it. */
const LOWEST = 0.42;
const HIGHEST = 0.98;
/** In degrees: how far the wing goes up. */
const LIFTS = 82;
/** Of its own height: how high a guest hops in the encore. */
const HOPS = 0.09;
/** From each world one: the woodpecker of the meadow, the badger of the burrow, and so on. `tall`: in units of the lane. */
const GUESTS = [
  { name: "woodpecker", tall: 1.6 },
  { name: "badger", tall: 1.75 },
  { name: "hedgehog", tall: 1.1 },
  { name: "fox-mother", tall: 1.7 },
  { name: "bear-asleep", tall: 1.4 },
] as const satisfies readonly { name: ThingName; tall: number }[];
/** On the hill behind the row in front: where they stand, as parts of the width, how much higher, in heights of the fox, and how large they are beside it. */
const ON_THE_HILL = [
  { name: "bear-asleep", at: 0.125, higher: 0.5, size: 0.72, looks: 1 },
  { name: "woodpecker", at: 0.21, higher: 0.62, size: 0.8, looks: 1 },
  { name: "goose", at: 0.385, higher: 0.72, size: 0.85, looks: 1 },
  { name: "badger", at: 0.635, higher: 0.5, size: 0.75, looks: -1 },
  { name: "fox-mother", at: 0.845, higher: 0.5, size: 0.75, looks: -1 },
] as const satisfies readonly { name: ThingName; at: number; higher: number; size: number; looks: 1 | -1 }[];
/** In CSS pixels: so far from the edges of the sky and the animals the moon is, and how large at most, as a part of the height. */
const FREE = 6;
const LARGEST_MOON = 0.4;
/** In seconds: so long all are glad. The common end lasts a little less, and here a story has to be told. */
const ENDS_AFTER = 8;

const THINGS_HERE: readonly ThingName[] = ["goose", "paw-print", ...GUESTS.map(({ name }) => name)];

export const northernLightsIn = (song: Song): GameKind => {
  const kind = concert(song.phrases.length);
  return {
    ...kind,
    things: THINGS_HERE,
    large: { movements: kind.large!.movements, things: [...kind.large!.things, ...THINGS_HERE] },
    make: (stage) => lightsOver(stage, song),
  };
};

/** Another colour for each phrase; the classes are in the style sheet. */
const SCENES = ["green", "blue", "violet", "rose", "gold"] as const;

function lightsOver(stage: Stage, song: Song): Game {
  const { element: screen } = stage;
  screen.classList.add("northern");
  const heights = heightsIn(song);
  /** Whose tone was right, or could not be heard surely. */
  const lit = new Set<Note>();
  const drawn = new Map<Note, Element>();
  let guests: HTMLElement[] = [];
  let part: Part | undefined;
  let won = 0;
  let shown = "";
  const wing = wingOf();
  const larger = song.written.hands.length > 1 ? LARGER : 1;
  const tall = GOOSE * larger;

  const thing = (name: ThingName, x: number, y: number, height: number, className = "") => createThing(name, { x, y }, height / THINGS[name].size[1], className, stage.foxSize);

  const scenes = SCENES.map((name): Scene => ({
    name: "northern",
    hop: TRIPS,
    way: ({ lane: { top, bottom, unit, isBetween }, notes }) => flightOf(notes, isBetween === true ? Math.max(0, (bottom - top) / unit - STANDS - tall * (1 + TRIPS)) : 0, unit),
    draw({ lane, notes }) {
      const { left, right, top, bottom, unit } = lane;
      const base = bottom - (STANDS + SNOW) * unit;
      const room = base - top - 0.08 * unit;
      const points: Point[] = notes.map(({ x, note }) => ({ x, y: base - (LOWEST + (HIGHEST - LOWEST) * heights.get(note.notes[0])!) * room }));
      const last = points.at(-1);
      const all = last === undefined ? [] : [...points, { x: Math.max(last.x + unit, right - 0.3 * unit), y: base - 0.3 * room }];
      const [lights, paint] = curtain(name, top, base);
      notes.forEach(({ note }, i) => {
        const fold = foldAt(all[i], all[i + 1], base, 0.2 * unit, RAYS * unit, paint);
        const [first] = note.notes;
        fold.classList.toggle("northern-lit", lit.has(first));
        drawn.set(first, fold);
        lights.append(fold);
      });
      return [svg("northern-stars", starsIn({ left, top, width: right - left, height: base - top }, 1.9 * unit, 0.11 * unit)), lights, svg("", shape("path", { class: "northern-snow", d: snowOn(lane) }))];
    },
    startle: (x, lane, [, lights]) => {
      // It is shy: it goes behind the hill, and looks whether all is well.
      lights.classList.add("northern-shy");
      // Beside the sign of the time, which is at the note.
      const at = x + (x + BESIDE * lane.unit > lane.right - 2.4 * larger * lane.unit ? -BESIDE : BESIDE) * lane.unit;
      return [peeking(at, lane), svg("", shape("path", { class: "northern-snow", d: snowOn(lane) }))];
    },
  }));

  function light(note: Expected): void {
    const [first] = note.notes;
    lit.add(first);
    drawn.get(first)?.classList.add("northern-lit");
  }

  /** At the end of a phrase: a small cave in the snow with a dark star. Once the phrase is won, the star shines, and somebody stands there. */
  function endOf({ lane: { right, bottom, unit }, phrase, notes }: Stretch): Element {
    const isWon = phrase < won;
    const end = document.createElement("div");
    const [x, y] = [right - FROM_END * larger * unit, bottom - STANDS * unit];
    const who = whoComes(phrase, song.phrases.length, GUESTS.length);
    const guest = who === undefined ? undefined : GUESTS[who];
    // The bear lies there from the start. He sleeps until the last tone.
    const isBear = guest?.name === "bear-asleep";
    if (guest === undefined || (!isWon && !isBear)) end.append(svg("", caveAt(x, y, larger * unit, isWon)));
    else {
      const holder = guestAt(guest.name, x, y, guest.tall * larger * unit, isWon ? "northern-guest" : "");
      // They look towards the fox.
      holder.firstElementChild!.classList.toggle("northern-turned", !isBear);
      // A note may stand before them, and has to stay easy to read.
      const half = (0.5 * guest.tall * larger * unit * THINGS[guest.name].size[0]) / THINGS[guest.name].size[1];
      holder.classList.toggle("northern-pale", notes.some((note) => note.x > x - half - 0.5 * unit));
      guests.push(holder);
      end.append(holder);
    }
    return end;
  }
  function guestAt(name: ThingName, x: number, y: number, height: number, className: string): HTMLElement {
    const holder = document.createElement("div");
    holder.className = `northern-holder ${className}`;
    Object.assign(holder.style, { left: `${x}px`, top: `${y}px` });
    holder.append(thing(name, 0, 0, height));
    if (name === "bear-asleep") holder.append(className === "" ? snoresAt(height) : eyesAt(height));
    return holder;
  }

  /** The night, with the whole song in the sky. On the moon one sees what the farmers thought, and what was true. */
  function underTheSky(): Front {
    const { width, height } = stage.size;
    const { edge } = stage;
    const { y, size } = rowInFront(stage.size);
    const [wide, tall] = [screen.clientWidth, screen.clientHeight];
    const top = stage.plan?.bar ?? 0;
    const heads = ON_THE_HILL.map((one) => y - (one.higher + one.size * THINGS[one.name].size[1]) * size);
    const night = document.createElement("div");
    night.className = "northern-night";
    Object.assign(night.style, { left: `${-edge.x}px`, top: `${-edge.y}px`, width: `${wide}px`, height: `${tall}px` });
    const horizon = y - 0.62 * size;
    const ground = svg("northern-hill", ...hillsOf(-edge.x, wide - edge.x, horizon, tall - edge.y, size), moundAt(ON_THE_HILL[2].at * width, y - ON_THE_HILL[2].higher * size, size));
    const sky = skyOf(song, { left: -edge.x, top, width: wide, height: Math.max(0.3 * height, Math.min(horizon, Math.min(...heads) + 0.35 * size) - top) });
    const curtains = sky.map(({ points, base }, i) => {
      const highest = Math.min(...points.map((one) => one.y));
      const name = SCENES[i % SCENES.length];
      const [lights, paint] = curtain(name, highest, base);
      points.slice(1).forEach((to, n) => lights.append(foldAt(points[n], to, base, 0.05 * size, 0.09 * size, paint)));
      lights.classList.add("northern-all");
      // One after the other, as they were played.
      lights.style.setProperty("--waits", `${(0.3 + (2.2 * i) / sky.length).toFixed(2)}s`);
      lights.style.transformOrigin = `${((points[0].x + points.at(-1)!.x) / 2).toFixed(0)}px ${base.toFixed(0)}px`;
      return lights;
    });
    const hill = ON_THE_HILL.map((one, i) => {
      const holder = guestAt(one.name, one.at * width, y - one.higher * size, one.size * THINGS[one.name].size[1] * size, "northern-glad");
      holder.style.setProperty("--waits", `${-0.31 * i}s`);
      holder.classList.toggle("northern-turned", one.looks === -1);
      if (one.name === "goose") {
        const own = wingOf();
        own.style.setProperty("--tall", `${one.size * size}px`);
        own.classList.add("northern-conducts");
        holder.append(own);
      }
      return holder;
    });
    const [goose, badger] = [2, 3].map((i) => ({ x: ON_THE_HILL[i].at * width, head: heads[i], half: 0.5 * ON_THE_HILL[i].size * THINGS[ON_THE_HILL[i].name].size[0] * size }));
    const [from, to] = [goose.x + goose.half, badger.x - badger.half];
    // Above their heads, or between them and above the fox, where it is larger.
    const free = Math.max(Math.min(goose.head, badger.head) - top, Math.min(to - from, y - 1.04 * size - top)) - 2 * FREE;
    const across = Math.min(LARGEST_MOON * height, 0.45 * width, free);
    return { on: [night, svg("northern-stars", starsIn({ left: -edge.x, top: 0, width: wide, height: horizon }, 0.45 * size, 0.022 * size)), ...curtains, moonAt((from + to) / 2, top + FREE + across / 2, across), ground, ...hill], higher: {} };
  }

  /** A sign as that of the farmers, with the goose and the paw of the fox. Then it turns round. */
  function moonAt(x: number, y: number, across: number): HTMLElement {
    const moon = document.createElement("div");
    moon.className = "northern-moon";
    Object.assign(moon.style, { left: `${x - across / 2}px`, top: `${y - across / 2}px`, width: `${across}px`, height: `${across}px` });
    const face = (name: string, ...parts: readonly Element[]) => {
      const one = document.createElement("div");
      one.className = `northern-face northern-${name}`;
      one.append(...parts);
      return one;
    };
    const at = (part: number) => part * across;
    const inside = (...paths: readonly Element[]) => {
      const picture = shape("svg", { viewBox: "0 0 100 100", class: "northern-picture" });
      picture.append(...paths);
      return picture;
    };
    const path = (name: string, d: string) => shape("path", { class: `northern-${name}`, d });
    moon.append(
      face("accused", inside(path("post", "M32 74V90M68 74V90"), path("board", "M17 24H83V74H17Z")), thing("goose", at(0.38), at(0.71), at(0.42)), thing("paw-print", at(0.67), at(0.385), at(0.19)), inside(path("asks", "M62.500 58Q62.500 53.500 67 53.500T71.500 58Q71.500 61 67 63V64.500M67 69.500V69.600"))),
      face("cleared", inside(path("heart", "M50 88C18 64 10 48 12 34C15 16 40 14 50 32C60 14 85 16 88 34C90 48 82 64 50 88Z")), thing("goose", at(0.39), at(0.73), at(0.42)), thing("paw-print", at(0.66), at(0.45), at(0.25))),
    );
    return moon;
  }

  const adventure = adventureOver(stage, song, {
    guest: "goose", tall, along: "hedgehog", between: true, stopsAt: STOPS, scenes, wears: wing, front: underTheSky,
    onWon: (phrases) => {
      won = phrases;
      guests = [];
    },
    end: endOf,
  });

  return {
    ...adventure,
    begin(next) {
      part = next;
      const isEncore = next.do === "hear";
      lit.clear();
      song.phrases.forEach(({ notes }, phrase) => {
        if (isEncore || phrase < next.phrase) for (const note of notes) lit.add(note);
      });
      screen.classList.toggle("northern-dances", isEncore);
      guests = [];
      adventure.begin?.(next);
    },
    hear(event) {
      if (event.what === "verdict" && event.note !== undefined && event.how !== "mistake") light(event.note);
      adventure.hear?.(event);
    },
    over(change, ending) {
      const seconds = adventure.over?.(change, ending);
      return change === "heard" ? ENDS_AFTER : seconds;
    },
    placed() {
      guests = [];
      adventure.placed?.();
    },
    draw(moment) {
      adventure.draw?.(moment);
      const { beat, isWaiting } = moment;
      const isResting = beat === undefined || isWaiting || screen.querySelector(".northern-shy") !== null;
      // With less motion, it is only up or down.
      const up = isResting ? 0 : wantsLessMotion() ? Number(wingAt(beat) > 0.5) : wingAt(beat);
      const hop = isResting || part?.do !== "hear" || wantsLessMotion() ? 0 : swayAt(beat);
      const now = `${up.toFixed(2)} ${hop.toFixed(2)}`;
      if (now === shown) return;
      shown = now;
      wing.style.transform = `rotate(${(LIFTS * up).toFixed(1)}deg)`;
      for (const guest of guests) guest.style.transform = hop === 0 ? "" : `translateY(${(-100 * HOPS * hop).toFixed(1)}%)`;
    },
  };
}

/** In its own coordinates, which are those of the stage. */
function svg(className: string, ...children: readonly Element[]): SVGSVGElement {
  const element = shape("svg", { class: `northern-svg ${className}`, width: 1, height: 1 });
  element.append(...children);
  return element;
}

let gradients = 0;
/** An empty curtain, and its colour, which fades upwards; where the light touches the hill, it is brightest. */
function curtain(name: string, top: number, base: number): [SVGSVGElement, string] {
  const id = `northern-light-${gradients++}`;
  const gradient = shape("linearGradient", { id, gradientUnits: "userSpaceOnUse", x1: 0, x2: 0, y1: base, y2: top });
  for (const [offset, part] of [[0, "low"], [0.35, "middle"], [1, "high"]] as const) gradient.append(shape("stop", { offset, class: `northern-${part}` }));
  return [svg(`northern-lights northern-${name}`, gradient), `url(#${id})`];
}
function foldAt(from: Point, to: Point, base: number, hangs: number, apart: number, paint: string): SVGGElement {
  const fold = shape("g", { class: "northern-fold" });
  fold.append(shape("path", { d: foldOf(from, to, base, hangs), fill: paint }), shape("path", { class: "northern-rays", d: raysOf(from, to, base, apart), "stroke-width": 0.2 * apart }));
  return fold;
}

/** Small ones, always at the same places. They stand still. */
function starsIn({ left, top, width, height }: { left: number; top: number; width: number; height: number }, apart: number, size: number): SVGPathElement {
  let d = "";
  for (let i = 0; i * apart < width; i++) {
    const [x, y, r] = [left + (i + 0.3 + 0.5 * ((i * 0.618) % 1)) * apart, top + (0.06 + 0.8 * ((i * 0.382 + 0.2) % 1)) * height, size * (i % 3 === 0 ? 1.5 : 1)];
    d += `M${x.toFixed(1)} ${(y - r).toFixed(1)}L${(x + 0.3 * r).toFixed(1)} ${(y - 0.3 * r).toFixed(1)}L${(x + r).toFixed(1)} ${y.toFixed(1)}L${(x + 0.3 * r).toFixed(1)} ${(y + 0.3 * r).toFixed(1)}L${x.toFixed(1)} ${(y + r).toFixed(1)}L${(x - 0.3 * r).toFixed(1)} ${(y + 0.3 * r).toFixed(1)}L${(x - r).toFixed(1)} ${y.toFixed(1)}L${(x - 0.3 * r).toFixed(1)} ${(y - 0.3 * r).toFixed(1)}Z`;
  }
  return shape("path", { d });
}

/** The snow on the ridge, on which the goose goes. */
function snowOn({ left, right, bottom, unit }: Lane): string {
  const steps = Math.max(2, Math.round((right - left) / (3.2 * unit)));
  const step = (right - left) / steps;
  const y = bottom - (STANDS + 0.6 * SNOW) * unit;
  return `M${left.toFixed(1)} ${bottom.toFixed(1)}V${y.toFixed(1)}${Array.from({ length: steps }, (_, i) => `q${(step / 2).toFixed(1)} ${((i % 2 === 0 ? -0.8 : -0.35) * SNOW * unit).toFixed(1)} ${step.toFixed(1)} 0`).join("")}V${bottom.toFixed(1)}Z`;
}

/** A little light with eyes behind the hill. */
function peeking(x: number, { bottom, unit }: Lane): SVGSVGElement {
  const group = shape("g", { transform: `translate(${x.toFixed(1)} ${(bottom - (STANDS + 0.55 * SNOW) * unit).toFixed(1)}) scale(${(SHY * unit).toFixed(2)})` });
  group.append(
    shape("path", { class: "northern-shy-one", d: "M-.62 .2Q-.66 -.5 -.36 -.78Q-.3 -.98 -.14 -1.12Q-.1 -.94 .04 -.98Q.2 -1.2 .34 -1.2Q.3 -.96 .44 -.74Q.68 -.4 .62 .2Z" }),
    shape("path", { class: "northern-white", d: "M-.4 -.4A.17 .2 0 1 0 -.06 -.4A.17 .2 0 1 0 -.4 -.4ZM.06 -.4A.17 .2 0 1 0 .4 -.4A.17 .2 0 1 0 .06 -.4Z" }),
    shape("path", { class: "northern-pupils", d: "M-.19 -.42V-.41M.19 -.42V-.41" }),
  );
  return svg("northern-peeks", group);
}

const STAR = "M0 -1L.27 -.33L1 -.3L.42 .14L.62 .85L0 .43L-.62 .85L-.42 .14L-1 -.3L-.27 -.33Z";
function caveAt(x: number, y: number, unit: number, isWon: boolean): SVGGElement {
  const group = shape("g", { transform: `translate(${x.toFixed(1)} ${y.toFixed(1)}) scale(${unit.toFixed(2)})` });
  group.append(
    shape("path", { class: "northern-cave", d: "M-.85 .04Q-.8 -.95 0 -1Q.8 -.95 .85 .04Z" }),
    shape("path", { class: "northern-dark", d: "M-.42 .04Q-.42 -.6 0 -.62Q.42 -.6 .42 .04Z" }),
    shape("path", { class: isWon ? "northern-star northern-shines" : "northern-star", d: STAR, transform: "translate(0 -1.35) scale(.27)" }),
  );
  return group;
}

/** In the pixels of the large picture of an animal; `height`: how high it is on the screen. */
function over(name: ThingName, pixels: readonly [number, number], className: string, height: string): SVGSVGElement {
  const { size, anchor } = THINGS[name];
  const element = shape("svg", { class: `northern-over ${className}`, viewBox: `0 0 ${pixels[0]} ${pixels[1]}` });
  Object.assign(element.style, { height, width: `calc(${height} * ${size[0] / size[1]})`, left: `calc(${height} * ${-anchor[0] / size[1]})`, top: `calc(${height} * ${-anchor[1] / size[1]})` });
  return element;
}
const BEAR = [351, 261] as const;
/** The music has woken him: he opens his eyes, and stays where he lies so well. */
function eyesAt(height: number): SVGSVGElement {
  const eyes = over("bear-asleep", BEAR, "", `${height}px`);
  for (const [cx, cy] of [[106, 178], [173, 154]]) {
    eyes.append(shape("circle", { class: "northern-lid", cx, cy, r: 19 }), shape("circle", { class: "northern-eye", cx, cy, r: 14 }), shape("circle", { class: "northern-pupil", cx: cx + 2, cy: cy - 3, r: 8.5 }), shape("circle", { class: "northern-white", cx: cx + 5, cy: cy - 7, r: 3 }));
  }
  return eyes;
}
function snoresAt(height: number): SVGSVGElement {
  const snores = over("bear-asleep", BEAR, "northern-snores", `${height}px`);
  snores.append(shape("path", { d: "M40 40h30l-30 32h30M84 -14h38l-38 40h38" }));
  return snores;
}

/** The shoulder of the painted goose, in the pixels of her large picture. */
const GOOSE_PIXELS = [286, 378] as const;
const SHOULDER = [172, 196] as const;
/** It lies on the painted one, and turns round the shoulder. `--tall`: how high she is. */
function wingOf(): SVGSVGElement {
  const wing = over("goose", GOOSE_PIXELS, "northern-wing", "var(--tall)");
  const drawing = shape("g", { transform: `translate(${SHOULDER.join(" ")})` });
  drawing.append(
    shape("path", { class: "northern-feathers", d: "M20 -4C12 -34 -40 -40 -92 -36Q-128 -34 -150 -44Q-152 -24 -128 -14Q-146 -10 -156 -14Q-150 8 -116 10Q-126 18 -136 18Q-120 36 -86 30Q-90 38 -98 42Q-70 52 -40 42C-6 36 24 24 20 -4Z" }),
    shape("path", { class: "northern-quills", d: "M-128 -14Q-104 -10 -84 -12M-116 10Q-94 12 -72 6M-86 30Q-66 28 -50 20" }),
  );
  wing.append(drawing);
  wing.style.transformOrigin = `${(100 * SHOULDER[0]) / GOOSE_PIXELS[0]}% ${(100 * SHOULDER[1]) / GOOSE_PIXELS[1]}%`;
  return wing;
}

/** Up there the goose stands, as everybody has to see who conducts. */
const moundAt = (x: number, y: number, size: number) => shape("path", { class: "northern-mound", d: `M${x - 0.75 * size} ${y + 0.5 * size}Q${x - 0.42 * size} ${y - 0.06 * size} ${x} ${y - 0.05 * size}T${x + 0.75 * size} ${y + 0.5 * size}Z` });

/** At the end: far mountains, and the snow on which all stand. */
function hillsOf(left: number, right: number, y: number, bottom: number, size: number): Element[] {
  const wide = right - left;
  const count = Math.max(3, Math.round(wide / (1.5 * size)));
  const peaks = Array.from({ length: count }, (_, i) => {
    const [from, to] = [left + (i * wide) / count, left + ((i + 1) * wide) / count];
    return `L${((from + to) / 2).toFixed(0)} ${(y - (0.32 + 0.24 * ((i * 0.618) % 1)) * size).toFixed(0)}L${to.toFixed(0)} ${(y - 0.02 * size).toFixed(0)}`;
  }).join("");
  return [
    shape("path", { class: "northern-peaks", d: `M${left} ${bottom}V${y}${peaks}V${bottom}Z` }),
    shape("path", { class: "northern-white", d: `M${left} ${bottom}V${y + 0.1 * size}Q${left + 0.25 * wide} ${y - 0.22 * size} ${left + 0.5 * wide} ${y - 0.02 * size}T${right} ${y + 0.02 * size}V${bottom}Z` }),
    shape("path", { class: "northern-shade", d: `M${left} ${bottom}V${y + 0.62 * size}Q${left + 0.3 * wide} ${y + 0.42 * size} ${left + 0.55 * wide} ${y + 0.52 * size}T${right} ${y + 0.46 * size}V${bottom}Z` }),
  ];
}
