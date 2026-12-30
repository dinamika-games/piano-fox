// "The mill" (DESIGN.md, section 3): the notes of a tune are played on the piano, and its rests are clapped, by the same child or by somebody
// beside it. Each right tone turns the wheel, and each clap drops a sack of flour; so the mill needs both.
//
// The fox runs over the staff as in "The run", also over the rests. Two hands below a rest tell that something is to be done there. Nobody is asked
// how many play: whoever claps, claps. Why so, and how a clap is told from a tone: docs/GAMES.md, "The mill".

import { ICONS } from "../game/icons.ts";
import type { Game, GameEvent, GameKind } from "../game/game.ts";
import type { Part } from "../game/rules.ts";
import { shape } from "../game/shape.ts";
import type { Stage } from "../game/stage.ts";
import type { Expected } from "../judge/passage.ts";
import type { Song } from "../music/song.ts";
import { SAYS } from "../texts.ts";
import { aboveKeys, laneOf, runOver, theRun } from "./therun.ts";
import "./mill.css";

/** The fox says no more than this. */
export const MILL_SAYS = { begin: SAYS.clap, listen: SAYS.listen, again: SAYS.again, won: SAYS.well };

/** In degrees, for each tone. NOTE: Not from one of the eight paddles to the next, or without motion one would see no change. */
const TURNS = 30;
/** In distances of the lines. */
const HANDS = 2.2;
/** In pixels. */
const GAP = 8;
const SMALLEST = 34;
/** So wide the longest words are. */
const WORDS = 180;
/** In heights of the mill: a sack, and how many stand side by side. */
const SACK = 0.46;
const IN_ROW = 4;
/** So much of the width between the buttons and the beat the mill may have, with its sacks. */
const LEAST_BESIDE = 1 + IN_ROW * SACK;

export const isClap = ({ keys }: Pick<Expected, "keys">): boolean => keys === "clap";

export const millIn = (song: Song): GameKind => ({ ...theRun, make: (stage) => millOver(stage, song) });

function millOver(stage: Stage, song: Song): Game {
  let part: Part | undefined;
  const run = runOver(stage, {
    begin: MILL_SAYS.begin,
    listen: MILL_SAYS.listen,
    /** Without a beat, a tone may be missing as well as a clap. */
    get now() {
      return part?.do === "find" && !(part.glows !== undefined && isClap(part.glows)) ? "" : MILL_SAYS.begin;
    },
    again: MILL_SAYS.again,
    won: MILL_SAYS.won,
    allWon: MILL_SAYS.won,
  });
  const [hands, place] = [layer("mill-hands"), layer("mill")];
  stage.behind.append(place, hands);
  const mill = createMill();
  const store = layer("mill-store");
  place.append(mill.element, store);

  /** The claps which were right in this try, and all notes of which something was told. */
  let sacks = new Set<number>();
  let told = new Set<number>();
  /** So many phrases are won: only after one, their loaves are to be seen in the place of the sacks. */
  let loaves: number | undefined;
  let turned = 0;
  const claps = () => part?.passage.notes.filter(isClap) ?? [];

  function drawHands(): void {
    hands.replaceChildren(
      ...claps().filter(({ index }) => !told.has(index)).flatMap((note) => {
        const [sign, line] = [stage.placeOf(note), stage.lineOf(note)];
        if (sign === undefined || line === undefined) return [];
        const size = HANDS * sign.lineDistance;
        const element = layer("mill-clap");
        element.innerHTML = ICONS.clap;
        Object.assign(element.style, { left: `${sign.x - size / 2}px`, top: `${aboveKeys(stage, laneOf(line, []), sign.lineDistance) - size / 2}px`, width: `${size}px`, height: `${size}px` });
        return [element];
      }),
    );
  }

  /** `isNew`: which one has just come. */
  function drawStore(isNew?: number): void {
    const all = loaves === undefined ? claps().map(({ index }) => ({ what: "sack" as const, isThere: sacks.has(index), isNew: index === isNew })) : song.phrases.map((_, i) => ({ what: "loaf" as const, isThere: i < loaves!, isNew: i === loaves! - 1 }));
    store.replaceChildren(
      ...all.map(({ what, isThere, isNew }) => {
        const element = goods(what);
        element.classList.toggle("mill-there", isThere);
        element.classList.toggle("mill-new", isThere && isNew);
        return element;
      }),
    );
    // In two rows at most, whatever is to be stored.
    store.style.setProperty("--columns", String(Math.max(IN_ROW, Math.ceil(all.length / 2))));
  }

  function put(): void {
    // The beat hangs down on the other side as far as nothing is there, and so may the mill.
    let [left, top] = [stage.buttons.offsetWidth + GAP, 2];
    const beat = stage.plan?.beat ?? 0;
    // The words stand in the middle of what is between the buttons and the beat; upright, they are elsewhere.
    const { width, height } = stage.size;
    const words = width > height ? stage.message.offsetLeft + stage.message.offsetWidth / 2 - WORDS / 2 : Infinity;
    const right = Math.min(width - beat - stage.heard.offsetWidth - 2 * GAP, words - GAP);
    let size = Math.min(beat - 4, (right - left) / LEAST_BESIDE);
    // On a narrow screen, there is more room below the buttons.
    const below = (stage.plan?.bar ?? 0) + GAP / 2;
    const larger = Math.min(beat - below, right / LEAST_BESIDE);
    if (larger > size) [left, top, size] = [0, below, larger];
    size = Math.max(SMALLEST, size);
    Object.assign(place.style, { left: `${left}px`, top: `${top}px`, height: `${size}px` });
    place.style.setProperty("--size", `${size}px`);
    drawHands();
  }

  function onVerdict({ note, how }: GameEvent & { what: "verdict" }): void {
    if (note === undefined) return;
    // Without a beat, one may try again; only what was wrong has a sign there.
    if (how !== "unsure" || part?.do !== "find") told.add(note.index);
    drawHands();
    if (how === "mistake") mill.creak();
    if (how !== "right") return;
    if (!isClap(note)) return mill.turn((turned += TURNS));
    sacks.add(note.index);
    drawStore(note.index);
  }

  return {
    ...run,
    begin(next) {
      part = next;
      [sacks, told, loaves] = [new Set(), new Set(), undefined];
      run.begin?.(next);
      drawStore();
      put();
    },
    hear(event) {
      if (event.what === "verdict") onVerdict(event);
      run.hear?.(event);
    },
    over(change, next) {
      if (change === "phrase won" || change === "all won") {
        loaves = (part?.phrase ?? 0) + 1;
        drawStore();
        mill.run();
      }
      return run.over?.(change, next) ?? 0;
    },
    placed() {
      run.placed?.();
      put();
    },
  };
}

/** A house with its wheel in the brook. */
function createMill(): { element: SVGSVGElement; turn(degrees: number): void; creak(): void; run(): void } {
  const element = shape("svg", { class: "mill-house", viewBox: "0 0 100 100", "aria-hidden": "true" });
  element.innerHTML = '<path class="mill-wall" d="M44 42H92V92H44Z"/><path class="mill-roof" d="M36 44L68 10L100 44Z"/><path class="mill-door" d="M70 92V68Q77 60 84 68V92Z"/><path class="mill-window" d="M60 32a8 8 0 1 0 16 0a8 8 0 1 0 -16 0M68 24V40M60 32H76"/><path class="mill-brook" d="M0 84Q8 79 16 84T32 84T48 84V98H0Z"/>';
  const wheel = shape("g", { class: "mill-wheel" });
  for (let i = 0; i < 8; i++) wheel.append(shape("path", { class: "mill-paddle", d: "M34 60V31M28 33H40", transform: `rotate(${45 * i} 34 60)` }));
  wheel.append(shape("circle", { class: "mill-rim", cx: 34, cy: 60, r: 20 }), shape("circle", { class: "mill-hub", cx: 34, cy: 60, r: 5 }));
  const axle = shape("g", { class: "mill-axle" });
  axle.append(wheel);
  element.append(axle);
  const again = (name: string) => {
    axle.classList.remove("mill-creaks", "mill-runs");
    // So that it begins anew.
    void axle.getBoundingClientRect();
    axle.classList.add(name);
  };
  return {
    element,
    turn: (degrees) => void (wheel.style.transform = `rotate(${degrees}deg)`),
    creak: () => again("mill-creaks"),
    run: () => again("mill-runs"),
  };
}

const PICTURES = {
  sack: '<path d="M7 9Q1 17 4 25Q12 29 20 25Q23 17 17 9Q12 7 7 9Z"/><path d="M7 9L4 3L9 5L12 2L15 5L20 3L17 9"/><path d="M8 17H16M12 13V21"/>',
  loaf: '<path d="M2 20Q1 9 12 9T22 20Q21 25 12 25T2 20Z"/><path d="M7 12L10 18M12 11L15 17M17 13L19 18"/>',
} as const;

function goods(what: keyof typeof PICTURES): SVGSVGElement {
  const svg = shape("svg", { class: `mill-goods mill-${what}`, viewBox: "0 0 24 28", "aria-hidden": "true" });
  svg.innerHTML = PICTURES[what];
  return svg;
}

function layer(name: string): HTMLDivElement {
  const element = document.createElement("div");
  element.className = name;
  return element;
}
