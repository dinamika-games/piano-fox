// The keys of the computer on the page, and a small keyboard and a place to clap for the
// fingers. Plain on purpose: the games bring their own pictures.

import type { PageClock } from "./input/clock.ts";
import { type Focused, focusOf, isInRange, Keys, PLACES } from "./input/keys.ts";
import type { Played } from "./input/played.ts";
import { fill, KEYS_TEXTS, keyName } from "./texts.ts";

const isBlack = (place: number) => [1, 3, 6, 8, 10].includes(place % 12);

export function createKeysPanel(clock: PageClock, onPlayed: (played: Played) => void): HTMLElement {
  const keys = new Keys((timeStamp) => clock.secondsAt(timeStamp), { onPlayed, onChange: show });

  const element = document.createElement("section");
  element.className = "keys";
  const title = document.createElement("h2");
  title.textContent = KEYS_TEXTS.title;
  const introduction = document.createElement("p");
  introduction.textContent = KEYS_TEXTS.introduction;

  const octaves = document.createElement("p");
  const range = document.createElement("span");
  const [lower, higher] = ([-1, 1] as const).map((step) => {
    const button = document.createElement("button");
    button.textContent = step < 0 ? KEYS_TEXTS.lower : KEYS_TEXTS.higher;
    button.addEventListener("click", () => keys.move(step));
    return button;
  });
  octaves.append(lower, " ", range, " ", higher);

  // NOTE: They are no buttons, as a button tells only of the end of a tap, and of one
  // finger at a time. Whoever cannot tap has the keys of the computer.
  const piano = document.createElement("div");
  piano.className = "piano";
  piano.setAttribute("aria-hidden", "true");
  let whites = 0;
  const places = Object.values(PLACES).map((place) => {
    const key = document.createElement("div");
    key.className = isBlack(place) ? "black" : "white";
    // A black key lies on the line between two white ones.
    key.style.setProperty("--whites", String(whites));
    if (!isBlack(place)) whites++;
    piano.append(key);
    listen(key, () => keys.leftmost + place);
    return { place, key };
  });
  piano.style.setProperty("--count", String(whites));

  const clapping = document.createElement("div");
  clapping.className = "clapping";
  clapping.setAttribute("aria-hidden", "true");
  clapping.textContent = KEYS_TEXTS.clap;
  listen(clapping, () => "clap");

  element.append(title, introduction, octaves, piano, clapping);
  show();

  function listen(target: HTMLElement, what: () => Played["what"]): void {
    target.addEventListener("pointerdown", (event) => {
      if (event.button !== 0) return;
      // The end comes to the same place, also if the finger slides away.
      target.setPointerCapture(event.pointerId);
      keys.fingerDown(event.pointerId, what(), event.timeStamp);
    });
    for (const end of ["pointerup", "pointercancel", "lostpointercapture"] as const) {
      target.addEventListener(end, (event) => keys.fingerUp(event.pointerId));
    }
    // A long press.
    target.addEventListener("contextmenu", (event) => event.preventDefault());
  }

  function show(): void {
    const { held, leftmost } = keys;
    for (const { place, key } of places) {
      const what = leftmost + place;
      key.classList.toggle("held", held.has(what));
      key.classList.toggle("outside", !isInRange(what));
      key.textContent = isBlack(place) ? "" : keyName(what);
    }
    clapping.classList.toggle("held", held.has("clap"));
    const shown = places.map(({ place }) => leftmost + place).filter(isInRange);
    range.textContent = fill(KEYS_TEXTS.range, { from: keyName(shown[0]), to: keyName(shown.at(-1)!) });
    lower.disabled = !keys.canMove(-1);
    higher.disabled = !keys.canMove(1);
  }

  // Whether the focus was moved by the keyboard, and not by a tap or a click.
  let withKeyboard = false;
  window.addEventListener("pointerdown", () => (withKeyboard = false), true);
  window.addEventListener("keydown", (event) => {
    if (event.key === "Tab") withKeyboard = true;
    const focused = event.target instanceof HTMLElement ? (event.target as Focused) : document.body;
    if (keys.keyDown(event, focusOf(focused, withKeyboard))) event.preventDefault();
  });
  window.addEventListener("keyup", (event) => {
    // NOTE: Firefox presses a focused button only when the space bar goes up.
    if (keys.keyUp(event.code)) event.preventDefault();
  });
  window.addEventListener("blur", () => keys.releaseAll());
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) keys.releaseAll();
  });
  // A list keeps the focus after a choice, and would then take all letters for itself.
  document.addEventListener("change", ({ target }) => {
    if (!withKeyboard && target instanceof HTMLSelectElement) target.blur();
  });

  return element;
}
