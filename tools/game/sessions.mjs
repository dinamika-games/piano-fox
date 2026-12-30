// Several children on one device, on the built page in Chrome (docs/SESSIONS.md):
//
// * turns: what the first version had stored is the first child's; a second one comes, both play in turn with other claps and another fox,
//   the page is opened anew, one is deleted. The microphone is not tried here: only whose loudness is found
// * gone: a deleted child stays away: opened anew, Chrome killed right after it, only localStorage cleared. And nothing of it is left in either copy
// * look: is anything covered, outside or too small, on all devices? With one to nine children
//
// Usage: npm run build && node tools/game/sessions.mjs [turns] [gone] [look] [--port 4395] [--device phone] [--pictures DIRECTORY]

import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { loadavg, tmpdir } from "node:os";
import { join } from "node:path";
import { isDeepStrictEqual, parseArgs } from "node:util";
import { DEVICES, openPage, showFor, wait } from "./browser.mjs";

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: { port: { type: "string", default: "4395" }, device: { type: "string" }, pictures: { type: "string" } },
});
const isWanted = (name) => positionals.length === 0 || positionals.includes(name);
let failed = 0;
const tell = (isGood, text) => {
  if (!isGood) failed++;
  console.log(`${isGood ? "ok  " : "BAD "} ${text}; load ${loadavg()[0].toFixed(1)}`);
};

const profile = mkdtempSync(join(tmpdir(), "piano-fox-sessions-"));
const start = () => openPage({ port: Number(values.port), chrome: [`--user-data-dir=${profile}`] });
let page = await start();
const run = (...what) => page.run(...what);
const send = (...what) => page.send(...what);
let device = "computer";

async function use(name) {
  device = name;
  await page.resize(DEVICES[name]);
  await send("Emulation.setTouchEmulationEnabled", { enabled: name !== "computer" });
}
/** `stored`: all in localStorage; without it, what is there stays. */
async function open(stored) {
  await send("Page.navigate", { url: "about:blank" });
  await send("Page.navigate", { url: `${page.address}?watch` });
  await wait(0.4);
  if (stored !== undefined) {
    await run(`localStorage.clear(); indexedDB.deleteDatabase("piano-fox"); for (const [key, value] of Object.entries(${JSON.stringify(stored)})) localStorage.setItem(key, JSON.stringify(value))`);
    return await open();
  }
  await must(`document.querySelector(".game .words:not([hidden])") !== null`);
  await wait(1.2);
}
async function must(condition, seconds = 20) {
  const isThere = await run(`(async () => {
    for (let i = 0; i < ${20 * seconds}; i++) {
      if (${condition}) return true;
      await new Promise((resolve) => setTimeout(resolve, 50));
    }
    return false;
  })()`);
  if (isThere) return;
  await keep("failed");
  throw new Error(`Never came: ${condition}; instead ${await run("document.body.innerText.slice(0, 400)")}`);
}
async function keep(name) {
  if (values.pictures === undefined) return;
  mkdirSync(values.pictures, { recursive: true });
  writeFileSync(join(values.pictures, `${name}.png`), await page.picture());
}
/** In the middle of it, with the mouse or a finger: so it must not be covered. */
async function tap(selector) {
  await run(showFor(selector));
  const at = await run(`(() => {
    const element = document.querySelector(${JSON.stringify(selector)});
    if (element === null) return undefined;
    element.scrollIntoView({ block: "nearest" });
    const { left, right, top, bottom } = element.getBoundingClientRect();
    return { x: (left + right) / 2, y: (top + bottom) / 2 };
  })()`);
  if (at === undefined) throw new Error(`There is no ${selector}`);
  if (device === "computer") for (const type of ["mousePressed", "mouseReleased"]) await send("Input.dispatchMouseEvent", { type, ...at, button: "left", clickCount: 1 });
  else {
    await send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [at] });
    await send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  }
  await wait(0.5);
}
const write = async (text) => {
  await send("Input.insertText", { text });
  await wait(0.2);
};
const stored = () => run(`JSON.parse(localStorage.getItem("piano-fox"))`);
const isLevel = `document.querySelector(".level:not([hidden])") !== null && document.querySelector(".who, .game:not(.level)") === null`;
const isWho = `document.querySelector(".who .who-foxes") !== null`;
const next = async () => {
  await run(showFor("[data-name]"));
  return await run(`document.querySelector('.level-stop[data-state="next"]')?.dataset.name`);
};
/** The middle colour of the fur of the fox on the level, and that of the scarf, as one sees them: the most frequent ones. */
const foxOn = (selector) => run(`(() => {
  const canvas = document.querySelector(${JSON.stringify(selector)});
  const { data } = canvas.getContext("2d").getImageData(0, 0, canvas.width, canvas.height);
  const counts = new Map();
  for (let i = 0; i < data.length; i += 4) if (data[i + 3] > 250) {
    const key = [data[i], data[i + 1], data[i + 2]].map((value) => value >> 5).join(" ");
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  return [...counts].sort((a, b) => b[1] - a[1]).slice(0, 6).map(([key]) => key).sort().join(", ");
})()`);

const DAY = "2026-12-28";
const levels = (names) => ({ "1-01": { stars: {}, done: Object.fromEntries(names.map((name) => [name, DAY])), begun: {} } });
/** As the version of 2026-12-29 (commit 0fec5aa) wrote it. */
const FIRST_VERSION = {
  "piano-fox": { app: "piano-fox", version: 1, last: "mjr2k1x0", sessions: [{ id: "mjr2k1x0", created: 1767000000000, updated: Date.now() - 26 * 3600 * 1000, time: { wider: 1.5 }, levels: levels(["listen", "ear", "eye"]) }] },
  "piano-fox-piano": { version: 1, cents: -12, certainty: 0.9, level: -20, measuredAt: 1767000000000 },
  "piano-fox-voice": "off",
};

async function turns() {
  // -------------------------------- a new device
  await open({});
  tell((await run(isLevel)) && (await next()) === "listen", "a new child sees the map at once, one tap leads to the first level, and nobody asks it anything");
  await tap("[data-name=listen]");
  await must(`document.querySelector(".game:not(.level)") !== null`);
  tell(true, "its first tap opens the first game");

  // -------------------------------- the first version
  await open(FIRST_VERSION);
  tell((await run(isLevel)) && (await next()) === "beat", `who has played before goes on at the fourth sublevel: ${await next()}`);
  const painted = await foxOn(".level > .game-scene > .game-fox");
  await tap(".level-who");
  await must(isWho);
  await wait(0.5);
  await keep(`turns-${device}-one`);
  tell((await run(`document.querySelectorAll(".who-fox:not(.who-new)").length`)) === 1 && /yesterday|2 days/.test(await run(`document.querySelector(".who-played").textContent`)), `one fox, ${await run(`document.querySelector(".who-played").textContent`)}`);
  await tap(".who-new");
  await wait(0.5);
  await keep(`turns-${device}-new`);
  await tap('[data-choice="fur night"]');
  await tap('[data-choice="scarf pink"]');
  await tap(".who input");
  await write("Ana");
  await keep(`turns-${device}-chosen`);
  await tap(".who-go");
  await must(isLevel);
  await wait(1.5);
  await keep(`turns-${device}-other-level`);
  let all = await stored();
  tell((await next()) === "listen" && all.sessions.length === 2 && all.sessions[1].name === "Ana" && JSON.stringify(all.sessions[1].coat) === '{"fur":"night","scarf":"pink"}', `the second child begins at the first sublevel, as ${JSON.stringify(all.sessions[1])}`);
  const [first] = FIRST_VERSION["piano-fox"].sessions;
  tell(isDeepStrictEqual(all.sessions[0], { ...first, played: first.updated }), "the first child has all it had");
  const dark = await foxOn(".level > .game-scene > .game-fox");
  tell(dark !== painted, `its fox has other colours on the level: ${dark} instead of ${painted}`);
  tell((await run(`localStorage.getItem("piano-fox-piano")`)) === JSON.stringify(FIRST_VERSION["piano-fox-piano"]), "the tuning of the piano holds for both");

  // -------------------------------- it plays
  await tap("[data-name=listen]");
  await must(`(window.gameEvents ?? []).some(({ event }) => event === "ask" || event === "sounds" || event === "begin")`, 30);
  await wait(4);
  await keep(`turns-${device}-game`);
  const inGame = await foxOn(".game:not(.level) .game-fox");
  tell(inGame !== painted && /\b[12] [12] [23]\b/.test(inGame), `the fox in the game is dark, too: ${inGame}`);
  await run(`window.dispatchEvent(new KeyboardEvent("keydown", { code: "Escape", key: "Escape" }))`);
  await wait(0.5);
  await run(`[...document.querySelectorAll(".game:not(.level) .game-choices button")].at(-1).click()`);
  await must(isLevel);
  // Won by hand, as the song lasts longer than we wait.
  const [one, other] = (await stored()).sessions.map(({ id }) => id);
  await run(`(() => {
    const all = JSON.parse(localStorage.getItem("piano-fox"));
    all.sessions[1].levels = ${JSON.stringify(levels(["listen"]))};
    localStorage.setItem("piano-fox", JSON.stringify(all));
    const claps = [[${JSON.stringify(one)}, -20], [${JSON.stringify(other)}, -41]].map(([child, level]) => ({ child, microphone: "", level, measuredAt: Date.now() }));
    localStorage.setItem("piano-fox-claps", JSON.stringify({ version: 2, claps }));
  })()`);

  // -------------------------------- opened again
  await open();
  await must(isWho);
  await keep(`turns-${device}-two`);
  tell((await run(`document.querySelectorAll(".who-fox:not(.who-new)").length`)) === 2, "opened anew, the page asks who is playing");
  for (const [id, sublevel] of [[one, "beat"], [other, "ear"], [one, "beat"]]) {
    await tap(`.who-fox[data-id="${id}"]`);
    await must(isLevel);
    await wait(1);
    tell((await next()) === sublevel && (await stored()).last === id, `${id} goes on at ${await next()}`);
    await tap(".level-who");
    await must(isWho);
  }

  // -------------------------------- "Hello, hands!" for whoever has not clapped
  await run(`localStorage.setItem("piano-fox-way", JSON.stringify({ version: 1, by: "claps", at: Date.now() })); (() => {
    const all = JSON.parse(localStorage.getItem("piano-fox-claps"));
    all.claps.pop();
    localStorage.setItem("piano-fox-claps", JSON.stringify(all));
  })()`);
  await tap(`.who-fox[data-id="${other}"]`);
  await must(isLevel);
  await wait(1);
  await tap("[data-name=beat]");
  await must(`document.querySelector(".hello") !== null`);
  await wait(1.5);
  await keep(`turns-${device}-hello`);
  tell((await foxOn(".hello .game-fox")) !== painted, "who has not clapped yet is asked by \"Hello, hands!\", by its own fox");
  await tap(".hello .game-buttons button");
  await must(isLevel);
  await tap(".level-who");
  await must(isWho);
  await tap(`.who-fox[data-id="${one}"]`);
  await must(isLevel);
  await wait(1);
  await tap("[data-name=beat]");
  await wait(1);
  tell(!(await run(`document.querySelector(".hello") !== null`)), "whose claps are known is not asked");

  // -------------------------------- other colours, and deleting
  await open();
  await tap(`.who-card:nth-child(1) .who-change`);
  tell(await run(`document.querySelector('[data-choice="fur night"]').disabled === false`), "the dark fur can be chosen with another scarf");
  await tap('[data-choice="scarf pink"]');
  await tap('[data-choice="fur night"]');
  tell(await run(`document.querySelector('[data-choice="scarf pink"]').disabled && document.querySelector('[data-choice="scarf pink"]').getAttribute("aria-pressed") === "false"`), "but the pink scarf is the other child's then");
  await tap(".who-back");
  all = await stored();
  tell(all.sessions[0].coat === undefined, "going back changes nothing");
  await tap(`.who-card:nth-child(2) .who-change`);
  await tap(".who .level-adult button");
  await wait(0.4);
  await keep(`turns-${device}-delete`);
  await tap(".who-really");
  tell((await stored()).sessions.length === 2, "without the sum, nothing is deleted");
  const answer = await run(`(() => { const [a, b] = document.querySelector(".who-sum").textContent.match(/\\d+/g); return a * b; })()`);
  await tap(".who-sum input");
  await write(String(answer + 1));
  await tap(".who-really");
  tell((await stored()).sessions.length === 2, "nor with a wrong one");
  await tap(".who-keep");
  await tap(".who-back");
  await tap(`.who-card:nth-child(2) .who-change`);
  await tap(".who .level-adult button");
  await tap(".who-sum input");
  await write(String(await run(`(() => { const [a, b] = document.querySelector(".who-sum").textContent.match(/\\d+/g); return a * b; })()`)));
  await keep(`turns-${device}-solved`);
  await tap(".who-really");
  await must(isWho);
  all = await stored();
  tell(all.sessions.length === 1 && all.sessions[0].id === one && Object.keys(all.sessions[0].levels["1-01"].done).length === 3, "with the sum, one is deleted, and the other has all it had");
  await open();
  tell((await run(isLevel)) && (await next()) === "beat", "with one child left, nobody is asked any more");
}

/** All of both copies, and of what was put aside. */
const allKept = () => run(`(async () => {
  const database = await new Promise((resolve, reject) => {
    const asked = indexedDB.open("piano-fox");
    asked.onsuccess = () => resolve(asked.result);
    asked.onerror = reject;
  });
  const copy = await new Promise((resolve) => {
    const asked = database.transaction("progress").objectStore("progress").getAll();
    asked.onsuccess = () => resolve(asked.result);
  });
  database.close();
  return JSON.stringify([{ ...localStorage }, copy]);
})()`);

async function gone() {
  const { sessions: [mia, other] } = sessions(2)["piano-fox"];
  const text = JSON.stringify({ app: "piano-fox", version: 1, last: "c0", sessions: [mia, other, { ...mia, id: 5 }] });
  for (const how of ["opened anew", "killed", "localStorage cleared"]) {
    await use(values.device ?? "computer");
    await open({});
    await run(`localStorage.setItem("piano-fox", ${JSON.stringify(text)})`);
    await open();
    // So that both copies know her, and Chrome has written the first one.
    await tap(".who-fox[data-id=c1]");
    await must(isLevel);
    await tap(".level-who");
    await must(isWho);
    await wait(7);
    tell(/Mia/.test(JSON.parse(await allKept())[1][0]?.text) && /unreadable/.test(await allKept()), `${how}: before, she is in both copies, and in what was put aside`);
    await tap(".who-card:nth-child(1) .who-change");
    await tap(".who .level-adult button");
    await tap(".who-sum input");
    await write(String(await run(`(() => { const [a, b] = document.querySelector(".who-sum").textContent.match(/\\d+/g); return a * b; })()`)));
    // In the page itself, as each question from outside takes its time.
    await run(`(async () => { document.querySelector(".who-really").click(); await new Promise((resolve) => setTimeout(resolve, 100)); })()`);
    if (how === "killed") {
      page.kill();
      await page.close();
      page = await start();
      await use(values.device ?? "computer");
      await run(`(location.href = "sounds.html", 0)`);
      await wait(1);
      console.log(`     localStorage alone, after killing: ${/Mia/.test(await run(`localStorage.getItem("piano-fox")`)) ? "she is still there" : "she is gone"}`);
    }
    if (how === "localStorage cleared") await run("localStorage.clear()");
    await open();
    const { sessions: left } = await stored();
    const kept = await allKept();
    tell(left.length === 1 && left[0].id === "c1" && !/Mia|"c0"|c0/.test(kept), `${how}: only the other child is there, and nothing of her in either copy${/Mia|c0/.test(kept) ? `: ${kept}` : ""}`);
  }
}

const COATS = [undefined, ["silver", "red"], ["night", "yellow"], ["gold", "green"], ["brown", "pink"], ["orange", "red"], ["silver", "green"], ["gold", "blue"], ["night", "pink"]];
const CALLED = ["Mia", undefined, "Ana Marija", "Maximilian-Alexander", undefined, "Jo", "Leo", undefined, "Eva"];
const sessions = (count) => ({
  "piano-fox": {
    app: "piano-fox", version: 1, last: "c0",
    sessions: COATS.slice(0, count).map((coat, i) => ({
      id: `c${i}`, created: i, updated: i, ...(i === 1 ? {} : { played: Date.now() - i * 24 * 3600 * 1000 }), ...(CALLED[i] === undefined ? {} : { name: CALLED[i] }),
      ...(coat === undefined ? {} : { coat: { fur: coat[0], scarf: coat[1] } }), levels: i === 1 ? {} : levels(["listen", "ear", "eye"].slice(0, i + 1)),
    })),
  },
});

/** Runs in the page: what lies over something else, outside, or is too small for a finger. */
function wrongIn(selector, most) {
  const wrong = [];
  const all = [...document.querySelectorAll(selector)].filter((one) => one.getClientRects().length > 0);
  const nameOf = (one) => one.className + (one.dataset.choice ?? one.textContent.slice(0, 15));
  for (const [i, one] of all.entries()) {
    const a = one.getBoundingClientRect();
    if (a.left < -0.5 || a.right > innerWidth + 0.5) wrong.push(`${nameOf(one)} outside`);
    if (most && (a.top < -0.5 || a.bottom > innerHeight + 0.5)) wrong.push(`${nameOf(one)} below the edge`);
    if (/BUTTON|INPUT/.test(one.tagName) && Math.min(a.width, a.height) < 43) wrong.push(`${nameOf(one)} only ${Math.round(Math.min(a.width, a.height))} pixels`);
    for (const other of all.slice(i + 1)) {
      if (one.contains(other) || other.contains(one) || (one.matches(".who-fox") && other.matches(".who-change"))) continue;
      const b = other.getBoundingClientRect();
      // The stops of the map are round, and stand closer than their boxes.
      if (one.matches(".map-stop") && other.matches(".map-stop") && Math.hypot((a.left + a.right - b.left - b.right) / 2, (a.top + a.bottom - b.top - b.bottom) / 2) >= (a.right - a.left + b.right - b.left) / 2) continue;
      if (a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1) wrong.push(`${nameOf(one)} over ${nameOf(other)}`);
    }
  }
  return wrong;
}
const check = (selector, most = true) => run(`(${wrongIn})(${JSON.stringify(selector)}, ${most})`);

async function look() {
  for (const name of values.device === undefined ? Object.keys(DEVICES) : [values.device]) {
    await use(name);
    const found = [];
    const add = async (what, some) => found.push(...(await some).map((one) => `${what}: ${one}`));
    for (const count of [2, 4, 9]) {
      await open(sessions(count));
      await wait(0.6);
      // Nine need not all be seen at once on a phone.
      await add(`${count} foxes`, check(".who-words, .who-fox, .who-change", count < 9 && !(count === 4 && /phone/.test(name))));
      await keep(`look-${name}-${count}`);
    }
    await open(sessions(3));
    await tap(".who-new");
    await wait(0.4);
    await add("new", check(".who-words, .who-seen > canvas, .who-option, .who-label, .who-go, .who-back"));
    await keep(`look-${name}-new`);
    await tap(".who-back");
    await tap(".who-card:nth-child(1) .who-change");
    await wait(0.4);
    await add("change", check(".who-words, .who-seen > canvas, .who-option, .who-label, .who-go, .who-back, .level-adult"));
    await keep(`look-${name}-change`);
    await tap(".who .level-adult button");
    await wait(0.4);
    await add("delete", check(".who-words, .who-delete, .who-sum input, .who-buttons button"));
    await keep(`look-${name}-delete`);
    await tap(".who-keep");
    await tap(".who-back");
    await tap(".who-fox[data-id=c2]");
    await must(isLevel);
    await wait(1.5);
    await add("map", check(".level-who, .level-way, .level-head h1, .map-world, .level-stop, .level-words"));
    await keep(`look-${name}-map`);
    await run(showFor("[data-name]"));
    await wait(1);
    await add("level", check(".level-back, .level-way, .level-head h1, .level-stars, .level-stop, .level-words"));
    await keep(`look-${name}-level`);
    tell(found.length === 0, `look, ${name}: ${found.join("; ") || "nothing covered, outside or too small"}`);
  }
}

try {
  if (isWanted("turns")) {
    await use(values.device ?? "computer");
    await turns();
  }
  if (isWanted("gone")) await gone();
  if (isWanted("look")) await look();
  const problems = await run("problems");
  tell(problems.length === 0, `no errors in the page: ${problems.join("; ")}`);
} finally {
  await page.close();
  rmSync(profile, { recursive: true, force: true, maxRetries: 20, retryDelay: 250 });
}
process.exitCode = failed > 0 ? 1 : 0;
