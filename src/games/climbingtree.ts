// "Climbing tree" (DESIGN.md, section 3): the staff is a trellis on a tree, and the fox climbs on it from note to note. The child reads how far
// it is from the note on which the fox stands: the same again, a step, a skip, or a leap. There is no beat.
//
// Only the next note is there, and those which were climbed: it comes out when the fox stands on the last one. So there is nothing to read but
// the way from here to there. Which notes: `climb.ts`. Which help comes when: docs/GAMES.md, "Climbing tree".

import type { Where } from "../game/foxactor.ts";
import type { Game, GameKind } from "../game/game.ts";
import type { Part } from "../game/rules.ts";
import { shape } from "../game/shape.ts";
import type { Stage } from "../game/stage.ts";
import { createThing, type ThingName } from "../game/things.ts";
import type { Distance } from "../judge/distance.ts";
import type { Expected } from "../judge/passage.ts";
import { SAYS } from "../texts.ts";
import { heardNote } from "./heardnote.ts";
import { type KeyWay, KeyWayView } from "./keyway.ts";
import { fruitPicture, treePicture } from "./tree.ts";
import "./climbingtree.css";

export const CLIMBING_SAYS = { turn: SAYS.turn, left: SAYS.left, right: SAYS.right, won: SAYS.well };

/** On the grass, before it climbs, as a part of the width. */
const START = 0.07;
/** In CSS pixels: the apples stand in the bar, beside the tone heard last. */
const FRUIT = { size: 24, apart: 25, right: 62, y: 23 };
/** Where the fox gets up to, as a part of the width; and how far below the bar, in heights of the fox. */
const PERCH = { across: 0.86, below: 1.04 };
/** In distances of the lines: how thick a lath of the trellis is, and how far it reaches out. */
const LATH = 0.36;
const REACH = 0.8;
/** The stairs stand right before the asked note: how wide they are, how far they end before it, and how far after the fox they begin. */
const STAIRS = { width: 2.6, before: 1.15, after: 2.3, least: 1.1 };
/** From so many wrong keys at a note on, the way is shown on the keys, too. */
const KEYS_AFTER = 2;
/** After this time without a sound, the fox tells that it waits; in seconds. */
const PATIENT = 20;
const LEAVES_FALL = 1.1;
/** At the end: who gets an apple, and where they stand, as parts of the width. */
const GUESTS: readonly (readonly [name: ThingName, across: number, looksLeft: boolean])[] = [["mouse", 0.12, false], ["hedgehog", 0.27, false], ["rabbit", 0.74, true], ["hare", 0.9, true]];
/** How high the fox is then, and where they all stand, as parts of the height. */
const FINALE = { tall: 0.34, wide: 0.17, stands: 0.93 };
/** In seconds: one apple after the other. */
const FALLS = { first: 0.6, apart: 0.25, takes: 0.7 };
/** From the first apple to the end of the cheering. */
const finaleFor = (apples: number) => FALLS.first + apples * FALLS.apart + FALLS.takes + 1.3;

/** `tones`: the keys of the trellis, side by side for each hand. */
export const climbingTree = (tones: readonly number[]): GameKind => ({
  rules: "reading",
  movements: ["wobble", "listen"],
  things: GUESTS.map(([name]) => name),
  large: { movements: ["breathe", "stand", "cheer"], things: GUESTS.map(([name]) => name) },
  make: (stage) => make(stage, tones),
});

function make(stage: Stage, tones: readonly number[]): Game {
  const { fox, behind, before, backdrop } = stage;
  const trellis = layer("climbing-layer");
  const signs = layer("climbing-layer");
  const fruits = layer("climbing-layer");
  behind.append(trellis);
  before.append(fruits, signs);
  const keyWay = new KeyWayView(stage);

  let notes: readonly Expected[] = [];
  let progress = { won: 0, of: 0 };
  /** The help of the page shows the keys already. */
  let hasKeys = false;
  /** On the grass; or on the top of the clef, if the keys to tap need all the width: there it covers neither a key nor the clef. */
  const START_AT: Where = {
    find() {
      const { helpRange, helpPlan: { keys } } = stage;
      const [line] = stage.linesOf(0);
      const isWide = helpRange?.tapped === true && keys !== undefined && keys.x < 2 * START * stage.size.width;
      return isWide && line !== undefined ? { x: line.left + 1.7 * line.lineDistance, y: line.clef } : stage.pointOf({ across: START });
    },
  };
  let at: Where = START_AT;
  let asked: Expected | undefined;
  let heard: Distance | undefined;
  let isUnsure = false;
  /** Wrong keys at the asked note. */
  let wrong = 0;
  /** In the first climb, one sees how to count. */
  let isFirst = true;
  let later: { at: number; act: () => void }[] = [];
  let now = stage.now;
  let quietSince = now;
  let isOver = true;
  let hasEnded = false;

  const after = (seconds: number, act: () => void) => later.push({ at: now + seconds, act });
  const keyOf = (note: Expected) => (note.keys as readonly number[])[0];
  const standing = () => (asked === undefined ? undefined : notes[asked.index - 1]);
  /** All keys from one to the other, with both. */
  function between(from: number, to: number): number[] {
    const [low, high] = [tones.indexOf(Math.min(from, to)), tones.indexOf(Math.max(from, to))];
    const way = tones.slice(low, high + 1);
    return from <= to ? way : way.reverse();
  }

  function place(): void {
    keyWay.place();
    if (hasEnded) return;
    const { size, edge, plan } = stage;
    if (plan === undefined) return;
    const { clientWidth, clientHeight } = backdrop;
    const perch = perchPoint();
    backdrop.replaceChildren(
      treePicture({
        width: clientWidth || size.width, height: clientHeight || size.height, foot: edge.y + size.height - 0.3 * plan.ground, fruit: FRUIT.size,
        perch: { x: perch.x + edge.x, y: perch.y + edge.y },
        fruits: fruitPlaces().map(({ x, y }) => ({ x: x + edge.x, y: y + edge.y })),
      }),
    );
    drawTrellis();
    showFruits(false);
    show();
  }

  const perchPoint = () => ({ x: PERCH.across * stage.size.width, y: (stage.plan?.bar ?? 0) + PERCH.below * stage.foxSize });
  const PERCHED: Where = { find: perchPoint };
  const fruitPlaces = () => Array.from({ length: Math.max(1, progress.of) }, (_, i) => ({ x: stage.size.width - FRUIT.right - (Math.max(1, progress.of) - 1 - i) * FRUIT.apart, y: FRUIT.y }));

  /** A pale lath lies under each line of the staff. */
  function drawTrellis(): void {
    trellis.replaceChildren();
    for (const { left, right, top, bottom, lineDistance: d } of stage.linesOf(0)) {
      const add = (x: number, y: number, width: number, height: number) => {
        const lath = layer("climbing-lath");
        Object.assign(lath.style, { left: `${x}px`, top: `${y}px`, width: `${width}px`, height: `${height}px` });
        trellis.append(lath);
      };
      const thick = LATH * d;
      for (const x of [left - 0.2 * d, right - 0.6 * d]) add(x, top - REACH * d, 1.6 * thick, bottom - top + 2 * REACH * d);
      for (let y = top; y <= bottom + 1; y += d) add(left - 0.5 * REACH * d, y - thick / 2, right - left + REACH * d, thick);
    }
  }

  function showFruits(isNew: boolean): void {
    const places = fruitPlaces();
    fruits.replaceChildren(
      ...(progress.of === 0 ? [] : places).map((point, i) => {
        const fruit = fruitPicture(i < progress.won, point, FRUIT.size);
        if (isNew && i === progress.won - 1) fruit.classList.add("climbing-ripens");
        return fruit;
      }),
    );
  }

  /** The notes which are still to come are not there yet. */
  function hide(): void {
    const last = asked?.index ?? -1;
    for (const note of notes) stage.mark(note, "climbing-later", !isOver && note.index > last);
  }

  /** All which stands at the asked note: how it was, and the help. */
  function show(): void {
    signs.replaceChildren();
    const from = standing();
    const needs = wrong > 0 || isFirst;
    keyWay.show(asked === undefined || hasKeys ? undefined : wayOnKeys(asked, from));
    const place = asked && stage.placeOf(asked);
    if (asked === undefined || place === undefined) return;
    const { x, y, lineDistance: d } = place;
    if (from !== undefined && needs) signs.append(stairs(asked, from, place));
    if (heard === undefined && !isUnsure) return;
    const ring = layer(isUnsure ? "game-unclear" : "game-glow climbing-ring");
    Object.assign(ring.style, { left: `${x - 1.2 * d}px`, top: `${y - 1.2 * d}px`, width: `${2.4 * d}px`, height: `${2.4 * d}px` });
    signs.append(ring);
    const picture = heard && heardNote(asked, place, heard);
    if (picture !== undefined) signs.append(picture);
  }

  /** The first key is given, as only the way from there is to be read. And once, one sees that a step on the staff is one on the keys. */
  function wayOnKeys(note: Expected, from: Expected | undefined): KeyWay | undefined {
    if (from === undefined) return { start: keyOf(note) };
    return wrong >= KEYS_AFTER || (isFirst && note.index === 1) ? { hops: between(keyOf(from), keyOf(note)) } : undefined;
  }

  /** Stairs up or down to the asked note, one for each line and space; the same again: straight on. */
  function stairs(note: Expected, from: Expected, { x, y, lineDistance: d }: NonNullable<ReturnType<Stage["placeOf"]>>): SVGSVGElement {
    const steps = tones.indexOf(keyOf(note)) - tones.indexOf(keyOf(from));
    const last = stage.placeOf(from);
    const right = x - STAIRS.before * d;
    const isBeside = last !== undefined && last.x < x;
    const left = Math.min(right - STAIRS.least * d, Math.max(isBeside ? last.x + STAIRS.after * d : -Infinity, right - STAIRS.width * d));
    const svg = shape("svg", { class: "climbing-stairs", "aria-hidden": "true" });
    // Each tread lies as high as its line or space; the first one is where the fox stands, the last one where it shall go.
    const count = Math.abs(steps);
    const tread = (right - left) / (count + 1);
    const treads = Array.from({ length: count + 1 }, (_, i) => `${y + ((count - i) * Math.sign(steps) * d) / 2}H${left + (i + 1) * tread}`);
    const size = 0.34 * d;
    const lines = `M${left} ${treads.join("V")}M${right - size} ${y - size}L${right} ${y}L${right - size} ${y + size}`;
    svg.append(shape("path", { class: "climbing-stair-edge", d: lines, "stroke-width": 0.5 * d }), shape("path", { class: "climbing-stair", d: lines, "stroke-width": 0.18 * d }));
    return svg;
  }

  /** The bough shakes, and some leaves come down. */
  function shake(): void {
    const point = stage.pointOf(at);
    if (point === undefined) return;
    const size = 0.2 * stage.foxSize;
    [-0.9, -0.1, 0.7].forEach((beside, i) => {
      const leaf = shape("svg", { class: "climbing-falls", viewBox: "-10 -10 20 20", width: size, height: size });
      leaf.append(shape("path", { class: "climbing-leaf", d: "M-8 5Q-5 -7 8 -6Q6 7 -8 5ZM-8 5L3 -2" }));
      Object.assign(leaf.style, { left: `${point.x + beside * stage.foxSize * 0.6}px`, top: `${point.y - (0.5 + 0.2 * i) * stage.foxSize}px`, animationDelay: `${0.08 * i}s` });
      before.append(leaf);
      after(LEAVES_FALL, () => leaf.remove());
    });
  }

  /** The fox shakes the tree, and each of its friends gets an apple. */
  function finish(): void {
    hasEnded = true;
    const { size, helpPlan, helpRange } = stage;
    const from = fruitPlaces();
    const tall = Math.min(FINALE.tall * size.height, FINALE.wide * size.width);
    // Above the keys to tap.
    const ground = Math.min(FINALE.stands * size.height, helpRange?.tapped === true && helpPlan.keys !== undefined ? helpPlan.keys.y - 4 : Infinity);
    signs.replaceChildren();
    keyWay.show(undefined);
    stage.growFox(tall);
    fox.stand({ find: () => ({ x: 0.5 * size.width, y: ground }) });
    fox.act("cheer");
    const apple = 0.3 * tall;
    // In front of each guest, and on both sides of the fox.
    const targets = [...GUESTS.map(([, across, looksLeft]) => across * size.width + (looksLeft ? -0.42 : 0.42) * tall), 0.5 * size.width - 0.62 * tall, 0.5 * size.width + 0.72 * tall];
    fruits.replaceChildren();
    for (const [name, across, looksLeft] of GUESTS) before.append(createThing(name, { x: across * size.width, y: ground }, tall, looksLeft ? "climbing-guest climbing-left" : "climbing-guest", tall));
    from.forEach((point, i) => {
      const to = { x: targets[i % targets.length], y: ground - 0.45 * apple };
      const fruit = fruitPicture(true, to, apple);
      fruit.classList.add("climbing-drops");
      fruit.style.setProperty("--from-x", `${point.x - to.x}px`);
      fruit.style.setProperty("--from-y", `${point.y - to.y}px`);
      fruit.style.setProperty("--from-size", `${FRUIT.size / apple}`);
      fruit.style.animationDelay = `${FALLS.first + i * FALLS.apart}s`;
      fruit.style.animationDuration = `${FALLS.takes}s`;
      before.append(fruit);
    });
    after(finaleFor(from.length) - 1.7, () => fox.act("cheer"));
  }

  return {
    begin(part: Part) {
      for (const note of notes) stage.mark(note, "climbing-later", false);
      ({ notes } = part.passage);
      // One which comes again after a mistake is not the first one any more.
      isFirst = isFirst && (part.progress?.won ?? 0) === 0;
      progress = part.progress ?? progress;
      hasKeys = part.showKeys;
      later = [];
      before.replaceChildren(fruits, signs);
      asked = heard = undefined;
      isUnsure = isOver = hasEnded = false;
      wrong = 0;
      at = START_AT;
      fox.stand(at);
      place();
      hide();
      stage.say(CLIMBING_SAYS.turn);
      quietSince = now;
    },
    hear(event) {
      if (event.what === "ask") {
        if (event.note !== asked) wrong = 0;
        asked = event.note;
        quietSince = now;
        hide();
        show();
      }
      if (event.what === "changed") {
        hasKeys = event.part.showKeys;
        // Then the page tells what may help us to hear better.
        if (event.part.trouble !== undefined) stage.say("");
        show();
      }
      if (event.what !== "verdict") return;
      quietSince = now;
      isUnsure = event.how === "unsure";
      heard = event.how === "mistake" ? event.distance : undefined;
      if (event.how === "right" && event.note !== undefined) {
        at = event.note;
        wrong = 0;
        stage.say("");
        fox.jumpTo(event.note);
      } else if (event.how === "mistake") {
        wrong++;
        stage.say(heard === undefined ? "" : heard.semitones > 0 ? CLIMBING_SAYS.right : CLIMBING_SAYS.left);
        fox.act("wobble");
        shake();
      } else {
        // NOTE: The fox only pricks its ears. Nothing may look as if the child had done something wrong.
        stage.say("");
        fox.act("listen", true);
      }
      show();
    },
    over(change) {
      isOver = true;
      asked = heard = undefined;
      isUnsure = false;
      if (change === "stopped" || change === undefined) {
        isOver = false;
        show();
        return 0;
      }
      isFirst = false;
      show();
      const landed = Math.max(0, fox.jumpTo(at) - now);
      const isWon = change === "won" || change === "all won";
      stage.say(CLIMBING_SAYS.won);
      let up = landed + 0.3;
      after(up, () => fox.jumpTo(PERCHED));
      up += 0.9;
      if (!isWon) return up + 0.8;
      progress = { ...progress, won: progress.won + 1 };
      after(up, () => {
        fox.act("cheer");
        showFruits(true);
      });
      if (change !== "all won") return up + 1.8;
      up += 1.1;
      after(up, finish);
      return Math.min(8, up + finaleFor(progress.of));
    },
    placed: place,
    draw(moment) {
      ({ now } = moment);
      const due = later.filter((one) => one.at <= now);
      later = later.filter((one) => one.at > now);
      for (const { act } of due) act();
      if (!isOver && wrong === 0 && !isUnsure && now - quietSince > PATIENT) {
        quietSince = Infinity;
        stage.say(CLIMBING_SAYS.turn);
      }
    },
  };
}

function layer(name: string): HTMLDivElement {
  const element = document.createElement("div");
  element.className = name;
  return element;
}
