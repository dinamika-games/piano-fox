// A few keys of the piano at the bottom of the screen, for whoever plays without a piano, e.g., on a phone. They have no
// names, as those would be read instead of the notes.
//
// NOTE: They look the same all the time and never tell which one is right. When help is due, the signs on them come from
// `pianopicture.ts`, as on the picture of the keys which one sees at a real piano.

import type { Keys } from "../input/keys.ts";
import { addTo } from "../dom.ts";
import { isBlack, layKeys } from "./pianokeys.ts";
import "./screenkeys.css";

/** From the lowest to the highest of these, with white keys at both ends; `undefined`: there are none. How wide they get: `planHelp`. */
export function tappedRange(wanted: readonly number[]): { from: number; to: number } | undefined {
  if (wanted.length === 0) return undefined;
  const [low, high] = [Math.min(...wanted), Math.max(...wanted)];
  return { from: isBlack(low) ? low - 1 : low, to: isBlack(high) ? high + 1 : high };
}

/** `undefined`: there are none. */
export function createScreenKeys(wanted: readonly number[], keys: Keys): HTMLElement | undefined {
  const range = tappedRange(wanted);
  if (range === undefined) return undefined;
  const { keys: laid, whites: count } = layKeys(range.from, range.to);
  const element = document.createElement("div");
  element.className = "screen-keys";
  // NOTE: As on the test page: a button tells only of the end of a tap, and of one finger at a time. Whoever cannot tap has
  // the keys of the computer.
  element.setAttribute("aria-hidden", "true");
  element.style.setProperty("--count", String(count));
  for (const { key, black, left, width } of laid) {
    const one = addTo(element, "div", "", black ? "screen-key-black" : "screen-key-white");
    Object.assign(one.style, { left: `${(100 * left) / count}%`, width: `calc(${(100 * width) / count}% + ${black ? 0 : 2}px)` });
    one.dataset.key = String(key);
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
