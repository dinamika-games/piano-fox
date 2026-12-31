// The screen of a level: its six sublevels as stops along a path. The fox stands on the next one, and a tap opens its game, or lets the child choose between two;
// when that is over, the fox jumps on. What is open and what comes next is decided in `../progress/sublevels.ts`, what is kept in `../progress/store.ts`, where all
// stands in `levelplan.ts`, and what the fox says in `lines.ts`. All around it is `../map/mainscreen.ts`. See docs/LEVEL.md.

import { addTo } from "../dom.ts";
import { openGame } from "../game/gamepage.ts";
import { ICONS } from "../game/icons.ts";
import { shape } from "../game/shape.ts";
import { starCount } from "../game/stars.ts";
import { createThing } from "../game/things.ts";
import { watched } from "../game/watched.ts";
import { needsHello, type What } from "../hello/hellopage.ts";
import { loadMidi } from "../input/midistore.ts";
import { askQuietly } from "../keep/keeping.ts";
import { currentLanguage } from "../language/current.ts";
import { suggestBreak } from "../map/breaks.ts";
import { type MainScreen, SECONDS_PER_BEAT, type View } from "../map/mainscreen.ts";
import { worldBy } from "../map/worlds.ts";
import type { Song } from "../music/song.ts";
import { loadSong } from "../music/songs.ts";
import { isRead, noted } from "../progress/notes.ts";
import { PLAN } from "../progress/plan.ts";
import { nameOfLevel, reachedOf, shareOf } from "../progress/store.ts";
import { canPlay, type GameName, isOpen, nextOf, STOPS, type StopName, SUBLEVELS, waitsForAnotherDay } from "../progress/sublevels.ts";
import { saveWay } from "../progress/way.ts";
import type { Moment } from "../stories/names.ts";
import { isAfterDue, isBeforeDue } from "../stories/stories.ts";
import { tellStory } from "../stories/storycard.ts";
import { fill, LEVEL_TEXTS as TEXTS, MAP_TEXTS, STORIES } from "../texts.ts";
import { filesIn } from "../voice/sentences.ts";
import { loadVoice } from "../voice/voice.ts";
import { gameOf, gamesIn, songPlayedIn } from "./games.ts";
import { forget, keepingOf } from "./keeping.ts";
import { type LevelPlan, planLevel } from "./levelplan.ts";
import { lineOf, type Return } from "./lines.ts";
import { offerOf } from "./offers.ts";
import { createPicture } from "./pictures.ts";
import { titleOf } from "./titles.ts";

/** What one needs for a game, at its picture. */
const NEEDS = { nothing: "ear", piano: "keys", hands: "clap" } as const;
/** In CSS pixels: a picture on the card with two games. */
const LARGEST_CHOICE = 210;
/** In milliseconds: after a game, the child first sees what it has won, and the fox is glad. */
const STORY_WAITS = 1800;

/** The child and the level: these stories were told since the page was opened, so that looking around does not bring them again. */
const told = new Set<string>();

export interface LevelOptions {
  world: number;
  level: number;
  /** Back to the map. */
  onLeave(): void;
}

const nameOf = (game: GameName): string => TEXTS.names[PLAN[game].family ?? (game as keyof typeof TEXTS.names)];

/** The games open over it. */
export function createLevel(screen: MainScreen, { world, level, onLeave }: LevelOptions): View {
  const { store, actor, storage } = screen;
  const name = nameOfLevel(world, level);
  let song: Song | undefined;
  let back: Return | undefined;
  let child = store.session.id;
  /** What the fox said when all was drawn last. */
  let said: string | undefined;
  /** The story which waits. */
  let due: Moment | undefined;

  const head = document.createElement("header");
  head.className = "level-head";
  const title = addTo(head, "h1");
  title.dir = "auto";
  const starRow = addTo(head, "div", "", "level-stars");
  starRow.setAttribute("role", "img");
  const place = document.createElement("div");
  place.className = "level-place";
  const path = shape("svg", { class: "level-path", "aria-hidden": "true" });
  place.append(path);

  const buttons = STOPS.map((stop) => {
    const button = addTo(place, "button", "", "level-stop");
    button.dataset.name = stop.name;
    button.addEventListener("click", () => tap(stop.name));
    return button;
  });
  /** The one beside the way comes only with its game. */
  let stops: readonly (typeof STOPS)[number][] = SUBLEVELS;
  let plan: LevelPlan | undefined;
  const onTop = STOPS.map((_, i) => screen.spot(() => {
    const stop = plan?.stops[i];
    return stop === undefined ? undefined : { x: stop.x, y: stop.y - 0.97 * stop.radius };
  }));

  // ---------------------------------------------------------------- what is shown

  const indexOf = (one: StopName | undefined) => STOPS.findIndex((stop) => stop.name === one);
  /** Before the song is here, and where nothing can be played now, the first one: its picture stands for all. */
  function gamesOf(one: StopName): readonly GameName[] {
    const games = song === undefined ? [] : gamesIn(one, song, screen.way());
    return games.length > 0 || one === "extra" ? games : [STOPS[indexOf(one)].games[0]];
  }

  function draw(isFresh: boolean): void {
    if (store.session.id !== child) {
      child = store.session.id;
      back = undefined;
    }
    const progress = store.level(name);
    const reached = reachedOf(progress);
    const way = screen.way();
    const next = nextOf(reached, way, screen.today());
    stops = STOPS.filter((stop) => gamesOf(stop.name).length > 0);
    const { clientWidth, clientHeight } = place;
    plan = planLevel(clientWidth, clientHeight, stops.length, next === undefined ? undefined : indexOf(next));
    path.replaceChildren(shape("path", { d: plan.path }));
    for (const [i, stop] of STOPS.entries()) {
      buttons[i].hidden = !stops.includes(stop);
      if (buttons[i].hidden) continue;
      const isDone = progress.done[stop.name] !== undefined;
      const state = stop.name === next ? "next" : !isOpen(reached, stop.name, way) ? "closed" : isDone ? "done" : "open";
      drawStop(buttons[i], i, state, isDone, isFresh);
    }
    const { stars } = progress;
    drawStars(starCount(stars), waitsForAnotherDay(stars, screen.today()), isFresh && back !== undefined ? starCount(back.before) : undefined);
    if (song === undefined) return;
    const line = lineOf(reached, way, screen.today(), back);
    // Or "Not yet!" would vanish when the fox has been loaded.
    if (line !== said || isFresh) screen.say((said = line));
  }

  function drawStop(button: HTMLButtonElement, i: number, state: keyof typeof TEXTS.states, isDone: boolean, isFresh: boolean): void {
    const stop = STOPS[i];
    const games = gamesOf(stop.name);
    const [first, second] = games;
    const { x, y, radius } = plan!.stops[i];
    const size = 2 * radius;
    button.dataset.state = state;
    button.dataset.done = String(isDone);
    button.setAttribute("aria-label", fill(MAP_TEXTS.world, { world: games.map(nameOf).join(" / "), state: TEXTS.states[state] }));
    if (state === "next") button.setAttribute("aria-current", "step");
    else button.removeAttribute("aria-current");
    Object.assign(button.style, { left: `${x - radius}px`, top: `${y - radius}px`, width: `${size}px`, height: `${size}px` });
    const badge = document.createElement("span");
    badge.className = "level-needs";
    badge.innerHTML = ICONS[state === "next" ? "goOn" : NEEDS[PLAN[first].with]];
    const shares = games.flatMap((game) => shareOf(store.level(name), stop.name, game) ?? []);
    button.replaceChildren(createPicture(first, size, screen.running), ring(shares.length === 0 ? undefined : Math.max(...shares)), badge);
    if (second !== undefined) {
      addTo(button, "span", "", "level-other").append(createPicture(second, 0.46 * size, screen.running));
    }
    if (isDone) {
      const print = createThing("paw-print", { x: 0.88 * size, y: 0.16 * size }, 1.6 * radius, "level-done");
      if (isFresh && back?.from === stop.name && back.isDone) print.classList.add("level-new");
      button.append(print);
    }
    addTo(button, "span", nameOf(first), "level-name");
  }

  /** How much of it is won already. */
  function ring(share: number | undefined): SVGElement {
    const svg = shape("svg", { class: "level-ring", viewBox: "0 0 100 100", "aria-hidden": "true" });
    if (share !== undefined) svg.append(shape("circle", { cx: 50, cy: 50, r: 47, pathLength: 100, "stroke-dasharray": `${(100 * share).toFixed(1)} 100` }));
    return svg;
  }

  function drawStars(count: number, isAsleep: boolean, before = count): void {
    starRow.setAttribute("aria-label", fill(TEXTS.stars, { count }));
    starRow.replaceChildren(...[0, 1, 2].map((i) => {
      const box = document.createElement("span");
      const star = createThing(i < count ? "star" : "star-outline", { x: 0, y: 0 }, 100);
      star.removeAttribute("style");
      if (i >= before && i < count) star.className = "level-new";
      box.append(star);
      // It is won on another day: so a moon stands there.
      if (i === 2 && isAsleep) box.insertAdjacentHTML("beforeend", '<svg class="level-moon" viewBox="0 0 32 32"><path d="M19 4A12.500 12.500 0 1 0 28 20A10 10 0 0 1 19 4Z"/></svg>');
      return box;
    }));
  }

  /** On the next stop, or where it was, if there is none. */
  function placeFox(isNew: boolean): void {
    const progress = store.level(name);
    const next = nextOf(reachedOf(progress), screen.way(), screen.today());
    const last = SUBLEVELS.map(({ name: one }) => progress.done[one] !== undefined).lastIndexOf(true);
    const came = back;
    const goal = onTop[next !== undefined ? indexOf(next) : came !== undefined ? indexOf(came.from) : Math.max(0, last)];
    if (came === undefined) return isNew || actor.goal === undefined ? actor.stand(goal) : void actor.jumpTo(goal, screen.now(), { secondsPerBeat: SECONDS_PER_BEAT });
    actor.stand(onTop[indexOf(came.from)]);
    const glad = came.isDone ? actor.act("cheer", screen.now(), { secondsPerBeat: SECONDS_PER_BEAT }) : 0;
    window.setTimeout(() => {
      if (!screen.isCovered && place.isConnected) actor.jumpTo(goal, screen.now(), { secondsPerBeat: SECONDS_PER_BEAT });
    }, 1000 * glad);
  }

  // ---------------------------------------------------------------- what is tapped

  /** If one waits: at once. Returns whether it does. */
  function tellDue(): boolean {
    const moment = due;
    due = undefined;
    return moment !== undefined && tellStory(screen, name, moment);
  }

  function tap(one: StopName): void {
    if (screen.isCovered || song === undefined || tellDue()) return;
    const way = screen.way();
    // It needs a piano, and there was none: perhaps there is one now.
    if (!canPlay(STOPS[indexOf(one)], way)) {
      back = undefined;
      return screen.showWays();
    }
    if (!isOpen(reachedOf(store.level(name)), one, way)) {
      back = undefined;
      screen.say(TEXTS.says.closed, true);
      actor.act("wobble", screen.now(), { secondsPerBeat: SECONDS_PER_BEAT });
      return;
    }
    const games = gamesIn(one, song, way);
    if (games.length > 1) choose(one, games);
    else start(one, games[0]);
  }

  /** Two large pictures, and nothing to read. Each goes on where the child was in it. */
  function choose(one: StopName, games: readonly GameName[]): void {
    const row = document.createElement("div");
    row.className = "level-choice";
    const { clientWidth, clientHeight } = place;
    const size = Math.floor(Math.min(LARGEST_CHOICE, clientWidth / games.length - 48, 0.8 * clientHeight));
    const all = games.map((game) => {
      const button = addTo(row, "button", "", "level-stop");
      button.dataset.game = game;
      button.dataset.state = "next";
      button.setAttribute("aria-label", nameOf(game));
      Object.assign(button.style, { width: `${size}px`, height: `${size}px` });
      button.append(createPicture(game, size, screen.running), ring(shareOf(store.level(name), one, game)));
      addTo(button, "span", nameOf(game), "level-name");
      button.addEventListener("click", () => {
        screen.card.hidden = true;
        start(one, game);
      });
      return button;
    });
    screen.openCard(TEXTS.choose, row);
    all[0].focus({ preventScroll: true });
  }

  /** First "Hello, piano!" or "Hello, hands!", if it is needed. */
  function start(one: StopName, game: GameName): void {
    const needs = PLAN[game].with;
    const what: What | undefined = needs === "nothing" ? undefined : needs;
    const way = screen.way();
    // On a digital piano, each key counts as a clap.
    const isByMidi = way === "piano" && loadMidi(storage) !== undefined;
    if (what === undefined || way === "keys" || isByMidi || !needsHello(what, store.session.id)) return play(one, game);
    back = undefined;
    screen.sayHello(what, () => {
      if (canPlay(STOPS[indexOf(one)], screen.way())) play(one, game);
      else screen.uncover();
    });
  }

  /** Opens the game where the child was. */
  function play(one: StopName, game: GameName): void {
    if (song === undefined) return;
    screen.cover();
    const way = screen.way();
    saveWay(storage, way);
    const { id, coat } = store.session;
    const was = store.level(name);
    const before = was.stars;
    const { game: kind, rules } = gameOf(game, song);
    const { kept, keep, onWon, onReached, songs, paces } = keepingOf(store, name, one, game, screen.today, songPlayedIn(rules));
    openGame(document.body, {
      game: screen.sitting.timed(watched(isRead(rules) ? noted(kind, (readings) => store.addReadings(readings)) : kind), id),
      rules,
      landscape: worldBy(world).landscape,
      fingers: true,
      listens: way !== "keys",
      midi: way === "piano",
      child: id,
      coat,
      kept,
      closes: true,
      keep,
      onWon,
      onReached,
      songs,
      paces,
      onAgain() {
        forget(store, name, one, game);
        play(one, game);
      },
      onWay: (by) => screen.changeWay(by, PLAN[game].with === "hands"),
      onClose(isDone) {
        if (isDone) forget(store, name, one, game);
        back = { from: one, isDone, before };
        screen.uncover();
        if (isAfterDue(name, was, store.level(name), screen.way())) {
          due = "after";
          window.setTimeout(() => {
            if (!screen.isCovered && screen.card.hidden && place.isConnected) tellDue();
          }, STORY_WAITS);
        }
        suggestBreak(screen);
        // Now there is something to lose, and nobody is in the midst of a game.
        void askQuietly(navigator.storage, storage, navigator, store.children, screen.today());
      },
    });
  }

  // ---------------------------------------------------------------- the song

  function load(): void {
    loadSong(world, level).then(
      (loaded) => {
        song = loaded;
        title.textContent = titleOf(loaded, currentLanguage().code);
        // What comes next, too, so that it is there at the tap.
        const next = nextOf(reachedOf(store.level(name)), screen.way(), screen.today());
        if (next !== undefined) loadVoice(gamesOf(next).flatMap((game) => filesIn(offerOf(game).says)));
        if (!screen.isCovered && place.isConnected) screen.draw();
      },
      (error: unknown) => {
        console.error(error);
        if (!place.isConnected) return;
        const text = document.createElement("p");
        text.textContent = fill(TEXTS.failed, { reason: String(error) });
        const again = document.createElement("button");
        again.textContent = TEXTS.tryAgain;
        again.addEventListener("click", () => {
          screen.hideCard();
          load();
        });
        screen.openCard(TEXTS.tryAgain, text, again);
      },
    );
  }
  load();
  loadVoice(filesIn(STORIES[name] ?? []));

  return {
    name: "level", head, place, world: worldBy(world), draw, placeFox,
    leave() {
      if (!tellDue()) onLeave();
    },
    arrive() {
      const mine = `${store.session.id} ${name}`;
      if (due === undefined && isBeforeDue(store.level(name)) && !told.has(mine)) due = "before";
      told.add(mine);
      tellDue();
    },
    get waitsFor() {
      return song === undefined ? "song" : undefined;
    },
    get foxHeight() {
      return plan?.fox ?? 1;
    },
    next: () => buttons.find(({ dataset }) => dataset.state === "next"),
  } satisfies View;
}
