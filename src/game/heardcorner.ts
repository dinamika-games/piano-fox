// The corner of the screen with the tone heard last. It looks the same after a right and after a wrong tone, as it only tells what
// was heard: the name of the key, and small the number of its octave, for an adult. While nobody listens, it says so.

import type { Played } from "../input/played.ts";
import { THRESHOLDS } from "../hearing/decision.ts";
import { fill, HEARD_TEXTS as TEXTS, keyName, noteName } from "../texts.ts";
import type { Game, GameEvent } from "./game.ts";
import { LastHeard, type Shown } from "./lastheard.ts";
import "./heardcorner.css";

export interface HeardOptions {
  /** How the child plays: it decides which picture waits there. */
  by: "microphone" | "keys" | "claps";
  now(): number;
  /** Whether we would hear something now. */
  listens(): boolean;
}

export class HeardCorner implements Game {
  readonly element = document.createElement("div");
  private readonly options: HeardOptions;
  private readonly last = new LastHeard();
  private drawn = "";

  constructor(options: HeardOptions) {
    this.options = options;
    this.element.className = "heard";
    this.element.setAttribute("role", "img");
    this.draw();
  }

  add(played: Played): void {
    this.last.add(played, this.options.now());
  }

  addUnclear(seconds: number): void {
    this.last.addUnclear(seconds, this.options.now());
  }

  hear(event: GameEvent): void {
    if (event.what !== "verdict") return;
    const { result, note, played, seconds } = event.verdict;
    if (result === "missing" || result === "not sure" || result === "too many" || note === undefined || note.keys === "clap") return;
    const clear = played.flatMap(({ what, certainty }) => (what !== "clap" && certainty >= THRESHOLDS.extra ? [what] : []));
    // What the rules say aloud, the corner must not contradict.
    if (result !== "wrong") this.last.accept(note.keys, seconds);
    else if (clear.length > 0) this.last.accept([...new Set(clear)], seconds);
  }

  draw(): void {
    const { by, now, listens } = this.options;
    const shown = this.last.shownAt(now(), listens());
    const drawn = `${this.last.number} ${JSON.stringify(shown)}`;
    if (drawn === this.drawn) return;
    this.drawn = drawn;
    this.element.setAttribute("aria-label", tell(shown));
    this.element.innerHTML = pictureOf(shown, by);
    this.element.dataset.shows = shown.is;
  }
}

function tell(shown: Shown): string {
  if (shown.is !== "keys") return TEXTS[shown.is];
  return fill(TEXTS.keys, { keys: shown.keys.map(keyName).join(" ") });
}

function pictureOf(shown: Shown, by: HeardOptions["by"]): string {
  switch (shown.is) {
    case "keys": {
      const names = shown.keys.map((key) => `<b>${noteName(key)}<sub>${Math.floor(key / 12) - 1}</sub></b>`).join("");
      return `<span class="heard-new heard-${shown.keys.length > 1 ? "many" : "one"}">${names}</span>`;
    }
    case "clap":
      return `<span class="heard-new">${CLAP}</span>`;
    case "a sound":
      return `<span class="heard-new">${SOUND}</span>`;
    case "not listening":
      return SPEAKER;
    case "listening":
      return `<span class="heard-waits">${by === "microphone" ? EAR : by === "claps" ? CLAP : KEYS}</span>`;
  }
}

const icon = (inner: string) => `<svg viewBox="0 0 32 32" aria-hidden="true">${inner}</svg>`;
const EAR = icon('<path d="M9 13C9 7 13 4 17 4C22 4 25 8 25 12.500C25 18 19.500 18.500 19 23C18.700 26 17 28 14.500 28C12.500 28 11 26.500 11 24.500"/><path d="M13 13.500C13 10 14.800 8.200 17.200 8.200C19.500 8.200 21 10 21 12.300C21 15.500 17 15.500 16.500 19"/>');
const KEYS = icon('<path d="M4.500 7H27.500V25H4.500ZM12.200 18V25M19.800 18V25"/><path class="heard-full" d="M9.700 7H14.700V18H9.700ZM17.300 7H22.300V18H17.300Z"/>');
/** Two hands which meet. */
const CLAP = icon('<path d="M9 27L6 17C5 13.500 8 12.800 9 15.500L10.500 19L13.500 8C14.300 5.500 17.300 6.300 16.700 9L15.500 25Z"/><path d="M19.500 26L18.800 14L23 7.500C24.500 5.300 27 7 25.800 9.300L25 24Z"/><path d="M9 6L7 3.500M13 4V1.500M20 4.500L21 2"/>');
/** Some sound, but which? */
const SOUND = icon('<path d="M3 17C5 9 7 9 9 17S13 25 15 17S19 9 21 17S25 25 28 15"/>');
const SPEAKER = icon('<path class="heard-full" d="M5 12.500H9.500L16 7V25L9.500 19.500H5Z"/><path d="M20 12Q23 16 20 20M23.500 8.500Q29 16 23.500 23.500"/>');
