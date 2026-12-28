// The entry of the page; for now only a placeholder.

import { createDecisionPanel } from "./decisionpanel.ts";
import type { ClapFeatures } from "./hearing/clapfeatures.ts";
import { type Hearing, startHearing } from "./hearing/hearing.ts";
import type { KeysHeard } from "./hearing/listener.ts";
import { matchStrikes } from "./hearing/matching.ts";
import type { Onset, OnsetRange } from "./hearing/onsets.ts";
import { soundingKeys, type Strike, StrikeFinder } from "./hearing/strikes.ts";
import type { NetworkState, Report } from "./hearing/worker.ts";
import { describeApplied, readApplied } from "./input/applied.ts";
import { PageClock } from "./input/clock.ts";
import { type Microphone, openMicrophone } from "./input/microphone.ts";
import { describeProblem, detailsOf, type Problem, platformOf, problemOf, watchMicrophone } from "./input/problems.ts";
import { createKeysPanel } from "./keyspanel.ts";
import { createSpeedPanel } from "./speed/panel.ts";
import { DETAILS_LABEL, fill, keyName, NETWORK_NOTICE, NETWORK_TEXTS, ONSET_TEXTS } from "./texts.ts";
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
// What the last onset of "claps" sounded like, for whoever tries out the features.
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
  if (range === "claps") heading.after(featuresText);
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

function showFeatures(features: ClapFeatures, seconds: number): void {
  const { jump, early, fade, middle, brightness, peak, pitch } = features;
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
  });
}

function showReport({ seconds, level, networkLevel, lostSeconds }: Report): void {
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
  for (const text of [networkStatus, networkTimes, soundingText, featuresText]) text.textContent = "";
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
    onFeatures: showFeatures,
    onFailure: (message: string) => giveUp("broken", message),
  };
  const started = await startHearing(opened, handlers, tuningPanel.piano());
  // The microphone may have been lost in the meantime.
  if (microphone !== opened) {
    started.stop();
    return;
  }
  hearing = started;
  // It may have been changed since.
  hearing.correctPiano(tuningPanel.piano());
  tuningPanel.setListening(true);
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
  speedPanel,
  networkNotice,
);
