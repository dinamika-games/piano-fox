// Says what is wrong with the microphone, and what to do.

import { addTo } from "./dom.ts";
import { describeProblem, type Problem, platformOf } from "./input/problems.ts";
import { DETAILS_LABEL } from "./developertexts.ts";

export interface ProblemPanel {
  element: HTMLElement;
  show(problem: Problem, details: string): void;
  clear(): void;
}

export function createProblemPanel(): ProblemPanel {
  const element = document.createElement("div");
  element.className = "problem";
  element.setAttribute("role", "alert");
  return {
    element,
    show(problem, details) {
      const { title, steps } = describeProblem(problem, platformOf(navigator));
      element.replaceChildren();
      addTo(element, "p", title, "problem-title");
      const list = addTo(element, "ol");
      for (const step of steps) addTo(list, "li", step);
      addTo(element, "p", `${DETAILS_LABEL} ${problem}; ${details}; ${navigator.userAgent}`, "problem-details");
    },
    clear: () => element.replaceChildren(),
  };
}
