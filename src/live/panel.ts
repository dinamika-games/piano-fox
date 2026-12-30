// What is heard right now, to be read at a glance from the music stand.
//
// NOTE: The network needs most of a phone, so we draw little: at most once for each picture
// of the screen and only what changed, and the numbers twice a second, which also is easier
// to read. In the background, nothing is drawn.

import { addTo, setText } from "../dom.ts";
import type { SoundHeard } from "../hearing/clapfinder.ts";
import { type Load, LoadMeter } from "../hearing/load.ts";
import type { KeysHeard } from "../hearing/listener.ts";
import type { TimedStrike } from "../hearing/striketimes.ts";
import type { NetworkState, Report } from "../hearing/worker.ts";
import type { Mode } from "../input/played.ts";
import { GOAL_MS } from "../speed/statistics.ts";
import { DETAILS_LABEL, fill, keyName, LIVE_TEXTS, NETWORK_TEXTS } from "../developertexts.ts";
import { HeardLog, type HeardTone } from "./heard.ts";
import type { SoundState } from "./sound.ts";

export interface LivePanel {
  element: HTMLElement;
  /** The microphone was turned on or off; forgets what was heard. */
  setListening(listening: boolean): void;
  // All `now` are on the clock of the sound.
  setMode(mode: Mode, now: number): void;
  showNetwork(network: NetworkState, now: number): void;
  addReport(report: Report, sound: SoundState, now: number): void;
  addHeard(heard: KeysHeard): void;
  addStrikes(strikes: readonly TimedStrike[], now: number): void;
  addSound(sound: SoundHeard, now: number): void;
  load(): Load;
}

/** What the bar of the loudness shows, in dB. */
const SOFTEST = -80;
const NUMBERS_EVERY_MS = 500;
/** So long a new tone is pale. */
const FLASH_MS = 120;
/** More keys struck together would be too small to read. */
const MOST_KEYS = 4;

const percent = (part: number) => Math.round(100 * part);

/** `controls` turn the microphone on and choose what to play; they come first. */
export function createLivePanel(controls: readonly HTMLElement[], firstMode: Mode): LivePanel {
  let mode = firstMode;
  let listening = false;
  let network: NetworkState | undefined;
  let log = new HeardLog();
  let load = new LoadMeter();
  let other: SoundHeard | undefined;
  let level = -Infinity;
  // Since the number was drawn: a clap is over before it would be drawn again.
  let loudest = -Infinity;
  let sound: SoundState = "fine";
  let shownTone: HeardTone | undefined;
  let shownKeys: HeardTone["keys"] | undefined;
  let numbersDrawnAt = -Infinity;
  let isDue = false;
  let flash: ReturnType<typeof setTimeout> | undefined;

  const element = document.createElement("section");
  element.className = "live";
  element.setAttribute("aria-label", LIVE_TEXTS.title);
  addTo(element, "div", "", "controls").append(...controls);

  const heard = addTo(element, "div", "", "heard");
  const tone = addTo(heard, "div", "", "tone");
  const certainty = addTo(heard, "p", "", "certainty");
  const before = addTo(heard, "p", "", "before");
  const caption = addTo(heard, "p", "", "caption");

  const measures = addTo(element, "div", "", "measures");
  const addMeasure = (name: string, className = "") => {
    const measure = addTo(measures, "div", "", `measure ${className}`);
    addTo(measure, "span", name, "name");
    return { value: addTo(measure, "span", "", "value"), note: addTo(measure, "span", "", "note"), measure };
  };
  const loudness = addMeasure(LIVE_TEXTS.level, "wide");
  const bar = document.createElement("div");
  bar.className = "bar";
  // The number stands next to it.
  bar.setAttribute("aria-hidden", "true");
  const filled = addTo(bar, "div");
  loudness.note.before(bar);
  const delay = addMeasure(LIVE_TEXTS.delay);
  const waiting = addMeasure(LIVE_TEXTS.waiting);
  const computing = addMeasure(LIVE_TEXTS.load, "wide");
  const state = addTo(measures, "p", "", "state wide");

  const explanation = addTo(element, "details", "", "explanation");
  addTo(explanation, "summary", LIVE_TEXTS.explain);
  const list = addTo(explanation, "ul");
  for (const text of LIVE_TEXTS.explanations) addTo(list, "li", text);

  function requestDraw(): void {
    if (isDue) return;
    isDue = true;
    requestAnimationFrame(() => {
      isDue = false;
      draw();
    });
  }

  function draw(): void {
    drawTone();
    filled.style.transform = `scaleX(${listening ? Math.min(1, Math.max(0, 1 - level / SOFTEST)) : 0})`;
    loudness.measure.dataset.state = sound;
    const now = performance.now();
    if (now - numbersDrawnAt < NUMBERS_EVERY_MS) return;
    numbersDrawnAt = now;
    drawNumbers();
  }

  function drawTone(): void {
    const last = log.tones.at(0);
    setText(caption, describeState(last !== undefined));
    // On the same line, so that nothing moves.
    const older = log.tones.slice(1).map(({ keys }) => keys.map(({ key }) => keyName(key)).join("+") || LIVE_TEXTS.clap);
    if (other !== undefined) setText(before, fill(LIVE_TEXTS.otherSound, { certainty: percent(other.certainty) }));
    else setText(before, older.length === 0 ? "" : `${LIVE_TEXTS.before} ${older.join(" · ")}`);
    if (last === shownTone && last?.keys === shownKeys && tone.childElementCount > 0) return;
    const isNew = last !== undefined && last !== shownTone;
    shownTone = last;
    shownKeys = last?.keys;

    tone.replaceChildren();
    const keys = last?.keys.slice(0, MOST_KEYS) ?? [];
    tone.style.setProperty("--count", String(Math.max(1, keys.length)));
    if (last === undefined) addTo(tone, "span", LIVE_TEXTS.noTone);
    else if (keys.length === 0) addTo(tone, "span", LIVE_TEXTS.clap);
    for (const { key, certainty } of keys) {
      const name = addTo(tone, "span", keyName(key));
      if (keys.length > 1) addTo(name, "small", fill(LIVE_TEXTS.keyCertain, { certainty: percent(certainty) }));
    }
    // Of a chord, each key has its own.
    const texts = last === undefined || keys.length > 1 ? [] : [fill(LIVE_TEXTS.certain, { certainty: percent(last.certainty) })];
    if (log.claps > 0) texts.push(fill(LIVE_TEXTS.claps, { claps: log.claps }));
    setText(certainty, texts.join(" · "));
    // The same key again would otherwise look as if nothing had happened.
    // NOTE: No animation, as it would draw 60 times a second; this draws twice.
    if (isNew) {
      tone.classList.add("new");
      clearTimeout(flash);
      flash = setTimeout(() => tone.classList.remove("new"), FLASH_MS);
    }
  }

  function describeState(hasTone: boolean): string {
    if (!listening) return LIVE_TEXTS.off;
    if (mode === "clapping") {
      return hasTone || other !== undefined ? "" : LIVE_TEXTS.readyForClaps;
    }
    if (network === undefined || (network.state === "ready" && hasTone)) return "";
    const text = NETWORK_TEXTS[network.state];
    return network.state === "broken" ? `${text} ${DETAILS_LABEL} ${network.message}` : text;
  }

  function drawNumbers(): void {
    if (!listening) {
      for (const { value, note } of [loudness, delay, waiting, computing]) {
        setText(value, LIVE_TEXTS.unknown);
        setText(note, "");
      }
      setText(state, "");
      delete state.dataset.state;
      return;
    }
    setText(loudness.value, loudest === -Infinity ? LIVE_TEXTS.noLevel : fill(LIVE_TEXTS.levelValue, { level: loudest.toFixed(0) }));
    loudest = -Infinity;
    setText(loudness.note, LIVE_TEXTS.sound[sound]);
    const answered = log.delay;
    setText(delay.value, answered === undefined ? LIVE_TEXTS.unknown : fill(LIVE_TEXTS.delayValue, { seconds: answered.last.toFixed(2) }));
    setText(delay.note, answered === undefined ? "" : fill(LIVE_TEXTS.usualDelay, { seconds: answered.median.toFixed(2) }));
    const { meanMs, over, waitingSeconds, lostSeconds, state: loadState } = load.read();
    setText(computing.value, meanMs === undefined ? LIVE_TEXTS.unknown : fill(LIVE_TEXTS.loadValue, { ms: meanMs.toFixed(meanMs < 10 ? 1 : 0) }));
    setText(computing.note, meanMs === undefined ? "" : fill(LIVE_TEXTS.loadOf, { percent: percent(over), goal: GOAL_MS }));
    setText(waiting.value, fill(LIVE_TEXTS.waitingValue, { seconds: waitingSeconds.toFixed(1) }));
    setText(waiting.note, fill(LIVE_TEXTS.lost, { seconds: lostSeconds.toFixed(1) }));
    // What was computed so far says nothing about the network.
    const shown = mode === "piano" && network?.state === "loading" ? "starting" : loadState;
    setText(state, LIVE_TEXTS.states[shown]);
    state.dataset.state = shown;
  }

  /** What was heard, but not whether the microphone is on. */
  function forget(): void {
    log = new HeardLog();
    other = undefined;
    numbersDrawnAt = -Infinity;
    requestDraw();
  }

  draw();

  return {
    element,
    setListening(isOn) {
      listening = isOn;
      level = loudest = -Infinity;
      sound = "fine";
      network = undefined;
      load = new LoadMeter();
      forget();
    },
    setMode(newMode, now) {
      mode = newMode;
      load.restart(now);
      forget();
    },
    showNetwork(newState, now) {
      network = newState;
      // While it was loaded, the worker could not listen, and that does not count.
      if (network.state === "ready") load.restart(now);
      requestDraw();
    },
    addReport(report, newSound, now) {
      level = report.level;
      loudest = Math.max(loudest, level);
      sound = newSound;
      load.addReport(report, now);
      requestDraw();
    },
    addHeard: (heard) => load.addHeard(heard),
    addStrikes(strikes, now) {
      for (const strike of strikes) log.addKey(strike, now);
      if (strikes.length > 0) requestDraw();
    },
    addSound(newSound, now) {
      if (newSound.what === "clap") {
        other = undefined;
        log.addClap(newSound, now);
      } else other = newSound;
      requestDraw();
    },
    load: () => load.read(),
  };
}
