// Tries on the built page in Chrome whether the screen stays on and the sound starts, from the first tap on:
//
// * nothing sounds before a tap, and one tap, also while the screen draws itself anew, on "Listen" is enough for both, with the mouse and with a finger
// * another tab in front: the browser takes the lock back; on return it is there again, and the game waits in its pause
// * the browser stops the sound, as for a call: the game pauses, and goes on by a tap
// * the lock is refused, or this browser has none: everything else works
// * idle (only if asked for, it takes over five minutes): the screen may turn off when nobody plays, and stays on again after a tap
//
// Usage: npm run build && node tools/game/awake.mjs [idle] [--port 4400]

import { loadavg } from "node:os";
import { parseArgs } from "node:util";
import { DEVICES, openPage, wait } from "./browser.mjs";

const { values, positionals } = parseArgs({ allowPositionals: true, options: { port: { type: "string", default: "4400" } } });
let failed = 0;
const tell = (isGood, text) => {
  if (!isGood) failed++;
  console.log(`${isGood ? "ok  " : "BAD "} ${text}; load ${loadavg()[0].toFixed(1)}`);
};

/** Runs in the page before all else: keeps the real locks and AudioContexts, to look at them. */
function watch(locks) {
  window.awake = { locks: [], contexts: [], refused: 0 };
  window.AudioContext = class extends AudioContext {
    constructor(...all) {
      super(...all);
      awake.contexts.push(this);
    }
  };
  if (locks === "none") return void Object.defineProperty(navigator, "wakeLock", { value: undefined });
  const request = WakeLock.prototype.request;
  WakeLock.prototype.request = async function (type) {
    try {
      if (locks === "refused") throw new DOMException("Refused", "NotAllowedError");
      const lock = await request.call(this, type);
      awake.locks.push(lock);
      return lock;
    } catch (error) {
      awake.refused++;
      throw error;
    }
  };
}

const page = await openPage({ port: Number(values.port) });
// NOTE: `page.run` would count as a tap, this does not.
const look = async (expression) => {
  const { result, exceptionDetails } = await page.send("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true });
  if (exceptionDetails !== undefined) throw new Error(exceptionDetails.exception?.description ?? exceptionDetails.text);
  return result.value;
};
const state = () => look(`({
  held: awake.locks.filter(({ released }) => !released).length, refused: awake.refused,
  sound: awake.contexts.filter(({ state }) => state !== "closed").map(({ state }) => state).join(),
  hidden: document.hidden, problems: problems.join("; "),
  card: [...document.querySelectorAll(".game:not(.level) .game-card:not(.game-turn)")].filter((one) => !one.hidden).map(({ textContent }) => textContent).join(),
  events: (window.gameEvents ?? []).length,
})`);
async function until(isGood, seconds) {
  for (const began = performance.now(); ; await wait(0.1)) {
    const now = await state();
    if (isGood(now)) return [true, now];
    if (performance.now() - began > 1000 * seconds) return [false, now];
  }
}
/** The last one is that of the game: the screen under it rests. */
const isPlaying = ({ sound, card, events }) => /(^|,)running$/.test(sound) && card === "" && events > 0;
const isPaused = ({ card }) => card !== "";
const told = (now) => JSON.stringify(now);

/** `meanwhile` runs in the page while the finger is down. */
async function tap(selector, device, meanwhile = "") {
  const { x, y } = await look(`(() => { const { left, right, top, bottom } = document.querySelector(${JSON.stringify(selector)}).getBoundingClientRect(); return { x: (left + right) / 2, y: (top + bottom) / 2 }; })()`);
  if (device === "computer") {
    await page.send("Input.dispatchMouseEvent", { type: "mousePressed", x, y, button: "left", clickCount: 1 });
    await look(meanwhile);
    await page.send("Input.dispatchMouseEvent", { type: "mouseReleased", x, y, button: "left", clickCount: 1 });
  } else {
    await page.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y }] });
    await look(meanwhile);
    await page.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  }
}
let watching;
async function begin(device, locks = "real") {
  if (watching !== undefined) await page.send("Page.removeScriptToEvaluateOnNewDocument", { identifier: watching });
  ({ identifier: watching } = await page.send("Page.addScriptToEvaluateOnNewDocument", { source: `(${watch})(${JSON.stringify(locks)}); localStorage.clear(); indexedDB.deleteDatabase("piano-fox");` }));
  await page.resize(DEVICES[device]);
  await page.send("Emulation.setTouchEmulationEnabled", { enabled: device !== "computer" });
  await page.send("Page.navigate", { url: "about:blank" });
  // Another host than the one on which `openPage` has already tapped, so to speak: its taps would count here.
  await page.send("Page.navigate", { url: `${page.address.replace("127.0.0.1", "localhost")}?watch&level=1-01` });
  for (;;) {
    await wait(0.2);
    if (await look(`document.querySelector('.level-stop[data-state="next"]') !== null && document.querySelector(".level-words").textContent !== ""`).catch(() => false)) return;
  }
}

try {
  for (const device of ["computer", "phone"]) {
    await begin(device);
    const isTouched = await look("navigator.userActivation.hasBeenActive");
    const before = await state();
    tell(!isTouched && !before.sound.includes("running"), `${device}: before the first tap, nothing sounds: ${told(before)}`);
    // The screen draws itself anew while the finger is down, as when the fox has just been loaded.
    await tap("[data-name=listen]", device, `document.dispatchEvent(new Event("visibilitychange"))`);
    const [isGood, now] = await until((one) => isPlaying(one) && one.held > 0, 20);
    tell(isGood && now.problems === "", `${device}: one tap, and it sounds, and the screen stays on: ${told(now)}`);
  }

  const { targetInfos } = await page.send("Target.getTargets");
  const own = targetInfos.find(({ url }) => url.includes("?watch")).targetId;
  const { targetId } = await page.send("Target.createTarget", { url: "about:blank" });
  await page.send("Target.activateTarget", { targetId });
  const [isAway, away] = await until((one) => one.hidden && one.held === 0 && isPaused(one), 5);
  tell(isAway, `another tab in front: no lock, and the game waits: ${told(away)}`);
  await page.send("Target.activateTarget", { targetId: own });
  await page.send("Target.closeTarget", { targetId });
  const [isBack, back] = await until((one) => !one.hidden && one.held > 0, 5);
  tell(isBack && isPaused(back), `back again: the lock is there, and the game still waits: ${told(back)}`);
  await tap(".game-choices button", "phone");
  const [goesOn, on] = await until(isPlaying, 5);
  tell(goesOn, `a tap, and it goes on: ${told(on)}`);

  await look("awake.contexts.at(-1).suspend()");
  const [isStopped, stopped] = await until(isPaused, 5);
  tell(isStopped, `the browser stops the sound: the game waits: ${told(stopped)}`);
  await tap(".game-choices button", "phone");
  const [isAgain, again] = await until(isPlaying, 5);
  tell(isAgain && again.problems === "", `a tap, and it goes on: ${told(again)}`);

  for (const locks of ["refused", "none"]) {
    await begin("computer", locks);
    await tap("[data-name=listen]", "computer");
    const [isGood, now] = await until(isPlaying, 20);
    tell(isGood && now.problems === "" && now.held === 0, `the lock ${locks}: it plays all the same: ${told(now)}`);
  }

  if (positionals.includes("idle")) {
    await begin("computer");
    await tap(".level-words", "computer");
    await wait(280);
    const early = await state();
    await wait(30);
    const late = await state();
    await tap(".level-words", "computer");
    const [isGood, now] = await until(({ held }) => held > 0, 5);
    tell(early.held > 0 && late.held === 0 && isGood, `nobody plays: after 280 s ${early.held} lock, after 310 s ${late.held}, after a tap ${now.held}`);
  }
} finally {
  await page.close();
}
process.exitCode = failed > 0 ? 1 : 0;
