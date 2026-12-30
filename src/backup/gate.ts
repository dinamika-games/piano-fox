// The sum before everything which is only for an adult, so that no child gets there by accident.

import { addTo } from "../dom.ts";
import { BACKUP_TEXTS, fill } from "../texts.ts";
import { drawSum, isSolved } from "../who/words.ts";

const TEXTS = BACKUP_TEXTS.gate;

/** `scene`: below its title. The styles are in `backup.css`. */
export function askAdult(scene: HTMLElement, { onSolved, onBack }: { onSolved(): void; onBack(): void }): void {
  let sum = drawSum();
  const form = addTo(scene, "form", "", "backup-box backup-gate");
  const label = addTo(form, "label");
  const question = addTo(label, "span");
  const answer = addTo(label, "input");
  Object.assign(answer, { type: "text", inputMode: "numeric", autocomplete: "off", maxLength: 3 });
  const buttons = addTo(form, "div", "", "backup-buttons");
  const back = addTo(buttons, "button", TEXTS.back, "backup-main");
  back.type = "button";
  back.addEventListener("click", onBack);
  const goOn = addTo(buttons, "button", TEXTS.goOn, "backup-plain");
  const ask = () => {
    question.textContent = fill(TEXTS.sum, { one: sum.one, other: sum.other });
    answer.value = "";
    goOn.disabled = true;
  };
  answer.addEventListener("input", () => (goOn.disabled = !isSolved(sum, answer.value)));
  // Nobody finds it by trying all numbers.
  answer.addEventListener("change", () => {
    if (answer.value === "" || isSolved(sum, answer.value)) return;
    sum = drawSum();
    ask();
  });
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    if (isSolved(sum, answer.value)) onSolved();
  });
  ask();
}
