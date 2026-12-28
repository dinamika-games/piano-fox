// Lets the keys of the computer play on this page, wherever its focus is.

import { type Focused, focusOf, type Keys } from "./keys.ts";

/** `isPlaying`: otherwise, the page has all keys for itself. Returns how to end it. */
export function attachKeys(keys: Keys, isPlaying: () => boolean = () => true): () => void {
  const ended = new AbortController();
  const { signal } = ended;
  // Whether the focus was moved by the keyboard, and not by a tap or a click.
  let withKeyboard = false;
  window.addEventListener("pointerdown", () => (withKeyboard = false), { capture: true, signal });
  window.addEventListener("keydown", (event) => {
    if (event.key === "Tab") withKeyboard = true;
    if (!isPlaying()) return;
    const focused = event.target instanceof HTMLElement ? (event.target as Focused) : document.body;
    if (keys.keyDown(event, focusOf(focused, withKeyboard))) event.preventDefault();
  }, { signal });
  window.addEventListener("keyup", (event) => {
    // NOTE: Firefox presses a focused button only when the space bar goes up.
    if (keys.keyUp(event.code)) event.preventDefault();
  }, { signal });
  window.addEventListener("blur", () => keys.releaseAll(), { signal });
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) keys.releaseAll();
  }, { signal });
  // A list keeps the focus after a choice, and would then take all letters for itself.
  document.addEventListener("change", ({ target }) => {
    if (!withKeyboard && target instanceof HTMLSelectElement) target.blur();
  }, { signal });
  return () => {
    ended.abort();
    keys.releaseAll();
  };
}
