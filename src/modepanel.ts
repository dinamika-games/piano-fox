// The choice between the piano and clapping.

import { addTo } from "./dom.ts";
import type { Mode } from "./input/played.ts";
import { MODE_TEXTS } from "./developertexts.ts";

export interface ModePanel {
  element: HTMLElement;
  /** Shows it, without calling `onChoice`. */
  setMode(mode: Mode): void;
}

export function createModePanel(first: Mode, onChoice: (mode: Mode) => void): ModePanel {
  const element = document.createElement("fieldset");
  element.className = "mode";
  addTo(element, "legend", MODE_TEXTS.title);
  const inputs: Partial<Record<Mode, HTMLInputElement>> = {};
  for (const choice of ["piano", "clapping"] as const) {
    const label = addTo(element, "label");
    const input = addTo(label, "input");
    input.type = "radio";
    input.name = "mode";
    input.addEventListener("change", () => onChoice(choice));
    label.append(` ${MODE_TEXTS.choices[choice]}`);
    inputs[choice] = input;
  }
  const status = addTo(element, "p");
  status.setAttribute("role", "status");
  const setMode = (mode: Mode) => {
    inputs[mode]!.checked = true;
    status.textContent = MODE_TEXTS.now[mode];
  };
  setMode(first);
  return { element, setMode };
}
