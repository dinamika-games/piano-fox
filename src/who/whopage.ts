// Who is playing? The first screen as soon as a device has several children: each finds its own fox by its colours and its sign. From here,
// a new child gets a fox, its colours and its name can be changed, and an adult can delete it. See docs/SESSIONS.md.

import { addTo } from "../dom.ts";
import { type Coat, freeCoat, type Fur, FURS, isSameCoat, PAINTED, type Scarf, SCARVES } from "../game/coat.ts";
import { wantsLessMotion } from "../game/foxpictures.ts";
import { ICONS } from "../game/icons.ts";
import { createMeadow } from "../game/meadow.ts";
import { forgetClaps } from "../hearing/clapstore.ts";
import type { DeviceStorage } from "../hearing/pianostore.ts";
import { Sitting } from "../progress/sitting.ts";
import { LONGEST_NAME, type ProgressStore, type Session } from "../progress/store.ts";
import { fill, WHO_TEXTS as TEXTS } from "../texts.ts";
import { filesFor } from "../voice/sentences.ts";
import { createSpeaker, loadVoice } from "../voice/voice.ts";
import { Words } from "../voice/words.ts";
import { createFox } from "./foxes.ts";
import { createSign } from "./signs.ts";
import { drawSum, isSolved, lastPlayed, whoIs } from "./words.ts";
import "../game/stage.css";
import "./who.css";

export interface WhoOptions {
  store: ProgressStore;
  storage: DeviceStorage;
  /** For the voice: the one of the screen behind it; `undefined` before the first tap. */
  context(): AudioContext | undefined;
  /** Somebody plays already, and only wants to look: Escape goes back. */
  isPlaying: boolean;
  /** The child is chosen in `store`. If all were deleted, it is a new one. */
  onClose(): void;
}

const FUR_NAMES = Object.keys(FURS) as Fur[];
const SCARF_NAMES = Object.keys(SCARVES) as Scarf[];
/** In milliseconds: how often the voice looks whether there is something to say. */
const LISTENS = 100;
/** In seconds. */
const VOICE_RESTS = 20;
/** In CSS pixels: narrower ones would not show the fox. */
const NARROWEST = 132;
const WIDEST = 250;
const GAP = 14;

export function openWho(parent: HTMLElement, { store, storage, context, isPlaying, onClose }: WhoOptions): void {
  const element = addTo(parent, "div", "", "game who");
  element.setAttribute("role", "dialog");
  element.setAttribute("aria-label", TEXTS.title);
  const meadow = createMeadow(wantsLessMotion, "meadow");
  element.append(meadow.element);
  const scene = addTo(element, "div", "", "game-scene");
  const speaker = createSpeaker(context, { rests: VOICE_RESTS, waits: Infinity });
  loadVoice(filesFor("who"), true);
  const words = new Words("h2", "who-words", () => speaker.again(words.text));
  const place = document.createElement("div");
  place.className = "who-place";
  scene.append(words.element, place);
  const ended = new AbortController();

  /** Draws the present scene anew, as the phone may be turned. */
  let draw: () => void = showAll;
  /** What Escape does. */
  let goBack: () => void = () => {};

  function show(line: string, how: () => void, back: () => void): void {
    [draw, goBack] = [how, back];
    words.text = line;
    place.replaceChildren();
    place.scrollTop = 0;
  }

  function close(): void {
    ended.abort();
    clearInterval(timer);
    observer.disconnect();
    // What it has begun, it says to its end over the next screen.
    speaker.leave();
    element.remove();
    onClose();
  }

  function choose({ id }: Session): void {
    store.play(id);
    close();
  }

  // ---------------------------------------------------------------- all foxes

  function showAll(): void {
    show(TEXTS.says.who, showAll, () => {
      if (isPlaying && !store.isGone) close();
    });
    const children = store.children;
    // Nobody is left, so it is as on a new device.
    if (children.length === 0) return close();
    const list = addTo(place, "div", "", "who-foxes");
    const width = widthOf(children.length + 1);
    for (const child of children) {
      const card = addTo(list, "div", "", "who-card");
      card.style.width = `${width}px`;
      const button = addTo(card, "button", "", "who-fox");
      button.dataset.id = child.id;
      if (isPlaying && child.id === store.session.id) button.setAttribute("aria-current", "true");
      button.append(createFox("whole", width - 26, child.coat), createSign((child.coat ?? PAINTED).scarf));
      // Also without a name, the line is there, so that all foxes stand side by side.
      addTo(button, "span", child.name ?? "\u00a0", "who-name").dir = "auto";
      addTo(button, "span", lastPlayed(child.played, Date.now()), "who-played");
      button.setAttribute("aria-label", `${whoIs(child)}, ${lastPlayed(child.played, Date.now())}`);
      button.addEventListener("click", () => choose(child));
      const change = addTo(card, "button", "", "who-change");
      change.innerHTML = ICONS.pencil;
      change.setAttribute("aria-label", fill(TEXTS.change, { who: whoIs(child) }));
      change.addEventListener("click", () => dress(child));
    }
    const card = addTo(list, "div", "", "who-card");
    card.style.width = `${width}px`;
    const add = addTo(card, "button", "", "who-fox who-new");
    add.innerHTML = ICONS.plus;
    addTo(add, "span", TEXTS.add, "who-name");
    add.addEventListener("click", () => dress(undefined));
  }

  /** So wide that all can be seen at once, if there is room for it. */
  function widthOf(count: number): number {
    const { clientWidth, clientHeight } = place;
    let best = NARROWEST;
    // From one row on, as more of them have to be clearly better.
    for (let columns = count; columns >= 1; columns--) {
      const rows = Math.ceil(count / columns);
      const wide = (clientWidth - 16 - GAP * (columns - 1)) / columns;
      // The fox is nearly as high as wide; below it stand two lines.
      const high = (clientHeight - 16 - GAP * (rows - 1)) / rows - 74;
      const width = Math.min(wide, high / 0.91 + 26, WIDEST);
      if (width > 1.15 * best || best === NARROWEST) best = Math.max(best, width);
    }
    return Math.floor(best);
  }

  // ---------------------------------------------------------------- one fox

  /** `child`: `undefined` for a new one. */
  function dress(child: Session | undefined): void {
    const taken = store.children.filter(({ id }) => id !== child?.id).map(({ coat }) => coat ?? PAINTED);
    const isTaken = (coat: Coat) => taken.some((one) => isSameCoat(one, coat));
    /** With so many children, some have to share. */
    const isFull = taken.length >= FUR_NAMES.length * SCARF_NAMES.length;
    let coat = child === undefined ? freeCoat(taken) : (child.coat ?? PAINTED);
    const name = document.createElement("input");
    Object.assign(name, { type: "text", maxLength: LONGEST_NAME, autocomplete: "off", spellcheck: false, value: child?.name ?? "" });
    name.dir = "auto";
    name.setAttribute("autocapitalize", "words");
    name.setAttribute("enterkeyhint", "done");
    const pick = (next: Coat) => {
      coat = next;
      drawChoices();
    };

    function done(): void {
      const look = { name: name.value, coat };
      if (child === undefined) {
        store.add(look);
        return close();
      }
      store.dress(child.id, look);
      showAll();
    }

    function drawChoices(): void {
      const focused = document.activeElement instanceof HTMLElement ? document.activeElement.dataset.choice : undefined;
      show(TEXTS.says.colours, drawChoices, showAll);
      const all = addTo(place, "div", "", "who-dress");
      const left = addTo(all, "div", "", "who-left");
      const seen = addTo(left, "div", "", "who-seen");
      const high = place.clientHeight;
      const isWide = place.clientWidth > high;
      /** What only an adult needs. */
      const below = child === undefined ? 0 : 70;
      const width = isWide ? Math.min(0.4 * place.clientWidth, 1.1 * (high - below - 20), 420) : Math.min(0.6 * place.clientWidth, 0.3 * high);
      seen.append(createFox("whole", Math.max(120, width), coat), createSign(coat.scarf));
      const choices = addTo(all, "div", "", "who-choices");
      const size = Math.min(100, (isWide ? 0.52 : 0.94) * place.clientWidth / 5 - 12, (high - 130) / (isWide ? 2 : 4) - 12);
      const row = (title: string) => {
        const group = addTo(choices, "div", "", "who-row");
        group.setAttribute("role", "group");
        group.setAttribute("aria-label", title);
        return group;
      };
      const option = (group: HTMLElement, choice: string, label: string, next: Coat, isChosen: boolean, isOver: boolean) => {
        const button = addTo(group, "button", "", "who-option");
        button.dataset.choice = choice;
        button.append(createFox("head", size, next));
        button.setAttribute("aria-label", isOver ? fill(TEXTS.taken, { what: label }) : label);
        button.setAttribute("aria-pressed", String(isChosen));
        button.disabled = isOver;
        button.addEventListener("click", () => pick(next));
        return button;
      };
      const furs = row(TEXTS.fur);
      for (const fur of FUR_NAMES) {
        // If another child has just this fox, it gets the next scarf.
        const scarf = [coat.scarf, ...SCARF_NAMES].find((one) => isFull || !isTaken({ fur, scarf: one }));
        option(furs, `fur ${fur}`, TEXTS.furs[fur], { fur, scarf: scarf ?? coat.scarf }, fur === coat.fur, scarf === undefined);
      }
      const scarves = row(TEXTS.scarf);
      for (const scarf of SCARF_NAMES) {
        const next = { fur: coat.fur, scarf };
        const label = fill(TEXTS.scarfWithSign, { scarf: TEXTS.scarves[scarf], sign: TEXTS.signs[scarf] });
        option(scarves, `scarf ${scarf}`, label, next, scarf === coat.scarf, !isFull && isTaken(next)).append(createSign(scarf));
      }
      const last = addTo(choices, "div", "", "who-last");
      const label = addTo(last, "label", "", "who-label");
      addTo(label, "span", TEXTS.name);
      label.append(name);
      name.title = TEXTS.nameHint;
      const go = addTo(last, "button", "", "who-go");
      go.innerHTML = child === undefined ? ICONS.goOn : ICONS.done;
      go.setAttribute("aria-label", child === undefined ? TEXTS.go : TEXTS.done);
      go.addEventListener("click", done);
      if (child !== undefined) {
        const adult = addTo(isWide ? left : choices, "section", "", "level-adult");
        addTo(adult, "h3", TEXTS.adult);
        addTo(adult, "button", TEXTS.delete).addEventListener("click", () => askToDelete(child, () => dress(child)));
      }
      const back = addTo(all, "button", "", "who-back");
      back.innerHTML = ICONS.close;
      back.setAttribute("aria-label", TEXTS.back);
      back.addEventListener("click", showAll);
      if (focused !== undefined) all.querySelector<HTMLElement>(`[data-choice="${focused}"]`)?.focus({ preventScroll: true });
    }

    name.addEventListener("keydown", ({ key, isComposing }) => {
      if (key === "Enter" && !isComposing) done();
    });
    drawChoices();
  }

  // ---------------------------------------------------------------- deleting

  function askToDelete(child: Session, back: () => void): void {
    const { deleting } = TEXTS;
    let sum = drawSum();
    const all = document.createElement("div");
    all.className = "who-delete";
    all.setAttribute("role", "alertdialog");
    all.append(createFox("head", 96, child.coat));
    addTo(all, "h3", fill(deleting.title, { who: whoIs(child) }));
    addTo(all, "p", deleting.what);
    const label = addTo(all, "label", "", "who-sum");
    const question = addTo(label, "span");
    const answer = addTo(label, "input");
    Object.assign(answer, { type: "text", inputMode: "numeric", autocomplete: "off", maxLength: 3 });
    const buttons = addTo(all, "div", "", "who-buttons");
    const keep = addTo(buttons, "button", deleting.keep, "who-keep");
    const really = addTo(buttons, "button", deleting.delete, "who-really");
    const ask = () => {
      question.textContent = fill(deleting.sum, { one: sum.one, other: sum.other });
      answer.value = "";
      really.disabled = true;
    };
    answer.addEventListener("input", () => (really.disabled = !isSolved(sum, answer.value)));
    // Nobody finds it by trying all numbers.
    answer.addEventListener("change", () => {
      if (answer.value === "" || isSolved(sum, answer.value)) return;
      sum = drawSum();
      ask();
    });
    keep.addEventListener("click", back);
    really.addEventListener("click", () => {
      if (!isSolved(sum, answer.value)) return;
      store.remove(child.id);
      forgetClaps(storage, child.id);
      new Sitting(storage).forget(child.id);
      showAll();
    });
    ask();
    const showAgain = () => {
      show(TEXTS.says.delete, () => {}, back);
      place.append(all);
    };
    showAgain();
    keep.focus({ preventScroll: true });
  }

  // ---------------------------------------------------------------- all the time

  window.addEventListener("keydown", ({ code, repeat }) => {
    if (code === "Escape" && !repeat) goBack();
  }, { signal: ended.signal });
  // Before the first tap, the loudspeaker calls for it.
  let isCalling: boolean | undefined;
  const say = () => {
    const calls = context() === undefined;
    if (calls !== isCalling) words.isCalling = isCalling = calls;
    speaker.follow(words.text);
  };
  const timer = window.setInterval(say, LISTENS);
  let size = "";
  const observer = new ResizeObserver(() => {
    // NOTE: The keyboard of a phone may change the height while a name is typed: then nothing may be drawn anew, or it would go away.
    const now = `${place.clientWidth} ${place.clientHeight}`;
    if (now === size || (size !== "" && document.activeElement instanceof HTMLInputElement)) return;
    size = now;
    meadow.setHeight(0.3 * element.clientHeight);
    draw();
  });
  say();
  showAll();
  if (element.isConnected) observer.observe(place);
}
