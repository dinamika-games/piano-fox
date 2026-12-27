// The entry of the page; for now only a placeholder.

import { type Hearing, startHearing } from "./hearing/hearing.ts";
import type { Report } from "./hearing/worker.ts";
import { describeApplied, readApplied } from "./input/applied.ts";
import { type Microphone, openMicrophone } from "./input/microphone.ts";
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
const microphoneButton = document.createElement("button");
microphoneButton.textContent = "Turn on the microphone";
const microphoneStatus = document.createElement("p");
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

function turnOff(): void {
  hearing?.stop();
  hearing = undefined;
  microphone?.stop();
  microphone = undefined;
  microphoneSettings.replaceChildren();
  levelMeter.hidden = true;
  levelText.textContent = "";
}

microphoneButton.addEventListener("click", async () => {
  if (microphone !== undefined) {
    turnOff();
    microphoneStatus.textContent = "The microphone is off.";
  } else {
    microphoneButton.disabled = true;
    try {
      microphone = await openMicrophone();
      microphoneStatus.textContent = microphone.fellBack
        ? "The microphone is on, but the browser refused to open it as we asked. It says:"
        : "The microphone is on. The browser says:";
      for (const [name, value] of describeApplied(readApplied(microphone.track))) {
        const item = document.createElement("li");
        item.textContent = `${name}: ${value}`;
        microphoneSettings.append(item);
      }
      hearing = await startHearing(microphone, {
        onReport: showReport,
        onFailure: (message) => (levelText.textContent = `Nothing is heard: ${message}`),
      });
      levelMeter.hidden = false;
    } catch (error) {
      turnOff();
      microphoneStatus.textContent = String(error);
    }
    microphoneButton.disabled = false;
  }
  microphoneButton.textContent = `Turn ${microphone === undefined ? "on" : "off"} the microphone`;
});

app.append(title, status, checks, microphoneButton, microphoneStatus, microphoneSettings, levelMeter, levelText);
