// The entry of the page: the test page of step 0 (TODO.md). It connects the microphone and
// the recognition with the parts of the page.

import { createDecisionPanel } from "./decisionpanel.ts";
import { createDetailsPanel } from "./detailspanel.ts";
import { addTo } from "./dom.ts";
import { createHandsPanel } from "./handspanel.ts";
import { CLAP_DELAY, playedOf } from "./hearing/clapfinder.ts";
import { type Hearing, type HearingHandlers, startHearing } from "./hearing/hearing.ts";
import { StrikeTimes } from "./hearing/striketimes.ts";
import { filtersOn, readApplied } from "./input/applied.ts";
import { PageClock } from "./input/clock.ts";
import { type Microphone, openMicrophone } from "./input/microphone.ts";
import type { Mode } from "./input/played.ts";
import { detailsOf, type Problem, problemOf, watchMicrophone } from "./input/problems.ts";
import { createKeysPanel } from "./keyspanel.ts";
import { createLivePanel } from "./live/panel.ts";
import { NO_SOUND_AFTER, SoundWatch } from "./live/sound.ts";
import { createModePanel } from "./modepanel.ts";
import { createProblemPanel } from "./problempanel.ts";
import { keepScreenOn } from "./screen.ts";
import { createSpeedPanel } from "./speed/panel.ts";
import { fill, MICROPHONE_TEXTS, NETWORK_NOTICE, PAGE_TEXTS, RECORDING_TEXTS } from "./texts.ts";
import { createTuningPanel } from "./tuningpanel.ts";
import "./style.css";

let mode: Mode = "piano";
let microphone: Microphone | undefined;
let hearing: Hearing | undefined;
let stopWatching: (() => void) | undefined;
let releaseScreen: (() => void) | undefined;
let strikeTimes = new StrikeTimes();
let soundWatch = new SoundWatch();

// One clock for all which is played, with the microphone and without.
const clock = new PageClock();
setInterval(() => {
  clock.sample();
  watchContext();
}, 100);

const microphoneButton = document.createElement("button");
microphoneButton.className = "microphone";
const filterWarning = document.createElement("p");
filterWarning.className = "filters";
const problemPanel = createProblemPanel();
const modePanel = createModePanel(mode, setMode);
const livePanel = createLivePanel([microphoneButton, modePanel.element, filterWarning, problemPanel.element], mode);
const detailsPanel = createDetailsPanel();
const decisionPanel = createDecisionPanel(clock);
const keysPanel = createKeysPanel(clock, decisionPanel.addPlayed);
const tuningPanel = createTuningPanel({
  onMeasureKey: (key) => hearing?.measureKey(key),
  onPiano: (piano) => hearing?.correctPiano(piano),
});
const handsPanel = createHandsPanel({
  onStart: () => setMode("clapping"),
  onLevel: (level) => hearing?.setClapLevel(level),
});
// Nothing else computes while the speed is measured.
const speedPanel = createSpeedPanel({
  onStart() {
    if (microphone !== undefined) turnOff();
    microphoneButton.disabled = true;
  },
  onEnd: () => (microphoneButton.disabled = false),
});

function setMode(newMode: Mode): void {
  if (newMode === mode) return;
  mode = newMode;
  modePanel.setMode(mode);
  if (mode !== "clapping") handsPanel.stop();
  hearing?.setMode(mode);
  strikeTimes = new StrikeTimes();
  livePanel.setMode(mode, clock.now());
  decisionPanel.setMode(mode);
  detailsPanel.forgetLast();
}

// NOTE: What the page did not ask for any more may still be on its way when the mode is changed.
const handlers: HearingHandlers = {
  onMeasured: tuningPanel.add,
  onReport(report) {
    decisionPanel.addReport(report);
    // The claps are told a little later than the sound was heard.
    if (mode === "clapping") handsPanel.setHeardUntil(report.seconds - CLAP_DELAY);
    const sound = soundWatch.add(report);
    setSilent("only zeros", sound === "no sound");
    livePanel.addReport(report, sound, clock.now());
    detailsPanel.addReport(report, livePanel.load);
  },
  onNetwork(network) {
    livePanel.showNetwork(network, clock.now());
    detailsPanel.addNetwork(network);
  },
  onHeard(heard) {
    if (mode !== "piano") return;
    decisionPanel.addHeard(heard);
    const strikes = strikeTimes.add(heard);
    livePanel.addHeard(heard);
    livePanel.addStrikes(strikes, clock.now());
    detailsPanel.addHeard(heard);
    detailsPanel.addStrikes(strikes);
  },
  onOnset(onset) {
    decisionPanel.addOnset(onset);
    strikeTimes.addOnset(onset);
    detailsPanel.addOnset(onset);
  },
  onSound(sound) {
    if (mode !== "clapping") return;
    handsPanel.add(sound);
    const played = playedOf(sound);
    if (played !== undefined) decisionPanel.addPlayed(played);
    livePanel.addSound(sound, clock.now());
    detailsPanel.addSound(sound);
  },
  onFailure: (message) => giveUp("broken", message),
};

// Why no sound comes from the microphone although it is on; there may be several reasons at once.
type Silence = "the track is muted" | "only zeros" | "the audio stands still";
const silences = new Set<Silence>();

function setSilent(why: Silence, isSilent: boolean): void {
  if (isSilent === silences.has(why)) return;
  if (isSilent) {
    if (silences.size === 0) problemPanel.show("silent", why);
    silences.add(why);
  } else {
    silences.delete(why);
    if (silences.size === 0) problemPanel.clear();
  }
}

// NOTE: Without a running context, there are not even reports. Browsers stop it, e.g., during a call.
let lastRunning = 0;
function watchContext(): void {
  if (hearing === undefined) return;
  if (hearing.context.state === "running") lastRunning = performance.now();
  setSilent("the audio stands still", performance.now() - lastRunning > 1000 * NO_SOUND_AFTER);
}

function nameButton(): void {
  microphoneButton.textContent = microphone === undefined ? MICROPHONE_TEXTS.turnOn : MICROPHONE_TEXTS.turnOff;
}

function turnOff(): void {
  stopWatching?.();
  stopWatching = undefined;
  releaseScreen?.();
  releaseScreen = undefined;
  tuningPanel.setListening(false);
  handsPanel.setMicrophone(undefined);
  clock.follow(undefined);
  decisionPanel.restart();
  hearing?.stop();
  hearing = undefined;
  microphone?.stop();
  microphone = undefined;
  silences.clear();
  problemPanel.clear();
  filterWarning.textContent = "";
  livePanel.setListening(false);
  detailsPanel.setMicrophone(undefined);
  nameButton();
}

// NOTE: We turn everything off, so that one tap on the button starts afresh.
function giveUp(problem: Problem, details: string): void {
  turnOff();
  problemPanel.show(problem, details);
}

async function turnOn(): Promise<void> {
  problemPanel.clear();
  const opened = await openMicrophone();
  microphone = opened;
  const applied = readApplied(opened.track);
  detailsPanel.setMicrophone({ applied, fellBack: opened.fellBack });
  const filters = filtersOn(applied);
  if (filters.length > 0) filterWarning.textContent = fill(MICROPHONE_TEXTS.filtersOn, { filters: filters.join(", ") });
  stopWatching = watchMicrophone(opened.track, {
    onLost: () => giveUp("lost", "the track ended"),
    onSilent: () => setSilent("the track is muted", true),
    onSoundAgain: () => setSilent("the track is muted", false),
  });

  strikeTimes = new StrikeTimes();
  soundWatch = new SoundWatch();
  const started = await startHearing(opened, handlers, tuningPanel.piano(), mode);
  // The microphone may have been lost in the meantime.
  if (microphone !== opened) {
    started.stop();
    return;
  }
  hearing = started;
  lastRunning = performance.now();
  // It may have been changed since.
  hearing.correctPiano(tuningPanel.piano());
  hearing.setMode(mode);
  tuningPanel.setListening(true);
  // This also tells the level of the claps, if we know it.
  handsPanel.setMicrophone(opened.track.label);
  clock.follow(started.context);
  decisionPanel.restart();
  livePanel.setListening(true);
  releaseScreen = keepScreenOn();
}

microphoneButton.addEventListener("click", async () => {
  if (microphone !== undefined) {
    turnOff();
    return;
  }
  microphoneButton.disabled = true;
  try {
    await turnOn();
  } catch (error) {
    giveUp(problemOf(error, window.isSecureContext), detailsOf(error));
  }
  microphoneButton.disabled = false;
  nameButton();
});
nameButton();

const app = document.querySelector<HTMLElement>("#app")!;
const header = addTo(app, "header");
addTo(header, "h1", PAGE_TEXTS.title);
addTo(header, "p", PAGE_TEXTS.introduction);
app.append(livePanel.element);
const addGroup = (title: string, ...parts: HTMLElement[]) => {
  const group = addTo(app, "section", "", "group");
  addTo(group, "h2", title);
  addTo(group, "div", "", "columns").append(...parts);
};
addGroup(PAGE_TEXTS.prepare, tuningPanel.element, handsPanel.element);
addGroup(PAGE_TEXTS.tryOut, decisionPanel.element, keysPanel);
// The microphone goes off by itself when the page is left.
const recording = document.createElement("section");
recording.className = "speed";
addTo(recording, "h2", RECORDING_TEXTS.link.title);
addTo(recording, "p", RECORDING_TEXTS.link.introduction);
addTo(recording, "a", RECORDING_TEXTS.link.open).href = "./record.html";
app.append(recording, speedPanel, detailsPanel.element);
const notice = addTo(addTo(app, "footer"), "a", NETWORK_NOTICE);
notice.href = "./network/NOTICE.md";
