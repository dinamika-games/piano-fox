// "Hurdles" (DESIGN.md, section 3): the rhythm is written on a line, and the fox runs above it by itself, at the speed of the
// beat. Over each note stands a hurdle. The child claps each note, and the fox leaps.
//
// The notes stay as they are engraved, and nothing covers them: above the stems is the way of the fox, below the heads is the
// answer to each clap. The leaps come by the beat and not by the claps, as we hear of a clap only later. What came of it, one
// sees then: a paw print, or the hurdle falls and the fox slides. Why so: docs/GAMES.md.

import type { Game, GameEvent, GameKind } from "../game/game.ts";
import type { Part } from "../game/rules.ts";
import type { Stage } from "../game/stage.ts";
import { createThing, THINGS } from "../game/things.ts";
import type { Beat } from "../judge/beat.ts";
import type { Passage } from "../judge/passage.ts";
import type { HeadPlace } from "../music/sheet.ts";
import { HURDLES_TEXTS as TEXTS } from "../texts.ts";
import { type Course, courseOf, legsOf, placeAt, type Spot, TRACK } from "./course.ts";
import "./hurdles.css";

/** In distances of the lines below the middle of the head: where the answers to the claps are, and how large. */
const ANSWERS = 2.4;
const PAW = 1.1;
/** In heights of the fox: of the picture of the brook, so much is water and its banks. */
const BROOK = 1.35;
/** A wide brook also has to look a little deeper. */
const DEEP = 1.3;
/** In beats: so long the fox slides at most after a mistake. */
const SLIDES = 0.9;
/** In seconds: to read what was wrong. */
const READS = 2.6;
/** In beats: before the first note, the words go, as then there is something else to read. */
const WORDS_GO = -1.2;

type Mistake = keyof typeof TEXTS.mistakes;
type Answer = { at: HeadPlace; what: "right" | "unsure" | Mistake };

export const hurdles: GameKind = {
  rules: "clapping",
  movements: ["run", "listen"],
  things: ["hurdle", "hurdle-small-1", "hurdle-small-2", "brook", "splash", "paw-print"],
  track: TRACK,
  make,
};

function make(stage: Stage): Game {
  const { fox, behind, before } = stage;
  const ways = layer("hurdles-ways");
  const obstacles = layer("hurdles-obstacles");
  const answers = layer("hurdles-answers");
  behind.append(ways, obstacles);
  before.append(answers);

  let part: Part | undefined;
  let passage: Passage | undefined;
  /** Also of those whose line was exchanged for a later one since. */
  let heads: (HeadPlace | undefined)[] = [];
  /** Which of them are to be seen now. */
  let seen: boolean[] = [];
  let size = "";
  let course: Course | undefined;
  let beat: Beat | undefined;
  /** By the number of the note. */
  let things: (HTMLElement | undefined)[] = [];
  const fallen = new Set<number>();
  /** What was told of the claps: at a note, or at a beat of the passage where there is none. */
  let told: { what: Answer["what"]; index?: number; beat?: number }[] = [];
  let firstMistake: Mistake | undefined;
  let hasBegun = false;
  let hasWords = false;
  const say = (text: string) => {
    hasWords = text !== "";
    stage.say(text);
  };

  /** All comes to its place, also in the midst of a try. */
  function place(): void {
    if (passage === undefined) return;
    const { width, height } = stage.size;
    if (size !== `${width} ${height}`) heads = [];
    size = `${width} ${height}`;
    const present = passage.notes.map((note) => (note.notes.length === 0 ? undefined : stage.placeOf(note)));
    seen = present.map((place) => place !== undefined);
    heads = present.map((place, i) => place ?? heads[i]);
    course = courseOf(passage, heads, width);
    drawCourse();
    drawAnswers();
    if (beat !== undefined) fox.follow(legsOf(passage, beat, () => course));
  }

  function drawCourse(): void {
    things = [];
    ways.replaceChildren();
    obstacles.replaceChildren();
    if (course === undefined) return;
    const { rows, spots } = course;
    const height = course.fox;
    rows.forEach((row, i) => {
      if (!spots.some((spot, index) => spot.row === i && seen[index])) return;
      const way = layer("hurdles-way");
      const left = -stage.edge.x;
      Object.assign(way.style, { left: `${left}px`, top: `${row.end.y - 0.09 * height}px`, width: `${stage.size.width - 2 * left}px`, height: `${0.24 * height}px` });
      ways.append(way);
    });
    spots.forEach((spot, i) => {
      if (!seen[i]) return;
      const thing = obstacle(spot, i, height);
      if (fallen.has(i) && spot.obstacle !== "brook") thing.classList.add("hurdles-fallen");
      things[i] = thing;
      obstacles.append(thing);
    });
  }

  function obstacle({ obstacle: kind, middle, takeOff, landing }: Spot, index: number, height: number): HTMLElement {
    if (kind !== "brook") return createThing(kind === "hurdle" ? "hurdle" : index % 2 === 0 ? "hurdle-small-1" : "hurdle-small-2", middle, height);
    const brook = createThing("brook", middle, DEEP * height);
    brook.style.transform = `scaleX(${((landing.x - takeOff.x) / (BROOK * DEEP * height)).toFixed(3)})`;
    return brook;
  }

  function drawAnswers(): void {
    answers.replaceChildren();
    for (const one of told) drawAnswer(one, false);
  }

  function drawAnswer({ what, index, beat: at }: (typeof told)[number], isNew: boolean): void {
    if (passage === undefined) return;
    const head = at === undefined ? heads[index ?? 0] : placeAt(passage, heads, at, stage.size.width);
    // At a line which is gone, there is nothing to tell any more.
    if (head === undefined || (index !== undefined && !seen[index])) return;
    const { x, y, lineDistance: d } = head;
    const point = { x, y: y + ANSWERS * d };
    const answer = what === "right" ? createThing("paw-print", point, (PAW * d) / THINGS["paw-print"].size[1]) : sign(what, point, d);
    if (isNew) answer.classList.add("hurdles-new");
    answers.append(answer);
  }

  function tell(one: (typeof told)[number]): void {
    told.push(one);
    drawAnswer(one, true);
  }

  /** The hurdle falls, or the water splashes, and the fox slides on, startled. */
  function stumble(index: number | undefined): void {
    if (beat !== undefined) fox.trip(stage.now + SLIDES * beat.length);
    const spot = index === undefined ? undefined : course?.spots[index];
    if (index === undefined || spot === undefined || !seen[index]) return;
    if (spot.obstacle !== "brook") {
      fallen.add(index);
      things[index]?.classList.add("hurdles-falls");
    } else if (course !== undefined) {
      const splash = createThing("splash", { x: spot.landing.x - 0.3 * course.fox, y: spot.landing.y }, 0.9 * course.fox, "hurdles-splash");
      splash.addEventListener("animationend", () => splash.remove());
      obstacles.append(splash);
    }
  }

  function onVerdict({ how, note, verdict }: GameEvent & { what: "verdict" }): void {
    // Whatever was clapped to go on again.
    if (passage === undefined || beat === undefined) return;
    if (how === "right") return tell({ what: "right", index: note?.index });
    const { result, seconds, offset } = verdict;
    const isBetween = result === "too many";
    if (how === "unsure") {
      // NOTE: A clap which we only believe to have heard in a rest is not even shown.
      if (!isBetween) tell({ what: "unsure", index: note?.index });
      return;
    }
    const what = result as Mistake;
    firstMistake ??= what;
    if (isBetween) {
      tell({ what, beat: note === undefined || offset === undefined ? beat.beatAt(seconds) : note.start + offset / beat.length });
      return stumble(undefined);
    }
    tell({ what, index: note?.index });
    stumble(note?.index);
  }

  return {
    begin(next) {
      part = next;
      ({ passage } = next);
      heads = [];
      beat = undefined;
      told = [];
      fallen.clear();
      firstMistake = undefined;
      place();
      const start = course?.rows.at(0)?.start;
      if (start === undefined) fox.stand({ across: 0.3 });
      else fox.stand({ find: () => course?.rows.at(0)?.start });
      if (next.do === "ready") fox.act("listen", true);
      if (next.do !== "play") say("");
      else if (next.soundsFirst) say(TEXTS.watch);
      else if (next.countAlong) say(TEXTS.countAlong);
      else say(hasBegun ? "" : TEXTS.begin);
      hasBegun ||= next.do === "play";
    },
    hear(event) {
      if (event.what === "sounds") {
        // It shows how it goes.
        ({ beat } = event);
        place();
      }
      if (event.what === "beat" && part?.do === "play") {
        ({ beat } = event);
        fox.stand({ find: () => course?.rows.at(0)?.start });
        place();
        if (part.soundsFirst && part.countAlong) say(TEXTS.countAlong);
      }
      if (event.what === "verdict") onVerdict(event);
    },
    over(change) {
      // What the frame then asks or tells goes before.
      if (change === undefined || change === "stopped" || change === "ready" || change === "not heard") {
        say("");
        return 0;
      }
      const isWon = change === "phrase won" || change === "all won";
      const mistake = firstMistake === undefined ? "" : `${TEXTS.mistakes[firstMistake]} `;
      if (isWon) say(change === "all won" ? TEXTS.allWon : TEXTS.won);
      else if (change === "less help") say(TEXTS.lessHelp);
      else if (change === "other half") say(TEXTS.otherHalf);
      else if (change === "getting to know") say(TEXTS.gettingToKnow);
      else if (change === "same again" || change === "more help" || change === "offer") say(`${mistake}${TEXTS.again}`);
      else say(TEXTS.unsure);
      return isWon ? Math.max(READS, fox.act("cheer") + 0.3) : READS;
    },
    placed: place,
    draw({ beat: at }) {
      if (hasWords && at !== undefined && at > WORDS_GO && at < 0) say("");
    },
  };
}

/**
 * Below the note, for a clap which was not right. Each has another shape: the clap itself is a little star, left or right of the
 * place where it should have been, with an arrow to it; an empty ring where none was heard; and the star struck through where none belongs.
 */
function sign(what: Exclude<Answer["what"], "right">, { x, y }: { x: number; y: number }, d: number): SVGSVGElement {
  const svg = shape("svg", { class: `hurdles-sign hurdles-${what.replace(" ", "-")}`, viewBox: "-2 -1 4 2", width: 4 * d, height: 2 * d });
  Object.assign(svg.style, { left: `${x - 2 * d}px`, top: `${y - d}px` });
  const star = (at: number) => shape("path", { d: Array.from({ length: 6 }, (_, i) => (i * Math.PI) / 3).map((turn) => `M${(at + 0.2 * Math.cos(turn)).toFixed(2)} ${(0.2 * Math.sin(turn)).toFixed(2)}L${(at + 0.62 * Math.cos(turn)).toFixed(2)} ${(0.62 * Math.sin(turn)).toFixed(2)}`).join("") });
  if (what === "unsure") svg.append(shape("circle", { cx: 0, cy: 0, r: 0.5, "stroke-dasharray": "0.05 0.34" }));
  if (what === "missing") svg.append(shape("circle", { cx: 0, cy: 0, r: 0.55 }));
  if (what === "too many") svg.append(star(0), shape("path", { class: "hurdles-strike", d: "M-0.75 0.75L0.75 -0.75" }));
  if (what === "too early" || what === "too late") {
    const side = what === "too early" ? -1 : 1;
    // From the clap towards the note.
    svg.append(star(1.25 * side), shape("path", { d: `M${0.45 * side} 0H${-0.35 * side}M${0.02 * side} -0.34L${-0.35 * side} 0L${0.02 * side} 0.34` }));
  }
  return svg;
}

function shape<Tag extends keyof SVGElementTagNameMap>(tag: Tag, attributes: Record<string, string | number>): SVGElementTagNameMap[Tag] {
  const element = document.createElementNS("http://www.w3.org/2000/svg", tag);
  for (const [name, value] of Object.entries(attributes)) element.setAttribute(name, String(value));
  return element;
}

function layer(name: string): HTMLDivElement {
  const element = document.createElement("div");
  element.className = name;
  return element;
}
