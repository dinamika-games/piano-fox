// Asking the browser to keep the data, and the home screen of iPhone and iPad, on the built page in Chrome (docs/KEEPING.md). It is always Chrome, only
// with the size, the name and the touchscreen of the other devices, and with a made-up `navigator.storage`.
//
// Usage: npm run build && node tools/game/keeping.mjs [--port 4760] [--pictures DIRECTORY]

import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { parseArgs } from "node:util";
import { DEVICES, openPage, wait } from "./browser.mjs";

const { values } = parseArgs({ options: { port: { type: "string", default: "4760" }, pictures: { type: "string" } } });
const APPLE = "AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0";
const IPHONE = `Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) ${APPLE} Mobile/15E148 Safari/604.1`;
const IPAD = `Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) ${APPLE} Safari/605.1.15`;
const FIREFOX = "Mozilla/5.0 (X11; Linux x86_64; rv:145.0) Gecko/20100101 Firefox/145.0";
/** Without the bars of Safari, about. */
const SIZES = {
  "iphone-upright": { width: 390, height: 664, dots: 3 }, iphone: { width: 750, height: 340, dots: 3 }, "iphone-small": { width: 375, height: 553, dots: 2 },
  ipad: { width: 1180, height: 746, dots: 2 }, "ipad-upright": { width: 820, height: 1106, dots: 2 },
};
const WON = { app: "piano-fox", version: 1, last: "a", sessions: [{ id: "a", created: 1, updated: 2, played: 2, levels: { "1-01": { stars: {}, done: { listen: "2026-12-29" }, begun: {} } } }] };

let failed = 0;
const tell = (isGood, text) => {
  if (!isGood) failed++;
  console.log(`${isGood ? "ok  " : "BAD "} ${text}`);
};
const page = await openPage({ port: Number(values.port) });
const { run, send } = page;
let script;

/** `storage`: what `persist` answers, "missing", or undefined for the real one of Chrome. */
async function open(size, { agent, touch = agent !== FIREFOX, standalone, storage, isWon = true } = {}) {
  await page.resize(size);
  await send("Emulation.setTouchEmulationEnabled", touch ? { enabled: true, maxTouchPoints: 5 } : { enabled: false });
  await send("Emulation.setUserAgentOverride", { userAgent: agent ?? "" });
  if (script !== undefined) await send("Page.removeScriptToEvaluateOnNewDocument", { identifier: script });
  const made = storage === undefined ? "" : storage === "missing" ? "Object.defineProperty(navigator, 'storage', { value: undefined });"
    : `window.asked = 0; let kept = false; Object.defineProperty(navigator, "storage", { value: { persisted: async () => kept, persist: async () => { asked++; return (kept = ${storage}); } } });`;
  ({ identifier: script } = await send("Page.addScriptToEvaluateOnNewDocument", { source: `${made}${standalone === undefined ? "" : `Object.defineProperty(navigator, "standalone", { value: ${standalone} });`}` }));
  await send("Page.navigate", { url: `${page.address}sounds.html` });
  await wait(0.5);
  await run(`(async () => {
    localStorage.clear();
    await new Promise((resolve) => (indexedDB.deleteDatabase("piano-fox").onsuccess = resolve));
    localStorage.setItem("piano-fox-voice", "off");
    if (${isWon}) localStorage.setItem("piano-fox", ${JSON.stringify(JSON.stringify(WON))});
  })()`);
  await reload();
}
async function reload() {
  await send("Page.navigate", { url: `${page.address}?level=1-01` });
  await must(`document.querySelector(".level .words, .level .level-words")?.textContent`);
  await wait(1);
}
async function must(condition) {
  for (let i = 0; i < 300; i++) {
    if (await run(`!!(${condition})`)) return;
    await wait(0.05);
  }
  throw new Error(`Never came: ${condition}; instead ${await run("document.body.innerText.slice(0, 500)")}`);
}
async function keep(name) {
  if (values.pictures === undefined) return;
  mkdirSync(values.pictures, { recursive: true });
  writeFileSync(join(values.pictures, `${name}.png`), await page.picture());
}
/** In its middle, so it must not be covered. */
async function tap(selector, text = "") {
  const at = await run(`(() => {
    const element = [...document.querySelectorAll(${JSON.stringify(selector)})].find((one) => one.textContent.startsWith(${JSON.stringify(text)}));
    element?.scrollIntoView({ block: "center" });
    const box = element?.getBoundingClientRect();
    return box && { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  })()`);
  if (!at) throw new Error(`There is no ${selector} ${text}`);
  for (const type of ["mousePressed", "mouseReleased"]) await send("Input.dispatchMouseEvent", { type, ...at, button: "left", clickCount: 1 });
  await wait(0.4);
}
const isNoted = () => run(`document.querySelector(".level-home").checkVisibility()`);
/** Anything outside, too small for a finger, or covering another thing of the level. */
const faults = (inside) => run(`(() => {
  const found = [];
  const all = [...document.querySelectorAll(${JSON.stringify(inside)})].filter((one) => one.checkVisibility()).map((one) => [one.className || one.textContent, one.getBoundingClientRect(), one]);
  for (const [name, box, one] of all) {
    if (box.left < -1 || box.right > innerWidth + 1) found.push(name + " is outside");
    if (one.tagName === "BUTTON" && Math.min(box.width, box.height) < 39) found.push(name + " is small");
  }
  if (${inside.includes("level-stop")}) for (const [i, [name, a]] of all.entries()) for (const [other, b] of all.slice(i + 1)) {
    if (a.right - 1 > b.left && b.right - 1 > a.left && a.bottom - 1 > b.top && b.bottom - 1 > a.top) found.push(name + " covers " + other);
    if (a.bottom > innerHeight + 1) found.push(name + " is below");
  }
  return found.join(", ");
})()`);
const HAS_KEPT = `document.querySelector(".backup-kept p")?.textContent`;
async function openBackup() {
  await tap(".level-way");
  await tap(".level-adult button", "The page for parents");
  await solve();
  await must(`document.querySelector(".parents-boxes")`);
  await tap(".parents button", "Back up");
  await must(HAS_KEPT);
}
async function solve() {
  await must(`document.querySelector(".backup-gate")`);
  const answer = await run(`document.querySelector(".backup-gate").textContent.match(/\\d+/g).reduce((a, b) => a * b, 1)`);
  await tap(".backup-gate input");
  await send("Input.insertText", { text: String(answer) });
  await tap(".backup-gate button", "Go on");
}
const kept = () => run(`document.querySelector(".backup-kept p").textContent`);
const isAskShown = () => run(`[...document.querySelectorAll(".backup-kept button")].some((one) => one.textContent.startsWith("Ask") && one.checkVisibility())`);

try {
  for (const [name, size] of Object.entries(SIZES)) {
    await open(size, { agent: name.startsWith("ipad") ? IPAD : IPHONE, standalone: false, storage: false });
    await keep(`${name}-level`);
    const level = await faults(".level-stop, .level-name, .level-words, .level-home, .level-home button, .level-head h1").then((all) => all.split(", ").filter((one) => !/level-home covers|level-stop covers.*level-name|^$/.test(one)).join(", "));
    tell((await isNoted()) && level === "", `${name}: the note is there ${level}`);
    await tap(".level-home button", "What helps");
    await keep(`${name}-home`);
    const home = await faults(".home *");
    tell(home === "", `${name}: the explanation fits ${home}`);
    await run(`document.querySelector(".home .backup-place").scrollTop = 1e6`);
    await keep(`${name}-home-end`);
  }

  await open(SIZES.ipad, { agent: IPAD, standalone: false, storage: false });
  await tap(".level-home button", "What helps");
  await tap(".home button", "Back up");
  await solve();
  await must(HAS_KEPT);
  tell((await kept()).includes("home screen") && !(await isAskShown()), "iPad: the backup tells of the home screen, and does not offer to ask");
  await keep("ipad-backup");
  await tap(".backup-kept button", "How to use");
  await send("Input.dispatchKeyEvent", { type: "keyDown", key: "Escape", code: "Escape" });
  await wait(0.3);
  tell(await run(`document.querySelector(".home") === null && document.querySelector(".backup-kept") !== null`), "Escape closes only what lies on top");
  await tap(".backup-close");
  tell(await run(`document.querySelector(".home") !== null`), "after the backup, the explanation is there again");
  await tap(".home button", "Do not remind");
  await reload();
  tell(!(await isNoted()), "put away for good, also after opening the page anew");
  await open(SIZES.ipad, { agent: IPAD, standalone: false, storage: false });
  await tap(".level-home button:last-child");
  tell(!(await isNoted()), "put away for now");

  for (const [name, how] of Object.entries({
    "from the home screen": { agent: IPHONE, standalone: true }, "before anything is won": { agent: IPHONE, standalone: false, isWon: false },
    "on a Mac": { agent: IPAD, touch: false }, "in Chrome": {}, "in Firefox": { agent: FIREFOX },
  })) {
    await open(SIZES["iphone-upright"], { storage: false, ...how });
    tell(!(await isNoted()) && (await run("asked")) === 0, `${name}: no note, and nothing is asked when the page opens`);
  }

  // "Listen" is left in the midst of it.
  for (const [name, storage, agent, most] of [["yes", true, undefined, 1], ["no", false, undefined, 1], ["Firefox", true, FIREFOX, 0], ["missing", "missing", undefined, 0], ["the real one", undefined, undefined, 0]]) {
    await open(DEVICES.computer, { storage, agent, touch: false });
    for (let i = 0; i < 2; i++) {
      await tap(".level-stop[data-name=listen]");
      await must(`document.querySelector(".level").hidden && document.querySelector(".game:not(.level) .game-buttons button")`);
      await wait(1.5);
      if (storage !== undefined && storage !== "missing") tell((await run("asked")) === Math.min(i, most), `${name}: not asked in the game ${i + 1}`);
      await tap(".game:not(.level) .game-buttons button");
      const leave = await run(`[...document.querySelectorAll(".game:not(.level) .game-choices button")].length`);
      await tap(`.game:not(.level) .game-choices button:nth-child(${leave})`);
      await must(`!document.querySelector(".level").hidden`);
      await wait(0.3);
    }
    if (typeof storage === "boolean") tell((await run("asked")) === most, `${name}: asked ${await run("asked")} times after two games`);
    await openBackup();
    await keep(`computer-backup-${name.replaceAll(" ", "-")}`);
    console.log(`     ${name}: ${await kept()} ${(await isAskShown()) ? "[button]" : ""}`);
    if (await isAskShown()) {
      await tap(".backup-kept button", "Ask");
      console.log(`     after the button: ${await kept()}`);
    }
  }
  const problems = await run("problems");
  tell(problems.length === 0, `no errors ${problems}`);
} catch (error) {
  await keep("failed");
  failed++;
  console.error(error);
} finally {
  await page.close();
}
process.exitCode = failed === 0 ? 0 : 1;
