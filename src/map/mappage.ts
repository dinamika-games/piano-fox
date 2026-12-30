// The map: a world with its ten levels along a path, and the five worlds above it. The fox stands on the next level. What is open and what comes next is decided in
// `../progress/levels.ts`, where all stands in `mapplan.ts`, and how each world looks in `worlds.ts`. See docs/WORLDS.md.

import { addTo } from "../dom.ts";
import { ICONS } from "../game/icons.ts";
import { shape } from "../game/shape.ts";
import { starCount } from "../game/stars.ts";
import { createThing } from "../game/things.ts";
import { currentLanguage } from "../language/current.ts";
import { titleOf } from "../level/titles.ts";
import { loadSong } from "../music/songs.ts";
import { isLevelOpen, isPassed, isWorldOpen, levelIn, nextLevel, worldOf } from "../progress/levels.ts";
import type { LevelProgress } from "../progress/store.ts";
import { countIn } from "../notebook/notebook.ts";
import { canPlay, SUBLEVELS } from "../progress/sublevels.ts";
import { fill, LEVEL_TEXTS, MAP_TEXTS as TEXTS, NOTEBOOK_TEXTS } from "../texts.ts";
import { ALL_LEVELS, type MainScreen, SECONDS_PER_BEAT, type View } from "./mainscreen.ts";
import { type MapPlan, planMap } from "./mapplan.ts";
import { offerRound } from "./morninground.ts";
import { worldBy, WORLDS } from "./worlds.ts";

/** From which level the child comes back, and what it had reached there before. */
export interface From {
  name: string;
  before: LevelProgress;
}

export interface MapOptions {
  from?: From;
  /** An adult taps the level up to which all shall be open. */
  isOpening?: boolean;
  /** Shows this one first, if it is open. */
  world?: number;
  onLevel(name: string): void;
  /** `world`: which one is shown. */
  onNotebook(world: number): void;
}

const GUEST_LEVEL = 10;
const numberOf = (name: string): number => Number(name.split("-")[1]);
/** They are only for whoever reads, so they may come later. */
const titles = new Map<string, string>();

export function createMap(screen: MainScreen, { from, isOpening = false, world: wanted, onLevel, onNotebook }: MapOptions): View {
  const { store, actor } = screen;
  const head = document.createElement("header");
  head.className = "level-head map-head";
  const title = addTo(head, "div", "", "map-title");
  const heading = addTo(title, "h1");
  const line = addTo(title, "p", "", "map-song");
  const done = addTo(title, "button", TEXTS.openingDone, "map-done");
  done.addEventListener("click", endOpening);
  const row = addTo(head, "nav", "", "map-worlds");
  const place = document.createElement("div");
  place.className = "level-place map-place";
  const path = shape("svg", { class: "level-path", "aria-hidden": "true" });
  place.append(path);

  const childNow = () => store.session;
  const nextNow = () => nextLevel(childNow(), screen.way(), screen.today(), ALL_LEVELS);
  const isOpen = (name: string) => isLevelOpen(childNow(), name, screen.way(), ALL_LEVELS);
  /** Where the child is; if nothing is left to do, in the last open world. */
  const worldOfNext = () => worldOf(nextNow() ?? ALL_LEVELS.filter(isOpen).at(-1) ?? ALL_LEVELS[0]);
  let child = childNow().id;
  let shown = from !== undefined ? worldOf(from.name) : wanted !== undefined && isWorldOpen(childNow(), wanted, screen.way(), ALL_LEVELS) ? wanted : worldOfNext();
  let levels: readonly string[] = [];
  let plan: MapPlan | undefined;
  let next: string | undefined;
  /** What the fox said when all was drawn last. */
  let told: string | undefined;

  const medals = WORLDS.map(({ number, sign }) => {
    const medal = addTo(row, "button", "", "map-world");
    medal.dataset.world = String(number);
    medal.innerHTML = `<svg class="icon" viewBox="0 0 32 32" aria-hidden="true">${sign}</svg>`;
    medal.addEventListener("click", () => {
      if (!screen.isCovered) goTo(number);
    });
    return medal;
  });
  const notebook = addTo(row, "button", "", "map-notebook");
  notebook.innerHTML = ICONS.notebook;
  notebook.setAttribute("aria-label", NOTEBOOK_TEXTS.title);
  notebook.addEventListener("click", () => {
    if (!screen.isCovered) onNotebook(shown);
  });
  /** NOTE: They stay, also when all in them is drawn anew: a tap which had begun on one would get lost. */
  const buttons = Array.from({ length: 10 }, (_, i) => {
    const button = addTo(place, "button", "", "level-stop map-stop");
    button.addEventListener("click", () => {
      if (!screen.isCovered && levels[i] !== undefined) tap(levels[i]);
    });
    return button;
  });
  const onTop = buttons.map((_, i) => screen.spot(() => {
    const stop = plan?.stops[i];
    return stop === undefined ? undefined : { x: stop.x, y: stop.y - 0.97 * stop.radius };
  }));

  // ---------------------------------------------------------------- what is shown

  function draw(isFresh: boolean): void {
    if (childNow().id !== child) {
      child = childNow().id;
      from = undefined;
      shown = worldOfNext();
    }
    const all = childNow();
    const way = screen.way();
    next = nextNow();
    const { clientWidth, clientHeight } = place;
    const own = ALL_LEVELS.filter((name) => worldOf(name) === shown);
    if (own.join() !== levels.join()) loadTitles(own);
    levels = own;
    plan = planMap(clientWidth, clientHeight, levels.length, next === undefined ? undefined : levels.indexOf(next));
    path.replaceChildren(shape("path", { d: plan.path }));
    for (const [i, button] of buttons.entries()) {
      button.hidden = levels[i] === undefined;
      if (levels[i] !== undefined) drawStop(button, i, levels[i], isFresh);
    }
    // An adult who opens levels has something else to do.
    notebook.hidden = isOpening;
    notebook.classList.toggle("map-new", isFresh && from !== undefined && countIn(all, ALL_LEVELS) > countIn({ ...all, levels: { ...all.levels, [from.name]: from.before } }, ALL_LEVELS));
    const isElsewhere = next !== undefined && worldOf(next) !== shown;
    for (const [i, { number, name }] of WORLDS.entries()) {
      const state = isWorldOpen(all, number, way, ALL_LEVELS) ? "open" : "closed";
      const isNext = isElsewhere && worldOf(next!) === number;
      medals[i].dataset.state = state;
      medals[i].classList.toggle("level-calls", isNext);
      medals[i].setAttribute("aria-label", fill(TEXTS.world, { world: TEXTS.worlds[name], state: LEVEL_TEXTS.states[isNext ? "next" : state] }));
      if (number === shown) medals[i].setAttribute("aria-current", "true");
      else medals[i].removeAttribute("aria-current");
    }
    heading.textContent = TEXTS.worlds[worldBy(shown).name];
    drawTitles();
    done.hidden = !isOpening;
    head.classList.toggle("map-opening", isOpening);
    // While an adult reads the line above, the fox says nothing.
    const says = isOpening ? "" : next === undefined ? TEXTS.says.done : TEXTS.says.go;
    // Or "Not yet!" would vanish when the fox has been loaded.
    if (says !== told || isFresh) screen.say((told = says));
  }

  function drawStop(button: HTMLButtonElement, i: number, name: string, isFresh: boolean): void {
    const { x, y, radius } = plan!.stops[i];
    const size = 2 * radius;
    const progress = levelIn(childNow(), name);
    const way = screen.way();
    const isDone = isPassed(progress, way);
    const state = name === next ? "next" : !isOpen(name) ? "closed" : isDone ? "done" : "open";
    button.dataset.level = name;
    button.dataset.state = state;
    if (state === "next") button.setAttribute("aria-current", "step");
    else button.removeAttribute("aria-current");
    Object.assign(button.style, { left: `${x - radius}px`, top: `${y - radius}px`, width: `${size}px`, height: `${size}px`, fontSize: `${0.95 * radius}px` });
    const face = document.createElement("span");
    face.className = "level-picture map-face";
    const number = numberOf(name);
    const isGuest = number === GUEST_LEVEL;
    if (isGuest) face.append(createThing(worldBy(shown).guest, { x: 0.5 * size, y: 0.88 * size }, 0.54 * size));
    addTo(face, "span", String(number), isGuest ? "map-number map-number-small" : "map-number");
    button.replaceChildren(face, ring(progress, isDone));
    if (state === "next") {
      const badge = addTo(button, "span", "", "level-needs");
      badge.innerHTML = ICONS.goOn;
    }
    const count = starCount(progress.stars);
    const before = isFresh && from?.name === name ? starCount(from.before.stars) : count;
    const isNews = isFresh && from?.name === name && isDone && !isPassed(from.before, way);
    if (count > 0) button.append(drawStars(count, before));
    else if (isDone) {
      const print = createThing("paw-print", { x: 0.88 * size, y: 0.16 * size }, 1.6 * radius, "level-done");
      print.classList.toggle("level-new", isNews);
      button.append(print);
    }
  }

  /** How many of its sublevels are won, until the next level is open. */
  function ring({ done: won }: LevelProgress, isDone: boolean): SVGElement {
    const svg = shape("svg", { class: "level-ring", viewBox: "0 0 100 100", "aria-hidden": "true" });
    const all = SUBLEVELS.filter((one) => canPlay(one, screen.way()));
    const share = all.filter(({ name }) => won[name] !== undefined).length / all.length;
    if (!isDone && share > 0) svg.append(shape("circle", { cx: 50, cy: 50, r: 47, pathLength: 100, "stroke-dasharray": `${(100 * share).toFixed(1)} 100` }));
    return svg;
  }

  function drawStars(count: number, before: number): HTMLElement {
    const stars = document.createElement("span");
    stars.className = "map-stars";
    stars.append(...[0, 1, 2].map((i) => {
      const star = createThing(i < count ? "star" : "star-outline", { x: 0, y: 0 }, 60);
      star.removeAttribute("style");
      star.classList.toggle("level-new", i >= before && i < count);
      return star;
    }));
    return stars;
  }

  function drawTitles(): void {
    for (const [i, name] of levels.entries()) {
      const count = starCount(levelIn(childNow(), name).stars);
      const state = LEVEL_TEXTS.states[buttons[i].dataset.state as keyof typeof LEVEL_TEXTS.states];
      const label = fill(TEXTS.stop, { number: numberOf(name), title: titles.get(name) ?? "…", state, stars: fill(LEVEL_TEXTS.stars, { count }) });
      buttons[i].setAttribute("aria-label", label);
      buttons[i].title = titles.get(name) ?? "";
    }
    line.dir = "auto";
    const isHere = next !== undefined && worldOf(next) === shown;
    // The space keeps its height.
    line.textContent = isOpening ? TEXTS.opening : ((isHere ? titles.get(next!) : undefined) ?? "\u00a0");
  }

  /** The song of the next level is then there already when it is tapped. */
  function loadTitles(names: readonly string[]): void {
    const { code } = currentLanguage();
    const missing = names.filter((name) => !titles.has(name));
    void Promise.allSettled(missing.map(async (name) => titles.set(name, titleOf(await loadSong(worldOf(name), numberOf(name)), code)))).then(() => {
      if (missing.length > 0 && place.isConnected && plan !== undefined) drawTitles();
    });
  }

  // ---------------------------------------------------------------- the fox

  function placeFox(isNew: boolean): void {
    const at = next === undefined ? -1 : levels.indexOf(next);
    const lastPassed = levels.map((name) => isPassed(levelIn(childNow(), name), screen.way())).lastIndexOf(true);
    const goal = onTop[at >= 0 ? at : Math.max(0, lastPassed)];
    const came = from;
    from = undefined;
    const start = came === undefined ? -1 : levels.indexOf(came.name);
    if (came === undefined || start < 0) return isNew || actor.goal === undefined ? actor.stand(goal) : void actor.jumpTo(goal, screen.now(), { secondsPerBeat: SECONDS_PER_BEAT });
    actor.stand(onTop[start]);
    const isGlad = isPassed(levelIn(childNow(), came.name), screen.way()) && !isPassed(came.before, screen.way());
    const glad = isGlad ? actor.act("cheer", screen.now(), { secondsPerBeat: SECONDS_PER_BEAT }) : 0;
    window.setTimeout(() => {
      if (!screen.isCovered && place.isConnected && actor.goal === onTop[start]) actor.jumpTo(goal, screen.now(), { secondsPerBeat: SECONDS_PER_BEAT });
    }, 1000 * glad);
  }

  // ---------------------------------------------------------------- what is tapped

  function sayNotYet(): void {
    screen.say(TEXTS.says.closed, true);
    actor.act("wobble", screen.now(), { secondsPerBeat: SECONDS_PER_BEAT });
  }

  function goTo(world: number): void {
    if (world === shown) return;
    if (!isOpening && !isWorldOpen(childNow(), world, screen.way(), ALL_LEVELS)) return sayNotYet();
    shown = world;
    told = undefined;
    screen.draw();
    placeFox(true);
  }

  function tap(name: string): void {
    if (isOpening) {
      store.openUpTo(name === ALL_LEVELS[0] ? undefined : name);
      return endOpening();
    }
    if (isOpen(name)) onLevel(name);
    else sayNotYet();
  }

  function endOpening(): void {
    isOpening = false;
    shown = worldOfNext();
    screen.draw();
    placeFox(true);
  }

  return {
    name: "map", head, place, waitsFor: undefined, draw, placeFox,
    get world() {
      return worldBy(shown);
    },
    get coming() {
      const own = ALL_LEVELS.filter((name) => worldOf(name) === shown);
      const isNear = isWorldOpen(childNow(), shown + 1, screen.way(), ALL_LEVELS) || isOpen(own[own.length - 1]);
      return isNear ? WORLDS.find(({ number }) => number === shown + 1) : undefined;
    },
    get foxHeight() {
      return plan?.fox ?? 1;
    },
    next: () => buttons.find(({ dataset, hidden }) => !hidden && dataset.state === "next") ?? medals.find(({ classList }) => classList.contains("level-calls")),
    leave() {
      if (isOpening) endOpening();
    },
    arrive() {
      if (!isOpening) void offerRound(screen, { next, isHere: () => place.isConnected && !isOpening });
    },
  };
}
