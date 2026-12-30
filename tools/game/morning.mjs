// Tries the morning round and the yawn of the fox on the built page in Chrome, with a moved clock (docs/SESSIONS.md):
//
// * round: offered or not, left out by one tap, played on the keys of the computer, with one phrase wrong; not again on that day, but some days later
// * break: after ten minutes, only when a game is closed; "Go on" and "A break"; not again soon
// * look: both cards and the round on all devices
//
// Usage: npm run build && node tools/game/morning.mjs [round] [break] [look] [--port 4412] [--pictures DIRECTORY]

import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { parseArgs } from "node:util";
import { DEVICES, openPage, wait } from "./browser.mjs";
import { player } from "./player.mjs";
import { load } from "../tuning/network.mjs";

const { values, positionals } = parseArgs({ allowPositionals: true, options: { port: { type: "string", default: "4412" }, pictures: { type: "string" } } });
const isWanted = (name) => positionals.length === 0 || positionals.includes(name);
const TEXTS = (await load("src/texts/en.ts")).default;
let failed = 0;
const tell = (isGood, text) => {
  if (!isGood) failed++;
  console.log(`${isGood ? "ok  " : "BAD "} ${text}`);
};

const HOUR = 3600 * 1000;
const NAMES = ["listen", "ear", "eye", "beat", "phrases", "concert"];
/** As the page writes it: the day where the child lives. */
const dayOf = (days) => {
  const at = new Date(Date.now() + 24 * HOUR * days);
  return [at.getFullYear(), at.getMonth() + 1, at.getDate()].map((one) => String(one).padStart(2, "0")).join("-");
};
const level = (count, age, stars = ["notes", "beat"]) => ({ stars: Object.fromEntries(stars.map((name) => [name, dayOf(-age)])), done: Object.fromEntries(NAMES.slice(0, count).map((name) => [name, dayOf(-age)])), begun: {} });
const LEVELS = { "1-01": level(6, 9), "1-02": level(6, 7), "1-03": level(6, 5), "1-04": level(1, 0, []) };
const child = (levels = LEVELS, more = {}) => ({ id: "c0", created: 1, updated: 1, played: 1, levels, ...more });
const way = (by) => ({ "piano-fox-way": { version: 1, by, at: Date.now() } });
const KEYS = way("keys");
const sat = (seconds, at = Date.now()) => ({ "piano-fox-sitting": { version: 1, children: { c0: { seconds, at } } } });

/** Runs in the page before all else: the clock goes on by so many milliseconds as `sessionStorage.moved` says. */
function moveClock() {
  const real = Date;
  const moved = () => Number(sessionStorage.getItem("moved") ?? 0);
  window.Date = class extends real {
    constructor(...all) {
      if (all.length === 0) super(real.now() + moved());
      else super(...all);
    }
    static now() {
      return real.now() + moved();
    }
  };
}

const CARD = `document.querySelector(".level:not([hidden]) .level-card:not([hidden]), .level-card:not([hidden])")`;
const ROUND = "[data-round]";
const OFFERS = `document.querySelector("${ROUND}")?.checkVisibility()`;
const YAWNS = `document.querySelector(".break-fox")?.checkVisibility()`;

const page = await openPage({ port: Number(values.port) });
const { run, send } = page;
let device = "computer";
async function must(condition, seconds = 30) {
  for (let i = 0; i < 10 * seconds; i++) {
    if (await run(`Boolean(${condition})`).catch(() => false)) return;
    await wait(0.1);
  }
  await keep("failed");
  throw new Error(`Never came: ${condition}; instead ${await run("document.body.innerText.slice(0, 400)")}`);
}
async function keep(name) {
  if (values.pictures === undefined) return;
  mkdirSync(values.pictures, { recursive: true });
  writeFileSync(join(values.pictures, `${name}.png`), await page.picture());
}
async function use(name) {
  device = name;
  await page.resize(DEVICES[name]);
  await send("Emulation.setTouchEmulationEnabled", { enabled: name !== "computer" });
}
/** `children`: what is stored, and nothing else; without it, all stays. `days`: how far the clock is moved. */
async function open({ children, more = {}, days = 0, query = "" }) {
  await send("Page.navigate", { url: `${page.address}sounds.html` });
  await wait(0.4);
  await run(`sessionStorage.setItem("moved", ${days * 24 * HOUR})`);
  if (children !== undefined) await run(`(async () => {
    localStorage.clear();
    await new Promise((resolve) => (indexedDB.deleteDatabase("piano-fox").onsuccess = resolve));
    for (const [key, value] of Object.entries(${JSON.stringify({ "piano-fox-voice": "off", ...more })})) localStorage.setItem(key, typeof value === "string" ? value : JSON.stringify(value));
    localStorage.setItem("piano-fox", JSON.stringify({ app: "piano-fox", version: 1, last: "c0", sessions: ${JSON.stringify(children)} }));
  })()`);
  await send("Page.navigate", { url: `${page.address}?language=en${query}` });
  await must(`document.querySelector(".level:not([hidden]) .level-words, .who .words") !== null && ![...document.querySelectorAll(".level-waiting")].some((one) => one.checkVisibility())`);
  await wait(1.5);
}
/** In the middle of it, so it must not be covered. */
async function tap(selector) {
  await must(`document.querySelector(${JSON.stringify(selector)})?.checkVisibility()`);
  const at = await run(`(() => { const { left, right, top, bottom } = document.querySelector(${JSON.stringify(selector)}).getBoundingClientRect(); return { x: (left + right) / 2, y: (top + bottom) / 2 }; })()`);
  if (device === "computer") for (const type of ["mousePressed", "mouseReleased"]) await send("Input.dispatchMouseEvent", { type, ...at, button: "left", clickCount: 1 });
  else {
    await send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [at] });
    await send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  }
  await wait(0.6);
}
const stored = async () => (await run(`JSON.parse(localStorage.getItem("piano-fox"))`)).sessions[0];
const seconds = () => run(`JSON.parse(localStorage.getItem("piano-fox-sitting"))?.children.c0?.seconds`);
const is = (what) => run(`Boolean(${what})`);
const wordsOnCard = () => run(`${CARD}?.querySelector("h2")?.textContent`);
/** What lies outside, over something else, or is too small for a finger. */
const wrongIn = (selector) => run(`(() => {
  const wrong = [];
  const all = [...document.querySelectorAll(${JSON.stringify(selector)})].filter((one) => one.checkVisibility());
  for (const [i, one] of all.entries()) {
    const a = one.getBoundingClientRect();
    const name = one.className || one.textContent;
    if (a.left < -0.5 || a.right > innerWidth + 0.5 || a.top < -0.5 || a.bottom > innerHeight + 0.5) wrong.push(name + " outside");
    if (one.tagName === "BUTTON" && Math.min(a.width, a.height) < 43) wrong.push(name + " too small");
    for (const other of all.slice(i + 1)) {
      const b = other.getBoundingClientRect();
      if (!one.contains(other) && !other.contains(one) && a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1) wrong.push(name + " over " + (other.className || other.textContent));
    }
  }
  return wrong;
})()`);
/** Over the round: it greets only before noon. */
const wordsAt = (days) => TEXTS.says[new Date(Date.now() + 24 * HOUR * days).getHours() < 12 ? "morning" : "tap"];
const ON_CARD = ".level-card:not([hidden]) :is(h2, button, .break-fox)";

async function round() {
  await use("computer");
  for (const [text, children, more] of [
    ["a new child", [child({})], KEYS],
    ["a child in its first level", [child({ "1-01": level(4, 3, []) })], KEYS],
    ["a child who won the first level yesterday", [child({ "1-01": level(6, 1) })], KEYS],
    ["who only claps", [child()], way("claps")],
    ["who has played just now", [child()], { ...KEYS, ...sat(100) }],
    ["who had it today already", [child(LEVELS, { morning: dayOf(0) })], KEYS],
  ]) {
    await open({ children, more });
    tell(!(await is(OFFERS)), `no round for ${text}`);
  }
  await open({ children: [child(), { ...child({}), id: "c1", coat: { fur: "night", scarf: "pink" } }], more: KEYS });
  tell(!(await is(OFFERS)), "with two children, first is asked who plays");

  await open({ children: [child()], more: KEYS });
  tell(await is(OFFERS) && (await wordsOnCard()) === wordsAt(0), `after some days, the round is offered: ${await wordsOnCard()}`);
  await keep("round-offer");
  await open({ children: [child()], more: KEYS, days: 0.5 });
  tell(await is(OFFERS) && (await wordsOnCard()) === wordsAt(0.5), `twelve hours later: ${await wordsOnCard()}`);
  await keep("round-offer-later");
  await open({ children: [child()], more: KEYS });
  await tap(".morning-choice button:last-child");
  tell(!(await is(OFFERS)) && (await stored()).morning === dayOf(0), "one tap leaves it out");
  await tap('[data-level="1-04"]');
  tell(await run(`document.querySelector(".level:not([hidden])").dataset.view`) === "level", "and the child is where it always is");
  await tap(".level-back");
  await open({});
  tell(!(await is(OFFERS)), "not again on that day");
  await open({ days: 1 });
  tell(await is(OFFERS), "the next day, it is there again");
  await run(`dispatchEvent(new KeyboardEvent("keydown", { code: "Escape", key: "Escape" }))`);
  await wait(0.4);
  tell(!(await is(OFFERS)) && (await stored()).morning === dayOf(1), "Escape leaves it out, too");
  // The page stays open for days. How they play holds only for two hours, so they choose the keys once more.
  await run(`localStorage.setItem("piano-fox-way", JSON.stringify({ version: 1, by: "keys", at: Date.now() + ${3 * 24 * HOUR - 24 * HOUR} })); sessionStorage.setItem("moved", ${3 * 24 * HOUR}); document.dispatchEvent(new Event("visibilitychange"))`);
  await wait(1.5);
  tell(await is(OFFERS), "a page which stayed open offers it, when the child comes back to it another day");

  const before = (await stored()).levels;
  // The second phrase goes wrong at both tries: each tone one key too high.
  await run(`(() => { window.gameEvents = []; window.failing = true; })()`);
  const from = Date.now();
  await tap(ROUND);
  await must(`document.querySelector(".game:not(.level)") !== null`);
  await wait(6);
  await keep("round-game");
  let last = 0;
  let finished = 0;
  while (await is(`document.querySelector(".game:not(.level)") !== null`)) {
    if (Date.now() - from > 300_000) throw new Error("The round does not end");
    const { levels } = await stored();
    const count = Object.values(levels).flatMap(({ phrases = [] }) => phrases).filter(({ day }) => day === dayOf(3)).length;
    if (count > last) {
      last = count;
      finished++;
      await run(`(${failing})(${finished === 1})`);
    }
    await wait(0.1);
  }
  const took = (Date.now() - from) / 1000;
  tell(took < 150, `the round took ${took.toFixed(0)} s, ${finished} phrases`);
  await wait(0.5);
  await keep("round-done");
  const after = await stored();
  for (const [name, { stars, done, begun }] of Object.entries(before)) tell(JSON.stringify([stars, done, begun]) === JSON.stringify([after.levels[name].stars, after.levels[name].done, after.levels[name].begun]), `${name} keeps its stars and all which was done`);
  const all = Object.entries(after.levels).flatMap(([name, { phrases = [] }]) => phrases.filter(({ day }) => day === dayOf(3)).map(({ phrase, mistakes, steady }) => `${name}/${phrase}: ${mistakes} mistakes, steady ${steady}`));
  console.log(`     ${all.join("; ")}`);
  tell(all.some((one) => one.endsWith("steady 0")) && all.some((one) => one.endsWith("steady 2")), "the wrong phrase is shaky, the right ones are steadier");
  tell(await run(`document.querySelector(".level-words").textContent`) === TEXTS.says.well, "back on the map, the fox praises the child");
  tell(await seconds() > 15, `the round counts as played: ${await seconds()} s`);
  await open({ days: 3 });
  tell(!(await is(OFFERS)), "not again on the day of the round");
}

/** Runs in the page: from the next note on, all which has a beat is wrong, or right again. Whoever looks for a note finds it. */
function failing(isWrong) {
  const asked = (i) => window.gameEvents.filter(({ event }) => event === "ask")[i];
  window.plan = isWrong ? new Proxy({}, { get: (_, i) => ({ wrong: asked(i)?.due === undefined ? 0 : 1 }) }) : {};
}

/** Opens the next sublevel, plays for a moment, and leaves it. */
async function playShortly() {
  await run(`document.querySelector('.level-stop[data-state="next"][data-name]').click()`);
  await must(`document.querySelector(".game:not(.level)") !== null`);
  await wait(4);
  await keep(`break-${device}-game`);
  tell(!(await is(YAWNS)), "the fox does not yawn in the midst of a game");
  await run(`dispatchEvent(new KeyboardEvent("keydown", { code: "Escape", key: "Escape" }))`);
  await wait(0.5);
  await run(`[...document.querySelectorAll(".game:not(.level) button")].find((one) => one.checkVisibility() && one.textContent === ${JSON.stringify(TEXTS.game.pauses.leave)}).click()`);
  await must(`document.querySelector(".game:not(.level)") === null`);
}
const later = { ...LEVELS, "1-04": level(1, 0, []) };

async function rest() {
  await use("computer");
  const atLevel = { children: [child(later, { morning: dayOf(0) })], query: "&level=1-04" };
  await open({ ...atLevel, more: { ...KEYS, ...sat(300) } });
  await playShortly();
  await wait(4);
  tell(!(await is(YAWNS)), "after five minutes, nobody yawns");
  await open({ ...atLevel, more: { ...KEYS, ...sat(601) } });
  await wait(4);
  tell(!(await is(YAWNS)), "nor when only the page is opened");
  await playShortly();
  tell(!(await is(YAWNS)), "first, the fox comes back");
  await must(YAWNS, 8);
  tell((await wordsOnCard()) === TEXTS.says.pause, `after ten minutes, the fox yawns: ${await wordsOnCard()}`);
  await wait(1.5);
  await keep("break-computer");
  await tap('.break [data-choice="goOn"]');
  tell(!(await is(YAWNS)) && (await seconds()) < 5, `one tap goes on, and the time begins anew: ${await seconds()} s`);
  await playShortly();
  await wait(4);
  tell(!(await is(YAWNS)), "it does not ask again after the next game");
  await open({ ...atLevel, more: { ...KEYS, ...sat(601) } });
  await playShortly();
  await tap('.break [data-choice="rest"]');
  tell((await run(`${CARD}.getAttribute("aria-label")`)) === TEXTS.game.paused && (await is(`document.querySelector(".break-moon")`)) && (await run(`document.querySelectorAll(".break button").length`)) === 1, "a break: the fox and one button to go on");
  await keep("break-computer-rest");
  await tap('.break [data-choice="goOn"]');
  tell(!(await is(YAWNS)), "and one tap goes on");
}

async function look() {
  for (const name of Object.keys(DEVICES)) {
    await use(name);
    await open({ children: [child()], more: KEYS });
    await must(OFFERS);
    let wrong = await wrongIn(ON_CARD);
    tell(wrong.length === 0, `${name}: the round is offered ${wrong.join("; ")}`);
    await keep(`look-${name}-offer`);
    await run(`window.gameEvents = undefined`);
    await tap(ROUND);
    await must(`document.querySelector(".game:not(.level)") !== null`);
    await wait(5);
    await keep(`look-${name}-round`);
    await open({ children: [child(later, { morning: dayOf(0) })], query: "&level=1-04", more: { ...KEYS, ...sat(601) } });
    await playShortly();
    await must(YAWNS, 8);
    await wait(1.6);
    wrong = await wrongIn(ON_CARD);
    tell(wrong.length === 0, `${name}: the fox yawns ${wrong.join("; ")}`);
    await keep(`look-${name}-yawn`);
    await tap('.break [data-choice="rest"]');
    wrong = await wrongIn(ON_CARD);
    tell(wrong.length === 0, `${name}: the break ${wrong.join("; ")}`);
    await keep(`look-${name}-rest`);
  }
}

try {
  await send("Page.addScriptToEvaluateOnNewDocument", { source: `(${moveClock})(); (${player})();` });
  if (isWanted("round")) await round();
  if (isWanted("break")) await rest();
  if (isWanted("look")) await look();
  const problems = await run("window.problems ?? []");
  tell(problems.length === 0, `no errors in the page: ${problems.join("; ")}`);
} finally {
  await page.close();
}
if (failed > 0) {
  console.log(`${failed} failed`);
  process.exitCode = 1;
}
