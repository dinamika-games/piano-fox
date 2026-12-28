// The entry of the page; for now only a placeholder.

import { createDecisionPanel } from "./decisionpanel.ts";
import { CLAP_DELAY, playedOf, type SoundHeard } from "./hearing/clapfinder.ts";
import { createHandsPanel } from "./handspanel.ts";
import { type Hearing, startHearing } from "./hearing/hearing.ts";
import type { KeysHeard } from "./hearing/listener.ts";
import { matchStrikes } from "./hearing/matching.ts";
import type { Onset, OnsetRange } from "./hearing/onsets.ts";
import { soundingKeys, type Strike, StrikeFinder } from "./hearing/strikes.ts";
import type { NetworkState, Report } from "./hearing/worker.ts";
import { describeApplied, readApplied } from "./input/applied.ts";
import { PageClock } from "./input/clock.ts";
import { type Microphone, openMicrophone } from "./input/microphone.ts";
import type { Mode } from "./input/played.ts";
import { describeProblem, detailsOf, type Problem, platformOf, problemOf, watchMicrophone } from "./input/problems.ts";
import { createKeysPanel } from "./keyspanel.ts";
import { createSpeedPanel } from "./speed/panel.ts";
import { DETAILS_LABEL, fill, keyName, MODE_TEXTS, NETWORK_NOTICE, NETWORK_TEXTS, ONSET_TEXTS } from "./texts.ts";
import { createTuningPanel } from "./tuningpanel.ts";
import "./style.css";

const app = document.querySelector<HTMLElement>("#app")!;

const title = document.createElement("h1");
title.textContent = "🦊 Piano Fox";

const status = document.createElement("p");
status.textContent = "Nothing to play yet.";

// What the recognition needs from the browser, to check a phone at a glance
// (see "On a phone" in README.md).
const needs: [string, boolean][] = [
  ["Secure page", window.isSecureContext],
  ["Microphone can be asked for", navigator.mediaDevices?.getUserMedia !== undefined],
  ["AudioWorklet", "audioWorklet" in AudioContext.prototype],
  ["Several threads", window.crossOriginIsolated && typeof SharedArrayBuffer !== "undefined"],
];
const checks = document.createElement("ul");
for (const [need, met] of needs) {
  const item = document.createElement("li");
  item.textContent = `${met ? "✅" : "❌"} ${need}`;
  checks.append(item);
}

// Only to try out the microphone, until the test page of step 0 is there.
let microphone: Microphone | undefined;
let hearing: Hearing | undefined;
let stopWatching: (() => void) | undefined;
const microphoneButton = document.createElement("button");
microphoneButton.textContent = "Turn on the microphone";
const microphoneStatus = document.createElement("p");
const microphoneProblem = document.createElement("div");
microphoneProblem.setAttribute("role", "alert");
const microphoneSettings = document.createElement("ul");
const levelMeter = document.createElement("meter");
levelMeter.min = -80;
levelMeter.max = 0;
levelMeter.hidden = true;
const levelText = document.createElement("p");

// Whether the child plays the piano or claps; also without the microphone.
let mode: Mode = "piano";
const modePanel = document.createElement("fieldset");
modePanel.className = "mode";
const modeTitle = document.createElement("legend");
modeTitle.textContent = MODE_TEXTS.title;
const modeStatus = document.createElement("p");
modeStatus.setAttribute("role", "status");
modeStatus.textContent = MODE_TEXTS.now[mode];
modePanel.append(modeTitle);
const modeInputs: Partial<Record<Mode, HTMLInputElement>> = {};
for (const choice of ["piano", "clapping"] as const) {
  const label = document.createElement("label");
  const input = document.createElement("input");
  input.type = "radio";
  input.name = "mode";
  input.checked = choice === mode;
  modeInputs[choice] = input;
  input.addEventListener("change", () => setMode(choice));
  label.append(input, ` ${MODE_TEXTS.choices[choice]}`);
  modePanel.append(label);
}
modePanel.append(modeStatus);

function setMode(newMode: Mode): void {
  mode = newMode;
  modeInputs[mode]!.checked = true;
  if (mode !== "clapping") handsPanel.stop();
  modeStatus.textContent = MODE_TEXTS.now[mode];
  hearing?.setMode(mode);
  decisionPanel.setMode(mode);
  for (const text of [networkTimes, soundingText, soundText, featuresText]) text.textContent = "";
}

// What the network hears.
const LISTED_STRIKES = 20;
const networkStatus = document.createElement("p");
const networkTimes = document.createElement("p");
const soundingText = document.createElement("p");
const strikeList = document.createElement("ol");
const networkNotice = document.createElement("footer");
const noticeLink = document.createElement("a");
noticeLink.href = "./network/NOTICE.md";
noticeLink.textContent = NETWORK_NOTICE;
networkNotice.append(noticeLink);
let strikeFinder = new StrikeFinder();
let computeTimes: number[] = [];

// When something was struck, a key or two hands; also without the network.
const onsetLists: Record<OnsetRange, HTMLOListElement> = {
  keys: document.createElement("ol"),
  claps: document.createElement("ol"),
};
// What the last sound was which could have been a clap, and its features in small print.
const soundText = document.createElement("p");
soundText.className = "sound";
const featuresText = document.createElement("p");
featuresText.className = "features";
const onsetPanel = document.createElement("div");
onsetPanel.className = "onsets";
onsetPanel.hidden = true;
for (const range of ["keys", "claps"] as const) {
  const heading = document.createElement("h2");
  heading.textContent = ONSET_TEXTS[range];
  const column = document.createElement("section");
  column.append(heading, onsetLists[range]);
  if (range === "claps") heading.after(soundText, featuresText);
  onsetPanel.append(column);
}
// To find the exact times of the strikes; what is older than this is forgotten.
const REMEMBERED_SECONDS = 3;
let recentOnsets: Onset[] = [];
let recentStrikes: Strike[] = [];
const lastOnset: Partial<Record<OnsetRange, number>> = {};

function prepend(list: HTMLOListElement, text: string): void {
  const item = document.createElement("li");
  item.textContent = text;
  list.prepend(item);
  while (list.children.length > LISTED_STRIKES) list.lastElementChild!.remove();
}

function showOnset(onset: Onset): void {
  decisionPanel.addOnset(onset);
  const { range, seconds, strength } = onset;
  const last = lastOnset[range];
  lastOnset[range] = seconds;
  const values = {
    seconds: seconds.toFixed(3),
    strength: strength.toFixed(1),
    gap: last === undefined ? "" : (1000 * (seconds - last)).toFixed(0),
  };
  prepend(onsetLists[range], fill(last === undefined ? ONSET_TEXTS.first : ONSET_TEXTS.next, values));
  if (range !== "keys") return;
  recentOnsets = recentOnsets.filter((other) => other.seconds > seconds - REMEMBERED_SECONDS);
  recentOnsets.push(onset);
}

function showSound(sound: SoundHeard): void {
  // It may have been on its way when the mode was changed.
  if (mode !== "clapping") return;
  handsPanel.add(sound);
  const played = playedOf(sound);
  if (played !== undefined) decisionPanel.addPlayed(played);
  const { what, seconds, certainty } = sound;
  soundText.textContent = fill(ONSET_TEXTS.sounds[what], { seconds: seconds.toFixed(3), certainty: Math.round(100 * certainty) });
  const { jump, early, fade, middle, brightness, peak, pitch, before, after, brightBefore, level } = sound.features;
  const percent = (part: number) => (100 * part).toFixed(0);
  featuresText.textContent = fill(ONSET_TEXTS.features, {
    seconds: seconds.toFixed(3),
    jump: jump.toFixed(0),
    early: percent(early),
    fade: fade.toFixed(0),
    middle: percent(middle),
    brightness: brightness.toFixed(1),
    peak: peak.toFixed(0),
    pitch: percent(pitch),
    before: before.toFixed(0),
    after: after.toFixed(0),
    brightBefore: brightBefore.toFixed(0),
    level: level.toFixed(0),
  });
}

function showReport(report: Report): void {
  decisionPanel.addReport(report);
  // The claps are told a little later than the sound was heard.
  if (mode === "clapping") handsPanel.setHeardUntil(report.seconds - CLAP_DELAY);
  const { seconds, level, networkLevel, lostSeconds } = report;
  levelMeter.value = Math.max(level, levelMeter.min);
  levelText.textContent =
    `Level ${level.toFixed(1)} dB, at 16 kHz ${networkLevel.toFixed(1)} dB; ` +
    `heard until ${seconds.toFixed(1)} s, lost ${lostSeconds.toFixed(2)} s`;
}

function showNetwork(network: NetworkState): void {
  networkStatus.textContent = NETWORK_TEXTS[network.state];
  if (network.state === "ready") networkStatus.textContent += ` (Threads: ${network.threads})`;
  if (network.state === "broken") networkStatus.textContent += ` ${DETAILS_LABEL} ${network.message}`;
}

function showHeard(heard: KeysHeard): void {
  if (mode !== "piano") return;
  decisionPanel.addHeard(heard);
  const isRecent = ({ seconds }: { seconds: number }) => seconds > heard.seconds - REMEMBERED_SECONDS;
  recentOnsets = recentOnsets.filter(isRecent);
  recentStrikes = recentStrikes.filter(isRecent);
  const strikes = strikeFinder.find(heard);
  if (strikes.length > 0) {
    recentStrikes.push(...strikes);
    const exact = matchStrikes(recentStrikes, recentOnsets).onsets.slice(-strikes.length);
    strikes.forEach(({ key, seconds, certainty }, i) => {
      const text = exact[i] === undefined ? ONSET_TEXTS.strikeWithoutOnset : ONSET_TEXTS.strike;
      const time = exact[i]?.seconds.toFixed(3) ?? seconds.toFixed(2);
      prepend(strikeList, fill(text, { key: keyName(key), time, certainty: Math.round(100 * certainty) }));
    });
  }

  // About once a second.
  computeTimes.push(heard.computeMs);
  if (computeTimes.length === 32) {
    const mean = computeTimes.reduce((sum, time) => sum + time, 0) / computeTimes.length;
    const late = hearing === undefined ? 0 : clock.now() - heard.seconds;
    networkTimes.textContent =
      `Computing for each 32 ms: ${mean.toFixed(1)} ms, at most ${Math.max(...computeTimes).toFixed(1)} ms; ` +
      `the answer comes ${late.toFixed(2)} s after the sound`;
    computeTimes = [];
  }
  soundingText.textContent = `Sounding: ${soundingKeys(heard).map(keyName).join(" ") || "nothing"}`;
}

function forgetHeard(): void {
  strikeFinder = new StrikeFinder();
  computeTimes = [];
  strikeList.replaceChildren();
  for (const list of Object.values(onsetLists)) list.replaceChildren();
  recentOnsets = [];
  recentStrikes = [];
  delete lastOnset.keys;
  delete lastOnset.claps;
  onsetPanel.hidden = true;
  for (const text of [networkStatus, networkTimes, soundingText, soundText, featuresText]) text.textContent = "";
}

function showProblem(problem: Problem, details: string): void {
  const { title, steps } = describeProblem(problem, platformOf(navigator));
  const heading = document.createElement("p");
  heading.className = "problem-title";
  heading.textContent = title;
  const list = document.createElement("ol");
  for (const step of steps) {
    const item = document.createElement("li");
    item.textContent = step;
    list.append(item);
  }
  const small = document.createElement("p");
  small.className = "problem-details";
  small.textContent = `${DETAILS_LABEL} ${problem}; ${details}; ${navigator.userAgent}`;
  microphoneProblem.replaceChildren(heading, list, small);
}

function turnOff(): void {
  stopWatching?.();
  stopWatching = undefined;
  tuningPanel.setListening(false);
  handsPanel.setMicrophone(undefined);
  clock.follow(undefined);
  decisionPanel.restart();
  hearing?.stop();
  hearing = undefined;
  microphone?.stop();
  microphone = undefined;
  microphoneSettings.replaceChildren();
  levelMeter.hidden = true;
  levelText.textContent = "";
  forgetHeard();
  microphoneStatus.textContent = "The microphone is off.";
  microphoneProblem.replaceChildren();
  nameButton();
}

function nameButton(): void {
  microphoneButton.textContent = `Turn ${microphone === undefined ? "on" : "off"} the microphone`;
}

// NOTE: We turn everything off, so that one tap on the button starts afresh.
function giveUp(problem: Problem, details: string): void {
  turnOff();
  showProblem(problem, details);
}

async function turnOn(): Promise<void> {
  microphoneProblem.replaceChildren();
  const opened = await openMicrophone();
  microphone = opened;
  microphoneStatus.textContent = opened.fellBack
    ? "The microphone is on, but the browser refused to open it as we asked. It says:"
    : "The microphone is on. The browser says:";
  for (const [name, value] of describeApplied(readApplied(opened.track))) {
    const item = document.createElement("li");
    item.textContent = `${name}: ${value}`;
    microphoneSettings.append(item);
  }
  stopWatching = watchMicrophone(opened.track, {
    onLost: () => giveUp("lost", "the track ended"),
    onSilent: () => showProblem("silent", "the track is muted"),
    onSoundAgain: () => microphoneProblem.replaceChildren(),
  });

  const handlers = {
    onMeasured: tuningPanel.add,
    onReport: showReport,
    onNetwork: showNetwork,
    onHeard: showHeard,
    onOnset: showOnset,
    onSound: showSound,
    onFailure: (message: string) => giveUp("broken", message),
  };
  const started = await startHearing(opened, handlers, tuningPanel.piano(), mode);
  // The microphone may have been lost in the meantime.
  if (microphone !== opened) {
    started.stop();
    return;
  }
  hearing = started;
  // It may have been changed since.
  hearing.correctPiano(tuningPanel.piano());
  hearing.setMode(mode);
  tuningPanel.setListening(true);
  // This also tells the level of the claps, if we know it.
  handsPanel.setMicrophone(opened.track.label);
  clock.follow(started.context);
  decisionPanel.restart();
  levelMeter.hidden = false;
  onsetPanel.hidden = false;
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

// One clock for all which is played, with the microphone and without.
const clock = new PageClock();
setInterval(() => clock.sample(), 100);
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

app.append(
  title,
  status,
  checks,
  modePanel,
  microphoneButton,
  microphoneStatus,
  microphoneProblem,
  microphoneSettings,
  levelMeter,
  levelText,
  networkStatus,
  networkTimes,
  soundingText,
  strikeList,
  onsetPanel,
  decisionPanel.element,
  keysPanel,
  tuningPanel.element,
  handsPanel.element,
  speedPanel,
  networkNotice,
);
