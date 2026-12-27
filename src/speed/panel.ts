// The part of the page which measures whether the network is fast enough on this
// device, for ten minutes. It needs neither a microphone nor a piano.

import { NETWORK_FILE } from "../hearing/hearing.ts";
import { fill, NETWORK_TEXTS, SPEED_TEXTS } from "../texts.ts";
import { describeBrowser } from "./browser.ts";
import { describeMinute, type FullSpeed, type Setup, writeReport } from "./report.ts";
import type { SpeedMessage, SpeedStart } from "./speed.worker.ts";
import { type Ending, GOAL_MINUTES, type Measurement, minutesOf } from "./statistics.ts";

const MINUTE_MS = 60_000;

export interface SpeedPanelHandlers {
  /** Turn off all else which computes. */
  onStart(): void;
  onEnd(): void;
}

export function createSpeedPanel({ onStart, onEnd }: SpeedPanelHandlers): HTMLElement {
  const panel = document.createElement("section");
  const add = <Tag extends keyof HTMLElementTagNameMap>(tag: Tag, text = "", parent: HTMLElement = panel) => {
    const element = document.createElement(tag);
    element.textContent = text;
    parent.append(element);
    return element;
  };

  panel.className = "speed";
  add("h2", SPEED_TEXTS.title);
  add("p", SPEED_TEXTS.introduction);
  add("p", SPEED_TEXTS.howJudged);
  const oneThread = add("button", SPEED_TEXTS.startOneThread);
  const severalThreads = add("button", SPEED_TEXTS.startSeveralThreads);
  const trialLabel = add("label");
  const trial = document.createElement("input");
  trial.type = "checkbox";
  trialLabel.append(trial, ` ${SPEED_TEXTS.trial}`);
  const isolated = window.crossOriginIsolated && typeof SharedArrayBuffer !== "undefined";
  if (!isolated) add("p", SPEED_TEXTS.noSeveralThreads);
  const stopButton = add("button", SPEED_TEXTS.stop);
  const state = add("p");
  state.setAttribute("role", "status");
  const progress = add("progress");
  const live = add("p");
  const screenWarning = add("p", SPEED_TEXTS.screenMayTurnOff);
  const result = add("pre");
  const copyButton = add("button", SPEED_TEXTS.copy);
  const copied = add("span");
  copied.setAttribute("role", "status");
  for (const element of [stopButton, progress, screenWarning, result, copyButton]) element.hidden = true;

  let running = false;
  const showButtons = () => {
    oneThread.disabled = trial.disabled = running;
    severalThreads.disabled = running || !isolated;
    stopButton.hidden = progress.hidden = !running;
  };
  showButtons();

  function start(threads: number | undefined): void {
    running = true;
    onStart();
    showButtons();
    result.hidden = copyButton.hidden = screenWarning.hidden = true;
    copied.textContent = live.textContent = "";
    state.textContent = SPEED_TEXTS.loading;
    progress.removeAttribute("value");

    const steps: Measurement["steps"][number][] = [];
    const measurement: Measurement = {
      steps,
      plannedMs: (trial.checked ? 1 : GOAL_MINUTES) * MINUTE_MS,
      threads: threads ?? 0,
    };
    progress.max = measurement.plannedMs;
    const setup: Setup = {
      processorThreads: navigator.hardwareConcurrency,
      browser: navigator.userAgent,
      modelName: NETWORK_FILE,
      modelBytes: 0,
      modelHash: "?",
      runtimeVersion: "?",
      clockMs: 0,
    };
    void describeBrowser(navigator).then((browser) => (setup.browser = browser));
    let fullSpeed: FullSpeed | undefined;
    const releaseScreen = keepScreenOn(() => (screenWarning.hidden = false));

    const worker = new Worker(new URL("./speed.worker.ts", import.meta.url), { type: "module" });

    const end = (ending: Ending, failure?: string) => {
      if (!running) return;
      running = false;
      worker.terminate();
      releaseScreen();
      document.removeEventListener("visibilitychange", onVisibility);
      stopButton.onclick = null;
      measurement.ending = ending;
      live.textContent = "";
      screenWarning.hidden = true;
      state.textContent = SPEED_TEXTS.endings[ending];
      // Nothing was measured, e.g., as the file is missing.
      if (fullSpeed === undefined) {
        if (failure !== undefined) state.textContent += ` ${failure}`;
      } else {
        result.textContent = writeReport(measurement, setup, fullSpeed, failure);
        result.hidden = copyButton.hidden = false;
      }
      showButtons();
      onEnd();
    };

    // NOTE: Browsers slow down a page in the background, and so does a phone
    // whose screen is off. What comes then means nothing, so we end at once.
    const onVisibility = () => {
      if (document.hidden) end("hidden");
    };
    document.addEventListener("visibilitychange", onVisibility);
    stopButton.onclick = () => end("stopped");

    worker.onerror = ({ message }) => end("failed", message || "The worker could not be loaded.");
    worker.onmessage = ({ data }: MessageEvent<SpeedMessage>) => {
      if (!running) return;
      switch (data.type) {
        case "ready":
          measurement.threads = data.threads;
          Object.assign(setup, {
            modelBytes: data.modelBytes,
            modelHash: data.modelHash,
            runtimeVersion: data.runtimeVersion,
            clockMs: data.clockMs,
          });
          state.textContent = SPEED_TEXTS.fullSpeed;
          break;
        case "fullSpeed":
          fullSpeed = data;
          state.textContent = SPEED_TEXTS.running;
          progress.value = 0;
          break;
        case "steps":
          steps.push(...data.steps);
          showProgress();
          break;
        case "done":
          end("done");
          break;
        case "failed":
          end("failed", data.missing ? NETWORK_TEXTS.missing : data.message);
      }
    };
    const message: SpeedStart = {
      networkUrl: new URL(NETWORK_FILE, document.baseURI).href,
      threads,
      durationMs: measurement.plannedMs,
    };
    worker.postMessage(message);

    // NOTE: Only the current minute, once a second, so that the page itself
    // hardly computes while we measure.
    const showProgress = () => {
      const last = steps.at(-1);
      if (last === undefined) return;
      progress.value = last.startMs;
      const minuteStart = Math.floor(last.startMs / MINUTE_MS) * MINUTE_MS;
      let first = steps.length - 1;
      while (first > 0 && steps[first - 1].startMs >= minuteStart) first--;
      const [current] = minutesOf({ ...measurement, steps: steps.slice(first) });
      const seconds = Math.floor(last.startMs / 1000);
      const time = `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
      live.textContent = fill(SPEED_TEXTS.progress, {
        time,
        minutes: measurement.plannedMs / MINUTE_MS,
        threads: measurement.threads,
        current: current === undefined ? "" : describeMinute(current),
      });
    };
  }

  oneThread.addEventListener("click", () => start(1));
  severalThreads.addEventListener("click", () => start(undefined));

  copyButton.addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(result.textContent ?? "");
      copied.textContent = SPEED_TEXTS.copied;
    } catch {
      getSelection()?.selectAllChildren(result);
      copied.textContent = SPEED_TEXTS.copyByHand;
    }
  });

  return panel;
}

/** Returns how to let the screen turn off again. */
function keepScreenOn(onRefused: () => void): () => void {
  let lock: WakeLockSentinel | undefined;
  let released = false;
  const request = async () => {
    // NOTE: Older browsers do not have it, and one with a low battery refuses.
    const got = await navigator.wakeLock.request("screen");
    if (released) {
      void got.release();
      return;
    }
    lock = got;
    got.addEventListener("release", () => {
      if (!released) onRefused();
    });
  };
  request().catch(() => {
    if (!released) onRefused();
  });
  return () => {
    released = true;
    void lock?.release();
  };
}
