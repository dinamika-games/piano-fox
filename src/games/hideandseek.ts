// "Hide and seek" (DESIGN.md, section 3): eight burrows in a row, one for each white key from middle C to the C above it, or for the
// left hand from the C below up to middle C. One tone sounds, and
// nothing tells where it comes from. The child plays a key, and the fox runs to its burrow: there is the animal, or nobody. There is no beat, and
// no note. An arrow comes only if the key was not within the octave.
//
// Children can show a tone long before they can say anything about it (Hair, 1977; Webster and Schlentrich, 1982), so the answer is a key. See
// docs/REFERENCES.md.

import { wantsLessMotion } from "../game/foxpictures.ts";
import type { Game, GameKind } from "../game/game.ts";
import type { Part } from "../game/rules.ts";
import type { Stage } from "../game/stage.ts";
import { createThing, type ThingName, THINGS } from "../game/things.ts";
import { THRESHOLDS } from "../hearing/decision.ts";
import type { Played } from "../input/played.ts";
import { OCTAVE } from "../judge/drawncalls.ts";
import type { Passage } from "../judge/passage.ts";
import { HIDE_TEXTS as TEXTS } from "../texts.ts";
import { type BurrowPlan, placeOf, planBurrows } from "./burrows.ts";
import "./hideandseek.css";

const ANIMALS = ["mouse", "hedgehog", "rabbit"] as const satisfies readonly ThingName[];
/** They are all so high, in heights of a burrow, or so wide, in distances between two. */
const HIGH = 0.85;
const WIDE = 0.8;
/** In seconds: how long the fox runs, how long it looks into an empty burrow, and how long one looks at the animal. */
const RUNS = 0.5;
const LOOKS = 0.6;
const SEES = 1.2;
const SEES_ALL = 2.5;
/** So long the words stand there. */
const READS = 2;
/** Shorter, as it is said anew at each wrong key. */
const READS_WRONG = 1.2;

/** `octave`: the eight white keys, each with its burrow, as in the `tones` of the rules. */
export function hideAndSeekIn(octave: readonly number[]): GameKind {
  return {
    rules: "ear",
    movements: ["run", "listen", "detective"],
    things: ["burrow", ...ANIMALS],
    foxHeight: (size) => planBurrows(size).fox,
    make: (stage) => make(stage, octave),
  };
}

export const hideAndSeek = hideAndSeekIn(OCTAVE);

function make(stage: Stage, octave: readonly number[]): Game {
  /** Each burrow has its own, so that the same ones are there after a break. */
  const animalOf = (key: number) => ANIMALS[octave.indexOf(key) % ANIMALS.length];
  const { fox, behind, before, backdrop, element } = stage;
  element.classList.add("hide");
  const hill = layer("hide-hill");
  const row = layer("hide-row");
  const arrow = layer("hide-arrow");
  arrow.hidden = true;
  backdrop.append(hill);
  behind.append(row);
  const button = document.createElement("button");
  button.className = "hide-again";
  button.setAttribute("aria-label", TEXTS.again);
  button.innerHTML = AGAIN;
  button.addEventListener("click", () => stage.again());
  before.append(arrow, button);

  let plan: BurrowPlan = planBurrows(stage.size);
  let found: readonly number[] = [];
  let call: number | undefined;
  /** What the fox has said in this game. */
  const said = new Set<string>();
  let silentAt = Infinity;
  let later: { at: number; act: () => void }[] = [];
  let now = stage.now;
  /** Where the fox is or runs to, and when it arrives there. */
  let at: number | "rest" | undefined;
  let arrives = 0;

  const after = (seconds: number, act: () => void) => later.push({ at: now + seconds, act });
  const rest = { find: () => plan.rest };
  /** Its head is in front of the hole. */
  const places = new Map<number, { find: () => { x: number; y: number } }>();
  const inFrontOf = (key: number) => {
    const place = places.get(key) ?? { find: () => ({ x: Math.max(0.5 * plan.fox, (placeOf(plan, key, octave) ?? plan.rest.x) - 0.3 * plan.fox), y: plan.lane }) };
    places.set(key, place);
    return place;
  };

  /** Each only once in a game. */
  function say(text: string): void {
    if (said.has(text)) return;
    said.add(text);
    stage.say(text);
    silentAt = now + READS;
  }

  /**
   * At once and each time, before the tone sounds again: without words in between, the wrong key and the tone after it sound like an interval, and
   * a child took it for what it has to play.
   */
  function sayWrong(): void {
    stage.say(TEXTS.empty);
    silentAt = now + READS_WRONG;
  }

  /** Returns in how many seconds it is there. */
  function run(to: number | "rest"): number {
    if (at === to) return Math.max(0, arrives - now);
    const where = to === "rest" ? rest : inFrontOf(to);
    at = to;
    if (wantsLessMotion()) {
      fox.stand(where);
      return 0;
    }
    const from = Math.max(now, arrives);
    arrives = from + RUNS;
    fox.follow([{ how: "run", to: where, from, until: arrives, still: where }], true);
    return arrives - now;
  }

  function goBack(): void {
    after(run("rest"), () => fox.act("listen", true));
  }

  function place(): void {
    plan = planBurrows(stage.size);
    const { keys, size, ground } = plan;
    for (const [name, value] of Object.entries(keys)) element.style.setProperty(`--keys-${name}`, `${value}px`);
    Object.assign(button.style, box(plan.button.x, plan.button.y, plan.button.size));
    showHill();
    row.replaceChildren(
      ...octave.map((key) => {
        const x = placeOf(plan, key, octave)!;
        const burrow = createThing("burrow", { x, y: ground }, size, "", stage.foxSize);
        const touch = layer("hide-touch");
        Object.assign(touch.style, { left: `${x - plan.step / 2}px`, top: `${ground - size}px`, width: `${plan.step}px`, height: `${size}px` });
        touch.addEventListener("pointerdown", (event) => {
          if (event.button === 0) stage.press(key, event);
        });
        return [burrow, touch];
      }).flat(),
      ...found.map((key) => animal(key)),
    );
  }

  /** It sits in front of its burrow. */
  function animal(key: number, name = ""): HTMLElement {
    const kind = animalOf(key);
    const [width, height] = THINGS[kind].size;
    const measure = Math.min((HIGH * plan.size) / height, (WIDE * plan.step) / width);
    return createThing(kind, { x: placeOf(plan, key, octave)!, y: plan.ground + 0.04 * plan.size }, measure, name, stage.foxSize);
  }

  /** The meadow on which the burrows stand. */
  function showHill(): void {
    const { edge, size: { width, height } } = stage;
    const top = plan.ground - 0.12 * plan.size;
    Object.assign(hill.style, { left: `${edge.x}px`, top: `${edge.y}px` });
    const [left, right] = [-2 * edge.x - 9, width + 2 * edge.x + 9];
    hill.innerHTML = `<svg width="${width}" height="${height}"><path d="M${left} ${top + 0.15 * plan.size}Q${width / 2} ${top - 0.15 * plan.size} ${right} ${top + 0.15 * plan.size}V${height + 99}H${left}Z"/></svg>`;
  }

  /** From the side where the key was, towards the burrows. */
  function showArrow(isLow: boolean): void {
    const { size, y, left, right } = plan.arrow;
    Object.assign(arrow.style, box(isLow ? left : right, y, size));
    arrow.innerHTML = isLow ? RIGHT : LEFT;
    arrow.hidden = false;
  }

  return {
    begin(part: Part) {
      later = [];
      element.classList.remove("hide-sounds");
      arrow.hidden = true;
      found = part.found ?? [];
      call = callOf(part.passage);
      place();
      if (at === undefined) {
        fox.stand(rest);
        at = "rest";
      }
      goBack();
      say(TEXTS.listen);
    },
    hear(event) {
      if (event.what === "sounds") {
        const { passage: { length }, beat } = event;
        element.classList.add("hide-sounds");
        after(beat.secondsAt(length) - now, () => element.classList.remove("hide-sounds"));
      }
      // NOTE: If we are not sure what we heard, the fox only goes on listening. Nothing may look as if the child had done something wrong.
      if (event.what !== "verdict" || event.how !== "mistake") return;
      const heard = struckOf(event.verdict.played, call);
      arrow.hidden = true;
      sayWrong();
      if (heard === undefined) return;
      if (placeOf(plan, heard, octave) === undefined) return showArrow(heard < octave[0]);
      later = [];
      element.classList.remove("hide-sounds");
      const there = run(heard);
      after(there, () => fox.act("detective", true));
      after(there + LOOKS, goBack);
    },
    over(change) {
      if (call === undefined || (change !== "won" && change !== "all won")) return 0;
      const key = call;
      later = [];
      element.classList.remove("hide-sounds");
      arrow.hidden = true;
      const there = run(key);
      after(there, () => {
        found = [...found, key];
        row.append(animal(key, "hide-out"));
        fox.act("cheer");
        say(change === "all won" ? TEXTS.allWon : TEXTS.won);
      });
      return there + (change === "all won" ? SEES_ALL : SEES);
    },
    placed: place,
    draw(moment) {
      ({ now } = moment);
      const due = later.filter((one) => one.at <= now);
      later = later.filter((one) => one.at > now);
      for (const { act } of due) act();
      if (now < silentAt) return;
      silentAt = Infinity;
      stage.say("");
    },
    end: () => element.classList.remove("hide"),
  };
}

/** Where the fox runs to: the lowest key which was clear, as what is above it may be only a partial. */
function struckOf(played: readonly Played[], call: number | undefined): number | undefined {
  const others = played.flatMap(({ what, certainty }) => (what === "clap" || what === call ? [] : [{ what, certainty }]));
  const most = Math.max(...others.map(({ certainty }) => certainty));
  return others.length === 0 ? undefined : Math.min(...others.filter(({ certainty }) => certainty >= Math.min(most, THRESHOLDS.extra)).map(({ what }) => what));
}

/** The key which is looked for. */
const callOf = ({ notes }: Passage) => (notes[0].keys as readonly number[])[0];

const box = (x: number, y: number, size: number) => ({ left: `${x - size / 2}px`, top: `${y - size / 2}px`, width: `${size}px`, height: `${size}px` });

function layer(name: string): HTMLDivElement {
  const element = document.createElement("div");
  element.className = name;
  return element;
}

/** An eighth note within an arrow which goes round. Also in *Echo valley*. */
export const AGAIN = `<svg viewBox="0 0 64 64" aria-hidden="true"><path class="hide-line" d="M50.5 21A21.5 21.5 0 1 0 53.5 32"/><path class="hide-fill" d="M55.5 11.5V26H41Z"/><ellipse class="hide-fill" cx="28.5" cy="40" rx="5.5" ry="4.200" transform="rotate(-20 28.5 40)"/><path class="hide-line hide-thin" d="M33 39V22Q34 28 40.5 30"/></svg>`;
const RIGHT = `<svg viewBox="0 0 100 100"><path d="M12 50H84M56 20L86 50L56 80"/></svg>`;
const LEFT = `<svg viewBox="0 0 100 100"><path d="M88 50H16M44 20L14 50L44 80"/></svg>`;
