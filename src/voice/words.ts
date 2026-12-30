// The words of the fox on the screen, with a loudspeaker beside them: a tap on either says them again. And the button for the pause, which
// makes the fox silent. For whoever cannot read, both are only pictures. In a language without a voice, only the words are there.

import { setText } from "../dom.ts";
import { type IconName, ICONS } from "../game/icons.ts";
import { hasVoice, VOICE_TEXTS as TEXTS } from "../texts.ts";
import { isOn, setOn } from "./voice.ts";
import "./words.css";

export class Words {
  /** Both together; it goes as a whole when there are none. */
  readonly element: HTMLElement;
  private readonly inner = document.createElement("span");
  private readonly button = document.createElement("button");

  constructor(tag: "div" | "span" | "h2", className: string, onAgain: () => void) {
    this.element = document.createElement(tag);
    this.element.className = `words ${className}`;
    this.element.hidden = true;
    this.inner.setAttribute("role", "status");
    this.button.className = "words-again";
    this.button.type = "button";
    this.button.innerHTML = ICONS.speaker;
    this.button.setAttribute("aria-label", TEXTS.again);
    this.element.classList.toggle("words-silent", !hasVoice);
    this.element.append(...(hasVoice ? [this.button] : []), this.inner);
    // NOTE: The whole of it, as a small button is hard to hit; the button itself is for the keyboard, and its click arrives here, too.
    this.element.addEventListener("click", onAgain);
  }

  get text(): string {
    return this.inner.textContent ?? "";
  }

  set text(text: string) {
    this.element.hidden = text === "";
    setText(this.inner, text);
  }

  /** Before the first tap, the browser lets nothing sound, and whoever cannot read has to know that there is something to hear: so it is large, and calls. */
  set isCalling(isCalling: boolean) {
    this.element.classList.toggle("words-call", isCalling && hasVoice);
    this.button.setAttribute("aria-label", isCalling ? TEXTS.first : TEXTS.again);
  }
}

/** A switch which shows how it is now. */
export function createVoiceSwitch(onChange: (isOn: boolean) => void): HTMLButtonElement {
  const button = document.createElement("button");
  button.type = "button";
  button.className = "voice-switch";
  button.hidden = !hasVoice;
  const show = () => {
    const name: IconName = isOn() ? "speaker" : "silent";
    button.innerHTML = ICONS[name];
    button.append(Object.assign(document.createElement("span"), { textContent: isOn() ? TEXTS.on : TEXTS.off }));
    button.setAttribute("aria-pressed", String(isOn()));
  };
  button.addEventListener("click", () => {
    setOn(!isOn());
    show();
    onChange(isOn());
  });
  show();
  return button;
}
