// The part of the page on which one chooses the expected keys and sees the verdict. Only
// to try out the recognition: in the game, the song tells what is expected.

import { Decision, type Verdict } from "./hearing/decision.ts";
import { Evidence } from "./hearing/evidence.ts";
import type { KeysHeard } from "./hearing/listener.ts";
import type { Onset } from "./hearing/onsets.ts";
import type { Played } from "./input/played.ts";
import { DECISION_TEXTS, fill, keyName } from "./texts.ts";

export interface DecisionPanel {
  element: HTMLElement;
  /** From the microphone. */
  addOnset(onset: Onset): void;
  addHeard(heard: KeysHeard): void;
  /** Whether the microphone is on; forgets what was heard. */
  setListening(listening: boolean): void;
}

// The keys which the songs use: G2 to A5.
const LOWEST = 43;
const HIGHEST = 81;
const FIRST_CHOICE = 60;
/** So many keys can be expected together. */
const MOST_KEYS = 4;
const LISTED_VERDICTS = 20;

export function createDecisionPanel(): DecisionPanel {
  let listening = false;
  // The end of what was decided or heard so far, on the clock of the AudioContext.
  let now = 0;
  let decision = new Decision(show);
  let evidence = createEvidence();

  const element = document.createElement("section");
  element.className = "decision";
  const add = <Tag extends keyof HTMLElementTagNameMap>(tag: Tag, text = "") => {
    const child = document.createElement(tag);
    child.textContent = text;
    element.append(child);
    return child;
  };
  add("h2", DECISION_TEXTS.title);
  add("p", DECISION_TEXTS.introduction);
  const choices = add("p");
  const selects = Array.from({ length: MOST_KEYS }, (_, i) => {
    const select = document.createElement("select");
    select.setAttribute("aria-label", fill(DECISION_TEXTS.choice, { number: i + 1 }));
    if (i > 0) select.add(new Option(DECISION_TEXTS.noMore, ""));
    for (let key = LOWEST; key <= HIGHEST; key++) select.add(new Option(keyName(key), String(key)));
    if (i === 0) select.value = String(FIRST_CHOICE);
    select.addEventListener("change", ask);
    choices.append(select, " ");
    return select;
  });
  const prompt = add("p");
  prompt.className = "prompt";
  const result = add("p");
  result.className = "result";
  result.setAttribute("role", "status");
  const list = add("ol");

  const expected = () => [...new Set(selects.map(({ value }) => value).filter((value) => value !== "").map(Number))];
  const names = (played: readonly Played[]) =>
    played
      .map(({ what, certainty }) =>
        fill(DECISION_TEXTS.heard, {
          key: what === "clap" ? DECISION_TEXTS.clap : keyName(what),
          certainty: Math.round(100 * certainty),
        }),
      )
      .join(", ") || DECISION_TEXTS.nothing;

  function createEvidence(): Evidence {
    return new Evidence({
      onPlayed: (played) => decision.addPlayed(played),
      onUnclear: (seconds) => decision.addUnclear(seconds),
      onComplete(seconds) {
        now = Math.max(now, seconds);
        decision.setComplete(seconds);
      },
    });
  }

  function show(verdict: Verdict): void {
    const values = {
      seconds: verdict.seconds.toFixed(3),
      certainty: Math.round(100 * verdict.certainty),
      heard: names(verdict.played),
      expected: expected().map(keyName).join(" "),
    };
    result.textContent = DECISION_TEXTS.results[verdict.result];
    const item = document.createElement("li");
    item.textContent = fill(DECISION_TEXTS.listed[verdict.result], values);
    list.prepend(item);
    while (list.children.length > LISTED_VERDICTS) list.lastElementChild!.remove();
    // The same is asked again, and what was struck in the meantime counts.
    if (verdict.result !== "not sure") decision.ask({ keys: expected(), since: verdict.until });
  }

  function ask(): void {
    prompt.textContent = listening
      ? fill(DECISION_TEXTS.play, { keys: expected().map(keyName).join(" + ") })
      : DECISION_TEXTS.needsMicrophone;
    decision.ask(listening ? { keys: expected(), since: now } : undefined);
  }
  ask();

  return {
    element,
    addOnset: (onset) => evidence.addOnset(onset),
    addHeard: (heard) => evidence.add(heard),
    setListening(isOn) {
      listening = isOn;
      // NOTE: Each time, the clock starts anew.
      now = 0;
      decision = new Decision(show);
      evidence = createEvidence();
      result.textContent = "";
      list.replaceChildren();
      ask();
    },
  };
}
