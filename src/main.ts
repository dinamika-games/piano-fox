// The entry of the page; for now only a placeholder.

import { type Hearing, startHearing } from "./hearing/hearing.ts";
import type { KeysHeard } from "./hearing/listener.ts";
import { soundingKeys, StrikeFinder } from "./hearing/strikes.ts";
import type { NetworkState, Report } from "./hearing/worker.ts";
import { describeApplied, readApplied } from "./input/applied.ts";
import { type Microphone, openMicrophone } from "./input/microphone.ts";
import { describeProblem, detailsOf, type Problem, platformOf, problemOf, watchMicrophone } from "./input/problems.ts";
import { createSpeedPanel } from "./speed/panel.ts";
import { DETAILS_LABEL, keyName, NETWORK_NOTICE, NETWORK_TEXTS } from "./texts.ts";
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
  for (const { key, seconds, certainty } of strikeFinder.find(heard)) {
    const item = document.createElement("li");
    item.textContent = `${keyName(key)} at ${seconds.toFixed(2)} s, ${Math.round(100 * certainty)}%`;
    strikeList.prepend(item);
    while (strikeList.children.length > LISTED_STRIKES) strikeList.lastElementChild!.remove();
  }

  // About once a second.
  computeTimes.push(heard.computeMs);
  if (computeTimes.length === 32) {
    const mean = computeTimes.reduce((sum, time) => sum + time, 0) / computeTimes.length;
    const late = hearing === undefined ? 0 : hearing.context.currentTime - heard.seconds;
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
  for (const text of [networkStatus, networkTimes, soundingText]) text.textContent = "";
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

  const started = await startHearing(opened, {
    onReport: showReport,
    onNetwork: showNetwork,
    onHeard: showHeard,
    onFailure: (message) => giveUp("broken", message),
  });
  // The microphone may have been lost in the meantime.
  if (microphone !== opened) {
    started.stop();
    return;
  }
  hearing = started;
  levelMeter.hidden = false;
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
  speedPanel,
  networkNotice,
);
