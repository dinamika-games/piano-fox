// "Snowed tracks" (DESIGN.md, section 3): it snows on the staff. What was played disappears, with the tracks of the fox on it, and then also the
// note which is to be played now. There is no beat. So the eye has to be ahead of the hand, as that of a good reader is.
//
// What lies under the snow: `../judge/snow.ts`. Which pieces of the song come: `tracks.ts`. Where the snow is: `drifts.ts`. Why so: docs/GAMES.md.

import type { Where } from "../game/foxactor.ts";
import { wantsLessMotion } from "../game/foxpictures.ts";
import type { Game, GameKind } from "../game/game.ts";
import { LANDSCAPES } from "../game/landscapes.ts";
import type { Part } from "../game/rules.ts";
import { shape } from "../game/shape.ts";
import type { Stage } from "../game/stage.ts";
import { createThing, type ThingName, THINGS } from "../game/things.ts";
import type { Distance } from "../judge/distance.ts";
import type { Expected } from "../judge/passage.ts";
import { isUnder, MELTS_AFTER } from "../judge/snow.ts";
import type { Hand } from "../music/abc.ts";
import type { HeadPlace } from "../music/sheet.ts";
import { SAYS } from "../texts.ts";
import { BEYOND, driftOver, outlineOf, STAFF } from "./drifts.ts";
import { heardNote } from "./heardnote.ts";
import { ballPicture, BALLS, dressPicture } from "./snowfox.ts";
import { HANDS, ownOf } from "./turns.ts";
import "./snowedtracks.css";

export const SNOW_SAYS = { turn: SAYS.turn, left: SAYS.left, right: SAYS.right, won: SAYS.well };

/** In CSS pixels: the snowballs stand in the bar, beside the tone heard last. */
const BALL = { size: 24, apart: 25, right: 62, y: 23 };
/** In distances of the lines: a paw print, and the sign on the snow over a note which is still to be played. */
const PAW = 1.3;
const FLAKE = 0.62;
/** After so many notes in a piece at which the snow had to go, it falls only on what was played, until the piece is over. */
const MOST_BARE = 2;
/** After this time without a sound, the fox tells that it waits; in seconds. */
const PATIENT = 20;
/** In seconds: as in the styles. */
const MELTS = 0.7;
const FLAKES = 14;
/** At the end: who comes, and where they stand, as parts of the width. */
const GUESTS: readonly (readonly [name: ThingName, across: number, looksLeft: boolean])[] = [["mouse", 0.1, false], ["rabbit", 0.76, true], ["hare", 0.91, true]];
/** Parts of the height and the width: how high the fox is then, how high that of snow, and where they stand. */
const FINALE = { tall: 0.34, wide: 0.17, snow: 1.3, stands: 0.93, fox: 0.28, snowFox: 0.52 };
/** In seconds: one ball after the other rolls there. */
const ROLLS = { first: 0.5, apart: 0.35, takes: 0.8 };
const DRESSED = ROLLS.first + (BALLS.length - 1) * ROLLS.apart + ROLLS.takes;

export const snowedTracks: GameKind = {
  rules: "reading",
  movements: ["wobble", "listen", "dig"],
  things: ["paw-print", ...GUESTS.map(([name]) => name)],
  large: { movements: ["breathe", "stand", "cheer"], things: GUESTS.map(([name]) => name) },
  // Two staffs would lie behind the keys to tap on a low screen.
  keepsGround: true,
  make,
};

function make(stage: Stage): Game {
  const { fox, behind, before, backdrop } = stage;
  stage.element.classList.add("snowed-game");
  const flakes = layer("snowed-layer");
  const ground = layer("snowed-layer");
  const snow = layer("snowed-layer");
  const balls = layer("snowed-layer");
  const signs = layer("snowed-layer");
  backdrop.append(flakes);
  behind.append(ground);
  before.append(snow, balls, signs);
  for (let i = 0; i < FLAKES; i++) flakes.append(flake(i));

  let notes: readonly Expected[] = [];
  let part: Part | undefined;
  let progress = { won: 0, of: 0 };
  /** On the top of the clef, where it covers nothing. */
  const START: Where = {
    find() {
      const [line] = stage.linesOf(0);
      return line && { x: line.left + 1.7 * line.lineDistance, y: line.clef };
    },
  };
  let at: Where = START;
  let asked: Expected | undefined;
  let heard: Distance | undefined;
  let isUnsure = false;
  /** The snow over the asked note is gone, and the child reads it now. */
  let isBare = false;
  let bared = 0;
  /** By their numbers: those which stood on the screen before they were asked for. */
  let seen = new Set<number>();
  /** The snow which lies over notes to come, by their numbers. */
  let heaps = new Map<number, SVGSVGElement>();
  let later: { at: number; act: () => void }[] = [];
  let now = stage.now;
  let quietSince = now;
  let hasBegun = false;
  let isOver = true;
  let hasEnded = false;

  const after = (seconds: number, act: () => void) => later.push({ at: now + seconds, act });
  const wasPlayed = (note: Expected) => !isOver && asked !== undefined && note.index < asked.index;
  /** Whether it is to come, and gone. */
  const isGone = (note: Expected) => !isOver && !isBare && asked !== undefined && part?.showKeys === false && bared < MOST_BARE && isUnder(note.index, asked.index, part.snow ?? 0);

  function place(): void {
    if (hasEnded) return;
    ground.replaceChildren(...groundPicture());
    showBalls(false);
    look();
    snowOn(false);
    show();
  }

  /** What is on the screen now, the child can see before it is asked for. */
  function look(): void {
    for (const note of notes) if (stage.placeOf(note) !== undefined) seen.add(note.index);
  }

  /** The meadow lies under the snow, too. The village and the mountain already do. */
  function groundPicture(): SVGSVGElement[] {
    const { size, edge, plan } = stage;
    if (plan === undefined || LANDSCAPES[stage.landscape].isSnowy) return [];
    const [left, right] = [-edge.x - 5, size.width + edge.x + 5];
    const wide = right - left;
    const top = size.height - 0.9 * plan.ground;
    const svg = shape("svg", { class: "snowed-ground", "aria-hidden": "true" });
    const high = Math.min(18, 0.16 * plan.ground);
    svg.append(shape("path", { d: `M${left} ${top + high}Q${left + 0.18 * wide} ${top - high} ${left + 0.42 * wide} ${top + 0.4 * high}T${left + 0.75 * wide} ${top}T${right} ${top + high}V${size.height + 200}H${left}Z` }));
    return [svg];
  }

  /** The heads of one hand at this strike, and the upper line of its staff. */
  function placesOf(note: Expected): { hand: Hand; head: HeadPlace; last: number; top: number; line: number }[] {
    const line = stage.lineOf(note);
    if (line === undefined) return [];
    return HANDS.flatMap((hand) => {
      const own = ownOf(note, hand);
      const head = own && stage.placeOf(own);
      if (own === undefined || head === undefined) return [];
      // The last head on the same line of music to which it is tied.
      const tied = own.notes.flatMap(({ places, ...one }) => places.map((place) => stage.placeOf({ ...own, notes: [{ ...one, places: [place] }] })));
      const last = Math.max(head.x, ...tied.flatMap((one) => (one !== undefined && Math.abs(one.y - head.y) < 8 * head.lineDistance ? [one.x] : [])));
      const isSecond = hand === "left" && line.second !== undefined;
      return [{ hand, head, last, top: isSecond ? line.second! : line.top, line: line.left + 10_000 * line.top }];
    });
  }

  /** Puts all snow to its place, and takes the notes below it away. `isNew`: something was played or asked for, so it falls. */
  function snowOn(isNew: boolean): void {
    const old = heaps;
    heaps = new Map();
    const drift = snowPicture("snowed-drift");
    const edges = shape("g", { class: "snowed-edge" });
    const fills = shape("g", { class: "snowed-fill" });
    drift.append(edges, fills);
    const places = notes.map(placesOf);
    const underOf = (index: number) => notes[index] !== undefined && (wasPlayed(notes[index]) || isGone(notes[index]));
    const prints: HTMLElement[] = [];
    for (const note of notes) {
      const isTrack = wasPlayed(note);
      const isHeap = isGone(note);
      stage.mark(note, "snowed-gone", isTrack || isHeap);
      if (!isTrack && !isHeap) continue;
      let heap: SVGSVGElement | undefined;
      for (const { hand, head, last, top, line } of places[note.index]) {
        const { x, lineDistance: d } = head;
        const nextTo = (step: 1 | -1) => {
          for (let i = note.index + step; places[i] !== undefined; i += step) {
            const other = places[i].find((one) => one.hand === hand);
            if (other !== undefined) return other.line === line ? { x: step < 0 ? other.last : other.head.x, isUnder: underOf(i) && wasPlayed(notes[i]) === isTrack } : undefined;
          }
          return undefined;
        };
        const outline = outlineOf(driftOver(x, d, nextTo(-1), nextTo(1), last), top - BEYOND * d, top + (STAFF + BEYOND) * d, d);
        if (isTrack) {
          edges.append(shape("path", { d: outline }));
          fills.append(shape("path", { d: outline }));
          // Within the snow, also where the note was far above or below the staff.
          const y = Math.min(top + (STAFF + 0.4) * d, Math.max(top - 0.4 * d, head.y));
          prints.push(createThing("paw-print", { x, y }, (PAW * d) / THINGS["paw-print"].size[1], "snowed-print", stage.foxSize));
          continue;
        }
        heap ??= snowPicture(note === asked ? "snowed-heap snowed-now" : "snowed-heap");
        heap.append(shape("path", { class: "snowed-edge", d: outline }), shape("path", { class: "snowed-fill", d: outline }), crystal(x, top + (STAFF / 2) * d, FLAKE * d));
      }
      if (heap === undefined) continue;
      heaps.set(note.index, heap);
      if (isNew && !old.has(note.index)) heap.classList.add("snowed-falls");
    }
    // What is gone now, but was not played, melts away.
    const melting = isNew ? [...old].filter(([index]) => !heaps.has(index) && notes[index] !== undefined && !wasPlayed(notes[index])).map(([, heap]) => heap) : [];
    for (const heap of melting) {
      heap.setAttribute("class", "snowed-picture snowed-melts");
      after(MELTS, () => heap.remove());
    }
    snow.replaceChildren(drift, ...prints, ...heaps.values(), ...melting);
  }

  const ballPlaces = () => Array.from({ length: progress.of }, (_, i) => ({ x: stage.size.width - BALL.right - (progress.of - 1 - i) * BALL.apart, y: BALL.y }));

  function showBalls(isNew: boolean): void {
    balls.replaceChildren(
      ...ballPlaces().map((point, i) => {
        const ball = ballPicture(i < progress.won, point, BALL.size);
        if (isNew && i === progress.won - 1) ball.classList.add("snowed-grows");
        return ball;
      }),
    );
  }

  /** At the asked note: what was heard instead, beside the one which was meant, or that we were not sure. */
  function show(): void {
    signs.replaceChildren();
    if (asked === undefined || (heard === undefined && !isUnsure)) return;
    for (const note of asked.notes) {
      const own = { ...asked, notes: [note], keys: [note.key] };
      const head = stage.placeOf(own);
      if (head === undefined || (heard !== undefined && heard.wanted !== note.key)) continue;
      const { x, y, lineDistance: d } = head;
      const ring = layer(isUnsure ? "game-unclear" : "game-glow snowed-ring");
      Object.assign(ring.style, { left: `${x - 1.2 * d}px`, top: `${y - 1.2 * d}px`, width: `${2.4 * d}px`, height: `${2.4 * d}px` });
      signs.append(ring);
      const picture = heard && heardNote(own, head, heard);
      if (picture !== undefined) signs.append(picture);
    }
  }

  /** The child sees the note again, whatever happened. */
  function melt(): void {
    if (isBare || asked === undefined) return;
    if (isGone(asked)) bared++;
    isBare = true;
    snowOn(true);
  }

  /** The snowballs roll down and become a fox of snow, and friends come to see it. */
  function finish(): void {
    hasEnded = true;
    const { size, helpPlan, helpRange } = stage;
    const from = ballPlaces();
    const top = (stage.plan?.bar ?? 0) + 4;
    // Above the keys to tap.
    const stands = Math.min(FINALE.stands * size.height, helpRange?.tapped === true && helpPlan.keys !== undefined ? helpPlan.keys.y - 6 : Infinity);
    const tall = Math.min(FINALE.tall * size.height, FINALE.wide * size.width, (stands - top) / (1.15 * FINALE.snow));
    const high = FINALE.snow * tall;
    const foot = { x: FINALE.snowFox * size.width, y: stands };
    snow.replaceChildren();
    signs.replaceChildren();
    // NOTE: The layer behind the notes goes with them.
    balls.replaceChildren(...groundPicture());
    stage.growFox(tall);
    fox.stand({ find: () => ({ x: FINALE.fox * size.width, y: stands }) });
    fox.act("cheer");
    for (const [name, across, looksLeft] of GUESTS) balls.append(createThing(name, { x: across * size.width, y: stands }, tall, looksLeft ? "snowed-guest snowed-left" : "snowed-guest", tall));
    BALLS.forEach(({ x, y, size: wide }, i) => {
      const to = { x: foot.x + x * high, y: foot.y + y * high };
      const start = from[i] ?? from[from.length - 1];
      const ball = ballPicture(true, to, wide * high);
      ball.classList.add("snowed-rolls");
      ball.style.setProperty("--from-x", `${start.x - to.x}px`);
      ball.style.setProperty("--from-y", `${start.y - to.y}px`);
      ball.style.setProperty("--from-size", `${BALL.size / (wide * high)}`);
      ball.style.animationDelay = `${ROLLS.first + i * ROLLS.apart}s`;
      ball.style.animationDuration = `${ROLLS.takes}s`;
      balls.append(ball);
    });
    after(wantsLessMotion() ? 0 : DRESSED, () => balls.append(dressPicture(foot, high)));
    after(DRESSED + 0.2, () => fox.act("cheer"));
  }

  return {
    begin(next) {
      ({ now } = stage);
      for (const note of notes) stage.mark(note, "snowed-gone", false);
      part = next;
      ({ notes } = next.passage);
      progress = next.progress ?? progress;
      later = [];
      before.replaceChildren(snow, balls, signs);
      asked = heard = undefined;
      isUnsure = isBare = isOver = hasEnded = false;
      bared = 0;
      seen = new Set();
      heaps = new Map();
      at = START;
      fox.stand(at);
      place();
      stage.say(hasBegun ? "" : SNOW_SAYS.turn);
      hasBegun = true;
      quietSince = now;
    },
    hear(event) {
      if (event.what === "ask" && event.note !== asked) {
        asked = event.note;
        // NOTE: Where only one line of music fits, nobody could look ahead to the next one.
        isBare = !seen.has(asked.index);
        stage.turnTo(asked);
        quietSince = now;
        snowOn(true);
        show();
      }
      if (event.what === "changed") {
        ({ part } = event);
        // Then the page tells what may help us to hear better.
        if (part.trouble !== undefined) stage.say("");
        snowOn(true);
      }
      if (event.what !== "verdict") return;
      quietSince = now;
      isUnsure = event.how === "unsure";
      heard = event.how === "mistake" ? event.distance : undefined;
      if (event.how === "right" && event.note !== undefined) {
        at = event.note;
        stage.say("");
        fox.jumpTo(event.note);
      } else if (event.how === "mistake") {
        stage.say(heard === undefined ? "" : heard.semitones > 0 ? SNOW_SAYS.right : SNOW_SAYS.left);
        fox.act("wobble");
        melt();
      } else {
        // NOTE: The fox only pricks its ears. Nothing may look as if the child had done something wrong, so this does not count as looking, either.
        stage.say("");
        fox.act("listen", true);
        const before = bared;
        melt();
        bared = before;
      }
      show();
    },
    over(change) {
      isOver = true;
      asked = heard = undefined;
      isUnsure = false;
      show();
      if (change === "stopped" || change === undefined) {
        snowOn(false);
        return 0;
      }
      // All of the piece is back, so that one sees what one has played.
      snowOn(true);
      const landed = Math.max(0, fox.jumpTo(at) - now) + 0.2;
      stage.say(SNOW_SAYS.won);
      if (change !== "won" && change !== "all won") return landed + 1.4;
      progress = { ...progress, won: progress.won + 1 };
      after(landed, () => {
        fox.act("cheer");
        showBalls(true);
      });
      if (change === "won") return landed + 2;
      after(landed + 1.3, finish);
      return Math.min(8, landed + 1.3 + DRESSED + 3.2);
    },
    placed: place,
    draw(moment) {
      ({ now } = moment);
      const due = later.filter((one) => one.at <= now);
      later = later.filter((one) => one.at > now);
      for (const { act } of due) act();
      if (isOver || asked === undefined) return;
      if (now - quietSince > MELTS_AFTER && isGone(asked)) {
        // The fox helps, and nobody has to feel bad.
        fox.act("dig");
        melt();
        quietSince = now;
      }
      if (heard === undefined && !isUnsure && now - quietSince > PATIENT) {
        quietSince = Infinity;
        stage.say(SNOW_SAYS.turn);
      }
    },
  };
}

const snowPicture = (name: string): SVGSVGElement => shape("svg", { class: `snowed-picture ${name}`, "aria-hidden": "true" });

/** A crystal of snow: here is a note which is still to be played. */
function crystal(x: number, y: number, size: number): SVGPathElement {
  const arms = Array.from({ length: 6 }, (_, i) => {
    const [cos, sin] = [Math.cos((i * Math.PI) / 3 + Math.PI / 6), Math.sin((i * Math.PI) / 3 + Math.PI / 6)];
    const at = (along: number, beside: number) => `${(x + size * (along * cos - beside * sin)).toFixed(1)} ${(y + size * (along * sin + beside * cos)).toFixed(1)}`;
    return `M${at(0, 0)}L${at(1, 0)}M${at(0.9, 0.3)}L${at(0.6, 0)}L${at(0.9, -0.3)}`;
  });
  return shape("path", { class: "snowed-crystal", d: arms.join(""), "stroke-width": 0.2 * size });
}

/** One flake over the landscape, never over the notes. Each has a place, a size and a speed of its own. */
function flake(i: number): HTMLDivElement {
  const element = layer("snowed-flake");
  const size = 5 + ((i * 5) % 4) * 1.5;
  Object.assign(element.style, {
    left: `${((i * 61) % 100) + 0.5}%`, top: `${((i * 37) % 90) + 2}%`, width: `${size}px`, height: `${size}px`,
    animationDuration: `${9 + ((i * 3) % 7)}s`, animationDelay: `${-((i * 17) % 16)}s`,
  });
  return element;
}

function layer(name: string): HTMLDivElement {
  const element = document.createElement("div");
  element.className = name;
  return element;
}
