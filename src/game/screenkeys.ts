// A few keys of the piano at the bottom of the screen, for whoever plays without a piano, e.g., on a phone. They have no
// names, as those would be read instead of the notes.
//
// NOTE: Provisional: the picture of the keys which helps is a later task (TODO.md, step 1).

import type { Keys } from "../input/keys.ts";
import { addTo } from "../dom.ts";
import "./screenkeys.css";

const BLACK = [1, 3, 6, 8, 10];
const isBlack = (key: number) => BLACK.includes(key % 12);
/** More white ones would be too narrow for the finger of a child. */
const MOST = 15;

/** All keys from the lowest to the highest of these; `undefined`: they would be too many. */
export function createScreenKeys(wanted: readonly number[], keys: Keys): HTMLElement | undefined {
  const [from, to] = [Math.min(...wanted), Math.max(...wanted)];
  const range = Array.from({ length: Math.max(0, to - from + 1) }, (_, i) => from + i);
  const count = range.filter((key) => !isBlack(key)).length;
  if (range.length === 0 || count > MOST) return undefined;
  const element = document.createElement("div");
  element.className = "screen-keys";
  // NOTE: As on the test page: a button tells only of the end of a tap, and of one finger at a time. Whoever cannot tap has
  // the keys of the computer.
  element.setAttribute("aria-hidden", "true");
  element.style.setProperty("--count", String(count));
  let whites = 0;
  for (const key of range) {
    const one = addTo(element, "div", "", isBlack(key) ? "screen-key-black" : "screen-key-white");
    one.style.setProperty("--whites", String(whites));
    one.dataset.key = String(key);
    if (!isBlack(key)) whites++;
    one.addEventListener("pointerdown", (event) => {
      if (event.button !== 0) return;
      one.setPointerCapture(event.pointerId);
      one.classList.add("screen-key-held");
      keys.fingerDown(event.pointerId, key, event.timeStamp);
    });
    for (const end of ["pointerup", "pointercancel", "lostpointercapture"] as const) {
      one.addEventListener(end, (event) => {
        one.classList.remove("screen-key-held");
        keys.fingerUp(event.pointerId);
      });
    }
    one.addEventListener("contextmenu", (event) => event.preventDefault());
  }
  return element;
}
