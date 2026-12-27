// The part of the page which measures how far the piano is out of tune. Only to
// try it out: in the game, the fox asks for the keys ("Hello, piano!", a task of step 1).

import { HelloPiano, type HelloPianoState } from "./hearing/hellopiano.ts";
import type { KeyMeasured } from "./hearing/keylistener.ts";
import { deviceStorage, forgetPiano, loadPiano, savePiano, type StoredPiano } from "./hearing/pianostore.ts";
import { ASKED_KEYS, type PianoTuning } from "./hearing/tuning.ts";
import { fill, keyName, TUNING_TEXTS } from "./texts.ts";

export interface TuningPanel {
  element: HTMLElement;
  /** As last measured, if it was. */
  piano(): StoredPiano | undefined;
  /** Whether the microphone is on. */
  setListening(listening: boolean): void;
  add(measured: KeyMeasured): void;
}

export interface TuningPanelHandlers {
  onMeasureKey(key: number | undefined): void;
  onPiano(piano: StoredPiano | undefined): void;
}

export function createTuningPanel({ onMeasureKey, onPiano }: TuningPanelHandlers): TuningPanel {
  const storage = deviceStorage();
  let piano: StoredPiano | undefined = loadPiano(storage);
  let kept = true;
  let hello: HelloPiano | undefined;
  let toConfirm: PianoTuning | undefined;
  let listening = false;

  const element = document.createElement("section");
  element.className = "tuning";
  const add = <Tag extends keyof HTMLElementTagNameMap>(tag: Tag, text = "") => {
    const child = document.createElement(tag);
    child.textContent = text;
    element.append(child);
    return child;
  };
  add("h2", TUNING_TEXTS.title);
  add("p", TUNING_TEXTS.introduction);
  const startButton = add("button", TUNING_TEXTS.start);
  const needsMicrophone = add("p", TUNING_TEXTS.needsMicrophone);
  const prompt = add("p");
  prompt.className = "prompt";
  prompt.setAttribute("role", "status");
  const confirmButton = add("button", TUNING_TEXTS.confirmed);
  const refuseButton = add("button", TUNING_TEXTS.refused);
  const stored = add("p");
  const forgetButton = add("button", TUNING_TEXTS.forget);

  const describe = (tuning: Pick<PianoTuning, "cents" | "certainty">) => {
    const cents = Math.round(tuning.cents);
    const text = Math.abs(cents) < 3 ? TUNING_TEXTS.inTune : cents < 0 ? TUNING_TEXTS.flat : TUNING_TEXTS.sharp;
    return fill(text, { cents: Math.abs(cents), certainty: Math.round(100 * tuning.certainty) });
  };

  function show(): void {
    startButton.textContent = hello === undefined ? TUNING_TEXTS.start : TUNING_TEXTS.stop;
    startButton.disabled = !listening;
    startButton.hidden = toConfirm !== undefined;
    needsMicrophone.hidden = listening;
    confirmButton.hidden = refuseButton.hidden = toConfirm === undefined;
    forgetButton.hidden = piano === undefined;
    if (piano === undefined) stored.textContent = TUNING_TEXTS.none;
    else {
      const how = kept ? fill(TUNING_TEXTS.stored, { date: new Date(piano.measuredAt).toLocaleDateString() }) : TUNING_TEXTS.notStored;
      stored.textContent = `${describe(piano)} ${how}`;
    }
  }

  function use({ cents, certainty, level }: PianoTuning): void {
    piano = { cents, certainty, level, measuredAt: Date.now() };
    kept = savePiano(storage, piano);
    prompt.textContent = TUNING_TEXTS.used;
    onPiano(piano);
  }

  function follow(state: HelloPianoState): void {
    if (state.state === "asking") {
      const text = state.again === undefined ? TUNING_TEXTS.play : TUNING_TEXTS.again[state.again];
      const number = ASKED_KEYS.findIndex((key) => key === state.key) + 1;
      prompt.textContent = fill(text, { key: keyName(state.key), number });
      onMeasureKey(state.key);
      return;
    }
    hello = undefined;
    onMeasureKey(undefined);
    if (state.state === "failed") prompt.textContent = TUNING_TEXTS.failed[state.problem];
    else if (state.tuning.needsConfirmation) {
      toConfirm = state.tuning;
      prompt.textContent = `${describe(state.tuning)} ${TUNING_TEXTS.confirm}`;
    } else use(state.tuning);
  }

  function start(): void {
    hello = new HelloPiano();
    follow(hello.state);
  }

  function stop(): void {
    if (hello !== undefined) onMeasureKey(undefined);
    hello = toConfirm = undefined;
    prompt.textContent = "";
  }

  startButton.addEventListener("click", () => {
    if (hello === undefined) start();
    else stop();
    show();
  });
  confirmButton.addEventListener("click", () => {
    if (toConfirm !== undefined) use(toConfirm);
    toConfirm = undefined;
    show();
  });
  refuseButton.addEventListener("click", () => {
    toConfirm = undefined;
    if (listening) start();
    else prompt.textContent = "";
    show();
  });
  forgetButton.addEventListener("click", () => {
    piano = undefined;
    forgetPiano(storage);
    prompt.textContent = "";
    onPiano(undefined);
    show();
  });
  show();

  return {
    element,
    piano: () => piano,
    setListening(now) {
      listening = now;
      if (!now && hello !== undefined) stop();
      show();
    },
    add(measured) {
      if (hello === undefined) return;
      follow(hello.add(measured));
      show();
    },
  };
}
