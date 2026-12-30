// Tries the page for the parents on the built page in Chrome (docs/PARENTS.md):
//
// * tell: what it tells of a new child, of one of a few weeks, and of two on one device
// * do: leaves out a part and a level, undoes it, sets the rhythm; the way to the backup, the levels, the language and "Hello, piano!", and back
// * keys: all of it by the keyboard alone
// * played: a game is played on the keys, with a wrong one, and the page tells of it
// * print: a song as a PDF, with and without fingers, and a long one with two hands
// * look: on all devices, and from right to left: whether anything leaves the screen or is too small for a finger
//
// Usage: npm run build && node tools/game/parents.mjs [tell] [do] [keys] [played] [print] [look] [--port 4413] [--pictures DIRECTORY]

import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { parseArgs } from "node:util";
import { DEVICES, openPage, wait } from "./browser.mjs";
import { player } from "./player.mjs";
import { load } from "../tuning/network.mjs";

const { values, positionals } = parseArgs({ allowPositionals: true, options: { port: { type: "string", default: "4413" }, pictures: { type: "string" } } });
const isWanted = (name) => positionals.length === 0 || positionals.includes(name);
const ALL_TEXTS = (await load("src/texts/en.ts")).default;
const TEXTS = ALL_TEXTS.parents;
let failed = 0;
const tell = (isGood, text) => {
  if (!isGood) failed++;
  console.log(`${isGood ? "ok  " : "BAD "} ${text}`);
};

const DAY = 24 * 3600 * 1000;
const NAMES = ["listen", "ear", "eye", "beat", "phrases", "concert"];
/** As the page writes it: the day where the child lives. */
const dayOf = (age) => {
  const at = new Date(Date.now() - DAY * age);
  return [at.getFullYear(), at.getMonth() + 1, at.getDate()].map((one) => String(one).padStart(2, "0")).join("-");
};
const level = (count, age, more = {}) => ({ stars: count > 4 ? { notes: dayOf(age) } : {}, done: Object.fromEntries(NAMES.slice(0, count).map((name) => [name, dayOf(age)])), begun: {}, ...more });
const phrase = (number, age, mistakes, steady) => ({ phrase: number, day: dayOf(age), mistakes, steady });
const note = (key, first, seconds) => ({ key, day: dayOf(1), first, seconds });
const at = (count, value) => Array(count).fill(value);
/** After a few weeks. It had its morning round, so no card lies over the map. */
const WEEKS = {
  id: "weeks", created: 1, updated: Date.now(), played: Date.now() - DAY, name: "Ana", morning: dayOf(0), dressed: 2,
  days: [[12, 700], [9, 640], [6, 610], [4, 820], [3, 300], [1, 660]].map(([age, seconds]) => ({ day: dayOf(age), seconds })),
  notes: [
    note(60, at(8, 60), at(8, 0.9)), note(62, [62, 64, 62, 62, 64, 62, 62, 62], at(6, 2.4)), note(64, [64, 62, 64, 64, 64, 64, 64, 64], at(7, 2.2)),
    note(65, [65, 67, 65, 67, 65, 65, 65, 65], at(6, 2.8)), note(67, at(8, 67), at(8, 1.3)),
  ],
  levels: {
    ...Object.fromEntries([1, 2, 3, 4, 5, 6].map((number) => [`1-0${number}`, level(6, 20 - 2 * number, { phrases: [phrase(0, 9, 0, 2), phrase(1, 9, 1, 1)] })])),
    "1-05": level(6, 5, { phrases: [phrase(0, 5, 0, 1), phrase(1, 5, 4, 0)] }),
    "1-07": level(4, 1, {
      phrases: [phrase(0, 1, 3, 0)],
      begun: { phrases: { game: "run", on: dayOf(1), state: { rules: { finished: [{ mistakes: 3 }], mistakes: 4, hesitated: 0, stage: "slower", at: "play", heard: [], unsure: 0, forgiven: 0 }, progress: { won: 1, of: 4 } } } },
    }),
  },
};
const NEW = { id: "new", created: 2, updated: 2, coat: { fur: "night", scarf: "pink" }, levels: {} };
const KEYS = { "piano-fox-way": { version: 1, by: "keys", at: Date.now() } };

const page = await openPage({ port: Number(values.port) });
const { run, send } = page;
let device = "computer";
async function keep(name) {
  if (values.pictures === undefined) return;
  mkdirSync(values.pictures, { recursive: true });
  writeFileSync(join(values.pictures, `${name}.png`), await page.picture());
}
async function must(condition, seconds = 30) {
  for (let i = 0; i < 10 * seconds; i++) {
    if (await run(`Boolean(${condition})`).catch(() => false)) return;
    await wait(0.1);
  }
  await keep("failed");
  throw new Error(`Never came: ${condition}; instead ${await run("document.body.innerText.slice(0, 600)")}`);
}
async function use(name) {
  device = name;
  await page.resize(DEVICES[name]);
  await send("Emulation.setTouchEmulationEnabled", { enabled: name !== "computer" });
}
/** `children`: what is stored, and nothing else; without it, all stays. */
async function open(children, { more = {}, query = "" } = {}) {
  await send("Page.navigate", { url: `${page.address}sounds.html` });
  await wait(0.5);
  if (children !== undefined) await run(`(async () => {
    localStorage.clear();
    await new Promise((resolve) => (indexedDB.deleteDatabase("piano-fox").onsuccess = resolve));
    for (const [key, value] of Object.entries(${JSON.stringify({ "piano-fox-voice": "off", ...more })})) localStorage.setItem(key, typeof value === "string" ? value : JSON.stringify(value));
    const sessions = ${JSON.stringify(children)};
    if (sessions.length > 0) localStorage.setItem("piano-fox", JSON.stringify({ app: "piano-fox", version: 1, last: sessions[0].id, sessions }));
  })()`);
  await send("Page.navigate", { url: `${page.address}?language=en${query}` });
  await must(`document.querySelector(".level:not([hidden]) .level-words, .who .words") !== null && ![...document.querySelectorAll(".level-waiting")].some((one) => one.checkVisibility())`);
  await wait(0.6);
}
/** In the middle of it, so it must not be covered. */
async function tap(selector, text = "") {
  const place = await run(`(() => {
    const element = [...document.querySelectorAll(${JSON.stringify(selector)})].find((one) => one.checkVisibility() && one.textContent.includes(${JSON.stringify(text)}));
    if (element === undefined) return undefined;
    element.scrollIntoView({ block: "center" });
    const { left, right, top, bottom } = element.getBoundingClientRect();
    return { x: (left + right) / 2, y: (top + bottom) / 2 };
  })()`);
  if (place === undefined) throw new Error(`There is no ${selector} ${text}`);
  if (device === "computer") for (const type of ["mousePressed", "mouseReleased"]) await send("Input.dispatchMouseEvent", { type, ...place, button: "left", clickCount: 1 });
  else {
    await send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [place] });
    await send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  }
  await wait(0.6);
}
const press = async (key, code = key, text) => {
  await send("Input.dispatchKeyEvent", { type: "keyDown", key, code, windowsVirtualKeyCode: { Tab: 9, Enter: 13, Escape: 27, " ": 32, ArrowDown: 40 }[key], ...(text === undefined ? {} : { text }) });
  await send("Input.dispatchKeyEvent", { type: "keyUp", key, code });
  await wait(0.1);
};
const answer = () => run(`document.querySelector(".backup-gate").textContent.match(/\\d+/g).reduce((a, b) => a * b, 1)`);
const IS_OPEN = `document.querySelector(".parents-boxes")?.checkVisibility()`;
async function openParents(name) {
  await tap(".level-way");
  await tap(".level-adult button", ALL_TEXTS.level.adult.parents);
  await must(`document.querySelector(".backup-gate")`);
  if (name !== undefined) await keep(`${name}-sum`);
  await tap(".backup-gate input");
  await send("Input.insertText", { text: String(await answer()) });
  await tap(".backup-gate button", ALL_TEXTS.backup.gate.goOn);
  await must(IS_OPEN);
  await wait(0.8);
}
const said = () => run(`document.querySelector(".parents")?.innerText`);
const stored = (at = 0) => run(`JSON.parse(localStorage.getItem("piano-fox")).sessions[${at}]`);
const titles = () => run(`[...document.querySelectorAll(".parents h3")].map((one) => one.textContent)`);
const fits = (what) => [what.lately, what.won, what.notes, what.hard].map(({ title }) => title);

async function tells() {
  await use("computer");
  await open([]);
  await openParents("new");
  await keep("new");
  let text = await said();
  tell(text.includes(TEXTS.new) && !(await titles()).some((one) => fits(TEXTS).includes(one)), "a new child: nothing is told, but what an adult can do is there");
  tell((await titles()).join() === [TEXTS.skip, TEXTS.rhythm, TEXTS.print, TEXTS.game].map(({ title }) => title).join(), `its boxes: ${(await titles()).join(", ")}`);

  await open([WEEKS]);
  await openParents();
  await keep("weeks");
  text = await said();
  for (const part of ["Ana", "The last time: yesterday", "on 4 days", "about 40 minutes", "6 levels are won", "read quickly: C4 and G4", "D4 and E4", "F4 and G4", "The run, part 2 of 4"]) tell(text.includes(part), `a child of some weeks: "${part}"`);
  tell((await run(`document.querySelectorAll(".parents-phrases li").length`)) === 2 && (await run(`document.querySelectorAll(".parents-score:has(svg)").length`)) === 4, "two hard phrases, and the notes of all of them and of both pairs");
  await run(`document.querySelector(".parents details").open = true`);
  tell((await said()).includes("The meadow, level 5: Go Tell Aunt Rhody"), "the levels which are won have their names");

  await open([WEEKS, NEW]);
  await tap(".who-fox");
  await must(`document.querySelector(".level:not([hidden])")`);
  await wait(0.6);
  await openParents();
  await keep("two");
  await tap(".parents-child", "dark blue");
  text = await said();
  tell(text.includes(TEXTS.new) && !text.includes("yesterday"), "a tap on the other child, and it is about that one");
  await tap(".parents-choices label", TEXTS.rhythm.more);
  tell((await stored(1)).time?.wider === 1.5 && (await stored(0)).time?.wider === undefined, "what is set there belongs to that child alone");
  await tap(".backup-close");
  const { last } = await run(`JSON.parse(localStorage.getItem("piano-fox"))`);
  tell(last === "weeks" && (await run(`document.querySelector(".level-who").getAttribute("aria-label")`)).includes("Ana"), "back in the game, the same child plays as before");
}

async function does() {
  await use("computer");
  await open([WEEKS]);
  const { played } = await stored();
  await tap(".level-way");
  await tap(".level-adult button", ALL_TEXTS.level.adult.parents);
  await tap(".backup-gate input");
  await send("Input.insertText", { text: "12" });
  tell(await run(`document.querySelector(".backup-gate .backup-plain").disabled`), "without the sum, one gets no further");
  await tap(".backup-close");
  await openParents();

  await tap(".parents-skip button", TEXTS.skip.skipPart);
  let child = await stored();
  tell(child.levels["1-07"].begun.phrases.state.progress.won === 2 && child.levels["1-07"].stars.notes === undefined, "a part is left out");
  tell((await said()).includes("part 3 of 4") && (await run("document.activeElement.textContent")) === TEXTS.skip.partSkipped, "that is told, and has the focus");
  await keep("skipped");
  for (let i = 0; i < 2; i++) await tap(".parents-skip button", TEXTS.skip.skipPart);
  child = await stored();
  tell(child.levels["1-07"].begun.phrases === undefined && child.levels["1-07"].done.phrases === dayOf(0) && child.levels["1-07"].stars.notes === undefined, "after the last part, the game is over, without a star");
  tell(child.played === played, "none of it counts as playing");
  const next = () => run(`[...document.querySelectorAll(".parents-skip p")].at(-1).textContent`);
  const before = await next();
  await tap(".parents-skip button", TEXTS.skip.skipLevel);
  tell((await stored()).opened !== undefined && (await next()) !== before, `a level is left out: ${before} → ${await next()}`);
  await tap(".parents-told button", TEXTS.skip.undo);
  tell((await stored()).opened === undefined && (await next()) === before, "and that is undone");
  await tap(".parents-choices label", TEXTS.rhythm.most);
  tell((await stored()).time.wider === 2, "the rhythm is more patient");

  await tap(".parents button", TEXTS.game.backup);
  tell(await run(`document.querySelector(".backup-both") !== null && !document.querySelector(".parents").checkVisibility()`), "the backup opens without another sum");
  await press("Escape");
  await wait(0.4);
  tell(await run(`${IS_OPEN} && document.querySelector(".backup-both") === null && document.activeElement.textContent === ${JSON.stringify(TEXTS.game.backup)}`), "Escape leads back to the page, to the same button");
  await tap(".parents button", ALL_TEXTS.level.adult.piano);
  await must(`document.querySelector(".hello") !== null`);
  await wait(1);
  await keep("hello");
  tell(true, "“Hello, piano!” comes again");
  await run(`document.querySelector(".hello .game-buttons button").click()`);
  await must(`document.querySelector(".level:not([hidden])") && document.querySelector(".hello") === null`);
  await openParents();
  await tap(".parents button", ALL_TEXTS.level.adult.open);
  tell(await run(`document.querySelector(".map-done")?.checkVisibility() && document.querySelector(".parents") === null`), "the way to the levels leads to the map, where an adult taps one");
  await press("Escape");
  await openParents();
  await press("Escape");
  await wait(0.4);
  tell(await run(`document.querySelector(".level:not([hidden])") !== null && document.querySelector(".parents") === null`), "Escape leads back to the game");
}

async function byKeys() {
  await use("computer");
  await open([WEEKS, NEW]);
  await tap(".who-fox");
  await wait(1);
  await tap(".level-way");
  await tap(".level-adult button", ALL_TEXTS.level.adult.parents);
  const until = async (condition, most = 40) => {
    for (let i = 0; i < most; i++) {
      await press("Tab");
      if (await run(`Boolean(${condition})`)) return true;
    }
    return false;
  };
  tell(await until(`document.activeElement.matches(".backup-gate input")`), "Tab leads to the sum");
  await send("Input.insertText", { text: String(await answer()) });
  await press("Enter", "Enter", "\r");
  await must(IS_OPEN);
  await wait(0.6);
  const seen = [];
  for (let i = 0; i < 40; i++) {
    await press("Tab");
    const one = await run(`(() => { const one = document.activeElement; if (one === document.body) return undefined; const { top, bottom } = one.getBoundingClientRect(); return { name: one.getAttribute("aria-label") ?? one.labels?.[0]?.textContent.slice(0, 40) ?? one.textContent, isIn: one.closest(".parents") !== null, isSeen: bottom > 0 && top < innerHeight, ring: getComputedStyle(one).outlineStyle }; })()`);
    if (one === undefined) break;
    seen.push(one);
  }
  console.log(`     ${seen.map(({ name }) => name).join(" | ")}`);
  tell(seen.length > 10 && seen.every(({ isIn, isSeen, ring }) => isIn && isSeen && ring !== "none"), "Tab goes through all of it, and one sees where one is");
  const counted = await run(`document.querySelectorAll(".parents :is(button, select, summary, input[type=checkbox])").length + 1`);
  tell(new Set(seen.map(({ name }) => name)).size >= counted - 1, `nothing is left out: ${seen.length} stops for ${counted} things`);
  const names = await run(`[...document.querySelectorAll(".parents :is(button, select, input, summary)")].filter((one) => (one.getAttribute("aria-label") ?? one.labels?.[0]?.textContent ?? one.textContent).trim() === "").length`);
  tell(names === 0, "all have a name for a screen reader");
}

async function plays() {
  await use("computer");
  const { identifier } = await send("Page.addScriptToEvaluateOnNewDocument", { source: `(${player})()` });
  await open([{ ...NEW, id: "c0", levels: { "1-01": level(2, 1) } }], { more: KEYS, query: "&watch&level=1-01" });
  // Every seventh time another key first, to the end: of each note, only the last eight times are kept.
  await run(`window.plan = Object.fromEntries(Array.from({ length: 60 }, (_, i) => [7 * i + 2, { wrong: 2 }]))`);
  await tap('[data-name="eye"]');
  // With so many mistakes, the game may end in the question what now, instead of being won.
  const BREAK = `[...document.querySelectorAll("button")].find((one) => one.checkVisibility() && one.textContent.includes("☕"))`;
  await must(`${BREAK} || JSON.parse(localStorage.getItem("piano-fox")).sessions[0].levels["1-01"].done.eye !== undefined`, 240);
  await wait(1);
  if (await run(`Boolean(${BREAK})`)) {
    await run(`${BREAK}.click()`);
    await wait(1);
    await tap("button", "Leave");
  }
  await must(`document.querySelector(".level:not([hidden])")`);
  await wait(1);
  const { notes = [], days = [] } = await stored();
  tell(notes.length === 3 && notes.every(({ first, seconds }) => first.length > 0 && seconds.length <= first.length), `a game was played, and its notes are kept: ${JSON.stringify(notes)}`);
  tell(notes.some(({ key, first }) => first.some((one) => one !== key)), "also which one was struck for another");
  tell(days.length === 1 && days[0].day === dayOf(0) && days[0].seconds > 10, `and how long: ${JSON.stringify(days)}`);
  await openParents();
  await keep("played");
  tell((await said()).includes("on 1 day"), "the page tells of it");
  await send("Page.removeScriptToEvaluateOnNewDocument", { identifier });
}

async function prints() {
  await use("computer");
  await open([WEEKS]);
  await openParents();
  await run(`window.asked = 0; window.print = () => void window.asked++`);
  for (const [level, fingers] of [["1-01", true], ["1-05", false], ["5-10", true]]) {
    await run(`(() => { const select = document.querySelector(".parents-song select"); select.value = ${JSON.stringify(level)}; document.querySelector(".parents-check input").checked = ${fingers}; })()`);
    await tap(".parents button", TEXTS.print.button);
    const paper = await run(`(() => { const paper = document.querySelector(".paper"); return { text: paper.textContent, lines: paper.querySelectorAll("svg").length, tooWide: [...paper.querySelectorAll("svg")].filter((one) => Number(one.getAttribute("width")) > 681).length, isSeen: paper.checkVisibility({ visibilityProperty: true }) }; })()`);
    const { data } = await send("Page.printToPDF", { preferCSSPageSize: true, paperWidth: 8.27, paperHeight: 11.69 });
    const pdf = Buffer.from(data, "base64");
    const pages = (pdf.toString("latin1").match(/\/Type\s*\/Page\b/g) ?? []).length;
    if (values.pictures !== undefined) writeFileSync(join(values.pictures, `print-${level}.pdf`), pdf);
    tell(paper.text.includes("Source: ") && paper.lines > 0 && paper.tooWide === 0 && !paper.isSeen, `${level} on paper: ${paper.lines} lines, ${pages} pages, ${paper.tooWide} too wide; not seen on the screen`);
  }
  tell((await run("window.asked")) === 3 && (await run(`document.querySelectorAll(".paper").length`)) === 1, "each asks the browser once");
  await tap(".backup-close");
  tell(await run(`document.querySelector(".paper") === null`), "nothing of it is left");
}

/** What leaves the screen to the side, is cut off, or is too small for a finger. */
const wrong = () => run(`(() => {
  const found = [];
  const place = document.querySelector(".parents .backup-place");
  if (place.scrollWidth > place.clientWidth + 1) found.push("scrolls sideways by " + (place.scrollWidth - place.clientWidth));
  for (const one of document.querySelectorAll(".parents :is(h2, h3, p, li, label, button, select, summary, svg, .backup-box)")) {
    if (!one.checkVisibility()) continue;
    const { left, right, width, height } = one.getBoundingClientRect();
    const name = one.tagName + " " + one.textContent.slice(0, 25);
    if (left < -0.5 || right > innerWidth + 0.5) found.push(name + " outside");
    if (one.matches("button, select, summary, label:has([type])") && Math.min(width, height) < 43) found.push(name + " only " + Math.round(Math.min(width, height)));
    if (one.scrollWidth > one.clientWidth + 1 && one.matches("p, li, button, h3")) found.push(name + " is cut off");
    const box = one.closest(".backup-box")?.getBoundingClientRect();
    if (box !== undefined && (left < box.left - 1 || right > box.right + 1)) found.push(name + " leaves its box");
  }
  return found;
})()`);

async function looks() {
  for (const name of Object.keys(DEVICES)) {
    await use(name);
    await open([WEEKS, NEW]);
    await tap(".who-fox");
    await wait(1);
    await openParents(name);
    await run(`document.querySelector(".parents-credits").open = true`);
    for (const direction of ["ltr", "rtl"]) {
      await run(`document.documentElement.dir = ${JSON.stringify(direction)}`);
      await wait(0.3);
      const found = await wrong();
      tell(found.length === 0, `${name}, ${direction}: ${found.join("; ") || "all has its place"}`);
      const [high, seen] = await run(`(() => { const place = document.querySelector(".parents .backup-place"); return [place.scrollHeight, place.clientHeight]; })()`);
      for (let i = 0; i * (seen - 60) < high && i < 12; i++) {
        await run(`document.querySelector(".parents .backup-place").scrollTop = ${i * (seen - 60)}`);
        await wait(0.2);
        if (direction === "ltr" || i < 2) await keep(`look-${name}-${direction}-${i}`);
      }
    }
  }
}

try {
  for (const [name, what] of Object.entries({ tell: tells, do: does, keys: byKeys, played: plays, print: prints, look: looks })) {
    if (!isWanted(name)) continue;
    await what();
    const problems = await run("window.problems ?? []");
    tell(problems.length === 0, `${name}: no errors in the page ${problems.join("; ")}`);
  }
} finally {
  await page.close();
}
console.log(failed === 0 ? "All is well." : `${failed} are wrong.`);
process.exitCode = failed === 0 ? 0 : 1;
