// Looks at the stories of the levels on the built page in Chrome (docs/STORIES.md): opens each level which has them, on all devices or one.
//
// * way: the first time, the one before comes, and a tap leads to the level; not once more; that after comes when the level was won in a game, and not again
// * look: each picture, and whether it, its sentence and the cross are on the screen and nothing lies over another
//
// NOTE: Winning is written into the storage while the game is open, not played.
//
// Usage: npm run build && node tools/game/stories.mjs [way] [look] [--port 4797] [--device computer] [--language de] [--pictures DIRECTORY]

import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { parseArgs } from "node:util";
import { DEVICES, openPage, wait } from "./browser.mjs";
import { load } from "../tuning/network.mjs";

const { values, positionals } = parseArgs({ allowPositionals: true, options: { port: { type: "string", default: "4797" }, device: { type: "string" }, language: { type: "string", default: "en" }, pictures: { type: "string" } } });
const isWanted = (name) => positionals.length === 0 || positionals.includes(name);
const { stories, game } = (await load(`src/texts/${values.language}.ts`)).default;
const { pause } = game;
const DAY = "2026-12-28";
const WON = { stars: { notes: DAY }, done: Object.fromEntries(["listen", "ear", "eye", "beat", "phrases", "concert"].map((name) => [name, DAY])), begun: {} };
let failed = 0;
const tell = (isGood, text) => {
  if (!isGood) failed++;
  console.log(`${isGood ? "ok  " : "BAD "} ${text}`);
};

const page = await openPage({ port: Number(values.port), language: values.language });
const { run, send, resize } = page;
async function until(condition, seconds = 10) {
  for (let i = 0; i < 20 * seconds; i++) {
    if (await run(`Boolean(${condition})`)) return true;
    await wait(0.05);
  }
  return false;
}
const STORY = `document.querySelector(".level-card:not([hidden]) .story")`;
const sentence = () => run(`${STORY} ? document.querySelector(".level-card .level-asks").textContent : ""`);
const tap = (selector) => run(`document.querySelector(${JSON.stringify(selector)}).click()`);

async function open(level) {
  await send("Page.navigate", { url: "about:blank" });
  await send("Page.navigate", { url: `${page.address}?language=${values.language}&level=${level}` });
  await until(`document.querySelector(".level-words")?.textContent`, 20);
}
/** As a new child which plays on the keys of the screen. */
async function begin() {
  await send("Page.navigate", { url: `${page.address}notes.html` });
  await wait(0.5);
  await run(`localStorage.clear(); localStorage.setItem("piano-fox-language", ${JSON.stringify(values.language)}); localStorage.setItem("piano-fox-way", "keys"); localStorage.setItem("piano-fox-voice", "off")`);
}
/** Opens the first game, wins the level meanwhile, and leaves the game. */
async function win(level) {
  await until(`document.querySelector('.level-stop[data-state="next"]')`);
  await tap('.level-stop[data-state="next"]');
  if (!(await until(`document.querySelector(".game:not(.level)")`))) return tell(false, `${level}: the game does not open`);
  await wait(0.5);
  await run(`(() => {
    const all = JSON.parse(localStorage.getItem("piano-fox")) ?? { app: "piano-fox", version: 1, last: "c0", sessions: [{ id: "c0", created: 1, updated: 1, levels: {} }] };
    all.sessions[0].levels[${JSON.stringify(level)}] = ${JSON.stringify(WON)};
    localStorage.setItem("piano-fox", JSON.stringify(all));
  })()`);
  const PAUSE = `document.querySelector('.game-buttons button[aria-label="${pause}"]')`;
  const LEAVE = `document.querySelector(".game:not(.level) .game-choices button:nth-child(3)")`;
  // Just when the game begins, the pause does nothing yet.
  for (let i = 0; i < 20 && !(await until(LEAVE, 0.5)); i++) await run(`${PAUSE}?.hidden === false && ${PAUSE}.click()`);
  if (!(await run(`${LEAVE} !== null`))) return tell(false, `${level}: the game cannot be left`);
  await run(`${LEAVE}.click()`);
  await until(`document.querySelector(".level:not([hidden])")`);
}
const problemsOf = () => run(`(() => {
  const found = [];
  const box = (one) => one.getBoundingClientRect();
  const parts = { picture: ${STORY}, sentence: document.querySelector(".level-asks"), cross: document.querySelector(".level-close"), "go on": document.querySelector(".story-on") };
  const { clientWidth, clientHeight } = document.documentElement;
  for (const [name, one] of Object.entries(parts)) {
    const { left, top, right, bottom } = box(one);
    if (left < -1 || top < -1 || right > clientWidth + 1 || bottom > clientHeight + 1) found.push(name + " leaves the screen");
  }
  const over = (a, b) => { const [p, q] = [box(parts[a]), box(parts[b])]; if (p.left < q.right - 1 && q.left < p.right - 1 && p.top < q.bottom - 1 && q.top < p.bottom - 1) found.push(a + " over " + b); };
  over("sentence", "picture"); over("cross", "picture"); over("cross", "sentence");
  const { width, height } = box(parts.picture);
  if (Math.min(width, height) < 150) found.push("the picture is only " + Math.round(Math.min(width, height)) + " high");
  for (const image of document.querySelectorAll(".story-scene img")) if (!image.complete || image.naturalWidth === 0) found.push("missing " + image.src);
  return found;
})()`);
async function look(device, level, moment) {
  await wait(0.9);
  const found = await problemsOf();
  tell(found.length === 0 && (await sentence()) === stories[level][moment], `${device}, ${level} ${moment}: ${found.join("; ") || (await sentence())}`);
  if (values.pictures === undefined) return;
  mkdirSync(values.pictures, { recursive: true });
  writeFileSync(join(values.pictures, `${device}-${level}-${moment}.png`), await page.picture());
}

try {
  if (isWanted("way")) {
    await resize(DEVICES.computer);
    await begin();
    await open("2-02");
    tell(await until(STORY), "the story before comes the first time");
    await tap(".story");
    tell(await until(`!${STORY} && document.activeElement?.dataset.state === "next"`), "a tap leads to the level, and the next game has the focus");
    await tap(".level-back");
    await wait(0.5);
    await run(`document.querySelector('.level:not([hidden])').dataset.view`).then((view) => tell(view === "map", "and back to the map"));
    await open("2-02");
    await until(STORY);
    await run(`dispatchEvent(new KeyboardEvent("keydown", { code: "Escape" }))`);
    tell(await until(`!${STORY}`), "Escape closes it, too");
    await win("2-02");
    tell(!(await run(STORY)), "after the game, the child first sees what it has won");
    tell(await until(STORY, 4) && (await sentence()) === stories["2-02"].after, "then the story after comes");
    await tap(".story");
    await wait(2.5);
    tell(!(await run(STORY)), "and only once");
    await open("2-02");
    await wait(1);
    tell(!(await run(STORY)), "a level which was won tells nothing when it is opened");
    await open("1-01");
    await wait(1);
    tell(!(await run(STORY)), "a level without a story tells nothing");
    await begin();
    await open("2-03");
    await until(STORY);
    await tap(".story");
    await win("2-03");
    await tap(".level-back");
    tell(await until(STORY, 1), "who goes to the map before it comes sees it first");
  }
  if (isWanted("look")) {
    for (const device of values.device === undefined ? Object.keys(DEVICES) : [values.device]) {
      await resize(DEVICES[device]);
      for (const level of Object.keys(stories)) {
        await begin();
        await open(level);
        if (!(await until(STORY))) {
          tell(false, `${device}, ${level}: no story`);
          continue;
        }
        await look(device, level, "before");
        await tap(".story");
        await win(level);
        if (await until(STORY, 5)) await look(device, level, "after");
        else tell(false, `${device}, ${level}: no story after it`);
      }
    }
  }
  const problems = await run("problems");
  tell(problems.length === 0, `no errors in the page: ${problems.join("; ")}`);
} finally {
  await page.close();
}
console.log(failed === 0 ? "All is well." : `${failed} are not as they should be.`);
process.exitCode = failed === 0 ? 0 : 1;
