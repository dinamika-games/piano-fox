// The choice of the language: before all else on a new device, and later behind the globe on the screen of the level. Nobody has to read anything
// but the name of the own language, so there are no other words. NOTE: No texts are loaded yet, so nothing here may import them. See
// docs/LANGUAGES.md.

import { addTo } from "../dom.ts";
import { wantsLessMotion } from "../game/foxpictures.ts";
import { ICONS } from "../game/icons.ts";
import { createMeadow } from "../game/meadow.ts";
import { type Language, ordered, preferred } from "./languages.ts";
import "../game/stage.css";
import "./language.css";

export interface LanguagePageOptions {
  offered: readonly Language[];
  /** As `navigator.languages`. */
  wanted: readonly string[];
  /** The one of the page, if there is one already: then one can also go back. */
  now?: Language;
  /** `undefined`: only back. */
  onClose(chosen: Language | undefined): void;
}

export function openLanguages(parent: HTMLElement, { offered, wanted, now, onClose }: LanguagePageOptions): void {
  const element = addTo(parent, "div", "", "game languages");
  element.setAttribute("role", "dialog");
  // NOTE: For whoever hears the page, in the one language which nobody has chosen; it says so.
  element.setAttribute("aria-label", "Language");
  element.lang = "en";
  element.dir = "ltr";
  const meadow = createMeadow(wantsLessMotion, "meadow");
  element.append(meadow.element);
  const scene = addTo(element, "div", "", "game-scene");
  const place = addTo(scene, "div", "", "language-place");
  addTo(place, "div", "", "language-globe").innerHTML = ICONS.globe;
  const list = addTo(place, "div", "", "language-list");
  const ended = new AbortController();

  function close(chosen: Language | undefined): void {
    ended.abort();
    observer.disconnect();
    element.remove();
    onClose(chosen);
  }

  const marked = now ?? preferred(offered, wanted)[0];
  const buttons = ordered(offered, wanted).map((one) => {
    const button = addTo(list, "button", one.name);
    // NOTE: Also for the letters: the same sign of Chinese and Japanese is drawn in another way.
    button.lang = one.lang;
    button.dir = one.direction;
    button.dataset.code = one.code;
    if (one === now) button.setAttribute("aria-current", "true");
    button.classList.toggle("language-marked", one === marked);
    button.addEventListener("click", () => close(one));
    return button;
  });
  if (now !== undefined) {
    const back = addTo(scene, "button", "", "language-back");
    back.innerHTML = ICONS.close;
    back.setAttribute("aria-label", "Back");
    back.addEventListener("click", () => close(undefined));
  }

  window.addEventListener("keydown", (event) => {
    if (event.code === "Escape" && !event.repeat && now !== undefined) return close(undefined);
    const by = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[event.code];
    if (by === undefined) return;
    event.preventDefault();
    const at = buttons.indexOf(document.activeElement as HTMLButtonElement);
    buttons[(at + by + buttons.length) % buttons.length].focus();
  }, { signal: ended.signal });
  const observer = new ResizeObserver(() => meadow.setHeight(0.3 * element.clientHeight));
  observer.observe(element);
  (buttons.find(({ classList }) => classList.contains("language-marked")) ?? buttons[0]).focus({ preventScroll: true });
}
