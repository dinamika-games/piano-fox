// The entry of the page; for now only a placeholder.

import { type Hearing, startHearing } from "./hearing/hearing.ts";
import type { Report } from "./hearing/worker.ts";
import { describeApplied, readApplied } from "./input/applied.ts";
import { type Microphone, openMicrophone } from "./input/microphone.ts";
import { describeProblem, detailsOf, type Problem, platformOf, problemOf, watchMicrophone } from "./input/problems.ts";
import { DETAILS_LABEL } from "./texts.ts";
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

function showReport({ seconds, level, networkLevel, lostSeconds }: Report): void {
  levelMeter.value = Math.max(level, levelMeter.min);
  levelText.textContent =
    `Level ${level.toFixed(1)} dB, at 16 kHz ${networkLevel.toFixed(1)} dB; ` +
    `heard until ${seconds.toFixed(1)} s, lost ${lostSeconds.toFixed(2)} s`;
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
);
