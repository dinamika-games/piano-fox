// The notebook of the detective, opened from the map: a page for each world, with its two clues and the songs which were won there, and one for the songs which the
// child has made itself. A tap on a song asks by two pictures: hear it, or play it. What is in it: `notebook.ts`. See docs/NOTEBOOK.md.

import { addTo } from "../dom.ts";
import { ICONS } from "../game/icons.ts";
import { starCount } from "../game/stars.ts";
import { drawingOf, isTunePicture, type TunePicture, TUNE_PICTURES, UNKNOWN } from "../games/tunepictures.ts";
import { pictureOf } from "../games/songpicture.ts";
import { TUNES } from "../games/unknowntunes.ts";
import { currentLanguage } from "../language/current.ts";
import { createPicture, drawPicture } from "../level/pictures.ts";
import { titleOf } from "../level/titles.ts";
import { ALL_LEVELS, type MainScreen, type View } from "../map/mainscreen.ts";
import { worldBy, WORLDS } from "../map/worlds.ts";
import { songOf } from "../music/ownsong.ts";
import type { Song } from "../music/song.ts";
import { loadSong } from "../music/songs.ts";
import { isWorldOpen, levelIn, worldOf } from "../progress/levels.ts";
import { hasHeart, type OwnSong } from "../progress/ownsongs.ts";
import { PLAN } from "../progress/plan.ts";
import { fill, LEVEL_TEXTS, MAP_TEXTS, NOTEBOOK_TEXTS as TEXTS, OWN_TEXTS } from "../texts.ts";
import { type Clue, cluesIn, isFound, isSongWon } from "./notebook.ts";
import { CLUE_PICTURES } from "./cluepictures.ts";
import { hearSong, playSong } from "./playing.ts";
import "./notebook.css";

/** The number of a world, or the songs of the child. */
type Page = number | "own";
export interface NotebookOptions {
  /** Which world is opened first. */
  world: number;
  /** Back to the map; `world`: the one of the page. */
  onLeave(world: number): void;
}

/** In CSS pixels: the pictures on a card. */
const LARGEST_CHOICE = 210;
const LARGEST_CLUE = 420;
/** In which its things are placed at first. */
const CLUE_SIZE = 200;
const MOST_NOTES = 8;
const numberOf = (level: string): number => Number(level.split("-")[1]);
const pictures = new Map<string, TunePicture>(TUNES.map(({ level, picture }) => [level, picture]));
/** Those which were shown already. */
const songs = new Map<string, Song>();

export function createNotebook(screen: MainScreen, { world: first, onLeave }: NotebookOptions): View {
  const { store } = screen;
  let page: Page = first;
  let lastWorld = first;
  /** What stands on the page now. If it is the same, nothing is drawn anew, and a tap which has begun is not lost. */
  let drawn = "";
  let told: string | undefined;

  const head = document.createElement("header");
  head.className = "level-head map-head notebook-head";
  addTo(head, "h1", TEXTS.title);
  const row = addTo(head, "nav", "", "map-worlds");
  const place = document.createElement("div");
  // NOTE: Not a `level-place`: from right to left, the book is turned round, too.
  place.className = "notebook-place";
  const book = addTo(place, "div", "", "notebook");
  const clueSide = addTo(book, "div", "", "notebook-clues");
  const songSide = addTo(book, "div", "", "notebook-songs");

  const tab = (to: Page, name: string, picture: string) => {
    const button = addTo(row, "button", "", "map-world");
    button.dataset.page = String(to);
    button.innerHTML = picture;
    button.addEventListener("click", () => {
      if (!screen.isCovered) turnTo(to);
    });
    return { to, name, button };
  };
  const tabs = [
    ...WORLDS.map(({ number, name, sign }) => tab(number, MAP_TEXTS.worlds[name], `<svg class="icon" viewBox="0 0 32 32" aria-hidden="true">${sign}</svg>`)),
    tab("own", LEVEL_TEXTS.names.ownsong, ICONS.pencil),
  ];

  const levelsIn = (world: number) => ALL_LEVELS.filter((level) => worldOf(level) === world);
  const ownSongs = (): readonly OwnSong[] => [...(store.session.songs ?? [])].reverse();
  function isOpen(to: Page): boolean {
    const child = store.session;
    if (to === "own") return ownSongs().length > 0;
    return isWorldOpen(child, to, screen.way(), ALL_LEVELS) || levelsIn(to).some((level) => isSongWon(child, level)) || cluesIn(to).some((clue) => isFound(child, clue));
  }

  // ---------------------------------------------------------------- what is shown

  function draw(): void {
    // Another child plays now, or all was restored.
    if (!isOpen(page)) page = isOpen(lastWorld) ? lastWorld : 1;
    if (page !== "own") lastWorld = page;
    const child = store.session;
    for (const { to, name, button } of tabs) {
      const state = isOpen(to) ? "open" : "closed";
      button.dataset.state = state;
      button.setAttribute("aria-label", fill(MAP_TEXTS.world, { world: name, state: LEVEL_TEXTS.states[state] }));
      if (to === page) button.setAttribute("aria-current", "true");
      else button.removeAttribute("aria-current");
    }
    const own = ownSongs();
    const world = page;
    const content = world === "own" ? own : [child.id, levelsIn(world).map((level) => isSongWon(child, level)), cluesIn(world).map((clue) => isFound(child, clue))];
    const now = JSON.stringify([page, content]);
    if (now !== drawn) {
      drawn = now;
      const focused = book.contains(document.activeElement) ? [...book.querySelectorAll("button")].indexOf(document.activeElement as HTMLButtonElement) : -1;
      book.dataset.page = String(page);
      if (world === "own") drawOwn(own);
      else drawWorld(world);
      if (focused >= 0) book.querySelectorAll("button")[focused]?.focus({ preventScroll: true });
    }
    const says = book.querySelector('[data-state="won"]') === null ? "" : LEVEL_TEXTS.says.go;
    if (says !== told) screen.say((told = says));
  }

  function drawWorld(world: number): void {
    clueSide.replaceChildren(...cluesIn(world).map(drawClue));
    songSide.replaceChildren(...levelsIn(world).map(drawSong));
    void loadTitles(world);
  }

  /** Through the magnifying glass, or an empty place, which tells only where to look for it. */
  function drawClue(clue: Clue): HTMLElement {
    const button = document.createElement("button");
    button.className = "notebook-clue";
    const isThere = isFound(store.session, clue);
    button.dataset.state = isThere ? "won" : "empty";
    button.dataset.clue = clue.name;
    if (isThere) button.append(scaled(clue));
    else button.insertAdjacentHTML("beforeend", `<span class="notebook-unknown">${drawingOf(UNKNOWN)}</span>`);
    addTo(button, "span", String(numberOf(clue.level)), "notebook-number");
    const name = LEVEL_TEXTS.names[PLAN[clue.game].family ?? (clue.game as keyof typeof LEVEL_TEXTS.names)];
    button.setAttribute("aria-label", fill(MAP_TEXTS.world, { world: name, state: LEVEL_TEXTS.states[isThere ? "done" : "closed"] }));
    button.addEventListener("click", () => {
      if (screen.isCovered) return;
      if (isThere) showClue(clue, name);
      else sayNotYet(button);
    });
    return button;
  }

  /** The things in the picture are placed in pixels; as shares of it, the page can give it any size. */
  function scaled(clue: Clue): HTMLElement {
    const lens = document.createElement("span");
    lens.className = "notebook-lens";
    const picture = drawPicture(CLUE_PICTURES[clue.name], CLUE_SIZE);
    for (const { style } of picture.querySelectorAll("img")) for (const side of ["left", "top", "width", "height"] as const) style[side] = `${(100 * parseFloat(style[side])) / CLUE_SIZE}%`;
    lens.append(picture);
    return lens;
  }

  function drawSong(level: string): HTMLElement {
    const button = document.createElement("button");
    button.className = "notebook-song";
    button.dataset.level = level;
    const isWon = isSongWon(store.session, level);
    button.dataset.state = isWon ? "won" : "empty";
    addTo(button, "span", "", "notebook-picture");
    addTo(button, "span", String(numberOf(level)), "notebook-number");
    if (isWon) addTo(button, "span", "", "notebook-title").dir = "auto";
    fillSong(button, level);
    button.addEventListener("click", () => {
      if (screen.isCovered) return;
      if (isWon) void openSong(button, level);
      else sayNotYet(button);
    });
    return button;
  }

  /** The tap may be faster than the loading, or the song could not be loaded before. */
  async function openSong(button: HTMLElement, level: string): Promise<void> {
    if (!songs.has(level)) {
      try {
        songs.set(level, await loadSong(worldOf(level), numberOf(level)));
      } catch (error) {
        console.error(error);
        return shake(button);
      }
      fillSong(button, level);
      // Meanwhile, the child has tapped something else.
      if (!button.isConnected || screen.isCovered || !screen.card.hidden) return;
    }
    const song = songs.get(level)!;
    choose(titleOf(song, currentLanguage().code), song);
  }

  /** Its picture, or, if it has none, its first notes; and its title, for whoever reads. */
  function fillSong(button: HTMLElement, level: string): void {
    const isWon = button.dataset.state === "won";
    const song = isWon ? songs.get(level) : undefined;
    const name = song === undefined ? "…" : titleOf(song, currentLanguage().code);
    button.setAttribute("aria-label", fill(MAP_TEXTS.stop, { number: numberOf(level), title: name, state: LEVEL_TEXTS.states[isWon ? "done" : "closed"], stars: fill(LEVEL_TEXTS.stars, { count: starCount(levelIn(store.session, level).stars) }) }));
    if (!isWon) return;
    const known = pictures.get(level);
    const place = button.querySelector(".notebook-picture")!;
    if (known !== undefined && isTunePicture(known)) place.innerHTML = drawingOf(TUNE_PICTURES[known]);
    else if (song !== undefined) place.replaceChildren(pictureOf(beginningOf(song)));
    if (song !== undefined) button.querySelector(".notebook-title")!.textContent = name;
  }

  async function loadTitles(world: number): Promise<void> {
    const missing = levelsIn(world).filter((level) => isSongWon(store.session, level) && !songs.has(level));
    // NOTE: One after the other, with a break between them: to read ten songs takes a slow phone too long at once.
    for (const level of missing) {
      await new Promise((resolve) => setTimeout(resolve));
      // The child has turned the page.
      if (page !== world || !place.isConnected) return;
      try {
        songs.set(level, await loadSong(world, numberOf(level)));
      } catch (error) {
        // Without a connection, it stays without its title, and a tap tries again.
        console.error(error);
        continue;
      }
      const button = songSide.querySelector<HTMLElement>(`[data-level="${level}"]`);
      if (button !== null) fillSong(button, level);
    }
  }

  function drawOwn(own: readonly OwnSong[]): void {
    const pencil = createPicture("ownsong", CLUE_SIZE);
    const sign = document.createElement("span");
    sign.className = "notebook-lens notebook-made";
    sign.append(pencil);
    clueSide.replaceChildren(sign);
    songSide.replaceChildren(...own.map((song, i) => {
      const box = document.createElement("div");
      box.className = "notebook-own";
      const name = fill(OWN_TEXTS.older, { number: own.length - i });
      const button = addTo(box, "button", "", "notebook-song");
      button.dataset.state = "won";
      button.setAttribute("aria-label", name);
      addTo(button, "span", "", "notebook-picture").append(pictureOf(song));
      button.addEventListener("click", () => {
        if (!screen.isCovered) choose(name, songOf(song));
      });
      const heart = addTo(box, "button", "", "notebook-heart");
      heart.innerHTML = ICONS.heart;
      heart.setAttribute("aria-label", TEXTS.heart);
      heart.setAttribute("aria-pressed", String(hasHeart(song)));
      heart.addEventListener("click", () => {
        if (screen.isCovered) return;
        // All others have one: these shake, as one of them has to give its own.
        if (!store.setHeart(song, !hasHeart(song))) for (const other of songSide.querySelectorAll<HTMLElement>('.notebook-heart[aria-pressed="true"]')) shake(other);
        draw();
      });
      return box;
    }));
  }

  // ---------------------------------------------------------------- what is tapped

  function shake(element: HTMLElement): void {
    element.classList.remove("notebook-shakes");
    // The browser has to see it without the class before it begins again.
    void element.offsetWidth;
    element.classList.add("notebook-shakes");
  }

  function sayNotYet(button: HTMLElement): void {
    screen.say(LEVEL_TEXTS.says.closed, true);
    shake(button);
  }

  function turnTo(to: Page): void {
    if (!isOpen(to)) return sayNotYet(tabs.find((one) => one.to === to)!.button);
    if (to === page) return;
    page = to;
    songSide.scrollTop = 0;
    told = undefined;
    screen.draw();
  }

  function showClue(clue: Clue, name: string): void {
    const { clientWidth, clientHeight } = place;
    const size = Math.floor(Math.min(LARGEST_CLUE, 0.8 * clientWidth, 0.95 * clientHeight));
    const large = document.createElement("div");
    large.className = "notebook-large";
    Object.assign(large.style, { width: `${size}px`, height: `${size}px` });
    large.append(drawPicture(CLUE_PICTURES[clue.name], size));
    screen.openCard(name, large);
    screen.card.querySelector<HTMLElement>(".level-close")?.focus({ preventScroll: true });
  }

  /** Two large pictures, as where a child chooses between two games. Who only claps has no keys, and hears it at once. */
  function choose(name: string, song: Song): void {
    if (screen.way() === "claps") return hearSong(screen, song);
    const heading = document.createElement("h2");
    heading.textContent = name;
    heading.dir = "auto";
    const choices = document.createElement("div");
    choices.className = "level-choice";
    const { clientWidth, clientHeight } = place;
    const size = Math.floor(Math.min(LARGEST_CHOICE, clientWidth / 2 - 48, 0.7 * clientHeight));
    const all = ([["listen", LEVEL_TEXTS.names.listen, hearSong], ["run", TEXTS.play, playSong]] as const).map(([game, label, open]) => {
      const button = addTo(choices, "button", "", "level-stop");
      button.dataset.game = game;
      button.dataset.state = "next";
      button.setAttribute("aria-label", label);
      Object.assign(button.style, { width: `${size}px`, height: `${size}px` });
      button.append(createPicture(game, size, screen.running));
      addTo(button, "span", "", "level-needs").innerHTML = ICONS[game === "listen" ? "ear" : "keys"];
      addTo(button, "span", label, "level-name");
      button.addEventListener("click", () => {
        screen.card.hidden = true;
        open(screen, song);
      });
      return button;
    });
    screen.openCard(name, heading, choices);
    all[0].focus({ preventScroll: true });
  }

  return {
    name: "notebook", head, place, waitsFor: undefined, draw,
    // It is on the map, and there is no room for it here.
    placeFox: () => screen.actor.hide(),
    foxHeight: 1,
    get world() {
      return worldBy(lastWorld);
    },
    next: () => tabs.find(({ to }) => to === page)?.button,
    leave: () => onLeave(lastWorld),
  } satisfies View;
}

/** The first two bars, as for a song which the child has made; of quick notes only the first ones, or they would lie over each other. */
function beginningOf(song: Song): Parameters<typeof pictureOf>[0] {
  const { beatsPerBar } = song;
  const hand = song.phrases[0].notes[0]?.hand;
  const answer = song.phrases.flatMap(({ start, notes }) => notes.filter((note) => note.hand === hand).map(({ key, start: at, length }) => ({ key, start: start + at, length })));
  const from = answer[0]?.start ?? 0;
  return { beatsPerBar, answer: answer.map((note) => ({ ...note, start: note.start - from })).filter(({ start }, i) => start < 2 * beatsPerBar && i < MOST_NOTES) };
}
