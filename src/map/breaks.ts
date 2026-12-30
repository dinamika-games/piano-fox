// The end of a session: when a child has played for about ten minutes, and has just come back from a game, the fox yawns and suggests a break. One tap goes on.
// What counts as playing is in `../progress/sitting.ts`. See docs/SESSIONS.md, "The end of a session".

import { addTo } from "../dom.ts";
import { type FoxPictures, loadFox, wantsLessMotion } from "../game/foxpictures.ts";
import { FoxView } from "../game/foxview.ts";
import { type IconName, ICONS } from "../game/icons.ts";
import { frameAt } from "../game/sprite.ts";
import { GAME_TEXTS as TEXTS, MAP_TEXTS } from "../texts.ts";
import type { MainScreen } from "./mainscreen.ts";

/** In seconds: first, the child sees what it has won, and the fox jumps on. */
const FIRST = 3;
/** In seconds: from one yawn to the next. */
const EVERY = 7;
/** As in docs/FOX.md. */
const SECONDS_PER_BEAT = 0.75;
/** In CSS pixels, and in parts of the screen: how high the fox is. */
const LARGEST = 200;
const TALL = { ofHeight: 0.42, ofWidth: 0.4 } as const;
/** In heights of the fox: the room which it needs. */
const ROOM = { width: 1.8, height: 1.42, feet: 1.36 } as const;
/** In milliseconds, between two pictures. */
const REST = 40;

/** After each game, when the screen behind it is back. Mostly it is too early, and nothing happens. */
export function suggestBreak(screen: MainScreen): void {
  const { store, sitting, card } = screen;
  const { id, coat } = store.session;
  if (!sitting.isLong(id)) return;
  // NOTE: Without the picture, the question still comes.
  const loading = loadFox("yawn", LARGEST * devicePixelRatio, coat).catch((error: unknown) => void console.error(error));
  window.setTimeout(async () => {
    const fox = await loading;
    // Whoever was quicker plays already, and is asked after that game.
    if (screen.isCovered || !card.hidden || store.session.id !== id || !sitting.isLong(id)) return;
    sitting.told(id);
    const yawning = createYawning(fox, card);
    const [rest] = show(screen, yawning, ["rest", TEXTS.paused, () => sleep(screen, yawning)], ["goOn", TEXTS.pauses.goOn, () => screen.hideCard()]);
    rest.focus({ preventScroll: true });
  }, 1000 * FIRST);
}

type Choice = readonly [icon: IconName, text: string, onTap: () => void];

function choicesOf(choices: readonly Choice[]): HTMLElement {
  const row = document.createElement("div");
  row.className = "game-choices";
  for (const [icon, text, onTap] of choices) {
    const button = addTo(row, "button");
    button.dataset.choice = icon;
    button.innerHTML = ICONS[icon];
    addTo(button, "span", text);
    button.addEventListener("click", onTap);
  }
  return row;
}

function both(fox: HTMLElement, row: HTMLElement): HTMLElement {
  const element = document.createElement("div");
  element.className = "break";
  element.append(fox, row);
  return element;
}

function show(screen: MainScreen, fox: HTMLElement, ...choices: readonly Choice[]): HTMLElement[] {
  const row = choicesOf(choices);
  screen.ask(MAP_TEXTS.yawns, [both(fox, row)], () => {});
  return [...row.querySelectorAll("button")];
}

/** The device can be put away now. Whoever comes back finds one large button. */
function sleep(screen: MainScreen, fox: HTMLElement): void {
  const row = choicesOf([["goOn", TEXTS.pauses.goOn, () => screen.hideCard()]]);
  addTo(fox, "span", "", "break-moon").innerHTML = ICONS.rest;
  screen.openCard(TEXTS.paused, both(fox, row));
  row.querySelector("button")!.focus({ preventScroll: true });
}

/** It yawns again and again, as long as the card is open. */
function createYawning(fox: FoxPictures | undefined, card: HTMLElement): HTMLElement {
  const box = document.createElement("div");
  box.className = "break-fox";
  if (fox === undefined) return box;
  const view = new FoxView();
  box.append(view.element);
  const foxes = new Map([["yawn", fox]]);
  const from = performance.now();
  function draw(): void {
    const { clientWidth, clientHeight } = card.parentElement!;
    const height = Math.round(Math.min(LARGEST, TALL.ofHeight * clientHeight, TALL.ofWidth * clientWidth));
    Object.assign(box.style, { width: `${ROOM.width * height}px`, height: `${ROOM.height * height}px` });
    const seconds = ((performance.now() - from) / 1000) % EVERY;
    const frame = frameAt(fox!.sprite, seconds, { secondsPerBeat: SECONDS_PER_BEAT, still: wantsLessMotion() });
    view.show({ sprite: "yawn", frame, mirrored: false, x: (ROOM.width / 2) * height, y: ROOM.feet * height }, foxes, height);
  }
  draw();
  const timer = window.setInterval(() => {
    if (card.hidden || !box.isConnected) clearInterval(timer);
    else if (!document.hidden && card.clientWidth > 0) draw();
  }, REST);
  return box;
}
