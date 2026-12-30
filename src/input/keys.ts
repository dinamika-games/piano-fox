// The keys of the computer and the fingers on the screen, played like a piano
// (DESIGN.md, section 9). Knows no browser, only what its events tell.
//
//    W E   T Y U   O P
//   A S D F G H J K L ; '      from a C on; the arrows move it by an octave
//
// NOTE: We go by the place of a key (`KeyboardEvent.code`), which is named after the
// American keyboard: "KeyY" is the Z of a German or Croatian one, "Semicolon" its Ö or Č.

import { HIGHEST_PLAYED, LOWEST_PLAYED, type Played } from "./played.ts";

/** Where the keys lie, and how many semitones each is above the C on the left. */
export const PLACES: Readonly<Record<string, number>> = {
  KeyA: 0,
  KeyW: 1,
  KeyS: 2,
  KeyE: 3,
  KeyD: 4,
  KeyF: 5,
  KeyT: 6,
  KeyG: 7,
  KeyY: 8,
  KeyH: 9,
  KeyU: 10,
  KeyJ: 11,
  KeyK: 12,
  KeyO: 13,
  KeyL: 14,
  KeyP: 15,
  Semicolon: 16,
  Quote: 17,
};
export const CLAP_CODE = "Space";

/** The C on the left can be C2 to C5, which reaches from E2 to A5. */
const LOWEST_C = 36;
const HIGHEST_C = 72;
const FIRST_C = 60;

/** Which keys the focused part of the page needs for itself. */
export type Focus = "none" | "button" | "typing";

/** What we need of a KeyboardEvent. */
export type KeyStroke = Pick<
  KeyboardEvent,
  "code" | "repeat" | "timeStamp" | "ctrlKey" | "altKey" | "metaKey" | "shiftKey" | "isComposing" | "getModifierState"
>;

export interface KeysHandlers {
  onPlayed(played: Played): void;
  /** Other keys are held, or the octave was changed. */
  onChange(): void;
}

export class Keys {
  private readonly handlers: KeysHandlers;
  private readonly secondsAt: (timeStamp: number) => number;
  // By the code of the key or the number of the finger, so that several can hold the same.
  private readonly holding = new Map<string | number, Played["what"]>();
  private left = FIRST_C;

  /** `secondsAt` turns the time stamp of an event into the time of the game. */
  constructor(secondsAt: (timeStamp: number) => number, handlers: KeysHandlers) {
    this.secondsAt = secondsAt;
    this.handlers = handlers;
  }

  /** The key of the piano, always a C, which lies on the left. */
  get leftmost(): number {
    return this.left;
  }

  /** Only to show it: how long something is held is not judged. */
  get held(): ReadonlySet<Played["what"]> {
    return new Set(this.holding.values());
  }

  canMove(octaves: number): boolean {
    const left = this.left + 12 * octaves;
    return left >= LOWEST_C && left <= HIGHEST_C;
  }

  move(octaves: number): void {
    if (!this.canMove(octaves)) return;
    this.left += 12 * octaves;
    this.handlers.onChange();
  }

  /** Moves them to where most of these keys are, e.g., to the left hand in world 2. The arrows still move them. */
  reach(wanted: readonly number[]): void {
    const count = (left: number) => wanted.filter((key) => key >= left && key <= left + PLACES.Quote).length;
    for (let left = LOWEST_C; left <= HIGHEST_C; left += 12) {
      const more = count(left) - count(this.left);
      if (more > 0 || (more === 0 && Math.abs(left - FIRST_C) < Math.abs(this.left - FIRST_C))) this.left = left;
    }
  }

  /** Returns whether we took it, so that the browser should do nothing else with it. */
  keyDown(stroke: KeyStroke, focus: Focus): boolean {
    const { code, repeat, timeStamp } = stroke;
    if (focus === "typing" || (focus === "button" && code === CLAP_CODE)) return false;
    if (stroke.isComposing || stroke.ctrlKey || stroke.altKey || stroke.metaKey || stroke.shiftKey) return false;
    // NOTE: On Linux, AltGr sets none of the above.
    if (stroke.getModifierState("AltGraph")) return false;

    const octaves = code === "ArrowLeft" ? -1 : code === "ArrowRight" ? 1 : 0;
    if (octaves !== 0) {
      if (!repeat) this.move(octaves);
      return true;
    }
    if (code !== CLAP_CODE && !Object.hasOwn(PLACES, code)) return false;
    // NOTE: We do not ask whether the key is held already: if its end got lost, it would
    // stay mute.
    if (!repeat) this.press(code, code === CLAP_CODE ? "clap" : this.left + PLACES[code], timeStamp, "computer keys");
    return true;
  }

  keyUp(code: string): boolean {
    return this.release(code);
  }

  fingerDown(finger: number, what: Played["what"], timeStamp: number): void {
    this.press(finger, what, timeStamp, "screen");
  }

  fingerUp(finger: number): void {
    this.release(finger);
  }

  /** The window lost the focus, and nobody will tell us of the ends. */
  releaseAll(): void {
    if (this.holding.size === 0) return;
    this.holding.clear();
    this.handlers.onChange();
  }

  private press(by: string | number, what: Played["what"], timeStamp: number, source: Played["source"]): void {
    if (what !== "clap" && !isInRange(what)) return;
    this.holding.set(by, what);
    this.handlers.onPlayed({ what, seconds: this.secondsAt(timeStamp), certainty: 1, source });
    this.handlers.onChange();
  }

  private release(by: string | number): boolean {
    if (!this.holding.delete(by)) return false;
    this.handlers.onChange();
    return true;
  }
}

export function isInRange(key: number): boolean {
  return key >= LOWEST_PLAYED && key <= HIGHEST_PLAYED;
}

/** What we need of the focused element. */
export interface Focused {
  tagName: string;
  /** Of an input. */
  type?: string;
  isContentEditable?: boolean;
}

/**
 * What the focused element does with the keys. The space bar presses a button, but only for
 * whoever went there with the keyboard: after a tap on a button, it is a clap again.
 */
export function focusOf({ tagName, type = "", isContentEditable }: Focused, withKeyboard: boolean): Focus {
  const tag = tagName.toUpperCase();
  const isButton = ["BUTTON", "SUMMARY"].includes(tag);
  const isPressed = tag === "INPUT" && ["button", "checkbox", "radio", "submit", "reset"].includes(type);
  if (isButton || isPressed) return withKeyboard ? "button" : "none";
  return isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(tag) ? "typing" : "none";
}
