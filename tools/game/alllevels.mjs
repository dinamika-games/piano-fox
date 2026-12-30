// Opens every level on the built page in Chrome, and starts each game which it offers, on a computer and on a phone held sideways: does each one begin,
// without an error on the page, are its notes there and within the screen, and does the way out lead back to the level? Nobody plays here: the rules of all
// games in all levels are played by test/robotgames.test.ts, a whole level in Chrome by level.mjs.
//
// Usage: npm run build && node tools/game/alllevels.mjs [--port 4398] [--device phone]... [--level 4-05]... [--pictures DIRECTORY]
//   --level     only these; "4" stands for all of world 4
//   --pictures  one of each game in each level
// It takes four to nine seconds for each game, by how busy the computer is, so up to an hour for each device: start the two side by side, each with a port of its own.

import { mkdirSync, readdirSync, writeFileSync } from "node:fs";
import { loadavg } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { DEVICES, openPage, wait } from "./browser.mjs";

const { values } = parseArgs({
  options: { port: { type: "string", default: "4398" }, device: { type: "string", multiple: true, default: ["computer", "phone"] }, level: { type: "string", multiple: true, default: [""] }, pictures: { type: "string" } },
});
const SONGS = fileURLToPath(new URL("../../songs", import.meta.url));
const levels = readdirSync(SONGS, { recursive: true }).flatMap((file) => /(\d-\d\d)-[^/]*\.abc$/.exec(file)?.[1] ?? []).sort().filter((name) => values.level.some((one) => name.startsWith(one)));
const DONE = Object.fromEntries(["listen", "ear", "eye", "beat", "phrases", "concert"].map((name) => [name, "2026-01-02"]));
/** By their names on the screen. They have none at the start: the child has to find the tones or the rhythm, or claps only the beat. */
const WITHOUT_NOTES = ["Hide and seek", "Echo valley", "The raft", "Woodpecker"];
/** In seconds; the computer may be busy. */
const PATIENCE = 40;

let failed = 0;
const tell = (isGood, text) => {
  if (!isGood) failed++;
  console.log(`${isGood ? "ok  " : "BAD "} ${text}`);
};

const page = await openPage({ port: Number(values.port) });
try {
  await page.send("Page.addScriptToEvaluateOnNewDocument", { source: `{ const { error } = console; console.error = (...all) => { problems.push(all.join(" ")); error(...all); }; }` });
  for (const device of values.device) for (const level of levels) {
    try {
      await playAll(device, level);
    } catch (error) {
      tell(false, `${device}, ${level}: ${error.message}; load ${loadavg()[0].toFixed(1)}`);
    }
  }
} finally {
  await page.close();
}
console.log(failed === 0 ? "All is well." : `${failed} went wrong.`);
process.exitCode = failed === 0 ? 0 : 1;

async function playAll(device, level) {
  await page.resize(DEVICES[device]);
  await page.send("Emulation.setTouchEmulationEnabled", { enabled: device !== "computer" });
  const open = async () => {
    // Another address first, so that it is loaded anew.
    await page.send("Page.navigate", { url: "about:blank" });
    await page.send("Page.navigate", { url: `${page.address}?watch&language=en&level=${level}` });
    await wait(0.3);
    await must(`(document.querySelector(".level-words")?.textContent ?? "") !== ""`);
  };
  await open();
  // Without the microphone, so neither of the two Hellos comes; all is won, so all is open. It has just sat down, or the fox would suggest a break.
  const progress = { app: "piano-fox", version: 1, last: "a", sessions: [{ id: "a", created: 0, updated: 0, levels: { [level]: { stars: { notes: "2026-01-02" }, done: DONE, begun: {} } } }] };
  await page.run(`localStorage.setItem("piano-fox", ${JSON.stringify(JSON.stringify(progress))}); localStorage.setItem("piano-fox-way", JSON.stringify({ version: 1, by: "keys", at: Date.now() })); localStorage.removeItem("piano-fox-sitting"); indexedDB.deleteDatabase("piano-fox")`);
  await open();
  const stops = await page.run(`[...document.querySelectorAll(".level-place > .level-stop:not([hidden])")].map(({ dataset }) => dataset.name)`);
  if (stops.length < 6) tell(false, `${device}, ${level}: only ${stops}`);
  for (const stop of stops) {
    for (let i = 0, of = 1; i < of; i++) {
      const place = `${device}, ${level} ${stop}`;
      await page.run(`problems.length = 0; gameEvents.length = 0`);
      await tap(`.level-place > .level-stop[data-name="${stop}"]`);
      let game = await page.run(`" " + document.querySelector('.level-place > .level-stop[data-name="${stop}"]').getAttribute("aria-label").split(":")[0]`);
      // Either two pictures to choose from, or the game itself.
      await must(`document.querySelector(".level-choice") !== null && !document.querySelector(".level-card").hidden || document.querySelector(".game:not(.level)") !== null`, `${place}: nothing opens`);
      if (await page.run(`document.querySelector(".game:not(.level)") === null`)) {
        const games = await page.run(`[...document.querySelectorAll(".level-choice button")].map(({ dataset }) => dataset.game)`);
        of = games.length;
        game = await page.run(`" " + document.querySelectorAll(".level-choice button")[${i}].getAttribute("aria-label")`);
        await tap(`.level-choice button[data-game="${games[i]}"]`);
      }
      await must(`document.querySelector(".game:not(.level)") !== null && gameEvents.some(({ event }) => event === "begin")`, `${place}${game} does not begin`);
      // The notes, which the page draws after the first beginning.
      await wait(0.7);
      const seen = await page.run(`(() => {
        const all = [...document.querySelectorAll(".game:not(.level) .abcjs-note")].filter((note) => note.checkVisibility({ opacityProperty: true, visibilityProperty: true })).map((note) => note.getBoundingClientRect()).filter(({ width }) => width > 0);
        const within = all.filter(({ left, right, top, bottom }) => left >= 0 && top >= 0 && right <= innerWidth && bottom <= innerHeight);
        return { notes: all.length, within: within.length, asked: gameEvents.find(({ event }) => event === "begin").keys.length, problems: [...problems] };
      })()`);
      if (values.pictures !== undefined) {
        mkdirSync(values.pictures, { recursive: true });
        writeFileSync(join(values.pictures, `${device} ${level} ${stop}${game}.png`), await page.picture());
      }
      const isWithout = WITHOUT_NOTES.some((name) => game.includes(name));
      tell(seen.problems.length === 0 && (isWithout || (seen.notes > 0 && seen.within === seen.notes)), `${place}${game}: ${seen.within} of ${seen.notes} notes are within the screen, ${seen.asked} are asked${seen.problems.length === 0 ? "" : `; errors: ${seen.problems.join("; ")}`}`);
      await tap(`.game:not(.level) .game-buttons button[aria-label="Pause"]`);
      await must(`document.querySelectorAll(".game:not(.level) .game-choices button").length >= 3`, `${place}${game} has no pause`);
      await page.run(`document.querySelector(".game:not(.level) .game-choices button:nth-child(3)").click()`);
      await must(`!document.querySelector(".level").hidden && document.querySelector(".game:not(.level)") === null`, `${place}${game} does not close`);
      await wait(0.2);
    }
  }
}

async function must(condition, text = condition) {
  const came = await page.run(`(async () => {
    for (let i = 0; i < ${20 * PATIENCE}; i++) {
      if (${condition}) return true;
      await new Promise((resolve) => setTimeout(resolve, 50));
    }
    return false;
  })()`);
  if (!came) throw new Error(`${text}; instead ${await page.run(`document.body.innerText.slice(0, 200).replaceAll("\\n", " / ")`)}`);
}

/** In the middle of it, so it must not be covered. */
async function tap(selector) {
  const found = await page.run(`(() => {
    const element = document.querySelector(${JSON.stringify(selector)});
    if (element === null) return undefined;
    const { left, right, top, bottom } = element.getBoundingClientRect();
    const [x, y] = [(left + right) / 2, (top + bottom) / 2];
    return { x, y, isFree: element.contains(document.elementFromPoint(x, y)) };
  })()`);
  if (found === undefined) throw new Error(`There is no ${selector}`);
  if (!found.isFree) throw new Error(`${selector} is covered, or outside of the screen`);
  for (const type of ["mousePressed", "mouseReleased"]) await page.send("Input.dispatchMouseEvent", { type, x: found.x, y: found.y, button: "left", clickCount: 1 });
}
