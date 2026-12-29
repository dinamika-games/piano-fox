// "Stepping stones" (DESIGN.md, section 3): the note heads lie on stones in a river. There is no beat. At the right tone,
// the fox jumps on; at a wrong one it wobbles, its paws get wet, and the note which was heard is shown next to the right one.
//
// The staff stays as it is engraved. The river and the stones lie behind it, and are so pale that black on them is as
// easy to read as on paper (tools/game/check.mjs, "contrast").

import { type Distance, lineOf } from "../judge/distance.ts";
import type { Expected } from "../judge/passage.ts";
import type { Where } from "../game/foxactor.ts";
import { wantsLessMotion } from "../game/foxpictures.ts";
import type { Game, GameKind } from "../game/game.ts";
import type { Part } from "../game/rules.ts";
import type { Stage } from "../game/stage.ts";
import { createThing, THINGS } from "../game/things.ts";
import type { HeadPlace } from "../music/sheet.ts";
import { STONES_TEXTS as TEXTS } from "../texts.ts";
import { wrongToneText } from "./wrongtone.ts";
import "./steppingstones.css";

/** In distances of the lines: how wide a stone is, and how far below the middle of the note head it stands in the water. */
const STONE = { width: 4.3, below: 1.0 };
/** They never touch: at most so much of the way to the next note is stone. */
const STONE_SHARE = 0.92;
/** In distances of the lines. */
const SPLASH_WIDTH = 3;
/** The pictures of `tools/stones/make.py`. */
const LILY = { width: 2.6, height: 2.6 * (130 / 180) };
/** Of the picture of the river, the grass of the far bank. */
const BANK = 0.1;
/** In CSS pixels: a lower meadow has only its flowers in front, see `meadow.ts`. */
const LOW_MEADOW = 72;
/** The far bank is so far above the staff, in distances of the lines. */
const ABOVE = 2;
/** Where on the grass the fox starts, and where it gets out of the water. */
const START: Where = { across: 0.09 };
const END: Where = { across: 0.94 };
/** So far right of the right note the heard one is shown, in distances of the lines. */
const HEARD_BESIDE = 2.1;
/** In seconds. */
const SPLASHES = 0.9;
const RESTS = 0.25;
/** After this time without a sound, the fox tells that it waits. */
const PATIENT = 20;
/** The lowest line of each staff, as `lineOf` counts: E4 and G2. */
const LOWEST_LINE = { right: 30, left: 18 } as const;

export const steppingStones: GameKind = { rules: "reading", movements: ["wobble"], things: ["stone-pale", "splash"], make };

function make(stage: Stage): Game {
  const { fox, behind, before, backdrop } = stage;
  const river = picture("stones-river", "river");
  const lilies = layer("stones-lilies");
  const stones = layer("stones-all");
  backdrop.append(river, lilies);
  behind.append(stones);

  let notes: readonly Expected[] = [];
  let progress = { won: 0, of: 0 };
  /** Where the fox is, or will be at once. */
  let at: Where = START;
  let asked: Expected | undefined;
  /** The note which was heard instead of `asked`. */
  let heard: Distance | undefined;
  let isUnsure = false;
  /** We were not sure several times at this note. */
  let hasTrouble = false;
  /** What is shown at the asked note. */
  let shown: Element[] = [];
  let later: { at: number; act: () => void }[] = [];
  let now = stage.now;
  let quietSince = now;
  let hasBegun = false;
  let isOver = true;

  const after = (seconds: number, act: () => void) => later.push({ at: now + seconds, act });

  /** Everything which lies at a note. */
  function place(): void {
    const { edge, size, plan } = stage;
    const places = notes.map((note) => stage.placeOf(note));
    const first = places.find((one) => one !== undefined);
    stones.replaceChildren();
    if (first === undefined || plan === undefined) return;
    const seen = places.filter((one) => one !== undefined);
    const nearest = Math.min(...seen.slice(1).map((one, i) => one.x - seen[i].x).filter((gap) => gap > 0));
    places.forEach((one, i) => {
      if (one === undefined) return;
      const { x, y, lineDistance: d } = one;
      const width = Math.min(STONE.width * d, STONE_SHARE * nearest);
      const foot = { x, y: y + STONE.below * d };
      // The same painting, but every other one turned around, so that they do not look stamped.
      stones.append(createThing("stone-pale", foot, width / THINGS["stone-pale"].size[0], i % 2 === 0 ? "" : "stones-turned"));
    });
    // From above the staff down behind the grass of the meadow, which is the near bank.
    const top = yOf(notes[0], first, lowestLine(notes[0]) + 8) - ABOVE * first.lineDistance;
    const bottom = size.height - (plan.ground < LOW_MEADOW ? 0 : 0.55 * plan.ground);
    const height = (bottom - top) / (1 - BANK);
    Object.assign(river.style, { top: `${edge.y + bottom - height}px`, height: `${height}px` });
    showLilies(false);
    show();
  }

  /** One for each river which was crossed without a mistake, near the bank. */
  function showLilies(isNew: boolean): void {
    const { edge, size, plan } = stage;
    const place = notes[0] && stage.placeOf(notes[0]);
    if (place === undefined || plan === undefined) return;
    lilies.replaceChildren(
      ...Array.from({ length: progress.won }, (_, i) => {
        const lily = picture("stones-lily", "lily");
        const x = edge.x + size.width * (0.3 + (0.45 * (i + 0.5)) / Math.max(1, progress.of));
        const y = edge.y + size.height - 0.97 * plan.ground - (i % 2 === 0 ? 0.1 : 0.45) * place.lineDistance;
        put(lily, x - (LILY.width / 2) * place.lineDistance, y - LILY.height * place.lineDistance, LILY, place.lineDistance);
        if (isNew && i === progress.won - 1) lily.classList.add("stones-opens");
        return lily;
      }),
    );
  }

  /** At the asked note: what was heard instead, or that we were not sure. */
  function show(): void {
    for (const one of shown) one.remove();
    shown = [];
    const place = asked && stage.placeOf(asked);
    if (asked === undefined || place === undefined || (heard === undefined && !isUnsure)) return;
    const { x, y, lineDistance: d } = place;
    const ring = layer(isUnsure ? "game-unclear stones-ring" : "game-glow stones-ring");
    Object.assign(ring.style, { left: `${x - 1.2 * d}px`, top: `${y - 1.2 * d}px`, width: `${2.4 * d}px`, height: `${2.4 * d}px` });
    behind.append(ring);
    shown.push(ring);
    if (heard === undefined) return;
    const picture = heardNote(asked, place, heard);
    // Far away, only the words tell.
    if (picture === undefined) return;
    before.append(picture);
    shown.push(picture);
  }

  function splash(): void {
    const point = stage.pointOf(at);
    const d = notes[0] && stage.placeOf(notes[0])?.lineDistance;
    if (point === undefined || d === undefined) return;
    const foot = { x: point.x - 0.5 * d, y: point.y + 0.5 * d };
    const water = createThing("splash", foot, (SPLASH_WIDTH * d) / THINGS.splash.size[0], "stones-splash");
    before.append(water);
    after(SPLASHES, () => water.remove());
  }

  /** Where it lands, the water makes rings. */
  function rings(note: Expected): void {
    const place = stage.placeOf(note);
    if (place === undefined || wantsLessMotion()) return;
    const { x, y, lineDistance: d } = place;
    const ring = layer("stones-ripple");
    Object.assign(ring.style, { left: `${x - 1.9 * d}px`, top: `${y - 0.75 * d}px`, width: `${3.8 * d}px`, height: `${2.2 * d}px` });
    stones.prepend(ring);
    after(SPLASHES, () => ring.remove());
  }

  /** From the last stone to the bank. Returns after how many seconds it is there. */
  function goAshore(landed: number, then?: () => void): number {
    const starts = Math.max(0, landed - now) + RESTS;
    after(starts, () => {
      at = END;
      const there = fox.jumpTo(END);
      if (then !== undefined) after(there - now + 0.1, then);
    });
    return starts + 0.8;
  }

  return {
    begin(part: Part) {
      ({ notes } = part.passage);
      progress = part.progress ?? progress;
      later = [];
      before.replaceChildren();
      asked = heard = undefined;
      isUnsure = hasTrouble = false;
      at = START;
      fox.stand(START);
      place();
      // The same again without an end before it: that was a break.
      stage.say(!hasBegun ? TEXTS.begin : isOver ? "" : TEXTS.back);
      if (hasBegun && !isOver) fox.act("cheer");
      hasBegun = true;
      isOver = false;
      quietSince = now;
    },
    hear(event) {
      if (event.what === "ask") {
        asked = event.note;
        quietSince = now;
      }
      // Then the page tells what may help us to hear better, and that is worth more than our excuse.
      if (event.what === "changed" && event.part.trouble !== undefined) {
        hasTrouble = true;
        stage.say("");
      }
      if (event.what !== "verdict") return;
      quietSince = now;
      isUnsure = event.how === "unsure";
      heard = event.how === "mistake" ? event.distance : undefined;
      if (event.how === "right" && event.note !== undefined) {
        const { note } = event;
        at = note;
        hasTrouble = false;
        stage.say("");
        const landing = fox.jumpTo(note);
        after(landing - now, () => rings(note));
      } else if (event.how === "mistake") {
        stage.say(heard === undefined ? "" : wrongToneText(heard));
        fox.act("wobble");
        splash();
      } else {
        // NOTE: The fox only listens. Nothing may look as if the child had done something wrong.
        stage.say(hasTrouble ? "" : TEXTS.unsure);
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
      const landed = fox.jumpTo(at);
      const ashore = goAshore(landed, isWon ? () => fox.act("cheer") : undefined);
      stage.say(change === "all won" ? TEXTS.allWon : change === "won" ? TEXTS.won : change === "less help" ? TEXTS.lessHelp : TEXTS.helped);
      if (isWon) {
        progress = { ...progress, won: progress.won + 1 };
        after(ashore, () => showLilies(true));
      }
      return ashore + (change === "all won" ? 3 : isWon ? 2.2 : 1.6);
    },
    placed: place,
    draw(moment) {
      ({ now } = moment);
      const due = later.filter((one) => one.at <= now);
      later = later.filter((one) => one.at > now);
      for (const { act } of due) act();
      if (!isOver && heard === undefined && !isUnsure && now - quietSince > PATIENT) {
        quietSince = Infinity;
        stage.say(TEXTS.waits);
      }
    },
  };
}

const lowestLine = ({ notes }: Expected) => LOWEST_LINE[notes[0].hand];

/** Where a line or space of the staff is, counted as by `lineOf`. */
const yOf = ({ notes: [note] }: Expected, { y, lineDistance }: HeadPlace, line: number) => y + ((lineOf(note.key) - line) * lineDistance) / 2;

/**
 * The heard note as a mere outline, with its ledger lines, and an arrow up or down, the way to the right one. It has no stem, and
 * its shape differs, not only its colour, so nobody takes it for one of the notes to be played.
 */
function heardNote(note: Expected, place: HeadPlace, { steps, heard }: Distance): SVGSVGElement | undefined {
  if (Math.abs(steps) > 9) return undefined;
  const { x, lineDistance: d } = place;
  const wanted = lineOf(note.notes[0].key);
  const line = wanted - steps;
  const lowest = lowestLine(note);
  const y = yOf(note, place, line);
  const ledgers: number[] = [];
  for (let at = lowest - 2; at >= line; at -= 2) ledgers.push(at);
  for (let at = lowest + 10; at <= line; at += 2) ledgers.push(at);
  const svg = shape("svg", { class: "stones-heard", width: 6 * d, height: 14 * d, viewBox: "0 -7 6 14", role: "img" });
  svg.style.transform = `translate(${x}px, ${y - 7 * d}px)`;
  const at = HEARD_BESIDE;
  for (const one of ledgers) svg.append(shape("line", { class: "stones-ledger", x1: at - 0.95, x2: at + 0.95, y1: (line - one) / 2, y2: (line - one) / 2 }));
  svg.append(shape("ellipse", { class: "stones-head", cx: at, cy: 0, rx: 0.66, ry: 0.46, transform: `rotate(-20 ${at} 0)` }));
  // A black key: the sharp, as the words say.
  if ([1, 3, 6, 8, 10].includes(heard % 12)) {
    const sharp = shape("text", { class: "stones-sharp", x: at + 0.85, y: 0.5, "font-size": 1.6 });
    sharp.textContent = "♯";
    svg.append(sharp);
  }
  if (steps !== 0) {
    // It starts below or above the note, on the side of the right one, and never reaches the next stone.
    const down = -Math.sign(steps);
    const [from, tip, to] = [0.8 * down, 1.45 * down, 1.9 * down];
    svg.append(shape("path", { class: "stones-arrow", d: `M${at} ${from}V${to}M${at - 0.45} ${tip}L${at} ${to}L${at + 0.45} ${tip}` }));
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

/** NOTE: The address is set here, as one in a style sheet would be seen from its own folder. */
function picture(name: string, file: string): HTMLImageElement {
  const element = document.createElement("img");
  element.className = name;
  element.alt = "";
  element.src = new URL(`stones/${file}.webp`, document.baseURI).href;
  return element;
}

function put(element: HTMLElement, x: number, y: number, size: { width: number; height: number }, lineDistance: number): void {
  Object.assign(element.style, { left: `${x}px`, top: `${y}px`, width: `${size.width * lineDistance}px`, height: `${size.height * lineDistance}px` });
}
