// The part of the page on which one chooses the expected keys and sees the verdict. Only
// to try out the recognition: in the game, the song tells what is expected.

import { Decision, PATIENCE, type Verdict } from "./hearing/decision.ts";
import { CLAP_DELAY } from "./hearing/clapfinder.ts";
import { Evidence } from "./hearing/evidence.ts";
import type { KeysHeard } from "./hearing/listener.ts";
import type { Onset } from "./hearing/onsets.ts";
import type { Report } from "./hearing/worker.ts";
import type { PageClock } from "./input/clock.ts";
import { HIGHEST_PLAYED, LOWEST_PLAYED, type Mode, type Played } from "./input/played.ts";
import { DECISION_TEXTS, fill, keyName } from "./developertexts.ts";

export interface DecisionPanel {
  element: HTMLElement;
  /** From the microphone. */
  addOnset(onset: Onset): void;
  addHeard(heard: KeysHeard): void;
  /** Until when the microphone has heard all, at the moment of the call. */
  addReport(report: Pick<Report, "seconds">): void;
  /** What is expected from now on: the chosen keys, or claps. */
  setMode(mode: Mode): void;
  /** From the keys of the computer or the screen, and the claps from the microphone. */
  addPlayed(played: Played): void;
  /** The microphone was turned on or off, so the clock was changed: forgets what was heard. */
  restart(): void;
}

const FIRST_CHOICE = 60;
/** So many keys can be expected together. */
const MOST_KEYS = 4;
const LISTED_VERDICTS = 20;
/** The microphone is asked first if its last answer is not older than this, in seconds. */
const MICROPHONE_LATE = 1.5;
/** So often we look whether something played on the keys can be decided. */
const LOOK_EVERY_MS = 50;

export function createDecisionPanel(clock: PageClock): DecisionPanel {
  let mode: Mode = "piano";
  // Until when the network has heard all, or, for clapping, the finder of the claps.
  let heardUntil = -Infinity;
  let lastPlayed = -Infinity;
  let looking: ReturnType<typeof setInterval> | undefined;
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
  add("h3", DECISION_TEXTS.title);
  add("p", DECISION_TEXTS.introduction);
  const choices = add("p");
  const selects = Array.from({ length: MOST_KEYS }, (_, i) => {
    const select = document.createElement("select");
    select.setAttribute("aria-label", fill(DECISION_TEXTS.choice, { number: i + 1 }));
    if (i > 0) select.add(new Option(DECISION_TEXTS.noMore, ""));
    for (let key = LOWEST_PLAYED; key <= HIGHEST_PLAYED; key++) select.add(new Option(keyName(key), String(key)));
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
      .map(({ what, certainty, source }) =>
        fill(DECISION_TEXTS.heard[source], {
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
        heardUntil = seconds;
        decision.setComplete(seconds);
      },
    });
  }

  /**
   * Until when all is known which was played. The keys are known at once, but the network
   * tells of the piano some tenths of a second later, if it is there at all.
   */
  function completeUntil(): number {
    const now = clock.now();
    return heardUntil > now - MICROPHONE_LATE ? heardUntil : now;
  }

  function look(): void {
    decision.setComplete(completeUntil());
    // Nothing can be open any more.
    if (clock.now() > lastPlayed + 2 * PATIENCE) stopLooking();
  }

  function stopLooking(): void {
    clearInterval(looking);
    looking = undefined;
  }

  function show(verdict: Verdict): void {
    const values = {
      seconds: verdict.seconds.toFixed(3),
      certainty: Math.round(100 * verdict.certainty),
      heard: names(verdict.played),
      expected: expected().map(keyName).join(" "),
    };
    const isClapping = mode === "clapping";
    const isClap = isClapping && verdict.result === "right";
    result.textContent = isClap ? DECISION_TEXTS.clapped : DECISION_TEXTS.results[verdict.result];
    const item = document.createElement("li");
    const listed = isClap ? DECISION_TEXTS.listedClap : isClapping ? DECISION_TEXTS.listedUnclearClap : DECISION_TEXTS.listed[verdict.result];
    item.textContent = fill(listed, values);
    list.prepend(item);
    while (list.children.length > LISTED_VERDICTS) list.lastElementChild!.remove();
    // The same is asked again, and what was struck in the meantime counts.
    if (verdict.result !== "not sure") decision.ask({ keys: question(), since: verdict.until });
  }

  const question = () => (mode === "clapping" ? "clap" : expected());

  function ask(): void {
    choices.hidden = mode === "clapping";
    prompt.textContent =
      mode === "clapping" ? DECISION_TEXTS.clapNow : fill(DECISION_TEXTS.play, { keys: expected().map(keyName).join(" + ") });
    decision.ask({ keys: question(), since: completeUntil() });
  }
  ask();

  function restart(): void {
    stopLooking();
    heardUntil = -Infinity;
    lastPlayed = -Infinity;
    decision = new Decision(show);
    evidence = createEvidence();
    result.textContent = "";
    list.replaceChildren();
    ask();
  }

  return {
    element,
    addOnset(onset) {
      if (mode === "piano") evidence.addOnset(onset);
    },
    addHeard(heard) {
      if (mode === "piano") evidence.add(heard);
    },
    addReport({ seconds }) {
      if (mode !== "clapping") return;
      heardUntil = seconds - CLAP_DELAY;
      decision.setComplete(heardUntil);
    },
    setMode(newMode) {
      if (newMode === mode) return;
      mode = newMode;
      restart();
    },
    addPlayed(played) {
      decision.addPlayed(played);
      lastPlayed = played.seconds;
      looking ??= setInterval(look, LOOK_EVERY_MS);
    },
    restart,
  };
}
