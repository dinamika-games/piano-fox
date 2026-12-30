// What the big adventures at the end of each world have in common (DESIGN.md, section 3): a concert, below whose notes a way leads through several
// scenes. A guest goes along on it, exactly with the beat. A finished stretch gets its full colours and a flag. How the next one uses it: docs/GAMES.md.
//
// It only draws, as each game: what is right, and what comes next, is that of the concert.

import { wantsLessMotion } from "../game/foxpictures.ts";
import type { Game } from "../game/game.ts";
import type { Part } from "../game/rules.ts";
import { shape } from "../game/shape.ts";
import type { Stage } from "../game/stage.ts";
import { createThing, placeThing, type ThingName, THINGS } from "../game/things.ts";
import { type Expected, passageOf } from "../judge/passage.ts";
import type { LinePlace } from "../music/sheet.ts";
import type { Song } from "../music/song.ts";
import { type ConcertOptions, concertOver } from "./concert.ts";
import { driftAt, guestAt, type Lane, lanesOf, ROOM, sceneOf, type Stop } from "./stretches.ts";
import "./adventure.css";

/** One line of a phrase, as a scene draws it. */
export interface Stretch {
  readonly lane: Lane;
  readonly phrase: number;
  /** The notes on it, by the middle of their heads. */
  readonly notes: readonly { readonly x: number; readonly note: Expected }[];
  /** The last line of the phrase. */
  readonly isEnd: boolean;
}

export type Way = (x: number) => number;

export interface Scene {
  /** The ground gets the class `adventure-NAME`. */
  readonly name: string;
  /** How high the guest hops here, in its own heights; 0: it glides. */
  readonly hop: number;
  /** Where the way goes up and down: how high it is at `x`, in units of the lane. Without it, it is level. */
  way?(stretch: Stretch): Way;
  /** After a mistake at the note at `x`, the guest goes astray: to there, on this way. Without it, the guest looks back where it is. */
  astray?(x: number, stretch: Stretch): { readonly x: number; readonly way: Way } | undefined;
  /** What stands on the lane; nothing where the signs of the time come, at the notes, that would hide them. */
  draw(stretch: Stretch): Element[];
  /** A mistake at this place: something funny happens, until the next try. It may also change what `draw` made. */
  startle?(x: number, lane: Lane, drawn: readonly Element[]): Element[];
}

export interface AdventureOptions extends Pick<ConcertOptions, "front"> {
  readonly guest: ThingName;
  /** How high the guest is, in units of the lane. With its hops, it has to stay in it. */
  readonly tall: number;
  /** In the order of the song. */
  readonly scenes: readonly Scene[];
  /** So many seconds after the fox the guest comes to the end of the last stretch. */
  arrives?(): number;
  /** How high the lane is, in its units, if it is more than that of *The run*. The `room` of the kind has to ask for the same. */
  readonly room?: number;
  /** With two staffs, the way leads between them, behind the notes: so it is there on each screen, also on a phone held sideways. With one staff, it is below the notes. */
  readonly between?: boolean;
  /** One of the four friends who goes along with the guest, so it is missing among them until the end. */
  readonly along?: ThingName;
  /** The guest leans as steep as its way is, as on a sledge. */
  readonly tilts?: boolean;
  /** So many phrases are won now. */
  onWon?(phrases: number): void;
  /** In units of the lane: so far from the right end the guest stops when a phrase is won, if somebody stands there. */
  readonly stopsAt?: number;
  /** Moves with the guest. `--tall` is how high the guest is. */
  readonly wears?: Element;
  /** What stands at the end of a phrase, instead of the flag. */
  end?(stretch: Stretch, what: End): Element;
}

/** Not won yet, won, or the end of the song, which is seen from the start. */
export type End = "open" | "won" | "finish";

/** In units of the lane: the guest begins below the clef, and stands a little above the lower edge. */
const START = 1.7;
export const STANDS = 0.08;
const FLAG = 1.2;
/** The ground begins a little lower than the lane, as a glowing note may reach down there. */
const GROUND = 0.5;
/** In seconds: how long the guest looks back after a mistake, as long as the fox stumbles; and how long it goes back, or to the end. */
const LOOKS = 1;
const GOES = 0.6;
/** The same into a dead end; there it has to be before it goes back. */
const STRAYS = 0.45;
/** In units of the lane: so far before and behind the guest we look how steep its way is. */
const TILTS = 0.6;
/** In seconds, for a hop on such a way. */
const HOPS = 0.2;

/** It needs `room` of *The run*, and `large` of the concert, so begin the kind with `...concert(…)`. */
export function adventureOver(stage: Stage, song: Song, { guest: name, tall, scenes, arrives = () => 0, room = ROOM, between: isBetween = false, along, tilts = false, stopsAt = 0.5 * tall, onWon, wears, end = ({ lane }, what) => flag(lane, what), front }: AdventureOptions): Game {
  const lanes = layer("adventure-lanes");
  const guest = layer("adventure-guest");
  const picture = createThing(name, { x: 0, y: 0 }, stage.foxSize);
  guest.append(picture, ...(wears === undefined ? [] : [wears]));
  let hasLane = false;
  // Without any room for its way, the guest is a friend among the others.
  const concert = concertOver(stage, song.phrases.length, { low: true, front, away: () => (hasLane ? (along ?? name) : undefined) });
  stage.behind.prepend(lanes);
  // Before the friends, but behind the signs of the time. Between the staffs, it must cover no note.
  if (isBetween && song.written.hands.length > 1) {
    lanes.after(guest);
    // Where both hands play at once, there are notes on its way, which have to stay easy to read.
    guest.classList.toggle("adventure-pale", passageOf(song, song.phrases).notes.some(({ notes }) => new Set(notes.map(({ hand }) => hand)).size > 1));
  } else stage.before.insertBefore(guest, stage.before.lastElementChild);
  /** It floats or slides, and never hops. */
  const glides = scenes.every(({ hop }) => hop === 0);

  const all = passageOf(song, song.phrases).notes;
  let part: Part | undefined;
  let notes: readonly Expected[] = [];
  /** So many phrases are won. */
  let won = 0;
  let last: Expected | undefined;
  let drawn: { phrase: number; key: string; stretch: Stretch; way?: Way; element: HTMLElement; things: readonly Element[] }[] = [];
  let stops: readonly Stop[] = [];
  let shown = "";
  /** Off the beat, it goes from one place to another. */
  let walk: { from: number; to: number; lane: Lane; at: number; until: number; way?: Way } | undefined;
  let stands: { x: number; lane: Lane; way?: Way } | undefined;
  let isBack = false;
  let goesBackAt = Infinity;
  /** The beat leads it, until something has gone wrong or the try is over. */
  let isLed = false;

  const phraseOf = (note: Expected) => (part?.phrase ?? 0) + note.phrase;
  const sceneFor = (phrase: number) => scenes[sceneOf(phrase, song.phrases.length, scenes.length)];
  const laneOf = (note: Expected | undefined): Lane | undefined => {
    const line = note && stage.lineOf(note);
    return line && drawn.find(({ key }) => key === keyOf(line))?.stretch.lane;
  };
  const startOn = (lane: Lane) => lane.left + START * lane.unit;

  function drawLanes(): void {
    const floor = stage.size.height - (stage.plan?.ground ?? 0);
    const now = part?.do === "hear" ? 0 : (part?.phrase ?? 0);
    const phrases = song.phrases.map((_, i) => i);
    // A line which is played twice has the scene of what comes next.
    const inOrder = [...phrases.slice(now), ...phrases.slice(0, now).reverse()];
    const lines = new Map<string, { line: LinePlace; phrase: number; isEnd: boolean }>();
    for (const phrase of inOrder) {
      stage.linesOf(phrase).forEach((line, i, { length }) => {
        if (!lines.has(keyOf(line))) lines.set(keyOf(line), { line, phrase, isEnd: i === length - 1 });
      });
    }
    const each = [...lines];
    const places = lanesOf(each.map(([, { line }]) => line), floor, room, isBetween);
    drawn = each.flatMap(([key, { phrase, isEnd }], i) => {
      const lane = places[i];
      if (lane === undefined) return [];
      const own = all.filter((note) => note.phrase === phrase).flatMap((note) => {
        const [line, place] = [stage.lineOf(note), stage.placeOf(note)];
        return line !== undefined && place !== undefined && keyOf(line) === key ? [{ x: place.x, note }] : [];
      });
      const stretch: Stretch = { lane, phrase, notes: own, isEnd };
      const scene = sceneFor(phrase);
      const element = layer(`adventure-lane${phrase < won ? " adventure-won" : ""}`);
      const ground = layer(`adventure-ground adventure-${scene.name}`);
      const from = lane.top + (lane.isBetween ? 0 : GROUND * lane.unit);
      Object.assign(ground.style, { left: `${lane.left}px`, top: `${from}px`, width: `${lane.right - lane.left}px`, height: `${lane.bottom - from}px` });
      const things = scene.draw(stretch);
      element.append(ground, ...things, ...(isEnd ? [end(stretch, phrase === song.phrases.length - 1 ? "finish" : phrase < won ? "won" : "open")] : []));
      return [{ phrase, key, stretch, way: scene.way?.(stretch), element, things }];
    });
    lanes.replaceChildren(...drawn.map(({ element }) => element));
    hasLane = drawn.length > 0;
    guest.hidden = !hasLane;
    const [first] = drawn;
    if (first !== undefined) {
      const size = tall * first.stretch.lane.unit;
      placeThing(picture, name, { x: 0, y: 0 }, size / THINGS[name].size[1]);
      guest.style.setProperty("--tall", `${size}px`);
    }
    stops = notes.map((note) => ({ start: note.start, x: stage.placeOf(note)?.x ?? 0, lane: laneOf(note) }));
  }

  /** Goes to `x` on this lane, whatever it was doing. */
  function go(lane: Lane | undefined, x: (lane: Lane) => number, seconds = GOES): void {
    goesBackAt = Infinity;
    isLed = false;
    if (lane === undefined) return;
    const to = x(lane);
    const { x: from, way } = stands !== undefined && isSame(stands.lane, lane) ? stands : { x: lane.left };
    isBack = to < from;
    walk = { from, to, lane, at: stage.now, until: stage.now + seconds, way };
  }
  const goToStart = () => go(laneOf(notes[0]), startOn);
  const goToEnd = (note: Expected | undefined, seconds?: number) => go(laneOf(note), ({ right, unit }) => right - stopsAt * unit, seconds);

  function win(phrases: number): void {
    if (phrases === won) return;
    won = phrases;
    onWon?.(won);
    drawLanes();
  }

  /** Where it is now; `high` in its own heights. */
  function whereNow(now: number, beat: number | undefined): { x: number; lane: Lane; high: number; way?: Way } | undefined {
    if (walk !== undefined) {
      const { from, to, lane, at, until, way } = walk;
      const share = Math.min(1, (now - at) / (until - at));
      if (share < 1 && !wantsLessMotion()) return { lane, way, x: from + (to - from) * share, high: glides ? 0 : 0.25 * Math.abs(Math.sin((Math.PI * (now - at)) / HOPS)) };
      walk = undefined;
      isBack = false;
      // Astray, it stays on that way until it has gone back.
      return { x: to, lane, high: 0, way: goesBackAt < Infinity ? way : undefined };
    }
    const lane = laneOf(notes[0]);
    if (!isLed || beat === undefined || (lane === undefined && stops.every((stop) => stop.lane === undefined))) return stands && { ...stands, high: 0 };
    const place = (glides ? driftAt : guestAt)(stops, beat, { lane, x: lane === undefined ? 0 : startOn(lane) });
    if (place === undefined) return undefined;
    if (!wantsLessMotion()) {
      const scene = drawn.find(({ stretch }) => stretch.lane === place.lane);
      return { ...place, high: place.high * (scene === undefined ? 0 : sceneFor(scene.phrase).hop) };
    }
    // Only another place with each note.
    const at = stops.filter(({ start }) => start <= beat).at(-1);
    return at === undefined ? lane && { x: startOn(lane), lane, high: 0 } : at.lane && { x: at.x, lane: at.lane, high: 0 };
  }

  return {
    ...concert,
    begin(one) {
      const isFirst = part === undefined;
      part = one;
      ({ notes } = one.passage);
      last = undefined;
      won = one.do === "hear" ? song.phrases.length : one.phrase;
      onWon?.(won);
      drawLanes();
      concert.begin?.(one);
      const lane = laneOf(notes[0]);
      if (isFirst || lane === undefined) stands = lane && { x: startOn(lane), lane };
      else if (stands === undefined || !isSame(stands.lane, lane) || Math.abs(stands.x - startOn(lane)) > 1) goToStart();
      isLed = true;
    },
    hear(event) {
      concert.hear?.(event);
      if (event.what === "verdict") {
        last = event.note ?? last;
        if (event.how !== "mistake" || part?.do !== "play") return;
        // It is a fair race: the guest looks back, and goes back with the fox.
        const at = event.note ?? last ?? notes[0];
        const own = drawn.find(({ stretch }) => stretch.lane === laneOf(at));
        const x = at && stage.placeOf(at)?.x;
        if (own !== undefined && x !== undefined) own.element.append(...(sceneFor(own.phrase).startle?.(x, own.stretch.lane, own.things) ?? []));
        isLed = false;
        goesBackAt = stage.now + LOOKS;
        const astray = own && x !== undefined ? sceneFor(own.phrase).astray?.(x, own.stretch) : undefined;
        isBack = astray === undefined;
        if (own !== undefined && astray !== undefined) {
          const { lane } = own.stretch;
          const from = stands !== undefined && isSame(stands.lane, lane) ? stands.x : astray.x;
          walk = { from, to: astray.x, lane, at: stage.now, until: stage.now + STRAYS, way: astray.way };
        }
      }
      if (event.what === "changed" && event.change === "phrase won" && last !== undefined) win(phraseOf(last) + 1);
    },
    over(change, ending) {
      if (change === "all won") win(song.phrases.length);
      if (change === "phrase won") win((part?.phrase ?? 0) + 1);
      const seconds = concert.over?.(change, ending);
      if (change === "phrase won") goToEnd(notes.at(-1));
      if (change === "all won") goToEnd(notes.at(-1), GOES + arrives());
      return seconds;
    },
    placed() {
      drawLanes();
      concert.placed?.();
      const lane = laneOf(last ?? notes[0]) ?? laneOf(notes[0]);
      // Wherever it was going, it is there.
      if (walk !== undefined || !isLed) {
        walk = undefined;
        isBack = false;
      }
      stands = lane !== undefined ? { x: last === undefined ? startOn(lane) : (stage.placeOf(last)?.x ?? startOn(lane)), lane } : undefined;
    },
    draw(moment) {
      concert.draw?.(moment);
      const { now, beat, isWaiting } = moment;
      if (now >= goesBackAt) goToStart();
      const place = whereNow(now, beat);
      if (place !== undefined) stands = { x: place.x, lane: place.lane, way: place.way };
      guest.classList.toggle("adventure-gone", place === undefined);
      if (place === undefined) return;
      const { x, lane } = place;
      const size = tall * lane.unit;
      const way = place.way ?? drawn.find(({ stretch }) => isSame(stretch.lane, lane))?.way;
      const rise = way?.(x) ?? 0;
      // Over the length of a sledge, so that it does not shake at each small bump.
      const tilt = tilts && way !== undefined ? (-Math.atan((way(x + TILTS * lane.unit) - way(x - TILTS * lane.unit)) / (2 * TILTS)) * 180) / Math.PI : 0;
      // It never gets onto the notes.
      const high = Math.min(place.high, Math.max(0, ((lane.bottom - lane.top) / lane.unit - STANDS - rise) / tall - 1));
      const looksBack = isBack || isWaiting;
      const moved = `translate(${x.toFixed(1)}px, ${(lane.bottom - (STANDS + rise) * lane.unit - high * size).toFixed(1)}px)${tilts ? ` rotate(${tilt.toFixed(1)}deg)` : ""}${looksBack ? " scaleX(-1)" : ""}`;
      if (moved === shown) return;
      shown = moved;
      guest.style.transform = moved;
    },
  };
}

/** They are made anew whenever something changes. */
const isSame = (one: Lane, other: Lane) => one.left === other.left && one.top === other.top;
const keyOf = ({ left, top }: LinePlace) => `${left} ${top}`;

/** At the end of a stretch: a pole, and on it a flag with a paw print once it is won. The finish is seen from the start. */
function flag({ right, top, unit: d }: Lane, what: End): SVGSVGElement {
  const [width, height] = [FLAG, ROOM];
  const svg = shape("svg", { class: "adventure-flag", viewBox: `0 0 ${width} ${height}`, width: width * d, height: height * d });
  Object.assign(svg.style, { left: `${right - (width + 0.1) * d}px`, top: `${top}px` });
  svg.append(shape("path", { class: "adventure-pole", d: `M0.12 ${height - 0.1}V0.12` }));
  if (what === "won") {
    svg.append(shape("path", { class: "adventure-cloth", d: "M0.12 0.12H1.15V0.95H0.12Z" }));
    for (const [cx, cy, r] of [[0.64, 0.66, 0.17], [0.42, 0.44, 0.075], [0.64, 0.34, 0.075], [0.86, 0.44, 0.075]]) svg.append(shape("circle", { class: "adventure-paw", cx, cy, r }));
  }
  if (what === "finish") {
    svg.append(shape("path", { class: "adventure-white", d: "M0.12 0.12H1.15V0.95H0.12Z" }));
    for (let i = 0; i < 12; i += 1) if ((i + Math.floor(i / 4)) % 2 === 0) svg.append(shape("rect", { class: "adventure-black", x: 0.12 + (i % 4) * 0.2575, y: 0.12 + Math.floor(i / 4) * 0.2767, width: 0.2575, height: 0.2767 }));
  }
  return svg;
}

function layer(name: string): HTMLDivElement {
  const element = document.createElement("div");
  element.className = name;
  return element;
}

