// "The race against the hare" (DESIGN.md, section 3, "The big adventures"): the last concert of the meadow. The fox runs over the notes, and below them the
// hare runs along: over the stones of the brook, over the hurdles, through the cave of the bear, and over the open meadow to the finish.
//
// The hare keeps exactly to the beat, and waits for the fox after a mistake. So nobody wins by playing faster, and nobody loses: docs/GAMES.md.

import type { Game, GameKind } from "../game/game.ts";
import type { Part } from "../game/rules.ts";
import type { Stage } from "../game/stage.ts";
import { createThing, type ThingName, THINGS } from "../game/things.ts";
import type { Song } from "../music/song.ts";
import { adventureOver, type Scene } from "./adventure.ts";
import { concert, type Front } from "./concert.ts";
import { rowInFront } from "./friends.ts";
import { gapsBetween } from "./stretches.ts";
import "./race.css";

/** In units of the lane: how high each is, and how wide a stone is at most. */
export const HARE = 1.65;
/** In heights of the hare, for each scene: over the stones, over the hurdles, on tiptoe past the bear, and over the grass. */
export const HOPS = [0.24, 0.28, 0.08, 0.24] as const;
const HURDLE = 0.95;
const BEAR = 1.65;
const TUFT = 1.1;
const SPLASH = 1.6;
const STONE = 2.6;
/** In distances of the lines of the music: what a sign of the time needs. */
const SIGN = 1.2;
/** If there is little room, they are smaller, but never less than this. */
const LEAST = 0.6;
/** In seconds: so much later than the fox the hare comes to the finish, if the fox was ahead. */
const BEHIND = 0.5;
/** The podium: how high its steps are, in heights of the fox, and how wide, as parts of the width of the screen. */
const STEPS = { first: 0.42, second: 0.2 } as const;
const STEP_WIDTH = 0.21;
/** Where the hare and the fox stand in the row in front, see `friends.ts` and `concert.ts`. */
const HARE_STANDS = 0.27;
const FOX_STANDS = 0.5;

const THINGS_HERE: readonly ThingName[] = ["hare", "stone-pale", "splash", "hurdle-small-1", "bear-asleep", "bear-grunt", "grass", "paw-print"];

const widthOf = (name: ThingName, height: number) => (height * THINGS[name].size[0]) / THINGS[name].size[1];

export const raceIn = (song: Song): GameKind => ({ ...concert(song.phrases.length), things: THINGS_HERE, make: (stage) => raceOver(stage, song) });

function raceOver(stage: Stage, song: Song): Game {
  /** `height` in CSS pixels. */
  const thing = (name: ThingName, x: number, y: number, height: number, className = "") => createThing(name, { x, y }, height / THINGS[name].size[1], className, stage.foxSize);
  const nearest = (x: number, all: readonly Element[]) => {
    const farFrom = (one: Element) => Math.abs(Number((one as HTMLElement).dataset.x) - x);
    return [...all].sort((a, b) => farFrom(a) - farFrom(b)).at(0);
  };
  /** So high, or lower if it would not fit into the usual gap between two signs. */
  const heightIn = (name: ThingName, height: number, notes: readonly { x: number }[], sign: number) => {
    const gaps = notes.slice(1).map(({ x }, i) => x - notes[i].x).sort((a, b) => a - b);
    const usual = gaps.at(gaps.length >> 1) ?? Infinity;
    return Math.max(LEAST * height, Math.min(height, (0.98 * (usual - sign)) / widthOf(name, 1)));
  };
  const at = (element: HTMLElement, x: number) => {
    element.dataset.x = String(x);
    return element;
  };

  const scenes: readonly Scene[] = [
    {
      name: "brook",
      hop: HOPS[0],
      draw({ lane: { bottom, unit }, notes }) {
        const least = Math.min(...notes.slice(1).map(({ x }, i) => x - notes[i].x));
        const width = Math.min(STONE * unit, 0.85 * least);
        const height = (width * THINGS["stone-pale"].size[1]) / THINGS["stone-pale"].size[0];
        return notes.map(({ x }, i) => thing("stone-pale", x, bottom - 0.05 * unit, height, i % 2 === 0 ? "" : "race-turned"));
      },
      startle: (x, { bottom, unit }) => [thing("splash", x, bottom - 0.3 * unit, SPLASH * unit, "race-splash")],
    },
    {
      name: "hurdles",
      hop: HOPS[1],
      // Every other gap has one, so that the way stays clear.
      draw({ lane: { bottom, unit, d }, notes }) {
        const height = heightIn("hurdle-small-1", HURDLE * unit, notes, SIGN * d);
        return gapsBetween(notes, widthOf("hurdle-small-1", height), SIGN * d).filter((_, i) => i % 2 === 0).map((x) => at(thing("hurdle-small-1", x, bottom - 0.1 * unit, height, "race-hurdle"), x));
      },
      startle(x, _, hurdles) {
        nearest(x, hurdles)?.classList.add("race-fallen");
        return [];
      },
    },
    {
      name: "cave",
      hop: HOPS[2],
      draw({ lane: { bottom, right, unit, d }, notes }) {
        // The long note at the end mostly leaves the most room, before the flag.
        const ways = [...notes, { x: right - 1.2 * unit }].slice(1).map(({ x }, i) => ({ x: (x + notes[i].x) / 2, room: x - notes[i].x - SIGN * d }));
        const widest = ways.reduce((one, other) => (other.room >= one.room ? other : one), { x: 0, room: 0 });
        const height = Math.min(BEAR * unit, widest.room / widthOf("bear-asleep", 1));
        if (height < LEAST * BEAR * unit) return [];
        return [thing("bear-asleep", widest.x, bottom - 0.1 * unit, height, "race-asleep"), thing("bear-grunt", widest.x, bottom - 0.1 * unit, height, "race-grunts")];
      },
      startle(_, __, bears) {
        for (const bear of bears) bear.classList.add("race-woken");
        return [];
      },
    },
    {
      name: "meadow",
      hop: HOPS[3],
      draw({ lane: { bottom, unit, d }, notes }) {
        const height = heightIn("grass", TUFT * unit, notes, SIGN * d);
        return gapsBetween(notes, widthOf("grass", height), SIGN * d).filter((_, i) => i % 3 === 1).map((x) => at(thing("grass", x, bottom - 0.05 * unit, height, "race-tuft"), x));
      },
      startle(x, _, tufts) {
        nearest(x, tufts)?.classList.add("race-shaken");
        return [];
      },
    },
  ];

  /** The last stretch decides: without a mistake in it, the fox is ahead, and otherwise both arrive together. */
  let hasErred = false;
  const last = song.phrases.length - 1;
  let part: Part | undefined;
  let phrase = 0;

  function podium(): Front {
    const { y, size } = rowInFront(stage.size);
    const { width } = stage.size;
    const [fox, hare] = [STEPS.first, hasErred ? STEPS.first : STEPS.second];
    const step = (across: number, high: number) => {
      const element = document.createElement("div");
      element.className = "race-step";
      Object.assign(element.style, { left: `${(across - STEP_WIDTH / 2) * width}px`, top: `${y - high * size}px`, width: `${STEP_WIDTH * width}px`, height: `${high * size}px` });
      element.append(thing("paw-print", (STEP_WIDTH * width) / 2, (high * size) / 2, 0.6 * STEPS.second * size));
      return element;
    };
    return { on: [step(HARE_STANDS, hare), step(FOX_STANDS, fox)], higher: { hare, fox } };
  }

  const adventure = adventureOver(stage, song, { guest: "hare", tall: HARE, scenes, arrives: () => (hasErred ? 0 : BEHIND), front: podium });
  return {
    ...adventure,
    begin(next) {
      // Whoever comes back finds the band at once, and we do not know how it went. A note which was missed glows, so that is known.
      if (part === undefined) hasErred = next.do === "hear" || (next.phrase === last && (next.do === "find" || next.glows !== undefined));
      part = next;
      ({ phrase } = next);
      adventure.begin?.(next);
    },
    hear(event) {
      if (event.what === "ask") phrase = (part?.phrase ?? 0) + event.note.phrase;
      if (event.what === "verdict" && event.how === "mistake" && phrase === last) hasErred = true;
      adventure.hear?.(event);
    },
  };
}
