// The picture of what to do now and next: the keys, and one chip for each tone or clap.
// NOTE: Orange or striped, not two colours: both must be told apart without seeing colours.

import { addTo } from "../dom.ts";
import { noteName, RECORDING_TEXTS } from "../developertexts.ts";
import { type Action, type Cue, HIGHEST, LOWEST, type Task } from "./plan.ts";

const TEXTS = RECORDING_TEXTS;
const MIDDLE_C = 60;
/** More white keys would be too narrow on a phone. */
const MOST_WHITES = 15;
/** So many chips at once. */
const ROW = 8;

const isBlack = (key: number) => [1, 3, 6, 8, 10].includes(key % 12);
const whitesBetween = (low: number, high: number) => {
  let count = 0;
  for (let key = low; key <= high; key++) if (!isBlack(key)) count++;
  return count;
};

/** Which part of the piano to show for these keys: always with the middle C, to find one's way. */
export function rangeFor(keys: readonly number[], now: readonly number[]): [number, number] {
  let low = Math.min(MIDDLE_C, ...keys);
  let high = Math.max(MIDDLE_C, ...keys);
  if (whitesBetween(low, high) > MOST_WHITES) {
    if (Math.min(...now) < MIDDLE_C) high = MIDDLE_C;
    else low = MIDDLE_C;
  }
  // At least two octaves' worth of keys around, where there is space.
  while (whitesBetween(low, high) < 10) {
    if (high < HIGHEST && high - MIDDLE_C <= MIDDLE_C - low) high++;
    else low--;
  }
  if (isBlack(low)) low--;
  if (isBlack(high)) high++;
  return [Math.max(low, LOWEST), high];
}

export interface Picture {
  element: HTMLElement;
  /** Lights up this cue; undefined: none yet, only the first one is announced. */
  show(at: number | undefined): void;
}

export function createPicture({ cues, voice }: Task): Picture {
  const element = document.createElement("div");
  element.className = "picture";
  const chips = addTo(element, "div", "", "chips");
  const allKeys = cues.flatMap(({ play }) => play).filter((action) => typeof action === "number");
  const piano = document.createElement("div");
  piano.className = "piano";
  if (allKeys.length > 0) {
    element.append(piano);
    addTo(element, "p", `● ${TEXTS.middleC}. ${TEXTS.picture}`, "small");
  }

  let shownRange = "";
  let keys = new Map<number, HTMLElement>();
  function showKeys(now: readonly Action[], next: readonly Action[]): void {
    const first = [...now, ...next].filter((action) => typeof action === "number");
    if (allKeys.length === 0) return;
    if (first.length > 0 || shownRange === "") {
      const [low, high] = rangeFor(allKeys, first.length > 0 ? first.slice(0, 1) : allKeys);
      if (shownRange !== `${low}-${high}`) {
        shownRange = `${low}-${high}`;
        keys = drawKeys(piano, low, high);
      }
    }
    for (const [key, drawn] of keys) {
      drawn.classList.toggle("held", now.includes(key));
      drawn.classList.toggle("next", !now.includes(key) && next.includes(key));
    }
  }

  let beat = 0;
  const texts = cues.map((cue) => {
    const text = chipText(cue, voice === "counting" ? beat : undefined);
    beat += cue.beats;
    return text;
  });
  let row = -1;
  function showChips(at: number | undefined): void {
    // One cue is not worth a chip: only silence, talking or noise.
    if (cues.length < 2) return;
    const wanted = Math.floor((at ?? 0) / ROW);
    if (wanted !== row) {
      row = wanted;
      chips.replaceChildren();
      const from = ROW * row;
      cues.slice(from, from + ROW).forEach((cue, i) => {
        // NOTE: The keys by their names, so that a repeated one is seen, too.
        const chip = addTo(chips, "div", texts[from + i], "chip");
        chip.style.flexGrow = String(cue.beats);
      });
    }
    [...chips.children].forEach((chip, i) => chip.classList.toggle("now", ROW * row + i === at));
  }

  let shown: number | undefined | null = null;
  return {
    element,
    show(at) {
      if (at === shown) return;
      shown = at;
      showChips(at);
      showKeys(at === undefined ? [] : cues[at].play, cues[at === undefined ? 0 : at + 1]?.play ?? []);
    },
  };
}

/** `beat` only if one counts aloud: then the number is shown, too. */
function chipText({ play }: Cue, beat: number | undefined): string {
  const names = play.map((action) => {
    if (action === "clap") return TEXTS.clap;
    return action === "knock" ? TEXTS.knock : noteName(action);
  });
  if (beat === undefined) return names.length === 0 ? TEXTS.rest : names.join("\n");
  const number = Number.isInteger(beat) ? String((beat % 4) + 1) : "+";
  return [number, ...names].join("\n");
}

function drawKeys(piano: HTMLElement, low: number, high: number): Map<number, HTMLElement> {
  piano.replaceChildren();
  const keys = new Map<number, HTMLElement>();
  let whites = 0;
  for (let key = low; key <= high; key++) {
    const drawn = addTo(piano, "div", isBlack(key) ? "" : noteName(key), isBlack(key) ? "black" : "white");
    if (key === MIDDLE_C) drawn.textContent = `● ${noteName(key)}`;
    drawn.style.setProperty("--whites", String(whites));
    if (!isBlack(key)) whites++;
    keys.set(key, drawn);
  }
  piano.style.setProperty("--count", String(whites));
  return keys;
}
