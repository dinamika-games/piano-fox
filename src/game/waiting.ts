// What the page is doing while one waits, in tiny words below a sign that moves. It is told by those who do it, never by a timer.
// The words are only written, not spoken. `createWaitingSign` needs a browser, `waitingText` does not.

import { addTo, setText } from "../dom.ts";
import { fill, WAITING_TEXTS as TEXTS } from "../texts.ts";
import type { NetworkState } from "../hearing/worker.ts";
import "./waiting.css";

/** They follow one after the other, but the pictures come beside all of them. */
export type Step = "microphone" | "tones" | "pictures" | "song" | Extract<NetworkState, { state: "loading" }>;

const MEGABYTE = 1e6;

export function waitingText(step: Step): string {
  if (typeof step === "string") return TEXTS[step];
  const { progress, then } = step;
  if (then !== undefined) return TEXTS[then];
  const { loaded = 0, total } = progress ?? {};
  if (total === undefined) return loaded === 0 ? TEXTS.model : fill(TEXTS.modelSoFar, { loaded: Math.floor(loaded / MEGABYTE) });
  return fill(TEXTS.modelOf, { loaded: Math.floor(loaded / MEGABYTE), total: Math.ceil(total / MEGABYTE) });
}

/** A ring which turns. NOTE: Only by CSS, and only its `transform`, so that it goes on while the page itself is busy. */
export interface WaitingSign {
  readonly element: HTMLElement;
  tell(step: Step): void;
}

export function createWaitingSign(first?: Step): WaitingSign {
  const element = document.createElement("div");
  element.className = "waiting";
  addTo(element, "div", "", "waiting-ring").setAttribute("aria-hidden", "true");
  const text = addTo(element, "p");
  const tell = (step: Step) => setText(text, waitingText(step));
  if (first !== undefined) tell(first);
  return { element, tell };
}
