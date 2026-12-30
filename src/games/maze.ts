// "The badger's maze" (DESIGN.md, section 3, "The big adventures"): the last concert of the burrow. The badger walks in his sleep through his own sett,
// below the notes. Each right tone lights a lantern and shows him the turn; a wrong one lets him walk into a dead end, where somebody lives. At the
// loud stroke of the symphony he wakes up. Why so: docs/GAMES.md.

import type { Game, GameKind } from "../game/game.ts";
import type { Part } from "../game/rules.ts";
import { shape } from "../game/shape.ts";
import type { Stage } from "../game/stage.ts";
import { createThing, type ThingName, THINGS } from "../game/things.ts";
import type { Expected } from "../judge/passage.ts";
import type { Note, Song } from "../music/song.ts";
import { adventureOver, type End, type Scene, STANDS, type Stretch } from "./adventure.ts";
import { concert, type Front } from "./concert.ts";
import { rowInFront } from "./friends.ts";
import type { Lane } from "./stretches.ts";
import { type Fork, floorsIn, forksOf, highAt, strokeIn, type Turn, wayOf } from "./sett.ts";
import "./maze.css";

/** In distances of the lines: more than *The run* has, as the paths lie above each other. On most screens no note gets smaller by it: docs/GAMES.md. */
export const MAZE_ROOM = 3.2;
/** In units of the lane. */
export const BADGER = 1.5;
/** In its heights: it shuffles. */
export const SHUFFLE = 0.08;
/** In units: so far before the end of a dead end the badger stops, so that one sees who lives there. */
const STOPS = 0.95;
const HOME = 0.36;
/** In units: so far inside the earth the paths begin and end. */
const EDGE = 0.45;
const LAMP = 0.75;
const DOOR = 1.3;
/** In his heights: so long he gets in the jump. */
const JUMPS = 1.06;
/** In seconds: how long the badger jumps and is startled. */
const STARTLED = 1.6;
/** In the row in front: where the badger stands, how large he is beside the fox, and how much higher than the others, in heights of the fox. */
const STANDS_AT = 0.625;
const SMALLER = 0.8;
const HIGHER = 0.2;
/** Of the height of the screen: from where on the whole maze is shown at the end, if the words stand above it. */
const MAP_UPRIGHT = 0.42;
/** In its units: the height of a row, at least and at most, and so much from note to note that each has its dead end. */
const MAP_ROW = 2.5;
const MAP_HIGHEST = 3.6;
const MAP_GAP = 2.9;

const THINGS_HERE: readonly ThingName[] = ["badger", "paw-print"];

export const mazeIn = (song: Song): GameKind => {
  const kind = concert(song.phrases.length);
  return {
    ...kind,
    room: { above: 0, below: MAZE_ROOM },
    things: THINGS_HERE,
    large: { movements: kind.large!.movements, things: [...kind.large!.things, "badger"] },
    make: (stage) => mazeOver(stage, song),
  };
};

const SCENES = ["roots", "ladders", "echo", "bedroom", "stars"] as const;
type SceneName = (typeof SCENES)[number];

function mazeOver(stage: Stage, song: Song): Game {
  const floors = floorsIn(song);
  const stroke = strokeIn(song);
  /** Whose tone was right, or could not be heard surely: from there on, the way is lit. */
  const lit = new Set<Note>();
  /** What lights up for a note, as it is drawn now, and where the badger is there. */
  const drawn = new Map<Note, { lights: readonly Element[]; lane: Lane; high: number }>();
  let part: Part | undefined;
  let isAwake = false;
  let calmFrom = Infinity;

  /** All notes of a phrase are on several lines, perhaps. */
  const forksIn = ({ lane, notes, isEnd }: Stretch): Fork[] =>
    forksOf(notes, notes.map(({ note }) => floors.get(note.notes[0])!), lane.right - (isEnd ? 0.5 * BADGER : EDGE) * lane.unit, lane.unit);
  const nearest = (x: number, forks: readonly Fork[]) => [...forks].sort((a, b) => Math.abs(a.x - x) - Math.abs(b.x - x)).at(0);

  const scenes = SCENES.map((name): Scene => ({
    name: `maze adventure-${name}`,
    hop: SHUFFLE,
    way(stretch) {
      const way = wayOf(forksIn(stretch));
      return (x) => highAt(way, x);
    },
    astray(x, stretch) {
      const { astray } = nearest(x, forksIn(stretch)) ?? {};
      return astray && { x: Math.max(x, astray.at(-1)!.x - STOPS * stretch.lane.unit), way: (at) => (at < x ? highAt(wayOf(forksIn(stretch)), at) : highAt(astray, at)) };
    },
    draw(stretch) {
      const { lane, notes } = stretch;
      const forks = forksIn(stretch);
      const picture = pictureOf(lane, forks, name);
      forks.forEach((fork, i) => {
        const [note] = notes[i].note.notes;
        const lights = [picture.ways[i], picture.lamps[i]];
        drawn.set(note, { lights, lane, high: fork.on[0].high });
        if (lit.has(note)) for (const light of lights) light.classList.add("maze-lit");
      });
      return [picture.element];
    },
    startle(x, { bottom, unit }, [picture]) {
      const homes = [...picture.querySelectorAll<SVGElement>(".maze-home")];
      const home = homes.find((one) => Math.abs(Number(one.dataset.of) - x) < 1);
      if (home === undefined) return [pop(name, x, bottom - 2 * unit, unit)];
      home.classList.add("maze-woken");
      return [pop(name, Number(home.dataset.x), Number(home.dataset.y), unit)];
    },
  }));

  function light(note: Expected): void {
    const [one] = note.notes;
    lit.add(one);
    for (const element of drawn.get(one)?.lights ?? []) element.classList.add("maze-lit");
  }
  function setAwake(is: boolean): void {
    isAwake = is;
    calmFrom = Infinity;
    stage.element.classList.toggle("maze-awake", is);
    stage.element.classList.remove("maze-startled");
  }
  /** The surprise. */
  function wakeUp(): void {
    if (isAwake) return;
    setAwake(true);
    const place = drawn.get(stroke.note);
    // As high as there is room below the notes.
    const free = place === undefined ? 0 : (MAZE_ROOM - STANDS - place.high - JUMPS * BADGER) * place.lane.unit;
    stage.element.style.setProperty("--jump", `${-Math.max(0, free)}px`);
    stage.element.classList.add("maze-startled");
    calmFrom = stage.now + STARTLED;
  }
  const isStroke = (note: Expected | undefined) => note?.notes.includes(stroke.note) === true;

  function wholeMaze(): Front {
    const { width, height } = stage.size;
    const { y, size } = rowInFront(stage.size);
    const top = width < height ? MAP_UPRIGHT * height : (stage.plan?.bar ?? 0) + 0.02 * height;
    const badger = createThing("badger", { x: STANDS_AT * width, y: y - HIGHER * size }, SMALLER * size, "maze-badger", stage.foxSize);
    const mound = document.createElement("div");
    mound.className = "maze-mound";
    const wide = 1.05 * size;
    Object.assign(mound.style, { left: `${STANDS_AT * width - wide / 2}px`, top: `${y - (HIGHER + 0.06) * size}px`, width: `${wide}px`, height: `${(HIGHER + 0.06) * size}px` });
    return { on: [mapOf(song, floors, { left: 0.04 * width, top, width: 0.92 * width, height: y - 1.05 * size - top }), mound, badger], higher: {} };
  }

  function doorOf(stretch: Stretch, what: End): Element {
    const { right, bottom, unit } = stretch.lane;
    const high = forksIn(stretch).at(-1)?.on.at(-1)?.high ?? 0;
    return door(what, right - 0.5 * BADGER * unit, bottom - (STANDS + high) * unit, unit);
  }

  const adventure = adventureOver(stage, song, { guest: "badger", tall: BADGER, room: MAZE_ROOM, scenes, wears: nightcap(), end: doorOf, front: wholeMaze });
  return {
    ...adventure,
    begin(next) {
      part = next;
      const isEncore = next.do === "hear";
      lit.clear();
      song.phrases.forEach(({ notes }, phrase) => {
        if (isEncore || phrase < next.phrase) for (const note of notes) lit.add(note);
      });
      // In the encore he has fallen asleep again, so the joke comes once more.
      setAwake(!isEncore && next.phrase > stroke.phrase);
      adventure.begin?.(next);
    },
    hear(event) {
      if (event.what === "verdict" && event.note !== undefined && event.how !== "mistake") {
        light(event.note);
        if (part?.do === "play" && isStroke(event.note)) wakeUp();
      }
      adventure.hear?.(event);
    },
    draw(moment) {
      const { now, beat } = moment;
      if (part?.do === "hear" && beat !== undefined && !isAwake && beat >= song.phrases[stroke.phrase].start + stroke.note.start) wakeUp();
      if (now >= calmFrom) {
        calmFrom = Infinity;
        stage.element.classList.remove("maze-startled");
      }
      adventure.draw?.(moment);
    },
  };
}

/** In its own coordinates, which are those of the stage. */
function svg(className: string, ...children: readonly Element[]): SVGSVGElement {
  const element = shape("svg", { class: `maze-svg ${className}`, width: 1, height: 1 });
  element.append(...children);
  return element;
}
const lineOf = (turns: readonly { x: number; y: number }[]) => turns.map(({ x, y }, i) => `${i === 0 ? "M" : "L"}${x.toFixed(1)} ${y.toFixed(1)}`).join("");

/** The paths of one line: first all as they are in the dark, and over them what lights up, for each note. */
function pictureOf({ left, bottom, top, unit }: Lane, forks: readonly Fork[], scene: SceneName) {
  const at = ({ x, high }: Turn) => ({ x, y: bottom - (STANDS + high) * unit });
  const ceiling = top + 0.5 * unit;
  const [first] = forks;
  const all = [
    ...(first === undefined ? [] : [[{ x: left + EDGE * unit, high: first.on[0].high }, first.on[0]]]),
    ...forks.flatMap(({ on, astray }) => [on, ...(astray === undefined ? [] : [astray])]),
  ].map((turns) => lineOf(turns.map(at))).join("");
  const ways = forks.map(({ on }) => shape("path", { class: "maze-way", d: lineOf(on.map(at)), "stroke-width": 0.3 * unit }));
  const lamps = forks.map(({ x }) => lamp(x, ceiling, unit));
  const homes = forks.flatMap(({ x, astray }) => {
    if (astray === undefined) return [];
    const end = at(astray.at(-1)!);
    const home = eyes(end.x, end.y, HOME * unit);
    Object.assign(home.dataset, { of: x, x: end.x, y: end.y });
    return [home];
  });
  const element = svg(
    "",
    ...decorate(scene, forks, ceiling, unit),
    shape("path", { class: "maze-wall", d: all, "stroke-width": 0.5 * unit }),
    shape("path", { class: "maze-path", d: all, "stroke-width": 0.34 * unit }),
    ...(scene === "ladders" ? forks.flatMap(({ on }) => rungs(on.map(at), unit)) : []),
    ...ways, ...homes, ...lamps,
  );
  return { element, ways, lamps };
}

/** Somebody who lives in the dark: asleep, or with wide eyes. */
function eyes(x: number, y: number, r: number): SVGGElement {
  const home = shape("g", { class: "maze-home" });
  home.append(
    shape("circle", { class: "maze-dark", cx: x, cy: y, r }),
    shape("path", { class: "maze-asleep", d: [-0.42, 0.42].map((side) => `M${x + (side - 0.24) * r} ${y}q${0.24 * r} ${0.3 * r} ${0.48 * r} 0`).join(""), "stroke-width": 0.16 * r }),
    ...[-0.42, 0.42].flatMap((side) => [
      shape("circle", { class: "maze-eye", cx: x + side * r, cy: y - 0.05 * r, r: 0.34 * r }),
      shape("circle", { class: "maze-eye maze-pupil", cx: x + side * r, cy: y, r: 0.15 * r }),
    ]),
  );
  return home;
}

/** It hangs from the ceiling. A burning one has rays, so that not only its colour tells it. */
function lamp(x: number, y: number, unit: number): SVGGElement {
  const u = LAMP * unit;
  const lamp = shape("g", { class: "maze-lamp", transform: `translate(${x} ${y}) scale(${u})` });
  lamp.append(
    shape("circle", { class: "maze-glow", cx: 0, cy: 0.62, r: 0.62 }),
    shape("path", { class: "maze-rays", d: "M-.5 .62H-.78M.5 .62H.78M-.38 .95L-.58 1.12M.38 .95L.58 1.12" }),
    shape("path", { class: "maze-frame", d: "M0 0V.26M-.2 .32H.2M-.24 .94H.24M-.2 .32L-.24 .94M.2 .32L.24 .94" }),
    shape("path", { class: "maze-flame", d: "M0 .42Q.17 .66 0 .84Q-.17 .66 0 .42Z" }),
  );
  return lamp;
}

/** Where a path goes from one floor to another. */
function rungs(turns: readonly { x: number; y: number }[], unit: number): Element[] {
  if (turns.length < 4) return [];
  const [, from, to] = turns;
  const d = [0.2, 0.5, 0.8].map((share) => `M${from.x + (to.x - from.x) * share - 0.24 * unit} ${from.y + (to.y - from.y) * share}h${0.48 * unit}`).join("");
  return [shape("path", { class: "maze-rung", d, "stroke-width": 0.09 * unit })];
}

/** Between the lanterns, so that each part of the sett looks different. Pale, and never at a note. */
function decorate(scene: SceneName, forks: readonly Fork[], y: number, unit: number): Element[] {
  return forks.flatMap(({ x, on }, i) => {
    const middle = x + Math.min(on.at(-1)!.x - x, 5 * unit) / 2;
    if (middle - x < 1.1 * unit) return [];
    const at = `translate(${middle} ${y}) scale(${unit})`;
    if (scene === "roots") return [shape("path", { class: "maze-root", transform: at, d: i % 2 === 0 ? "M-.3 0Q-.1 .3 -.35 .6T-.2 1M.2 0Q.1 .3 .35 .5" : "M0 0Q.2 .35 0 .6T.15 1.1M0 .55L-.3 .8" })];
    if (scene === "ladders") return i % 2 === 0 ? [shape("path", { class: "maze-stones", transform: at, d: "M-.5 .3q.2 -.2 .4 0t-.4 0M.1 .55q.2 -.2 .4 0t-.4 0" })] : [];
    if (scene === "echo") return [shape("path", { class: "maze-arcs", transform: at, d: "M-.25 0A.25 .25 0 0 0 .25 0M-.5 0A.5 .5 0 0 0 .5 0M-.75 0A.75 .75 0 0 0 .75 0" })];
    if (scene === "bedroom") return i % 2 === 0 ? [shape("path", { class: "maze-picture", transform: at, d: "M0 0L-.3 .25H.3ZM-.42 .25H.42V.9H-.42ZM-.1 .72a.12 .1 0 1 0 .01 0M.02 .7V.38" })] : [];
    return [shape("path", { class: "maze-star", transform: `translate(${middle} ${y + (i % 2 === 0 ? 0.45 : 0.8) * unit}) scale(${(i % 3 === 0 ? 0.32 : 0.2) * unit})`, d: STAR })];
  });
}
const STAR = "M0 -1L.27 -.33L1 -.3L.42 .14L.62 .85L0 .43L-.62 .85L-.42 .14L-1 -.3L-.27 -.33Z";

/** What flies up in the dead end. */
function pop(scene: SceneName, x: number, y: number, unit: number): SVGSVGElement {
  const glyphs: Record<SceneName, { d: string; size: number }> = {
    roots: { d: "M-1 0Q-.6 -1 .3 -.8T1 .2Q.4 1 -.4 .8Z", size: 0.13 },
    ladders: { d: STAR, size: 0.2 },
    echo: { d: "M-1 .4A1.1 1.1 0 0 1 1 .4L.7 .6A.8 .8 0 0 0 -.7 .6Z", size: 0.3 },
    bedroom: { d: "M-1 .6Q-.6 -.8 1 -.6Q.6 .6 -1 .6Z", size: 0.22 },
    stars: { d: STAR, size: 0.24 },
  };
  const { d, size } = glyphs[scene];
  const places = [[-0.75, -0.35], [-0.42, -0.75], [0, -0.95], [0.42, -0.75], [0.75, -0.35]];
  return svg("maze-pop", ...places.map(([across, up]) => shape("path", { d, transform: `translate(${x + across * unit} ${y + 0.8 * up * unit}) rotate(${70 * across}) scale(${size * unit})` })));
}

/** At the end of a phrase: a round door, which opens when it is won. The last one leads out, to the moon. `y`: its threshold. */
function door(what: End, x: number, y: number, unit: number): SVGSVGElement {
  const group = shape("g", { transform: `translate(${x} ${y}) scale(${DOOR * unit})` });
  const arch = "M-.45 .06V-.5A.45 .45 0 0 1 .45 -.5V.06Z";
  group.append(shape("path", { class: "maze-arch", d: arch }));
  if (what === "open") group.append(shape("path", { class: "maze-boards", d: "M-.15 .04V-.9M.15 .04V-.9M-.42 -.3H.42" }), shape("circle", { class: "maze-knob", cx: 0.28, cy: -0.42, r: 0.06 }));
  if (what === "won") group.append(shape("path", { class: "maze-leaf", d: "M-.45 .06V-.5A.45 .45 0 0 1 -.3 -.83L-.62 -.7V.16Z" }));
  if (what === "finish") group.append(shape("path", { class: "maze-moon", d: "M.12 -.82A.26 .26 0 1 0 .26 -.4A.24 .24 0 0 1 .12 -.82Z" }), shape("path", { class: "maze-moon", transform: "translate(-.24 -.2) scale(.09)", d: STAR }));
  return svg(`maze-door maze-${what}`, group);
}

/** He wears it while he sleeps; and what is seen beside his head. In the pixels of the large picture of the badger. */
function nightcap(): SVGSVGElement {
  const [width, height] = [318, 372];
  const wears = shape("svg", { class: "maze-wears", viewBox: `0 0 ${width} ${height}` });
  const cap = shape("g", { class: "maze-cap" });
  cap.append(
    shape("path", { class: "maze-cloth", d: "M116 44C100 -2 60 -6 34 40C24 62 26 84 34 98C48 76 60 62 84 58Z" }),
    shape("path", { class: "maze-cloth", d: "M112 52C110 8 176 -14 214 18L218 34C180 26 146 34 112 60Z" }),
    shape("path", { class: "maze-hem", d: "M112 58C146 32 182 24 220 34" }),
    shape("circle", { class: "maze-tassel", cx: 34, cy: 106, r: 17 }),
  );
  const snores = shape("path", { class: "maze-snores", d: "M262 6h26l-26 28h26M300 -34h36l-36 38h36" });
  const bang = shape("g", { class: "maze-bang", transform: "translate(330 40)" });
  bang.append(shape("path", { class: "maze-burst", d: STAR, transform: "scale(74)" }), shape("path", { class: "maze-mark", d: "M0 -30V8M0 28V29" }));
  wears.append(cap, snores, bang);
  wears.style.width = `calc(var(--tall) * ${width / height})`;
  wears.style.left = `calc(var(--tall) * ${-THINGS.badger.anchor[0] / THINGS.badger.size[1]})`;
  wears.style.top = `calc(var(--tall) * ${-THINGS.badger.anchor[1] / THINGS.badger.size[1]})`;
  return wears;
}

/** The whole maze as one way, from row to row to and fro, with all its lanterns. In CSS pixels. */
function mapOf(song: Song, floors: ReadonlyMap<Note, number>, box: { left: number; top: number; width: number; height: number }): SVGSVGElement {
  // Where the screen is narrow, a phrase has two rows.
  const parts = box.width < box.height * 1.6 ? 2 : 1;
  const rows = song.phrases.flatMap(({ notes, length }) => Array.from({ length: parts }, (_, i) => {
    const [from, until] = [(i * length) / parts, ((i + 1) * length) / parts];
    // Of what is struck together, one stands for all.
    return { from, length: length / parts, notes: notes.filter(({ start }, n) => start >= from && start < until && start !== notes[n - 1]?.start) };
  })).filter(({ notes }) => notes.length > 0);
  const most = Math.max(...rows.map(({ notes }) => notes.length));
  const unit = Math.min(box.height / rows.length / MAP_ROW, box.width / (most + 1) / MAP_GAP);
  const high = Math.min(box.height / rows.length, MAP_HIGHEST * unit);
  const tall = rows.length * high;
  const top = box.top + box.height - tall;
  const inner = { left: box.left + 1.4 * unit, width: box.width - 2.8 * unit };
  const way: { x: number; y: number }[] = [];
  const others: string[] = [];
  const signs: Element[] = [];
  rows.forEach(({ from, notes, length }, row) => {
    const turned = (x: number) => (row % 2 === 0 ? x : 2 * inner.left + inner.width - x);
    const y = top + (row + 1) * high - 0.35 * unit;
    const at = ({ x, high }: Turn) => ({ x: turned(x), y: y - high * unit });
    const forks = forksOf(notes.map(({ start }) => ({ x: inner.left + (inner.width * (start - from + 0.4)) / length })), notes.map((note) => floors.get(note)!), inner.left + inner.width, 0.8 * unit);
    way.push(at({ x: inner.left, high: forks[0].on[0].high }), ...wayOf(forks).map(at));
    for (const { x, on, astray } of forks) {
      signs.push(shape("circle", { class: "maze-light", cx: turned(x), cy: at(on[0]).y, r: 0.26 * unit }));
      if (astray === undefined) continue;
      others.push(lineOf(astray.map(at)));
      const end = at(astray.at(-1)!);
      signs.push(eyes(end.x, end.y, 0.32 * unit));
    }
  });
  const [d, all] = [lineOf(way), others.join("")];
  const [last] = way.slice(-1);
  return svg(
    "maze-map",
    shape("rect", { class: "maze-earth", x: box.left, y: top, width: box.width, height: tall + 0.3 * unit, rx: 1.2 * unit }),
    shape("path", { class: "maze-wall", d: all + d, "stroke-width": 0.5 * unit }),
    shape("path", { class: "maze-path", d: all + d, "stroke-width": 0.34 * unit }),
    // It lights up from the beginning to the end.
    shape("path", { class: "maze-way maze-lit maze-all", d, pathLength: 1, "stroke-width": 0.34 * unit }),
    ...signs,
    ...door("finish", last.x, last.y + 0.1 * unit, unit).children,
  );
}
