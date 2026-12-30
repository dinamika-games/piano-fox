// The folded part of the page for developers: what the browser offers, and all what the
// recognition tells, in small print. While it is folded, it takes hardly any time.

import { addTo, setText } from "./dom.ts";
import type { SoundHeard } from "./hearing/clapfinder.ts";
import type { KeysHeard } from "./hearing/listener.ts";
import type { Load } from "./hearing/load.ts";
import type { Onset, OnsetRange } from "./hearing/onsets.ts";
import { soundingKeys } from "./hearing/strikes.ts";
import type { TimedStrike } from "./hearing/striketimes.ts";
import type { NetworkState, Report } from "./hearing/worker.ts";
import { type AppliedSettings, describeApplied } from "./input/applied.ts";
import { DETAILS_LABEL, DETAILS_TEXTS, fill, keyName, NETWORK_TEXTS, ONSET_TEXTS } from "./developertexts.ts";

export interface DetailsPanel {
  element: HTMLElement;
  /** `undefined`: the microphone is off, and all what was heard is forgotten. */
  setMicrophone(microphone: { applied: AppliedSettings; fellBack: boolean } | undefined): void;
  addNetwork(network: NetworkState): void;
  addReport(report: Report, load: () => Load): void;
  addHeard(heard: KeysHeard): void;
  addStrikes(strikes: readonly TimedStrike[]): void;
  addOnset(onset: Onset): void;
  addSound(sound: SoundHeard): void;
  /** The page listens for something else: forgets what was heard last. */
  forgetLast(): void;
}

const LISTED = 20;

export function createDetailsPanel(): DetailsPanel {
  const element = document.createElement("details");
  element.className = "details";
  addTo(element, "summary", DETAILS_TEXTS.title);

  addTo(addTo(element, "p"), "a", DETAILS_TEXTS.notes).href = "./notes.html";
  addTo(addTo(element, "p"), "a", DETAILS_TEXTS.sounds).href = "./sounds.html";
  addTo(addTo(element, "p"), "a", DETAILS_TEXTS.beat).href = "./beat.html";
  addTo(addTo(element, "p"), "a", DETAILS_TEXTS.games).href = "./games.html";

  // What the recognition needs from the browser, to check a phone at a glance (see "On a
  // phone" in README.md).
  const needs: [string, boolean][] = [
    [DETAILS_TEXTS.needs.secure, window.isSecureContext],
    [DETAILS_TEXTS.needs.microphone, navigator.mediaDevices?.getUserMedia !== undefined],
    [DETAILS_TEXTS.needs.worklet, "AudioContext" in window && "audioWorklet" in AudioContext.prototype],
    [DETAILS_TEXTS.needs.threads, window.crossOriginIsolated && typeof SharedArrayBuffer !== "undefined"],
  ];
  addTo(element, "h3", DETAILS_TEXTS.needsTitle);
  const checks = addTo(element, "ul", "", "plain");
  for (const [need, met] of needs) addTo(checks, "li", fill(met ? DETAILS_TEXTS.met : DETAILS_TEXTS.notMet, { need }));

  addTo(element, "h3", DETAILS_TEXTS.microphoneTitle);
  const microphoneState = addTo(element, "p", DETAILS_TEXTS.microphoneOff);
  const settings = addTo(element, "ul", "", "plain");

  addTo(element, "h3", DETAILS_TEXTS.networkTitle);
  const networkState = addTo(element, "p");
  const reportText = addTo(element, "p");
  const computing = addTo(element, "p");
  const sounding = addTo(element, "p");

  const columns = addTo(element, "div", "", "columns");
  const addColumn = (title: string) => {
    const column = addTo(columns, "section");
    addTo(column, "h3", title);
    return column;
  };
  const strikeList = addTo(addColumn(DETAILS_TEXTS.strikes), "ol");
  const keysColumn = addColumn(ONSET_TEXTS.keys);
  const clapsColumn = addColumn(ONSET_TEXTS.claps);
  // What the last sound was which could have been a clap, and its features in small print.
  const soundText = addTo(clapsColumn, "p");
  const featuresText = addTo(clapsColumn, "p", "", "small");
  const onsetLists: Record<OnsetRange, HTMLOListElement> = { keys: addTo(keysColumn, "ol"), claps: addTo(clapsColumn, "ol") };
  let lastOnset: Partial<Record<OnsetRange, number>> = {};

  function prepend(list: HTMLOListElement, text: string): void {
    const item = document.createElement("li");
    item.textContent = text;
    list.prepend(item);
    while (list.children.length > LISTED) list.lastElementChild!.remove();
  }

  function forgetLast(): void {
    for (const text of [computing, sounding, soundText, featuresText]) text.textContent = "";
  }

  return {
    element,
    forgetLast,
    setMicrophone(microphone) {
      settings.replaceChildren();
      if (microphone === undefined) {
        setText(microphoneState, DETAILS_TEXTS.microphoneOff);
        forgetLast();
        networkState.textContent = reportText.textContent = "";
        for (const list of [strikeList, onsetLists.keys, onsetLists.claps]) list.replaceChildren();
        lastOnset = {};
        return;
      }
      setText(microphoneState, microphone.fellBack ? DETAILS_TEXTS.fellBack : "");
      for (const [name, value] of describeApplied(microphone.applied)) {
        addTo(settings, "li", fill(DETAILS_TEXTS.applied, { name, value }));
      }
    },
    addNetwork(network) {
      const state = NETWORK_TEXTS[network.state];
      networkState.textContent =
        network.state === "ready"
          ? fill(DETAILS_TEXTS.threads, { state, threads: network.threads })
          : network.state === "broken"
            ? `${state} ${DETAILS_LABEL} ${network.message}`
            : state;
    },
    addReport({ seconds, level, networkLevel, lostSeconds, computeMs }, load) {
      if (!element.open) return;
      reportText.textContent = fill(DETAILS_TEXTS.report, {
        level: level.toFixed(1),
        networkLevel: networkLevel.toFixed(1),
        seconds: seconds.toFixed(1),
        lost: lostSeconds.toFixed(2),
      });
      const { meanMs, maxMs } = load();
      if (meanMs === undefined || maxMs === undefined) return;
      const values = { mean: meanMs.toFixed(1), max: maxMs.toFixed(1), other: computeMs.toFixed(1) };
      computing.textContent = fill(DETAILS_TEXTS.computing, values);
    },
    addHeard(heard) {
      if (!element.open) return;
      const keys = soundingKeys(heard).map(keyName).join(" ") || DETAILS_TEXTS.nothing;
      setText(sounding, fill(DETAILS_TEXTS.sounding, { keys }));
    },
    addStrikes(strikes) {
      for (const { key, seconds, certainty, exact } of strikes) {
        const text = exact ? ONSET_TEXTS.strike : ONSET_TEXTS.strikeWithoutOnset;
        const time = seconds.toFixed(exact ? 3 : 2);
        prepend(strikeList, fill(text, { key: keyName(key), time, certainty: Math.round(100 * certainty) }));
      }
    },
    addOnset({ range, seconds, strength }) {
      const last = lastOnset[range];
      lastOnset[range] = seconds;
      const values = {
        seconds: seconds.toFixed(3),
        strength: strength.toFixed(1),
        gap: last === undefined ? "" : (1000 * (seconds - last)).toFixed(0),
      };
      prepend(onsetLists[range], fill(last === undefined ? ONSET_TEXTS.first : ONSET_TEXTS.next, values));
    },
    addSound({ what, seconds, certainty, features }) {
      const values = { seconds: seconds.toFixed(3), certainty: Math.round(100 * certainty) };
      soundText.textContent = fill(ONSET_TEXTS.sounds[what], values);
      const { jump, early, fade, middle, brightness, peak, pitch, before, after, brightBefore, level } = features;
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
    },
  };
}
