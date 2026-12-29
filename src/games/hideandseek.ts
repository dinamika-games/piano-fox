// "Hide and seek" (DESIGN.md, section 3): a small animal calls from one of the burrows. Each burrow stands over its key, and
// the fox digs at the one whose key was played. There is no beat, and no note.
//
// While it calls, all burrows look the same: only the ear can tell which one it is. Children can show which tone is higher
// long before they can say it (Hair, 1977; Webster and Schlentrich, 1982), so nothing has to be named: the answer is a key,
// and after a wrong one both tones sound, with an arrow from one towards the other. See docs/REFERENCES.md.

import type { Game, GameKind } from "../game/game.ts";
import { PianoPicture } from "../game/pianopicture.ts";
import type { Part } from "../game/rules.ts";
import type { Stage } from "../game/stage.ts";
import { createThing, type ThingName, THINGS } from "../game/things.ts";
import type { Beat } from "../judge/beat.ts";
import type { Passage } from "../judge/passage.ts";
import { HIDE_TEXTS as TEXTS } from "../texts.ts";
import { type BurrowPlan, planBurrows } from "./burrows.ts";
import "./hideandseek.css";

const ANIMALS = ["mouse", "hedgehog", "rabbit"] as const satisfies readonly ThingName[];
/** In heights of the burrow, so that each fits into the hole. */
const IN_HOLE = { mouse: 1, hedgehog: 0.9, rabbit: 0.75 } as const;
/** In seconds: how long the fox digs before the animal comes out, and how long one looks at it. */
const DIGS = 1.2;
const LOOKS = 1.6;

/** `tones`: all which may be called, from low to high. */
export const hideAndSeek = (tones: readonly number[]): GameKind => ({
  rules: "ear",
  movements: ["dig", "listen", "detective"],
  things: ["burrow", ...ANIMALS],
  foxHeight: (size) => planBurrows(size, tones).fox,
  make: (stage) => make(stage, tones),
});

function make(stage: Stage, tones: readonly number[]): Game {
  const { fox, behind, before, backdrop, element } = stage;
  element.classList.add("hide");
  const hill = layer("hide-hill");
  const slope = layer("hide-slope");
  const row = layer("hide-row");
  const signs = layer("hide-signs");
  backdrop.append(hill);
  behind.append(row, slope);
  before.append(signs);
  const piano = new PianoPicture();
  before.append(piano.element);
  const button = document.createElement("button");
  button.className = "hide-again";
  button.setAttribute("aria-label", TEXTS.again);
  button.innerHTML = AGAIN;
  button.addEventListener("click", () => stage.again());
  before.append(button);

  let plan: BurrowPlan = planBurrows(stage.size, tones);
  let part: Part | undefined;
  const burrows = new Map<number, HTMLElement>();
  /** Those which were there before, so that only new ones pop up. */
  let known: readonly number[] = [];
  /** What was played instead of the call. */
  let heard: number | undefined;
  /** Where the fox is: at a burrow, or where it waits. */
  let at: number | undefined;
  let found: ThingName[] = [];
  let later: { at: number; act: () => void }[] = [];
  let now = stage.now;

  const after = (seconds: number, act: () => void) => later.push({ at: now + seconds, act });
  const guest = () => ANIMALS[found.length % ANIMALS.length];
  const keyOf = (key: number) => element.querySelector<HTMLElement>(`[data-key="${key}"]`);

  /** Beside the hole, on its left, so that its snout and its paws are there. One place for each, so that the fox knows where it is. */
  const places = new Map(tones.map((key) => [key, { find: () => besideHole(key) }]));
  const rest = { find: () => plan.rest };
  function besideHole(key: number) {
    const point = plan.burrows.get(key);
    return point && { x: Math.max(0.55 * plan.fox, point.x - 0.62 * plan.fox), y: point.y + 0.04 * plan.fox };
  }

  function place(): void {
    plan = planBurrows(stage.size, tones);
    const { keys, size } = plan;
    for (const [name, value] of Object.entries(keys)) element.style.setProperty(`--keys-${name}`, `${value}px`);
    Object.assign(button.style, { left: `${plan.button.x - plan.button.size / 2}px`, top: `${plan.button.y - plan.button.size / 2}px`, width: `${plan.button.size}px`, height: `${plan.button.size}px` });
    element.style.setProperty("--keys-bottom", `${stage.size.height - keys.top - keys.height}px`);
    piano.draw({ piano: plan.piano, keys: { x: keys.left, y: keys.top, width: keys.width, height: keys.height }, from: tones[0], to: tones[tones.length - 1], tapped: true });
    showHill();
    slope.replaceChildren();
    burrows.clear();
    const open = part?.tones?.now ?? [];
    // The lower ones stand further in front.
    for (const key of [...open].reverse()) {
      const point = plan.burrows.get(key);
      if (point === undefined) continue;
      const trail = layer("hide-trail");
      Object.assign(trail.style, { left: `${point.x}px`, top: `${point.y}px`, height: `${Math.max(0, keys.top - point.y)}px` });
      const burrow = layer(known.includes(key) ? "hide-burrow" : "hide-burrow hide-new");
      Object.assign(burrow.style, { left: `${point.x}px`, top: `${point.y}px` });
      const hole = layer("hide-hole");
      const [left, top, right, bottom] = THINGS.burrow.opening!.map((one) => one * size);
      Object.assign(hole.style, { left: `${left}px`, top: `${top}px`, width: `${right - left}px`, height: `${bottom - top}px` });
      const touch = layer("hide-touch");
      Object.assign(touch.style, { left: `${-0.6 * size}px`, top: `${-0.9 * size}px`, width: `${1.2 * size}px`, height: `${0.95 * size}px` });
      touch.addEventListener("pointerdown", (event) => {
        if (event.button === 0) stage.press(key, event);
      });
      burrow.append(createThing("burrow", { x: 0, y: 0 }, size, "", stage.foxSize), hole, wavesOf(size), touch);
      slope.append(trail, burrow);
      burrows.set(key, burrow);
    }
    known = open;
    for (const one of element.querySelectorAll<HTMLElement>("[data-key]")) one.classList.toggle("hide-key", open.includes(Number(one.dataset.key)));
    showRow();
    showSigns();
    if (part?.reveals) peek(callOf(part.passage), true);
  }

  /** The ground on which the burrows stand: level under each, and rising to the next one. */
  function showHill(): void {
    const { edge, size: { width, height } } = stage;
    const points = [...plan.burrows.values()].map(({ x, y }) => ({ x, y: y - 0.06 * plan.size }));
    const [first, last] = [points[0], points[points.length - 1]];
    const beyond = 0.7 * plan.size;
    let path = `M${-2 * edge.x - 9} ${first.y + 0.3 * plan.size}Q${first.x - beyond} ${first.y} ${first.x} ${first.y}`;
    points.slice(1).forEach(({ x, y }, i) => {
      const from = points[i];
      const middle = (from.x + x) / 2;
      path += `C${middle} ${from.y} ${middle} ${y} ${x} ${y}`;
    });
    path += `Q${last.x + beyond} ${last.y} ${width + 2 * edge.x + 9} ${last.y + 0.3 * plan.size}`;
    Object.assign(hill.style, { left: `${edge.x}px`, top: `${edge.y}px` });
    hill.innerHTML = `<svg width="${width}" height="${height}"><defs><linearGradient id="hide-green" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#d2dba6"/><stop offset="0.5" stop-color="#dfe5b8"/><stop offset="1" stop-color="#e6e8bd"/></linearGradient></defs><path fill="url(#hide-green)" d="${path}V${height + 99}H${-2 * edge.x - 9}Z"/><path class="hide-edge" d="${path}"/></svg>`;
  }

  /** One place for each call: an animal if it was found, else a dot. */
  function showRow(): void {
    const { won, of } = part?.progress ?? { won: 0, of: 0 };
    // After a break, the animals of before are not known any more, so they come in turn.
    found = Array.from({ length: won }, (_, i) => ANIMALS[i % ANIMALS.length]);
    const { top, height } = plan.row;
    const step = Math.min(1.1 * height, (stage.size.width - 8) / Math.max(1, of));
    const left = (stage.size.width - of * step) / 2;
    row.replaceChildren(
      ...Array.from({ length: of }, (_, i) => {
        const point = { x: left + (i + 0.5) * step, y: top + height };
        const name = found[i];
        if (name !== undefined) return createThing(name, point, Math.min(height, step) / Math.max(...THINGS[name].size), "", stage.foxSize);
        const dot = layer("hide-dot");
        Object.assign(dot.style, { left: `${point.x}px`, top: `${point.y - 0.35 * height}px` });
        return dot;
      }),
    );
  }

  /** From the played key, an arrow to the side of the called one, but no further than halfway to the next burrow: it does not tell which one it is. */
  function showSigns(): void {
    signs.replaceChildren();
    for (const one of element.querySelectorAll(".hide-played, .hide-empty")) one.classList.remove("hide-played", "hide-empty");
    if (heard === undefined || part === undefined) return;
    burrows.get(heard)?.classList.add("hide-empty");
    keyOf(heard)?.classList.add("hide-played");
    const isUp = callOf(part.passage) > heard;
    const { keys, size } = plan;
    const point = plan.burrows.get(heard);
    const strip = keyOf(heard);
    const x = point?.x ?? (strip === null ? (isUp ? keys.left : keys.left + keys.width) : keys.left + strip.offsetLeft + strip.offsetWidth / 2);
    const y = part.tones?.now.includes(heard) && point !== undefined ? point.y - 1.05 * size : keys.top - 0.75 * size;
    const length = Math.max(44, 0.8 * size);
    const arrow = layer("hide-arrow");
    arrow.innerHTML = isUp ? UP : DOWN;
    const middle = Math.min(stage.size.width - length / 2, Math.max(length / 2, x + (isUp ? 0.5 : -0.5) * length));
    Object.assign(arrow.style, { left: `${middle - length / 2}px`, top: `${Math.max(plan.row.top, y - 0.7 * length)}px`, width: `${length}px`, height: `${0.7 * length}px` });
    signs.append(arrow);
  }

  /** On the keys and on the small piano; never the one which calls, before the game reveals it. */
  function point(key: number | undefined): void {
    piano.show({ now: key === undefined ? [] : [{ key }], others: [] });
  }

  /** The animal looks out of the hole; `holds`: until something else comes. */
  function peek(key: number, holds = false): void {
    const hole = burrows.get(key)?.querySelector(".hide-hole");
    if (hole === null || hole === undefined) return;
    const name = guest();
    const box = hole as HTMLElement;
    const animal = createThing(name, { x: box.clientWidth / 2, y: box.clientHeight }, IN_HOLE[name] * plan.size, holds ? "hide-peeks hide-holds" : "hide-peeks", stage.foxSize);
    hole.replaceChildren(animal);
    keyOf(key)?.classList.toggle("hide-shown", holds);
    if (holds) point(key);
  }

  /** The burrow tells its tone: its key goes down, and the animal looks out. */
  function tellTone(key: number, seconds: number): void {
    const burrow = burrows.get(key);
    const strip = keyOf(key);
    peek(key);
    point(key);
    burrow?.classList.add("hide-tells");
    strip?.classList.add("hide-lit");
    after(seconds, () => {
      burrow?.classList.remove("hide-tells");
      strip?.classList.remove("hide-lit");
      point(undefined);
      burrow?.querySelector(".hide-hole")?.replaceChildren();
    });
  }

  /** From all burrows at once, as only the ear shall tell which one it is; but not where the fox has just looked. */
  function showCall(seconds: number): void {
    element.classList.add("hide-calls");
    after(seconds, () => element.classList.remove("hide-calls"));
  }

  function sound({ notes }: Passage, beat: Beat, isCompared: boolean): void {
    element.classList.add("hide-sounds");
    const at = (start: number) => Math.max(0, beat.secondsAt(start) - now);
    for (const { keys, start, length } of notes.slice(0, -1)) {
      const [key] = keys as readonly number[];
      after(at(start), () => {
        if (!isCompared) return tellTone(key, 0.9 * length * beat.length);
        keyOf(key)?.classList.add("hide-lit");
        after(0.9 * length * beat.length, () => keyOf(key)?.classList.remove("hide-lit"));
      });
    }
    const call = notes[notes.length - 1];
    after(at(call.start), () => {
      if (!isCompared && notes.length > 1) stage.say(TEXTS.listen);
      showCall(call.length * beat.length);
    });
    after(at(call.start + call.length), () => element.classList.remove("hide-sounds"));
  }

  /** What was going on is over. */
  function clear(): void {
    later = [];
    point(undefined);
    element.classList.remove("hide-sounds", "hide-calls");
    for (const name of ["hide-lit", "hide-shown", "hide-tells"]) for (const one of element.querySelectorAll(`.${name}`)) one.classList.remove(name);
    for (const hole of slope.querySelectorAll(".hide-hole")) hole.replaceChildren();
  }

  /** It comes out of the hole and sits down beside it. */
  function comeOut(key: number): void {
    const burrow = burrows.get(key);
    if (burrow === undefined) return;
    const { size } = plan;
    burrow.append(createThing(guest(), { x: 0.42 * size, y: 0.06 * size }, 1.15 * size, "hide-out", stage.foxSize));
  }

  function jumpTo(key: number): number {
    const there = places.get(key);
    if (there === undefined) return 0;
    at = key;
    return Math.max(0, fox.jumpTo(there) - now);
  }

  return {
    begin(next: Part) {
      const isMore = part !== undefined && next.tones !== undefined && next.tones.now.length > known.length;
      part = next;
      heard = undefined;
      clear();
      place();
      if (at === undefined) fox.stand(rest);
      else fox.jumpTo(rest);
      at = undefined;
      stage.say(isMore ? TEXTS.more : TEXTS.listen);
    },
    hear(event) {
      if (event.what === "sounds") {
        const { passage, beat, why } = event;
        clear();
        if (part?.reveals) peek(callOf(part.passage), true);
        if (at === undefined) after(0.5, () => fox.act("listen", true));
        if (why === "again") stage.say(TEXTS.listen);
        sound(passage, beat, why === "compare");
      }
      // Only the first time: later, the words about the last tone stay.
      if (event.what === "ask" && heard === undefined) stage.say(TEXTS.find);
      if (event.what === "changed") {
        part = event.part;
        if (part.trouble !== undefined) stage.say("");
        if (part.reveals && event.change === "show keys") {
          peek(callOf(part.passage), true);
          stage.say(TEXTS.reveals);
        }
      }
      if (event.what !== "verdict") return;
      if (event.how === "unsure") {
        // NOTE: The fox only listens. Nothing may look as if the child had done something wrong.
        if (part?.trouble === undefined) stage.say(TEXTS.unsure);
        if (at === undefined) fox.act("listen", true);
        return;
      }
      if (event.how === "right") {
        heard = undefined;
        showSigns();
        return;
      }
      heard = event.distance?.heard;
      if (heard === undefined || part === undefined) return stage.say(TEXTS.listen);
      stage.say(callOf(part.passage) > heard ? TEXTS.higher : TEXTS.lower);
      showSigns();
      // It looks there, and finds nobody. That is nothing bad.
      if (known.includes(heard)) after(jumpTo(heard) + 0.05, () => fox.act("detective", true));
      else fox.act("detective", true);
    },
    over(change) {
      if (part === undefined || change === "stopped" || change === undefined) return 0;
      const call = callOf(part.passage);
      const isWon = change === "won" || change === "all won";
      clear();
      stage.say("");
      const there = jumpTo(call) + 0.05;
      const says = change === "all won" ? TEXTS.allWon : isWon ? TEXTS.won : change === "less help" ? TEXTS.lessHelp : TEXTS.helped;
      after(there, () => {
        fox.act("dig");
        burrows.get(call)?.append(earth(plan.size));
      });
      after(there + DIGS, () => {
        comeOut(call);
        stage.say(says);
        if (isWon) fox.act("cheer");
        else fox.rest();
        if (!isWon || part?.progress === undefined) return;
        part = { ...part, progress: { ...part.progress, won: part.progress.won + 1 } };
        showRow();
      });
      return there + DIGS + LOOKS + (change === "all won" ? 1.5 : 0);
    },
    placed: place,
    draw(moment) {
      ({ now } = moment);
      const due = later.filter((one) => one.at <= now);
      later = later.filter((one) => one.at > now);
      for (const { act } of due) act();
    },
    end: () => element.classList.remove("hide"),
  };
}

/** The key which is looked for. */
const callOf = ({ notes }: Passage) => (notes[notes.length - 1].keys as readonly number[])[0];

function layer(name: string): HTMLDivElement {
  const element = document.createElement("div");
  element.className = name;
  return element;
}

/** Sound, coming out of the hole. */
function wavesOf(size: number): HTMLElement {
  const waves = layer("hide-waves");
  Object.assign(waves.style, { left: `${-0.5 * size}px`, top: `${-1.45 * size}px`, width: `${size}px`, height: `${0.55 * size}px` });
  waves.innerHTML = `<svg viewBox="0 0 100 55"><path d="M38 50Q50 40 62 50"/><path d="M27 37Q50 18 73 37"/><path d="M16 24Q50 -4 84 24"/></svg>`;
  return waves;
}

/** Clods of earth, which fly up while the fox digs. */
function earth(size: number): HTMLElement {
  const all = layer("hide-earth");
  for (let i = 0; i < 7; i++) {
    const clod = layer("hide-clod");
    const across = (i - 3) / 3;
    clod.style.cssText = `width:${0.07 * size}px;height:${0.055 * size}px;--x:${(0.45 * across * size).toFixed(1)}px;--y:${(-(0.75 - 0.3 * Math.abs(across)) * size).toFixed(1)}px;animation-delay:${((i * 0.37) % 1) * 0.6}s`;
    all.append(clod);
  }
  return all;
}

/** An eighth note within an arrow which goes round. */
const AGAIN = `<svg viewBox="0 0 64 64" aria-hidden="true"><path class="hide-line" d="M50.5 21A21.5 21.5 0 1 0 53.5 32"/><path class="hide-fill" d="M55.5 11.5V26H41Z"/><ellipse class="hide-fill" cx="28.5" cy="40" rx="5.5" ry="4.200" transform="rotate(-20 28.5 40)"/><path class="hide-line hide-thin" d="M33 39V22Q34 28 40.5 30"/></svg>`;
/** From a full dot, the tone which was played, up to the right or down to the left. */
const UP = `<svg viewBox="0 0 100 70"><circle cx="14" cy="56" r="9"/><path d="M28 48L82 17M61 13L84 16L74 37"/></svg>`;
const DOWN = `<svg viewBox="0 0 100 70"><circle cx="86" cy="14" r="9"/><path d="M72 22L18 53M39 57L16 54L26 33"/></svg>`;
