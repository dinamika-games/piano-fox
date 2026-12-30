// Tries the notebook of the detective on the built page in Chrome (docs/NOTEBOOK.md), on the keys of the computer:
//
// * way: opened from the map and left again; what is closed or empty; a clue; hearing a song with the band; hearts, also with 12 songs, and a new song after them
// * keys: only with Tab, Enter and Escape; and who only claps hears a song at once
// * play: a song played freely to its end, with other keys, without some notes, after a pause, and once more; nothing of it is kept but the time
// * look: a new child, one in the midst of world 2, one who has won all, and one with 12 own songs, on all devices, also from right to left
// * quick: how long it takes to open and to turn a page with all songs won
//
// Usage: npm run build && node tools/game/notebook.mjs [way] [keys] [play] [look] [quick] [--port 4771] [--device computer] [--pictures DIRECTORY]

import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { parseArgs } from "node:util";
import { DEVICES, openPage, wait } from "./browser.mjs";
import { load } from "../tuning/network.mjs";

const { values, positionals } = parseArgs({ allowPositionals: true, options: { port: { type: "string", default: "4771" }, device: { type: "string" }, pictures: { type: "string" } } });
const isWanted = (name) => positionals.length === 0 || positionals.includes(name);
const { LEVELS } = await load("src/music/songs.ts");
const { readSong } = await load("src/music/song.ts");
const { passageOf } = await load("src/judge/passage.ts");
const NAMES_OF_LEVELS = LEVELS.map(({ world, level }) => `${world}-${String(level).padStart(2, "0")}`);
const songOf = (name) => {
  const { file } = LEVELS[NAMES_OF_LEVELS.indexOf(name)];
  return readSong(file, readFileSync(new URL(`../../${file}`, import.meta.url), "utf8"));
};
let failed = 0;
const tell = (isGood, text) => {
  if (!isGood) failed++;
  console.log(`${isGood ? "ok  " : "BAD "} ${text}`);
};

const DAY = "2026-12-28";
const STOPS = ["listen", "ear", "eye", "beat", "phrases", "concert"];
const level = (count, stars = {}) => ({ stars, done: Object.fromEntries(STOPS.slice(0, count).map((name) => [name, DAY])), begun: {} });
const upTo = (last) => Object.fromEntries(NAMES_OF_LEVELS.filter((name) => name <= last).map((name) => [name, level(6, { notes: DAY, beat: DAY })]));
const TUNES = [[60, 62, 64, 65, 67], [67, 65, 64, 62], [60, 64, 67, 72], [72, 71, 69, 67, 65, 64], [64, 64, 65, 67], [69, 67, 65, 64, 62, 60, 62, 64], [48, 55, 60, 64], [60, 60, 67, 67, 69, 69, 67], [62, 66, 69], [65, 69, 72, 69], [71, 67, 62, 67], [60, 72, 60, 72]];
const own = (i, more = {}) => ({ made: 1000 + i, level: "1-08", sharps: 0, beatsPerBar: 4, tempo: 90, question: [{ key: 60, start: 0, length: 4 }, { key: 67, start: 4, length: 4 }], answer: TUNES[i % 12].map((key, at) => ({ key, start: at, length: 1 })), ...more });
const TWELVE = Array.from({ length: 12 }, (_, i) => own(i));
/** It has had its morning round, so no card lies over the map. The page and this tool are on the same computer. */
const now = new Date();
const TODAY = [now.getFullYear(), now.getMonth() + 1, now.getDate()].map((one) => String(one).padStart(2, "0")).join("-");
const child = (levels, more = {}) => ({ id: "c0", created: 1, updated: 1, played: Date.now(), morning: TODAY, levels, ...more });
const CHILDREN = { new: child({}), "world 2": child(upTo("2-05")), all: child(upTo("5-10")), "own songs": child(upTo("2-05"), { songs: TWELVE.map((song, i) => (i % 3 === 0 ? { ...song, heart: { on: true, changed: 5 } } : song)) }) };

/** Runs in the page before all else: strikes a key of the piano on the keys of the computer. */
function keyboard() {
  const PLACES = "KeyA KeyW KeyS KeyE KeyD KeyF KeyT KeyG KeyY KeyH KeyU KeyJ KeyK KeyO KeyL KeyP Semicolon Quote".split(" ");
  const press = (code) => ["keydown", "keyup"].forEach((type) => dispatchEvent(new KeyboardEvent(type, { code })));
  window.strike = (keys) => {
    let left = 36;
    for (let i = 0; i < 3; i++) press("ArrowLeft");
    for (const key of keys) {
      for (; key < left; left -= 12) press("ArrowLeft");
      for (; key > left + 17; left += 12) press("ArrowRight");
      press(PLACES[key - left]);
    }
  };
}

const page = await openPage({ port: Number(values.port) });
const { run, send } = page;
let device = "computer";
async function use(name) {
  device = name;
  await page.resize(DEVICES[name]);
  await send("Emulation.setTouchEmulationEnabled", { enabled: name !== "computer" });
}
async function keep(name) {
  if (values.pictures === undefined) return;
  mkdirSync(values.pictures, { recursive: true });
  writeFileSync(join(values.pictures, `${name.replaceAll(" ", "-")}.png`), await page.picture());
}
async function must(condition, seconds = 30) {
  for (let i = 0; i < 20 * seconds; i++) {
    if (await run(`Boolean(${condition})`).catch(() => false)) return;
    await wait(0.05);
  }
  await keep("failed");
  throw new Error(`Never came: ${condition}; instead ${await run("document.body.innerText.slice(0, 400)")}`);
}
async function open(one, by = "keys") {
  await send("Page.navigate", { url: `${page.address}sounds.html` });
  await wait(0.4);
  await run(`(async () => {
    localStorage.clear();
    await new Promise((resolve) => (indexedDB.deleteDatabase("piano-fox").onsuccess = resolve));
    localStorage.setItem("piano-fox-voice", "off");
    localStorage.setItem("piano-fox-way", JSON.stringify({ version: 1, by: "${by}", at: Date.now() }));
    localStorage.setItem("piano-fox", ${JSON.stringify(JSON.stringify({ app: "piano-fox", version: 1, last: "c0", sessions: [one] }))});
  })()`);
  await send("Page.navigate", { url: `${page.address}?language=en&watch` });
  await must(`document.querySelector(".level:not([hidden]) .level-words") !== null && ![...document.querySelectorAll(".level-waiting")].some((one) => one.checkVisibility())`);
  await wait(0.5);
}
/** In the middle of it, so it must not be covered. */
async function tap(selector) {
  await must(`document.querySelector(${JSON.stringify(selector)})?.checkVisibility()`);
  const at = await run(`(() => {
    const element = document.querySelector(${JSON.stringify(selector)});
    element.scrollIntoView({ block: "nearest" });
    const { left, right, top, bottom } = element.getBoundingClientRect();
    return { x: (left + right) / 2, y: (top + bottom) / 2 };
  })()`);
  if (device === "computer") for (const type of ["mousePressed", "mouseReleased"]) await send("Input.dispatchMouseEvent", { type, ...at, button: "left", clickCount: 1 });
  else {
    await send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [at] });
    await send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  }
  await wait(0.3);
}
const press = (code) => run(`window.dispatchEvent(new KeyboardEvent("keydown", { code: ${JSON.stringify(code)} }))`).then(() => wait(0.3));
const view = () => run(`document.querySelector(".level:not([hidden])")?.dataset.view`);
const count = (selector) => run(`document.querySelectorAll(${JSON.stringify(selector)}).length`);
const words = () => run(`document.querySelector(".level-words").textContent.trim()`);
const stored = async () => (await run(`JSON.parse(localStorage.getItem("piano-fox"))`)).sessions[0];
const WON_SONGS = '.notebook-song[data-state="won"]';
const isPlaying = `document.querySelector(".game:not(.level)") !== null && document.querySelector(".game:not(.level) .game-card").hidden`;
const isBack = `document.querySelector(".game:not(.level)") === null && document.querySelector(".level:not([hidden])")?.dataset.view === "notebook"`;
/** Of the small notes which open: which tones have a flower. */
const flowers = () => count(".game:not(.level) .run-flowers > .run-flower");
const leave = async () => {
  await press("Escape");
  await must(`document.querySelectorAll(".game:not(.level) .game-choices button").length > 1`);
  await run(`[...document.querySelectorAll(".game:not(.level) .game-choices button")].at(-1).click()`);
  await must(isBack);
};

async function way() {
  await use(values.device ?? "computer");
  await open(CHILDREN.new);
  await tap(".map-notebook");
  tell(await view() === "notebook" && await count(WON_SONGS) === 0 && await count(".notebook-clue") === 2, "a new child finds two empty places and no song");
  await tap(".notebook-clue");
  tell(await words() === "Not yet!", `an empty place: ${await words()}`);
  await tap('.map-world[data-page="3"]');
  tell(await run(`document.querySelector(".map-world[aria-current]").dataset.page`) === "1", "a closed world stays closed");
  await tap(".level-back");
  tell(await view() === "map", "one tap leads back to the map");

  await open(CHILDREN["world 2"]);
  await tap(".map-notebook");
  tell(await run(`document.querySelector(".map-world[aria-current]").dataset.page`) === "2" && await count(WON_SONGS) === 5 && await count('.notebook-clue[data-state="won"]') === 0, "in the midst of world 2, its page is open, with 5 songs and no clue yet");
  await tap('.map-world[data-page="1"]');
  tell(await count(WON_SONGS) === 10 && await count('.notebook-clue[data-state="won"]') === 2, "world 1 has all");
  await must(`[...document.querySelectorAll(".notebook-title")].every((one) => one.textContent !== "")`);
  await tap(".notebook-clue");
  tell(await run(`document.querySelector(".notebook-large")?.checkVisibility()`), "a clue gets large");
  await press("Escape");
  await tap('[data-level="1-01"]');
  await keep("choice");
  tell(await count(".level-card:not([hidden]) .level-choice button") === 2, "a song asks: hear it, or play it");
  const before = await stored();
  await tap('[data-game="listen"]');
  await must(isPlaying);
  await wait(6);
  await keep("listen");
  const began = Date.now();
  await must(isBack, 90);
  const after = await stored();
  tell(JSON.stringify(after.levels) === JSON.stringify(before.levels), `heard once with the band, then back (${Math.round((Date.now() - began) / 1000 + 6)} s), and no level has changed`);
  tell(await run(`document.querySelector(".map-world[aria-current]").dataset.page`) === "1", "the same page is open");

  await open(child(upTo("2-05"), { songs: TWELVE }));
  await tap(".map-notebook");
  await tap('.map-world[data-page="own"]');
  tell(await count(".notebook-own") === 12, "all 12 own songs are there");
  for (let i = 12; i >= 1; i--) await tap(`.notebook-own:nth-child(${i}) .notebook-heart`);
  tell(await count('.notebook-heart[aria-pressed="true"]') === 11 && (await stored()).songs.filter(({ heart }) => heart?.on).length === 11, "11 can have a heart");
  tell(await count(".notebook-shakes") === 11, "for the last one, the other hearts shake");
  await keep("hearts");
  await tap(`.notebook-own:nth-child(12) .notebook-heart`);
  tell(await count('.notebook-heart[aria-pressed="true"]') === 10, "a heart can be taken away");
  await tap(".notebook-own:nth-child(1) .notebook-song");
  await tap('[data-game="listen"]');
  await must(isPlaying);
  await must(isBack, 60);
  tell(true, "an own song was heard to its end");
  await tap(".notebook-own:nth-child(1) .notebook-song");
  await tap('[data-game="run"]');
  await must(isPlaying);
  for (const key of [60, 67, ...TUNES[11]]) {
    await run(`strike([${key}])`);
    await wait(0.4);
  }
  tell(await flowers() === 6, `an own song was played: ${await flowers()} flowers`);
  await leave();
  // In the game itself, the same songs with the same hearts.
  await tap(".level-back");
  await tap('.map-world[data-world="1"]');
  await tap('[data-level="1-08"]');
  await must(`document.querySelector('[data-name="extra"]')?.checkVisibility()`);
  await tap('[data-name="extra"]');
  await must(`document.querySelector(".ownsong-card")?.checkVisibility()`);
  tell(await count(".ownsong-older") === 12 && await count(".ownsong-heart") === 10, "the game shows the same 12 songs and 10 hearts");
  await keep("hearts-in-the-game");
}

/** Only with the keys Tab, Enter and Escape; and who only claps. */
async function keys() {
  await use("computer");
  await open(CHILDREN.all);
  const real = async (key, code) => {
    for (const type of ["keyDown", "keyUp"]) await send("Input.dispatchKeyEvent", { type, key, code: key, windowsVirtualKeyCode: code, ...(key === "Enter" && type === "keyDown" ? { text: "\r" } : {}) });
    await wait(0.05);
  };
  const goTo = async (selector) => {
    for (let i = 0; i < 60; i++) {
      if (await run(`document.activeElement?.matches(${JSON.stringify(selector)}) ?? false`)) return true;
      await real("Tab", 9);
    }
    return false;
  };
  tell(await goTo(".map-notebook"), "Tab reaches the notebook");
  await real("Enter", 13);
  await wait(0.3);
  tell(await view() === "notebook", "Enter opens it");
  tell(await goTo('[data-level="5-02"]'), "Tab reaches a song");
  await must(`document.querySelector('[data-level="5-02"] .notebook-title').textContent !== ""`);
  await real("Enter", 13);
  await wait(0.3);
  tell(await count(".level-card:not([hidden]) .level-choice button") === 2, "Enter opens it");
  await real("Escape", 27);
  await wait(0.3);
  tell(await count(".level-card:not([hidden])") === 0 && await view() === "notebook", "Escape closes only the choice");
  await real("Escape", 27);
  await wait(0.3);
  console.log(`     Escape once more leads to: ${await view()}`);

  await open(CHILDREN["world 2"], "claps");
  await tap(".map-notebook");
  await must(`document.querySelector('[data-level="2-01"] .notebook-title')?.textContent !== ""`);
  await tap('[data-level="2-01"]');
  await must(isPlaying);
  tell(true, "who only claps hears a song at once");
  await leave();
}

async function play() {
  for (const name of ["1-01", "1-06", "3-10", "5-09"]) {
    await use(values.device ?? (name === "3-10" ? "phone" : name === "1-06" ? "phone-with-bars" : name === "5-09" ? "tablet-upright" : "computer"));
    await open(CHILDREN.all);
    const { songs: _songs, days: _days, played: _played, updated: _updated, ...before } = await stored();
    await tap(".map-notebook");
    await tap(`.map-world[data-page="${name[0]}"]`);
    await must(`document.querySelector('[data-level="${name}"] .notebook-title').textContent !== ""`);
    await tap(`[data-level="${name}"]`);
    await tap('[data-game="run"]');
    await must(isPlaying);
    const song = songOf(name);
    const { notes } = passageOf(song, song.phrases);
    const strike = async ({ keys }, seconds = 0.3) => {
      await run(`strike(${JSON.stringify(keys)})`);
      await wait(seconds);
    };
    const total = notes.reduce((sum, note) => sum + note.notes.length, 0);
    await strike(notes[0], 1.5);
    await run(`strike([${notes[0].keys[0] === 60 ? 61 : 60}])`);
    await wait(0.6);
    tell(await count(".game:not(.level) :is(.heard-note, .run-answers > *)") === 0 && await words() !== "Once more!", `${name}: another key is no mistake`);
    await keep(`play-${name}-begins`);
    const middle = Math.floor(notes.length / 2);
    let hidden = 0;
    for (const note of notes.slice(1, middle)) {
      await strike(note);
      if ((await count(".game:not(.level) .run-flowers > .run-new")) === 0) hidden++;
    }
    tell(hidden === 0, `${name}: each note gets its flower where it stands (${hidden} did not)`);
    await press("Escape");
    await must(`document.querySelectorAll(".game:not(.level) .game-choices button").length > 1`);
    await keep(`play-${name}-pause`);
    await run(`document.querySelector(".game:not(.level) .game-choices button").click()`);
    await must(isPlaying);
    // One note is left out.
    for (const note of notes.slice(middle + 1, -1)) await strike(note);
    await keep(`play-${name}-late`);
    await strike(notes.at(-1), 0.6);
    const last = await flowers();
    await keep(`play-${name}-end`);
    tell(last > 0 && last <= total, `${name}: played to its last note`);
    await wait(3);
    tell(await flowers() === 0, `${name}: it is open again from the beginning`);
    await strike(notes[0], 0.6);
    tell(await flowers() > 0, `${name}: and can be played once more`);
    await leave();
    const { songs: _s, days: _d, played: _p, updated: _u, ...after } = await stored();
    tell(JSON.stringify(after) === JSON.stringify(before), `${name}: no star, no phrase, no reading has changed`);
  }
}

/** Runs in the page: what lies over something else, outside, is cut off, or is too small for a finger. */
function wrongIn(selector) {
  const wrong = [];
  const all = [...document.querySelectorAll(selector)].filter((one) => one.checkVisibility());
  const nameOf = (one) => `${one.className} ${one.dataset.level ?? one.dataset.clue ?? one.dataset.page ?? ""}`;
  const side = document.querySelector(".notebook-songs");
  // Of the title only its words: upright, its box reaches below the corners.
  const boxOf = (one) => {
    if (one.tagName !== "H1") return one.getBoundingClientRect();
    const words = document.createRange();
    words.selectNodeContents(one);
    return words.getBoundingClientRect();
  };
  for (const [i, one] of all.entries()) {
    const a = boxOf(one);
    const scrolls = side.contains(one) && side.scrollHeight > side.clientHeight + 1;
    if (a.left < -0.5 || a.right > innerWidth + 0.5 || (!scrolls && (a.top < -0.5 || a.bottom > innerHeight + 0.5))) wrong.push(`${nameOf(one)} outside`);
    if (one.tagName === "BUTTON" && Math.min(a.width, a.height) < 43) wrong.push(`${nameOf(one)} only ${Math.round(Math.min(a.width, a.height))} pixels`);
    for (const other of all.slice(i + 1)) {
      if (one.contains(other) || other.contains(one) || one.parentElement === other.parentElement && one.parentElement.className === "notebook-own" || (scrolls && !side.contains(other))) continue;
      const b = boxOf(other);
      if (a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1) wrong.push(`${nameOf(one)} over ${nameOf(other)}`);
    }
  }
  if (side.scrollHeight > side.clientHeight + 1) wrong.push(`(scrolls: ${side.scrollHeight} in ${side.clientHeight})`);
  return wrong;
}
async function look() {
  const inBook = ".level-back, .level-way, .notebook-head h1, .map-world, .notebook-clue, .notebook-song, .notebook-heart, .level-words";
  for (const name of values.device === undefined ? Object.keys(DEVICES) : [values.device]) {
    await use(name);
    for (const [who, one] of Object.entries(CHILDREN)) {
      await open(one);
      if (who === "all" || who === "new") await keep(`map-${who}-${name}`);
      const onMap = await run(`(() => { const all = [...document.querySelectorAll(".level-who, .level-way, .level-globe, .level-head h1, .map-world, .map-notebook, .map-stop")].filter((one) => one.checkVisibility()).map((one) => [one.className, one.getBoundingClientRect()]); return all.flatMap(([n, a], i) => all.slice(i + 1).filter(([, b]) => a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1).map(([m]) => n + " over " + m)).filter((text) => !/map-stop.*map-stop/.test(text)); })()`);
      tell(onMap.length === 0, `${name}, ${who}: the map ${onMap.join("; ")}`);
      await tap(".map-notebook");
      if (who === "own songs") await tap('.map-world[data-page="own"]');
      await must(`[...document.querySelectorAll(".notebook-title")].every((one) => one.textContent !== "")`);
      for (const world of who === "all" ? [1, 2, 3, 4, 5] : [0]) {
        if (world > 0) {
          await tap(`.map-world[data-page="${world}"]`);
          await must(`[...document.querySelectorAll(".notebook-title")].every((one) => one.textContent !== "")`);
        }
        await wait(0.3);
        const wrong = await run(`(${wrongIn})(${JSON.stringify(inBook)})`);
        tell(wrong.every((text) => text.startsWith("(")), `${name}, ${who}${world > 0 ? `, page ${world}` : ""} ${wrong.join("; ")}`);
        await keep(`${who}${world > 0 ? `-${world}` : ""}-${name}`);
      }
      if (who === "world 2" || who === "own songs") {
        await run(`document.documentElement.dir = "rtl"`);
        await wait(0.3);
        const wrong = await run(`(${wrongIn})(${JSON.stringify(inBook)})`);
        tell(wrong.every((text) => text.startsWith("(")), `${name}, ${who}, from right to left ${wrong.join("; ")}`);
        await keep(`${who}-${name}-rtl`);
      }
      if (who === "all") {
        await tap(".notebook-clue:last-child");
        await keep(`clue-${name}`);
        await press("Escape");
        await tap(WON_SONGS);
        await keep(`choice-${name}`);
      }
    }
  }
}

/** Until the page is drawn, with a processor which is six times as slow. */
async function quick() {
  await use("phone");
  await open(child(upTo("5-10"), { songs: TWELVE }));
  await send("Emulation.setCPUThrottlingRate", { rate: 6 });
  const time = (selector) => run(`(async () => {
    const from = performance.now();
    document.querySelector(${JSON.stringify(selector)}).click();
    await new Promise((resolve) => requestAnimationFrame(() => setTimeout(resolve)));
    const shown = performance.now() - from;
    while (![...document.querySelectorAll(".notebook-title")].every((one) => one.textContent !== "")) await new Promise((resolve) => setTimeout(resolve, 5));
    return [Math.round(shown), Math.round(performance.now() - from)];
  })()`);
  const [first, all] = await time(".map-notebook");
  tell(first < 1000, `opened after ${first} ms, with all titles after ${all} ms`);
  for (const to of ["1", "3", "4", "own", "2"]) {
    const [shown, titles] = await time(`.map-world[data-page="${to}"]`);
    tell(shown < 1000, `page ${to} after ${shown} ms, with all titles after ${titles} ms`);
  }
  await send("Emulation.setCPUThrottlingRate", { rate: 1 });
}

try {
  await send("Page.addScriptToEvaluateOnNewDocument", { source: `(${keyboard})()` });
  for (const [name, what] of Object.entries({ way, keys, play, look, quick })) if (isWanted(name)) await what();
  const problems = await run("window.problems ?? []");
  tell(problems.length === 0, `no errors in the page: ${problems.join("; ")}`);
} finally {
  await page.close();
}
if (failed > 0) {
  console.log(`${failed} went wrong.`);
  process.exitCode = 1;
}
