// "The raft" (DESIGN.md, section 3): the fox crosses a river, and each clap on the beat is a stroke of its paddle. Then fog comes up: the beat falls
// silent, later it is not to be seen either, and the child keeps it going alone.
//
// No notes are on the screen, only one float for each beat. As long as the beat is there, the paddle moves on it by itself, as we hear of a clap
// only later. In the fog, nothing on the screen may tell the beat: the raft glides evenly, and only its lamp tells that a clap was heard. When the
// fog has gone, one sees where each clap was. How a child is judged there: docs/JUDGE.md, "Alone with the beat". Why so: docs/GAMES.md.

import { wantsLessMotion } from "../game/foxpictures.ts";
import type { Game, GameEvent, GameKind } from "../game/game.ts";
import { riverOf } from "../game/landscapes.ts";
import type { Part } from "../game/rules.ts";
import { shape } from "../game/shape.ts";
import type { Stage } from "../game/stage.ts";
import { createThing, THINGS } from "../game/things.ts";
import type { Beat } from "../judge/beat.ts";
import { toleranceOf } from "../judge/timing.ts";
import { SAYS } from "../texts.ts";
import { foxHeightOn, leanOf, paddleAt, planRiver, type River, raftAt } from "./river.ts";
import { sign, type TimeSign } from "./signs.ts";
import "./raft.css";

export const RAFT_SAYS = {
  begin: SAYS.clap,
  beginByKey: SAYS.play,
  mistakes: { "too early": SAYS.early, "too late": SAYS.late, missing: "", "too many": "" },
  won: SAYS.well,
};

/** As many as `ridesOf` makes: a lantern on the far bank for each. */
const RIDES = 4;
/** In seconds: to look at what came of it. */
const READS = 2.6;
/** In beats: before the first one, the words go. */
const WORDS_GO = -1.2;
/** In beats: after a clap which was early or late, the raft rights itself. */
const LEANS = 0.9;
/** In seconds: so quickly it leans, and comes to another place if the beat went with the child. */
const LEANS_IN = 0.12;
const CATCHES_UP = 0.5;
/** In degrees: how far the paddle swings to either side. */
const SWING = 34;
/** In pixels: so far the visible beat hangs down. */
const BELOW_BEAT = 134;
/** In sizes of the signs. */
const PAW = 1.5;

type Mistake = keyof typeof RAFT_SAYS.mistakes;
/** `beat`: where the clap was, in beats of the passage. */
interface Told {
  what: "right" | TimeSign;
  beat: number;
}

export const raft: GameKind = {
  rules: "clapping",
  withoutNotes: true,
  upright: true,
  movements: ["wobble", "listen"],
  things: ["paw-print"],
  foxHeight: foxHeightOn,
  make,
};

function make(stage: Stage): Game {
  const { fox, backdrop, behind, before, element: screen } = stage;
  screen.classList.add("raft");
  const water = layer("raft-water");
  water.style.backgroundImage = `url("${new URL(`stones/${riverOf(stage.landscape)}.webp`, document.baseURI).href}")`;
  backdrop.append(water);
  const [banks, floats, answers] = [layer("raft-banks"), layer("raft-floats"), layer("raft-answers")];
  behind.append(banks, floats, answers);
  const boat = boatOf();
  before.append(boat.element);
  // Over the fox, too.
  const fog = layer("raft-fog");
  const lamp = layer("raft-lamp");
  screen.append(fog, lamp);

  let part: Part | undefined;
  let river: River = planRiver(stage.size, 8);
  /** The one which is judged; in the fog, it goes with the child. */
  let beat: Beat | undefined;
  /** When the ride began, by the beat which was heard. */
  let first: Beat | undefined;
  /** In beats: so far the raft is not yet where the beat is. */
  let behindBeat = 0;
  let drawnAt = stage.now;
  let told: Told[] = [];
  let firstMistake: Mistake | undefined;
  let lean = { now: 0, wanted: 0, until: 0 };
  let isLifted = false;
  let won = 0;
  let at = river.start;
  let hasBegun = false;
  let hasWords = false;
  const say = (text: string) => {
    hasWords = text !== "";
    stage.say(text);
  };
  const begin = () => (stage.isByMidi ? RAFT_SAYS.beginByKey : RAFT_SAYS.begin);
  const beats = () => part?.passage.notes.length ?? 8;

  function place(): void {
    const { size, edge } = stage;
    river = planRiver(size, beats());
    const { fox: high, bank, gap, sign: d, start, end } = river;
    const wide = size.width + 2 * edge.x;
    Object.assign(water.style, { top: `${edge.y + bank - 0.08 * (size.height - bank)}px` });
    banks.replaceChildren(
      landingOf(start.x, start.y, high, edge.x, false),
      landingOf(end.x, end.y, high, edge.x, true),
      ...Array.from({ length: RIDES }, (_, i) => lanternOf((0.12 + 0.13 * i) * size.width, bank, Math.min(44, 0.09 * size.width), i < won)),
    );
    const { beatsPerBar } = part?.passage ?? { beatsPerBar: 4 };
    floats.replaceChildren(...river.floats.map((point, i) => floatOf(point, Math.min(15, 0.36 * gap), i % beatsPerBar === 0, part?.glows?.index === i)));
    const from = part?.fog?.from;
    fog.hidden = lamp.hidden = from === undefined;
    if (from !== undefined) {
      const left = edge.x + river.floats[from].x - 0.9 * gap;
      // Dense from above the ears to below the answers, and soft around it; never over the visible beat.
      const top = Math.max(edge.y + BELOW_BEAT, edge.y + start.y - 2.4 * high);
      const [dense, thins] = [edge.y + start.y - 1.2 * high, edge.y + river.floats[0].y + river.below + 1.5 * d];
      Object.assign(fog.style, { left: `${left}px`, width: `${wide - left}px`, top: `${top}px`, height: `${thins + 1.2 * high - top}px` });
      fog.style.setProperty("--edge", `${1.6 * gap}px`);
      fog.style.setProperty("--dense", `${dense - top}px`);
      fog.style.setProperty("--thins", `${thins - top}px`);
      lamp.style.setProperty("--high", `${high}px`);
    }
    boat.setSize(high);
    answers.style.setProperty("--d", `${d}px`);
    drawAnswers();
    move(stage.now);
  }

  function drawAnswers(): void {
    answers.replaceChildren();
    for (const one of told) drawAnswer(one, false);
  }

  function drawAnswer({ what, beat: where }: Told, isNew: boolean): void {
    const { sign: d, start, end, gap, floats: all, below } = river;
    const x = Math.min(end.x, Math.max(start.x, start.x + (where + 1) * gap));
    const point = { x, y: all[0].y + below };
    const answer = what === "right" ? createThing("paw-print", point, (PAW * d) / THINGS["paw-print"].size[1], "", stage.foxSize) : sign(what, point, d);
    if (isNew) answer.classList.add("raft-new");
    answers.append(answer);
  }

  /** The beat is there again, to be heard and to be seen. */
  function lift(): void {
    isLifted = true;
    screen.classList.remove("raft-alone");
    fog.classList.add("raft-lifts");
  }

  /** In beats of the passage: how far the child has come away from the beat which it heard. */
  const strayed = () => (beat === undefined || first === undefined ? 0 : (beat.start - first.start) / beat.length);

  function onVerdict({ how, note, verdict }: GameEvent & { what: "verdict" }): void {
    // Whatever was clapped to go on again.
    if (part?.do !== "play" || beat === undefined) return;
    const { result, seconds, offset = 0, played } = verdict;
    const isBetween = result === "too many";
    if (played.length > 0) gleam();
    if (how === "unsure" && isBetween) return;
    const off = offset / beat.length;
    const isAlone = part.fog?.hides === true && note !== undefined && note.start >= part.fog.from;
    // After the last note, there is none.
    const where = isBetween && note === undefined ? beat.beatAt(seconds) + strayed() : note!.start + (isAlone ? strayed() : 0) + (isBetween || isAlone ? off : 0);
    const what = how === "right" ? "right" : how === "unsure" ? "unsure" : (result as Mistake);
    // An early or late clap has its star beside the place where it should have been.
    const one: Told = { what, beat: isAlone && (what === "too early" || what === "too late") ? where - off : where };
    told.push(one);
    drawAnswer(one, true);
    if (how === "unsure") return;
    const degrees = result === "missing" ? leanOf(2, 1) : isBetween ? 0 : leanOf(offset, toleranceOf(beat.length));
    if (degrees !== 0) lean = { ...lean, wanted: how === "right" ? Math.max(-4, Math.min(4, degrees)) : degrees, until: stage.now + LEANS * beat.length };
    if (how === "right") return;
    firstMistake ??= what as Mistake;
    fox.act("wobble");
    lift();
  }

  /** The lamp tells that we have heard something, and never whether it was right. */
  function gleam(): void {
    if (!screen.classList.contains("raft-alone")) return;
    const ring = layer("raft-gleam");
    ring.addEventListener("animationend", () => ring.remove());
    lamp.replaceChildren(ring);
  }

  function move(now: number): void {
    const seconds = Math.max(0, now - drawnAt);
    drawnAt = now;
    const isStill = wantsLessMotion();
    const { fog: own } = part ?? {};
    const present = beat === undefined ? -2 : beat.beatAt(now) + (isStill ? 0 : behindBeat);
    behindBeat *= Math.exp(-seconds / CATCHES_UP);
    const isAlone = own?.hides === true && !isLifted && present >= own.from - 0.5;
    screen.classList.toggle("raft-alone", isAlone);
    // With less motion, it goes from float to float; but in the fog that would tell the beat.
    const shown = !isStill ? present : isAlone ? own.from : Math.floor(present + 1e-6);
    at = raftAt(river, shown);
    if (now >= lean.until) lean.wanted = 0;
    lean.now = isStill ? lean.wanted : lean.wanted + (lean.now - lean.wanted) * Math.exp(-seconds / LEANS_IN);
    const isResting = beat === undefined || isAlone || present >= beats();
    const paddle = isResting ? { swing: 1, lift: 0 } : isStill ? { swing: present >= 0 && present % 1 < 0.45 ? 1 : -1, lift: 0 } : paddleAt(present);
    boat.show(at, lean.now, paddle, !isResting && present >= 0 && present % 1 < 0.45);
    const { edge } = stage;
    lamp.style.transform = `translate(${(edge.x + at.x).toFixed(1)}px, ${(edge.y + at.y).toFixed(1)}px)`;
  }

  /** The ride begins at the landing, by this beat. */
  function ride(own: Beat): void {
    beat = first = own;
    behindBeat = 0;
    drawnAt = stage.now;
  }

  return {
    begin(next) {
      part = next;
      won = next.phrase;
      beat = first = undefined;
      told = [];
      firstMistake = undefined;
      isLifted = false;
      lean = { now: 0, wanted: 0, until: 0 };
      fog.className = next.fog?.hides === true ? "raft-fog raft-thick" : "raft-fog";
      lamp.replaceChildren();
      place();
      fox.stand({ find: () => at });
      if (next.do === "ready") fox.act("listen", true);
      const isNew = next.countAlong || !hasBegun;
      say(next.do !== "play" || next.soundsFirst || !isNew ? "" : begin());
      hasBegun ||= next.do === "play";
    },
    hear(event) {
      // It shows how it goes.
      if (event.what === "sounds") ride(event.beat);
      if (event.what === "beat" && part?.do === "play") {
        if (event.countIn > 0) {
          ride(event.beat);
          if (part.soundsFirst) say(begin());
        } else {
          // The beat went with the child. The raft glides there.
          const { now } = stage;
          if (beat !== undefined) behindBeat += beat.beatAt(now) - event.beat.beatAt(now);
          ({ beat } = event);
        }
      }
      if (event.what === "verdict") onVerdict(event);
    },
    over(change) {
      lift();
      // What the frame then asks or tells goes before.
      if (change === undefined || change === "stopped" || change === "ready" || change === "not heard") {
        say("");
        return 0;
      }
      const isWon = change === "phrase won" || change === "all won";
      const isMistake = change === "same again" || change === "more help" || change === "offer";
      const isStep = isWon || change === "less help" || change === "other half";
      if (isWon) {
        won++;
        place();
      }
      say(isStep ? RAFT_SAYS.won : isMistake && firstMistake !== undefined ? RAFT_SAYS.mistakes[firstMistake] : "");
      return isWon ? Math.max(READS, fox.act("cheer") + 0.3) : READS;
    },
    placed: place,
    draw({ now, beat: counted }) {
      if (hasWords && counted !== undefined && counted > WORDS_GO && counted < 0) say("");
      move(now);
    },
  };
}

/** The raft with its paddle, also for "The rapids". All in heights of the fox, from the middle of its deck. */
export function boatOf(): { element: HTMLElement; setSize(high: number): void; show(at: { x: number; y: number }, lean: number, paddle: { swing: number; lift: number }, splashes: boolean): void } {
  const element = layer("raft-boat");
  const svg = shape("svg", { viewBox: "-1.2 -1.2 2.4 2" });
  const log = (x: number, y: number, long: number) => shape("rect", { class: "raft-log", x, y, width: long, height: 0.13, rx: 0.065 });
  const paddle = shape("g", {});
  paddle.append(shape("path", { class: "raft-shaft", d: "M0 -0.480V0.300" }), shape("path", { class: "raft-blade", d: "M-0.060 0.260Q-0.090 0.480 0 0.560Q0.090 0.480 0.060 0.260Z" }));
  const splash = shape("path", { class: "raft-splash", d: "M0.420 0.330Q0.560 0.260 0.700 0.330M0.760 0.300Q0.880 0.240 1 0.300M0.540 0.420Q0.700 0.360 0.860 0.420" });
  svg.append(
    log(-0.74, 0.1, 1.44), log(-0.8, 0, 1.6),
    shape("path", { class: "raft-rope", d: "M-0.500 0V0.230M-0.440 0V0.230M0.380 0V0.230M0.440 0V0.230" }),
    shape("path", { class: "raft-shaft", d: "M-0.700 0.020V-0.700H-0.580" }),
    shape("path", { class: "raft-lantern", d: "M-0.640 -0.640H-0.520V-0.480H-0.640Z" }),
    splash, paddle,
  );
  element.append(svg);
  return {
    element,
    setSize: (high) => void Object.assign(svg.style, { left: `${-1.2 * high}px`, top: `${-1.2 * high}px`, width: `${2.4 * high}px`, height: `${2 * high}px` }),
    show({ x, y }, lean, { swing, lift }, splashes) {
      element.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) rotate(${lean.toFixed(2)}deg)`;
      paddle.setAttribute("transform", `translate(0.700 ${(-0.02 - 0.2 * lift).toFixed(3)}) rotate(${(SWING * swing).toFixed(1)})`);
      splash.style.visibility = splashes ? "visible" : "hidden";
    },
  };
}

/** Planks from the edge of the screen to where the raft lies. */
function landingOf(x: number, y: number, high: number, edge: number, isRight: boolean): SVGSVGElement {
  const from = isRight ? x + 0.45 * high : -edge;
  const wide = isRight ? 0.5 * high + edge : x - 0.45 * high + edge;
  const svg = shape("svg", { class: "raft-landing", viewBox: `0 0 ${wide / high} 0.700`, width: wide, height: 0.7 * high });
  Object.assign(svg.style, { left: `${from}px`, top: `${y - 0.12 * high}px` });
  const end = wide / high;
  svg.append(
    shape("path", { class: "raft-post", d: [0.25, 0.75].map((part) => `M${(part * end).toFixed(3)} 0.100V0.660`).join("") }),
    shape("rect", { class: "raft-plank", x: 0.01, y: 0.02, width: end - 0.02, height: 0.12, rx: 0.02 }),
  );
  return svg;
}

/** On the far bank, one for each ride. It is lit when the ride was won: then it also has rays, so it differs not only by its colour. */
function lanternOf(x: number, y: number, large: number, isLit: boolean): SVGSVGElement {
  const svg = shape("svg", { class: isLit ? "raft-light raft-lit" : "raft-light", viewBox: "0 0 40 40", width: large, height: large });
  Object.assign(svg.style, { left: `${x - large / 2}px`, top: `${y - 0.92 * large}px` });
  svg.append(shape("path", { class: "raft-stand", d: "M20 26V39M14 39H26" }), shape("path", { class: "raft-glass", d: "M13 12H27L25 26H15ZM16 12Q20 5 24 12" }));
  if (isLit) svg.append(shape("path", { class: "raft-rays", d: "M8 19H3M32 19H37M10 9L6 5M30 9L34 5" }));
  return svg;
}

/** The first of a bar is larger and has a flag. */
function floatOf({ x, y }: { x: number; y: number }, size: number, isFirst: boolean, glows: boolean): SVGSVGElement {
  const large = 4 * size;
  const svg = shape("svg", { class: "raft-float", viewBox: "-2 -3 4 4", width: large, height: large });
  Object.assign(svg.style, { left: `${x - large / 2}px`, top: `${y - 0.75 * large}px` });
  if (glows) svg.append(shape("circle", { class: "raft-glows", cx: 0, cy: 0, r: 1.25 }));
  if (isFirst) svg.append(shape("path", { class: "raft-flag", d: "M0 -0.500V-2.700L1.250 -2.150L0 -1.600" }));
  const wide = isFirst ? 0.95 : 0.65;
  svg.append(shape("ellipse", { class: "raft-buoy", cx: 0, cy: 0, rx: wide, ry: 0.72 * wide }), shape("path", { class: "raft-band", d: `M${-wide} 0Q0 ${0.6 * wide} ${wide} 0` }));
  return svg;
}

function layer(name: string): HTMLDivElement {
  const element = document.createElement("div");
  element.className = name;
  return element;
}
