// Tries the map of the worlds on the built page in Chrome (docs/WORLDS.md):
//
// * way: from the map into a level and back, what is closed, the next world, another child, and an adult who opens levels
// * levels: each level with a song opens, with its title, and nothing covers anything
// * choice: two games in a sublevel, with stand-ins for all which are not written yet; it builds the page for that in a temporary folder
// * look: the map on all devices, for one who begins, in the midst, in each world, and while an adult opens levels
//
// Usage: npm run build && node tools/game/map.mjs [way] [levels] [choice] [look] [--port 4409] [--device computer] [--pictures DIRECTORY]

import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { parseArgs } from "node:util";
import { DEVICES, openPage, wait } from "./browser.mjs";
import { load } from "../tuning/network.mjs";
import { buildGames } from "./standins.mjs";

const { values, positionals } = parseArgs({ allowPositionals: true, options: { port: { type: "string", default: "4409" }, device: { type: "string" }, pictures: { type: "string" } } });
const isWanted = (name) => positionals.length === 0 || positionals.includes(name);
const TEXTS = (await load("src/texts/en.ts")).default;
const LEVELS = (await load("src/music/songs.ts")).LEVELS.map(({ world, level }) => `${world}-${String(level).padStart(2, "0")}`);
let failed = 0;
const tell = (isGood, text) => {
  if (!isGood) failed++;
  console.log(`${isGood ? "ok  " : "BAD "} ${text}`);
};

const DAY = "2026-12-28";
const NAMES = ["listen", "ear", "eye", "beat", "phrases", "concert"];
const level = (count, stars = {}) => ({ stars, done: Object.fromEntries(NAMES.slice(0, count).map((name) => [name, DAY])), begun: {} });
const WON = level(6, { notes: DAY, beat: DAY });
const upTo = (last) => Object.fromEntries(LEVELS.filter((name) => name <= last).map((name) => [name, WON]));
/** The day where the child lives, as the page writes it. */
const TODAY = (({ y, m, d }) => `${y}-${m}-${d}`)(Object.fromEntries(new Intl.DateTimeFormat("en", { year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts().map(({ type, value }) => [type[0], value])));
/** It has had its morning round, so no card lies over the map; for that, see morning.mjs. */
const child = (levels, more = {}) => ({ id: "c0", created: 1, updated: 1, played: Date.now(), morning: TODAY, levels, ...more });

async function inPage(root, what) {
  const page = await openPage({ port: Number(values.port), ...(root === undefined ? {} : { root }) });
  const { run, send } = page;
  let device = "computer";
  const tools = {
    ...page,
    async use(name) {
      device = name;
      await page.resize(DEVICES[name]);
      await send("Emulation.setTouchEmulationEnabled", { enabled: name !== "computer" });
    },
    /** `children`: what is stored, and nothing else; without it, all stays. */
    async open(children, query = "", more = {}) {
      await send("Page.navigate", { url: `${page.address}sounds.html` });
      await wait(0.4);
      if (children !== undefined) await run(`(async () => {
        localStorage.clear();
        await new Promise((resolve) => (indexedDB.deleteDatabase("piano-fox").onsuccess = resolve));
        for (const [key, value] of Object.entries(${JSON.stringify({ "piano-fox-voice": "off", ...more })})) localStorage.setItem(key, typeof value === "string" ? value : JSON.stringify(value));
        const sessions = ${JSON.stringify(children)};
        if (sessions.length > 0) localStorage.setItem("piano-fox", JSON.stringify({ app: "piano-fox", version: 1, last: sessions[0].id, sessions }));
      })()`);
      await send("Page.navigate", { url: `${page.address}?language=en${query}` });
      await tools.must(`document.querySelector(".level:not([hidden]) .level-words, .who .words") !== null && ![...document.querySelectorAll(".level-waiting")].some((one) => one.checkVisibility())`);
      await wait(0.6);
    },
    async must(condition, seconds = 30) {
      for (let i = 0; i < 10 * seconds; i++) {
        if (await run(`Boolean(${condition})`).catch(() => false)) return;
        await wait(0.1);
      }
      await tools.keep("failed");
      throw new Error(`Never came: ${condition}; instead ${await run("document.body.innerText.slice(0, 400)")}`);
    },
    async keep(name) {
      if (values.pictures === undefined) return;
      mkdirSync(values.pictures, { recursive: true });
      writeFileSync(join(values.pictures, `${name}.png`), await page.picture());
    },
    /** In the middle of it, so it must not be covered. */
    async tap(selector, text = "") {
      const at = await run(`(() => {
        const element = [...document.querySelectorAll(${JSON.stringify(selector)})].find((one) => one.textContent.includes(${JSON.stringify(text)}));
        if (element === undefined) return undefined;
        element.scrollIntoView({ block: "nearest" });
        const { left, right, top, bottom } = element.getBoundingClientRect();
        return { x: (left + right) / 2, y: (top + bottom) / 2 };
      })()`);
      if (at === undefined) throw new Error(`There is no ${selector} ${text}`);
      if (device === "computer") for (const type of ["mousePressed", "mouseReleased"]) await send("Input.dispatchMouseEvent", { type, ...at, button: "left", clickCount: 1 });
      else {
        await send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [at] });
        await send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
      }
      await wait(0.6);
    },
    press: (code) => run(`window.dispatchEvent(new KeyboardEvent("keydown", { code: ${JSON.stringify(code)}, key: ${JSON.stringify(code)} }))`).then(() => wait(0.4)),
    state: () => run(`({
      view: document.querySelector(".level:not([hidden])")?.dataset.view,
      world: document.querySelector(".map-world[aria-current]")?.dataset.world,
      next: document.querySelector('.map-stop[data-state="next"]:not([hidden])')?.dataset.level,
      open: [...document.querySelectorAll('.map-stop:not([hidden])')].filter(({ dataset }) => dataset.state !== "closed").map(({ dataset }) => dataset.level).join(),
      words: document.querySelector(".level-words")?.textContent, title: document.querySelector(".level-head h1")?.textContent,
    })`),
    stored: () => run(`JSON.parse(localStorage.getItem("piano-fox"))`),
    check: async (selector, isWhole = true) => {
      await wait(0.4);
      return await run(`(${wrongIn})(${JSON.stringify(selector)}, ${isWhole})`);
    },
  };
  try {
    await what(tools);
    const problems = await run("window.problems ?? []");
    tell(problems.length === 0, `no errors in the page: ${problems.join("; ")}`);
  } finally {
    await page.close();
  }
}

/** Runs in the page: what lies over something else, outside, or is too small for a finger. The stops are round. */
function wrongIn(selector, isWhole) {
  const wrong = [];
  const all = [...document.querySelectorAll(selector)].filter((one) => one.checkVisibility());
  const nameOf = (one) => `${one.className} ${one.dataset.level ?? one.dataset.name ?? one.dataset.world ?? one.textContent.slice(0, 15)}`;
  for (const [i, one] of all.entries()) {
    const a = one.getBoundingClientRect();
    if (a.left < -0.5 || a.right > innerWidth + 0.5) wrong.push(`${nameOf(one)} outside`);
    if (isWhole && (a.top < -0.5 || a.bottom > innerHeight + 0.5)) wrong.push(`${nameOf(one)} below the edge`);
    if (one.matches(".level-stop") && Math.abs(a.width - a.height) > 1) wrong.push(`${nameOf(one)} is not round`);
    if (one.tagName === "BUTTON" && Math.min(a.width, a.height) < 43) wrong.push(`${nameOf(one)} only ${Math.round(Math.min(a.width, a.height))} pixels`);
    for (const other of all.slice(i + 1)) {
      if (one.contains(other) || other.contains(one)) continue;
      const b = other.getBoundingClientRect();
      if (one.matches(".level-stop") && other.matches(".level-stop")) {
        if (Math.hypot((a.left + a.right - b.left - b.right) / 2, (a.top + a.bottom - b.top - b.bottom) / 2) < (a.width + b.width) / 2) wrong.push(`${nameOf(one)} over ${nameOf(other)}`);
      } else if (a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1) wrong.push(`${nameOf(one)} over ${nameOf(other)}`);
    }
  }
  return wrong;
}
const ON_MAP = ".level-who, .level-way, .level-globe, .level-head h1, .map-song, .map-world, .map-done, .map-stop, .level-words, .level-note";
const IN_LEVEL = ".level-back, .level-way, .level-head h1, .level-stars, .level-stop, .level-words, .level-note";
const openAdult = async ({ tap }) => {
  await tap(".level-way");
  await tap(".level-adult button", TEXTS.level.adult.open);
};

async function way({ use, open, tap, press, state, stored, run, keep, must }) {
  const device = values.device ?? "computer";
  await use(device);
  await open([]);
  let now = await state();
  tell(now.view === "map" && now.world === "1" && now.next === "1-01" && now.open === "1-01", `a new child sees world 1 with one open level: ${JSON.stringify(now)}`);
  await tap('[data-level="1-03"]');
  tell((await state()).words === TEXTS.says.closed && (await state()).view === "map", "a closed level says that it is not yet time");
  await tap('.map-world[data-world="2"]');
  tell((await state()).world === "1" && (await state()).words === TEXTS.says.closed, "so does a closed world");
  await tap('[data-level="1-01"]');
  await must(`document.querySelector('.level-stop[data-name="listen"]')?.dataset.state === "next" && document.querySelector(".level-head h1").textContent !== ""`);
  tell((await state()).title === "Hot Cross Buns", "a tap opens the level");
  await tap(".level-back");
  tell((await state()).view === "map", "the button with the map leads back");
  await tap('[data-level="1-01"]');
  await press("Escape");
  tell((await state()).view === "map", "so does Escape");

  // Won while the level is open, as in a game.
  const change = (levels) => run(`(() => { const all = JSON.parse(localStorage.getItem("piano-fox")); all.sessions[0].levels = ${JSON.stringify(levels)}; localStorage.setItem("piano-fox", JSON.stringify(all)); })()`);
  await open([child({ "1-01": level(4) })]);
  await tap('[data-level="1-01"]');
  await change({ "1-01": { ...WON, begun: {} } });
  await tap(".level-back");
  await wait(0.4);
  await keep(`way-${device}-won`);
  await wait(2.5);
  now = await state();
  tell(now.next === "1-02" && now.open === "1-01,1-02", `back with a star, the next level is open: ${JSON.stringify(now)}`);

  await open([child({ ...upTo("1-09"), "1-10": level(4) })]);
  await tap('[data-level="1-10"]');
  await change(upTo("1-10"));
  await tap(".level-back");
  await wait(2);
  now = await state();
  const calls = await run(`document.querySelector(".map-world.level-calls")?.dataset.world`);
  tell(now.world === "1" && calls === "2", `after level 10, the child still sees its world, and the next one calls: ${calls}`);
  tell(await run(`document.querySelector(".level-won").checkVisibility()`), "an adult is reminded of the backup");
  await keep(`way-${device}-world`);
  await tap(".map-world.level-calls");
  tell((await state()).next === "2-01", "a tap, and world 2 is there");
  await tap(".level-won button:last-child");
  await open();
  now = await state();
  tell(now.world === "2" && now.next === "2-01" && !(await run(`document.querySelector(".level-won").checkVisibility()`)), "opened anew, the map begins there, and nobody is reminded again");

  // Without a piano.
  await open([child({ "1-01": level(4) })], "", { "piano-fox-way": { version: 1, by: "claps", at: Date.now() } });
  now = await state();
  tell(now.next === "1-02", `who only claps goes on after the clapping game: ${now.next}`);

  // An adult.
  await open([child({ "1-01": level(1) })]);
  await openAdult({ tap });
  await tap('.map-world[data-world="3"]');
  await keep(`way-${device}-opening`);
  await tap('[data-level="3-05"]');
  now = await state();
  tell(now.next === "3-05" && now.world === "3" && (await stored()).sessions[0].opened === "3-05", `an adult opens all up to 3-05: ${JSON.stringify(now)}`);
  await open();
  now = await state();
  tell(now.next === "3-05" && now.open === "3-01,3-02,3-03,3-04,3-05", "that stays");
  await openAdult({ tap });
  await tap('.map-world[data-world="1"]');
  await tap('[data-level="1-01"]');
  now = await state();
  tell(now.next === "1-01" && now.open === "1-01" && (await stored()).sessions[0].opened === undefined, "and can be taken back");
  await openAdult({ tap });
  await tap(".map-done");
  tell(!(await run(`document.querySelector(".map-done").checkVisibility()`)) && (await stored()).sessions[0].opened === undefined, "the button ends it without a change");

  // Another child.
  await open([child(upTo("1-03")), { ...child(upTo("2-02")), id: "c1", coat: { fur: "night", scarf: "pink" } }]);
  await tap('.who-fox[data-id="c1"]');
  await must(`document.querySelector(".who") === null`);
  await wait(0.8);
  tell((await state()).next === "2-03", `each child has its own place: ${(await state()).next}`);
  await tap(".level-who");
  await tap('.who-fox[data-id="c0"]');
  await wait(0.8);
  tell((await state()).next === "1-04" && (await state()).world === "1", `and the other one, too: ${(await state()).next}`);
}

async function levels({ use, open, state, check, keep, run }) {
  await use(values.device ?? "phone");
  const wrong = [];
  for (const name of LEVELS) {
    await open(name === LEVELS[0] ? [child({ "1-01": level(1) })] : undefined, `&level=${name}`);
    const { view, title } = await state();
    const stops = await run(`document.querySelectorAll(".level-stop:not([hidden])").length`);
    if (view !== "level" || title === "" || stops < 6) wrong.push(`${name}: ${view} "${title}", ${stops} stops`);
    wrong.push(...(await check(IN_LEVEL)).map((one) => `${name}: ${one}`));
    if (["1-01", "2-05", "5-08"].includes(name)) await keep(`level-${name}`);
  }
  tell(wrong.length === 0, `${LEVELS.length} levels open: ${wrong.join("; ")}`);
}

async function choice({ use, open, tap, check, keep, run, must, stored, send, address }) {
  for (const device of values.device === undefined ? Object.keys(DEVICES) : [values.device]) {
    await use(device);
    await open([child({ "1-01": WON, "1-02": level(3) })], "&level=1-02", { "piano-fox-way": { version: 1, by: "keys", at: Date.now() } });
    await keep(`choice-${device}-level`);
    await tap("[data-name=beat]");
    await must(`document.querySelectorAll(".level-choice .level-stop").length === 2`, 5);
    await keep(`choice-${device}`);
    const wrong = await check(".level-choice .level-stop, .level-choice .level-name, .level-close");
    const games = await run(`[...document.querySelectorAll(".level-choice .level-stop")].map(({ dataset }) => dataset.game).join()`);
    tell(wrong.length === 0 && games === "woodpecker,hurdles", `${device}: two games to choose from, ${games} ${wrong.join("; ")}`);
  }
  await tap(".level-close");
  tell(!(await run(`document.querySelector(".level-card").checkVisibility()`)), "the cross closes the choice");
  await use("computer");
  for (const [game, place] of [["woodpecker", "woodpecker"], ["hurdles", "beat"]]) {
    await tap("[data-name=beat]");
    await tap(`[data-game=${game}]`);
    await must(`document.querySelector(".game:not(.level)") !== null`);
    await must(`document.querySelector(".game:not(.level) .game-card")?.hidden === true`);
    await wait(3);
    await run(`window.dispatchEvent(new KeyboardEvent("keydown", { code: "Escape", key: "Escape" }))`);
    await wait(0.5);
    await run(`[...document.querySelectorAll(".game:not(.level) .game-choices button")].at(-1).click()`);
    await must(`document.querySelector(".game:not(.level)") === null`);
    const { begun } = (await stored()).sessions[0].levels["1-02"];
    tell(begun[place]?.game === game, `${game} is kept in its own place: ${Object.keys(begun).join()}`);
  }
  await open([child({ ...upTo("1-07"), "1-08": level(5, { notes: DAY }) })], "&level=1-08");
  await keep("choice-extra");
  tell((await run(`document.querySelector('[data-name="extra"]').dataset.state`)) === "open" && (await check(IN_LEVEL)).length === 0, "the fox's own song stands beside the way, and is not the next step");
  await open([child(upTo("1-09"))], "&level=1-10");
  tell((await run(`document.querySelector('[data-name="concert"]').getAttribute("aria-label")`)).startsWith(TEXTS.level.names.race), "in level 10 is the big adventure");
  await send("Page.navigate", { url: `${address}games.html?seed=1` });
  await must(`document.querySelectorAll("#app select option").length > 10`);
  await run(`(() => { document.querySelector("#app select").value = "raft"; document.querySelector("#app button").click(); })()`);
  await must(`document.querySelector(".game .game-card")?.hidden === true`);
  tell(await run(`document.querySelector("#app select").value === "raft"`), "whoever writes a game can open it on games.html");
}

async function look({ use, open, tap, check, keep }) {
  for (const device of values.device === undefined ? Object.keys(DEVICES) : [values.device]) {
    await use(device);
    const found = [];
    const add = async (name, isWhole) => {
      found.push(...(await check(ON_MAP, isWhole)).map((one) => `${name}: ${one}`));
      await keep(`look-${device}-${name}`);
    };
    await open([]);
    await add("new");
    await open([child({ ...upTo("1-04"), "1-02": { ...WON, stars: { notes: DAY, beat: DAY, heart: DAY } }, "1-05": level(3) })]);
    await add("midst");
    for (const [world, last] of [[2, "2-06"], [3, "3-09"], [4, "4-06"], [5, "5-10"]]) {
      await open([child(upTo(last))]);
      if (world === 5) await tap('.map-world[data-world="5"]');
      await add(`world-${world}`);
    }
    await openAdult({ tap });
    await add("opening");
    tell(found.length === 0, `look, ${device}: ${found.join("; ") || "nothing covered, outside or too small"}`);
  }
}

if (["way", "levels", "look"].some(isWanted)) await inPage(undefined, async (tools) => {
  if (isWanted("way")) await way(tools);
  if (isWanted("levels")) await levels(tools);
  if (isWanted("look")) await look(tools);
});
if (isWanted("choice")) {
  const folder = await buildGames();
  try {
    await inPage(folder, choice);
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
}
process.exitCode = failed > 0 ? 1 : 0;
