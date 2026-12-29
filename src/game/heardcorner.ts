// The corner of the screen with the tone heard last. It looks the same after a right and after a wrong tone, as it only tells what
// was heard: the name of the key, and small the number of its octave, for an adult. While nobody listens, it says so.

import type { Played } from "../input/played.ts";
import { THRESHOLDS } from "../hearing/decision.ts";
import { fill, HEARD_TEXTS as TEXTS, keyName, noteName } from "../texts.ts";
import type { Game, GameEvent } from "./game.ts";
import { ICONS } from "./icons.ts";
import { LastHeard, type Shown } from "./lastheard.ts";
import "./heardcorner.css";

export interface HeardOptions {
  /** How the child plays, "keys" also for a digital piano on a cable: it decides which picture waits there. */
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
      return `<span class="heard-new">${ICONS.clap}</span>`;
    case "a sound":
      return `<span class="heard-new">${ICONS.sound}</span>`;
    case "not listening":
      return ICONS.speaker;
    case "listening":
      return `<span class="heard-waits">${by === "microphone" ? ICONS.ear : by === "claps" ? ICONS.clap : ICONS.keys}</span>`;
  }
}
