// "Goose chase" (DESIGN.md, section 3): the goose runs ahead below mixed notes, stops below the one which is to be read, looks back, and waits.
// The fox follows on the notes. There is no beat, and nothing hurries the child: only when all is won, the goose of today and that of an earlier
// day run side by side. The goose was never stolen; it is a game of catch among friends. Which notes: `chase.ts`. Why so: docs/GAMES.md.

import type { Where } from "../game/foxactor.ts";
import { wantsLessMotion } from "../game/foxpictures.ts";
import type { Game, GameKind } from "../game/game.ts";
import type { Part } from "../game/rules.ts";
import { shape } from "../game/shape.ts";
import type { Stage } from "../game/stage.ts";
import { createThing, placeThing, THINGS } from "../game/things.ts";
import type { Distance } from "../judge/distance.ts";
import type { PaceBook } from "../judge/pace.ts";
import type { Expected } from "../judge/passage.ts";
import { SAYS } from "../texts.ts";
import { runsOf } from "./chase.ts";
import { heardNote, meantOf } from "./heardnote.ts";
import { type Lane, lanesOf, ROOM } from "./stretches.ts";
import "./goosechase.css";

export const GOOSE_SAYS = { turn: SAYS.turn, left: SAYS.left, right: SAYS.right, won: SAYS.well };

/** How high the goose is, in units of its way; and how high it hops, in its own heights. */
const TALL = 2;
const HOP = 0.16;
/** In seconds: from note to note, and one hop. */
const GOES = 0.5;
const HOPS = 0.17;
/** In heights of the goose: where it begins, from the left end of the way; and how far before it the fox stands when it has caught it. */
const STARTS = 1;
const CAUGHT = 0.95;
/** In CSS pixels: the daisies stand in the bar, beside the tone heard last. */
const DAISY = { size: 24, apart: 25, right: 62, y: 23 };
/** After this time without a sound, the fox tells that it waits; in seconds. */
const PATIENT = 20;
/** At the end. The ways of the two geese, as parts of the height and the width; all else in heights of the fox. */
const FINALE = { tall: 0.3, wide: 0.15, rows: 2.35, from: 0.2, to: 0.84, behind: 1.05, sign: 0.42, stands: 0.94 };
/** In seconds: before they run, and to look at them after that. */
const READY = 0.6;
const CHEERS = 2;

export const gooseChase = (pace: PaceBook): GameKind => ({
  rules: "reading",
  movements: ["wobble", "listen", "run"],
  things: ["goose"],
  large: { movements: ["breathe", "stand", "cheer", "run"], things: ["goose"] },
  room: { above: 0, below: ROOM },
  make: (stage) => make(stage, pace),
});

interface Run {
  from: number;
  to: number;
  at: number;
  until: number;
  /** With less motion it is there only at the end of this time, as then the time is what is told. */
  tellsTime: boolean;
}

/** Hops along, or stands. */
class Goose {
  readonly element = layer("goose");
  private readonly picture: HTMLImageElement;
  private tall = 0;
  private run: Run = { from: 0, to: 0, at: 0, until: 0, tellsTime: false };
  private y = 0;
  private shown = "";

  constructor(loadedFor: number) {
    this.picture = createThing("goose", { x: 0, y: 0 }, 1, "goose-picture", loadedFor);
    this.element.append(this.picture);
  }

  get width(): number {
    return THINGS.goose.size[0] * this.tall;
  }

  fit(tall: number): void {
    this.tall = tall;
    placeThing(this.picture, "goose", { x: 0, y: 0 }, tall / THINGS.goose.size[1]);
  }

  stand(x: number, y: number): void {
    this.y = y;
    this.run = { from: x, to: x, at: 0, until: 0, tellsTime: false };
  }

  runTo(x: number, y: number, now: number, seconds: number, tellsTime = false): void {
    // On another line of music, it is simply there.
    if (y !== this.y) return this.stand(x, y);
    this.run = { from: this.xAt(now), to: x, at: now, until: now + seconds, tellsTime };
  }

  /** `back`: whether it looks back while it stands. */
  draw(now: number, back: boolean): void {
    const isRunning = now < this.run.until && this.run.from !== this.run.to;
    const high = isRunning && !wantsLessMotion() ? HOP * this.tall * Math.abs(Math.sin((Math.PI * (now - this.run.at)) / HOPS)) : 0;
    const shown = `translate(${this.xAt(now).toFixed(1)}px, ${(this.y - high).toFixed(1)}px) scaleX(${(isRunning ? this.run.to < this.run.from : back) ? -1 : 1})`;
    if (shown === this.shown) return;
    this.shown = this.element.style.transform = shown;
  }

  startle(): void {
    this.picture.classList.remove("goose-startled");
    void this.picture.offsetWidth;
    this.picture.classList.add("goose-startled");
  }

  private xAt(now: number): number {
    const { from, to, at, until, tellsTime } = this.run;
    if (now >= until) return to;
    if (wantsLessMotion()) return tellsTime ? from : to;
    return from + (to - from) * Math.max(0, (now - at) / (until - at));
  }
}

function make(stage: Stage, pace: PaceBook): Game {
  const { fox, behind, before } = stage;
  const ways = layer("goose-layer");
  const daisies = layer("goose-layer");
  const signs = layer("goose-layer");
  const goose = new Goose(stage.foxSize);
  behind.append(ways, goose.element);
  before.append(daisies, signs);

  let progress = { won: 0, of: 0 };
  let lanes: { top: number; lane: Lane }[] = [];
  /** Where the fox is; it starts on the top of the clef, where it covers nothing. */
  const START: Where = {
    find() {
      const [line] = stage.linesOf(0);
      return line && { x: line.left + 1.7 * line.lineDistance, y: line.clef };
    },
  };
  /** Beside the goose, at the end of the way. */
  const CAUGHT_IT: Where = {
    find() {
      const lane = lanes.at(-1)?.lane;
      return lane && { x: endOf(lane) - CAUGHT * TALL * lane.unit - 0.3 * stage.foxSize, y: lane.bottom };
    },
  };
  let at: Where = START;
  let asked: Expected | undefined;
  let heard: Distance | undefined;
  let isUnsure = false;
  let later: { at: number; act: () => void }[] = [];
  let now = stage.now;
  let quietSince = now;
  let hasBegun = false;
  let isOver = true;
  let isAtEnd = false;
  /** The last run is on: all geese on the screen. */
  let finale: Goose[] | undefined;

  const after = (seconds: number, act: () => void) => later.push({ at: now + seconds, act });
  const laneOf = (note: Expected): Lane | undefined => {
    const line = stage.lineOf(note);
    return line && lanes.find(({ top }) => top === line.top)?.lane;
  };
  const endOf = ({ right }: Lane) => right - 0.55 * goose.width;

  function place(): void {
    if (finale !== undefined) return;
    const { size, plan } = stage;
    if (plan === undefined) return;
    const lines = stage.linesOf(0);
    const found = lanesOf(lines, size.height - plan.ground);
    lanes = lines.flatMap(({ top }, i) => (found[i] === undefined ? [] : [{ top, lane: found[i] }]));
    ways.replaceChildren(...lanes.map(({ lane: { left, right, bottom, unit } }) => {
      const way = layer("goose-way");
      Object.assign(way.style, { left: `${left}px`, top: `${bottom - 0.9 * unit}px`, width: `${right - left}px`, height: `${unit}px` });
      return way;
    }));
    const [first] = lanes;
    goose.element.hidden = first === undefined;
    if (first !== undefined) goose.fit(TALL * first.lane.unit);
    standGoose();
    showDaisies(false);
    show();
  }

  /** Where it belongs now, at once. */
  function standGoose(): void {
    const lane = isAtEnd ? lanes.at(-1)?.lane : asked && laneOf(asked);
    const x = isAtEnd ? lane && endOf(lane) : asked && stage.placeOf(asked)?.x;
    if (lane !== undefined && x !== undefined) return goose.stand(x, lane.bottom);
    const [first] = lanes;
    if (first !== undefined) goose.stand(first.lane.left + STARTS * goose.width, first.lane.bottom);
  }

  /** To the asked note, so the eye is led to it. It never stands still for long before the fox comes, and never goes on by itself. */
  function runAhead(): void {
    const lane = asked && laneOf(asked);
    const x = asked && stage.placeOf(asked)?.x;
    if (lane !== undefined && x !== undefined) goose.runTo(x, lane.bottom, now, GOES);
  }

  function showDaisies(isNew: boolean): void {
    daisies.replaceChildren(...Array.from({ length: progress.of }, (_, i) => {
      const daisy = daisyPicture(i < progress.won, stage.size.width - DAISY.right - (progress.of - 1 - i) * DAISY.apart, DAISY.y, DAISY.size);
      if (isNew && i === progress.won - 1) daisy.classList.add("goose-opens");
      return daisy;
    }));
  }

  /** At the asked note: what was heard instead, or that we were not sure. */
  function show(): void {
    signs.replaceChildren();
    const meant = asked && heard ? meantOf(asked, heard) : asked;
    const place = meant && stage.placeOf(meant);
    if (meant === undefined || place === undefined || (heard === undefined && !isUnsure)) return;
    const { x, y, lineDistance: d } = place;
    const ring = layer(isUnsure ? "game-unclear" : "game-glow goose-ring");
    Object.assign(ring.style, { left: `${x - 1.2 * d}px`, top: `${y - 1.2 * d}px`, width: `${2.4 * d}px`, height: `${2.4 * d}px` });
    signs.append(ring);
    const picture = heard && heardNote(meant, place, heard);
    if (picture !== undefined) signs.append(picture);
  }

  /**
   * The goose of today runs with the fox behind it, and above it that of the earlier day, pale and with a moon. The faster one is there first and
   * waits for the other. Then all are together, whoever was first, and the goose of today gets a wreath of the daisies. Returns how long it takes.
   */
  function finish(): number {
    const { size, helpPlan, helpRange, plan } = stage;
    const { today, earlier } = runsOf(pace.compared);
    const top = plan?.bar ?? 0;
    // Above the keys to tap.
    const ground = Math.min(FINALE.stands * size.height, helpRange?.tapped === true && helpPlan.keys !== undefined ? helpPlan.keys.y - 6 : Infinity);
    const tall = Math.min(FINALE.tall * size.height, FINALE.wide * size.width, (ground - top) / FINALE.rows);
    const [from, to] = [FINALE.from * size.width, FINALE.to * size.width];
    const ahead = FINALE.behind * tall;
    ways.replaceChildren();
    signs.replaceChildren();
    daisies.replaceChildren();
    goose.element.hidden = true;
    stage.growFox(tall);
    const rowOf = (y: number, isToday: boolean): Goose => {
      const one = new Goose(tall);
      one.fit(tall);
      one.stand(from + ahead, y);
      const way = layer(`goose-way goose-last-way${isToday ? "" : " goose-earlier"}`);
      Object.assign(way.style, { left: "0", top: `${y - 0.12 * tall}px`, width: "100%", height: `${0.24 * tall}px` });
      if (!isToday) one.element.classList.add("goose-earlier");
      const sign = daySign(isToday, 0.1 * size.width, y - 0.5 * tall, FINALE.sign * tall);
      before.append(way, one.element, sign);
      return one;
    };
    const old = earlier === undefined ? undefined : rowOf(ground - 1.15 * tall, false);
    const own = rowOf(ground, true);
    finale = [own, ...(old === undefined ? [] : [old])];
    const foxAt = (x: number): Where => ({ find: () => ({ x, y: ground }) });
    fox.stand(foxAt(from));
    after(READY, () => {
      own.runTo(to, ground, now, today, true);
      old?.runTo(to, ground - 1.15 * tall, now, earlier!, true);
      // With less motion, the fox comes together with its goose, too, and not before it.
      if (wantsLessMotion()) after(today, () => fox.stand(foxAt(to - ahead)));
      else fox.runTo(foxAt(to - ahead), now, now + today);
    });
    const arrived = READY + Math.max(today, earlier ?? 0);
    after(arrived + 0.1, () => {
      fox.act("cheer");
      for (const one of finale ?? []) one.startle();
      own.element.append(wreathPicture(progress.of, tall));
    });
    return arrived + CHEERS;
  }

  return {
    begin(part: Part) {
      // NOTE: Before the sound is there, the clock is another one.
      ({ now } = stage);
      progress = part.progress ?? progress;
      later = [];
      before.replaceChildren(daisies, signs);
      finale = undefined;
      asked = heard = undefined;
      isUnsure = isOver = isAtEnd = false;
      at = START;
      fox.stand(at);
      place();
      stage.say(hasBegun ? "" : GOOSE_SAYS.turn);
      hasBegun = true;
      quietSince = now;
    },
    hear(event) {
      if (event.what === "ask") {
        const isOther = event.note !== asked;
        asked = event.note;
        quietSince = now;
        if (isOther) runAhead();
      }
      // Then the page tells what may help us to hear better.
      if (event.what === "changed" && event.part.trouble !== undefined) stage.say("");
      if (event.what !== "verdict") return;
      quietSince = now;
      isUnsure = event.how === "unsure";
      heard = event.how === "mistake" ? event.distance : undefined;
      if (event.how === "right" && event.note !== undefined) {
        at = event.note;
        stage.say("");
        fox.jumpTo(event.note);
      } else if (event.how === "mistake") {
        stage.say(heard === undefined ? "" : heard.semitones > 0 ? GOOSE_SAYS.right : GOOSE_SAYS.left);
        fox.act("wobble");
        goose.startle();
      } else {
        // NOTE: The fox only pricks its ears, and the goose waits on. Nothing may look as if the child had done something wrong.
        stage.say("");
        fox.act("listen", true);
      }
      show();
    },
    over(change) {
      isOver = true;
      asked = heard = undefined;
      isUnsure = false;
      show();
      if (change === "stopped" || change === undefined) return 0;
      const isWon = change === "won" || change === "all won";
      isAtEnd = true;
      const lane = lanes.at(-1)?.lane;
      if (lane !== undefined) goose.runTo(endOf(lane), lane.bottom, now, GOES);
      const landed = Math.max(0, fox.jumpTo(at) - now) + 0.2;
      after(landed, () => fox.jumpTo((at = lane === undefined ? { across: 0.9 } : CAUGHT_IT)));
      const caught = landed + 0.8;
      stage.say(GOOSE_SAYS.won);
      if (!isWon) return caught + 0.8;
      progress = { ...progress, won: progress.won + 1 };
      after(caught, () => {
        showDaisies(true);
        fox.act("cheer");
        goose.startle();
      });
      if (change !== "all won") return caught + 1.6;
      const { today, earlier = 0 } = runsOf(pace.compared);
      after(caught + 1, finish);
      return Math.min(8, caught + 1 + READY + Math.max(today, earlier) + CHEERS);
    },
    placed: place,
    draw(moment) {
      ({ now } = moment);
      const due = later.filter((one) => one.at <= now);
      later = later.filter((one) => one.at > now);
      for (const { act } of due) act();
      goose.draw(now, true);
      // The one which is there first turns round and waits for the other.
      for (const one of finale ?? []) one.draw(now, true);
      if (!isOver && heard === undefined && !isUnsure && now - quietSince > PATIENT) {
        quietSince = Infinity;
        stage.say(GOOSE_SAYS.turn);
      }
    },
  };
}

/** 20 wide and high, around its middle. */
const OPEN = `<g class="goose-petals">${Array.from({ length: 10 }, (_, i) => `<ellipse cx="0" cy="-6.200" rx="2" ry="4" transform="rotate(${36 * i})"/>`).join("")}</g><circle class="goose-eye" r="3.200"/>`;
const BUD = '<path class="goose-stalk" d="M0 10Q-1 6 0 3"/><path class="goose-petals" d="M-3 -2Q-2.500 -8 0 -9Q2.500 -8 3 -2Z"/><path class="goose-bud" d="M-4 -2Q-4.500 4 0 4Q4.500 4 4 -2L2 0L0 -3L-2 0Z"/>';

function daisyPicture(isOpen: boolean, x: number, y: number, size: number): SVGSVGElement {
  const svg = shape("svg", { class: "goose-daisy", viewBox: "-11 -11 22 22", width: size, height: size, "aria-hidden": "true" });
  svg.innerHTML = isOpen ? OPEN : BUD;
  Object.assign(svg.style, { left: `${x - size / 2}px`, top: `${y - size / 2}px` });
  return svg;
}

/** On the head of a goose which stands at the middle of this layer. */
function wreathPicture(count: number, tall: number): HTMLElement {
  const wreath = layer("goose-wreath");
  const size = 0.13 * tall;
  // An arc over the head.
  for (let i = 0; i < count; i++) {
    const angle = Math.PI * (0.08 + (0.84 * i) / Math.max(1, count - 1));
    wreath.append(daisyPicture(true, 0.105 * tall - 0.16 * tall * Math.cos(angle), -0.86 * tall - 0.12 * tall * Math.sin(angle), size));
  }
  return wreath;
}

/** A sun: today. A moon: the goose of an earlier day. */
function daySign(isToday: boolean, x: number, y: number, size: number): SVGSVGElement {
  const svg = shape("svg", { class: "goose-day", viewBox: "-11 -11 22 22", width: size, height: size, "aria-hidden": "true" });
  svg.innerHTML = isToday
    ? `<path class="goose-rays" d="${Array.from({ length: 8 }, (_, i) => `M${(7 * Math.cos((i * Math.PI) / 4)).toFixed(1)} ${(7 * Math.sin((i * Math.PI) / 4)).toFixed(1)}L${(10 * Math.cos((i * Math.PI) / 4)).toFixed(1)} ${(10 * Math.sin((i * Math.PI) / 4)).toFixed(1)}`).join("")}"/><circle class="goose-sun" r="5"/>`
    : '<path class="goose-moon" d="M3 -9A9 9 0 1 0 9 4A7.500 7.500 0 0 1 3 -9Z"/>';
  Object.assign(svg.style, { left: `${x - size / 2}px`, top: `${y - size / 2}px` });
  return svg;
}

function layer(name: string): HTMLDivElement {
  const element = document.createElement("div");
  element.className = name;
  return element;
}
