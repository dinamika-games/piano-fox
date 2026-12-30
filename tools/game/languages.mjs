// The choice of the language, and the game in another one, on the page in Chrome (docs/LANGUAGES.md):
//
// * one: with one language, nobody is asked, and there is no globe (skipped as soon as there are more)
// * choice: with all of them, on all devices: is each one to be seen, does a new device ask first and only once, by finger and by keys, does the globe lead back
//   there, is only the chosen language loaded, and is all there which was won? Also with the page turned
// * storage: the browser forbids to store: does what was won go along when the language is changed?
// * mirror: from right to left, do the keys, the notes, the fox and its path stand where they do from left to right?
// * look: is anything covered or outside, in all scripts and on all devices? The pictures are for the eyes
//
// But for "one", the page is built with made-up texts for all languages which have none yet (standins.mjs). For a real translation:
// `look --language de` takes the built page as it is.
//
// Usage: npm run build && node tools/game/languages.mjs [one] [choice] [storage] [mirror] [look] [--language de,fr] [--device phone] [--port 4410] [--pictures DIRECTORY]

import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { loadavg, tmpdir } from "node:os";
import { join } from "node:path";
import { parseArgs } from "node:util";
import { DEVICES, openPage, showFor, wait } from "./browser.mjs";
import { buildStandIns } from "./standins.mjs";

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: { port: { type: "string", default: "4410" }, language: { type: "string" }, device: { type: "string" }, pictures: { type: "string" } },
});
const isWanted = (name) => (positionals.length === 0 ? values.language === undefined || name === "look" : positionals.includes(name));
let failed = 0;
const tell = (isGood, text) => {
  if (!isGood) failed++;
  console.log(`${isGood ? "ok  " : "BAD "} ${text}; load ${loadavg()[0].toFixed(1)}`);
};
const devices = values.device === undefined ? Object.keys(DEVICES) : [values.device];

const DAY = "2026-12-28";
const PLAYED = { app: "piano-fox", version: 1, last: "a", sessions: [{ id: "a", created: 1, updated: 1, played: 1, name: "Ana", time: { wider: 1.5 }, levels: { "1-01": { stars: {}, done: { listen: DAY, ear: DAY }, begun: {} } } }] };
const SEVERAL = { ...PLAYED, sessions: [...PLAYED.sessions, { id: "b", created: 2, updated: 2, played: Date.now() - 5 * 24 * 3600 * 1000, coat: { fur: "night", scarf: "pink" }, levels: {} }, { id: "c", created: 3, updated: 3, coat: { fur: "silver", scarf: "green" }, levels: {} }] };

/** `options`: for `openPage`. */
async function inPage(options, what) {
  const page = await openPage({ port: Number(values.port), language: undefined, ...options });
  const { run, send } = page;
  let device = "computer";
  const tools = {
    ...page,
    async use(name) {
      device = name;
      await page.resize(DEVICES[name]);
      await send("Emulation.setTouchEmulationEnabled", { enabled: name !== "computer" });
    },
    /** `stored`: all in localStorage; without it, what is there stays. */
    async go(query = "", stored) {
      if (stored !== undefined) {
        await send("Page.navigate", { url: `${page.address}sounds.html` });
        await wait(0.4);
        await run(`(async () => {
          localStorage.clear();
          await new Promise((resolve) => (indexedDB.deleteDatabase("piano-fox").onsuccess = resolve));
          for (const [key, value] of Object.entries(${JSON.stringify(stored)})) localStorage.setItem(key, typeof value === "string" ? value : JSON.stringify(value));
        })()`);
      }
      await send("Page.navigate", { url: "about:blank" });
      await send("Page.navigate", { url: `${page.address}${query}` });
      await wait(0.4);
    },
    async must(condition, seconds = 20) {
      for (let i = 0; i < 10 * seconds; i++) {
        // While the page is loaded anew, there is nobody to ask.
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
    async tap(selector) {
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
      await wait(0.4);
    },
    async press(key) {
      for (const type of ["keyDown", "keyUp"]) await send("Input.dispatchKeyEvent", { type, key, code: key, ...(key === "Enter" ? { text: "\r", windowsVirtualKeyCode: 13 } : {}) });
      await wait(0.2);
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

const isChoice = `document.querySelector(".languages") !== null`;
const isLevel = `document.querySelector(".level:not([hidden]) .level-words:not([hidden])") !== null && document.querySelector(".languages, .who") === null`;

/** Runs in the page: what lies over something else, outside, cut off, or is too small for a finger. `isWhole`: it may not go on below the edge either. */
function wrongIn(selector, isWhole) {
  const wrong = [];
  const all = [...document.querySelectorAll(selector)].filter((one) => one.checkVisibility({ visibilityProperty: true }) && one.getClientRects().length > 0);
  /** Of a title only the words, as its box is as wide as the screen. */
  const boxOf = (one) => {
    if (!one.matches("h1, h2, h3")) return one.getBoundingClientRect();
    const range = document.createRange();
    range.selectNodeContents(one);
    const { left, right } = range.getBoundingClientRect();
    const { top, bottom } = one.getBoundingClientRect();
    return { left, right, top, bottom };
  };
  const nameOf = (one) => `${one.className || one.tagName} "${one.textContent.slice(0, 15)}"`;
  for (const [i, one] of all.entries()) {
    const a = boxOf(one);
    if (a.left < -0.5 || a.right > innerWidth + 0.5) wrong.push(`${nameOf(one)} outside`);
    if (isWhole && (a.top < -0.5 || a.bottom > innerHeight + 0.5)) wrong.push(`${nameOf(one)} below the edge`);
    if (one.scrollWidth > one.clientWidth + 1 && one.clientWidth > 0 && one.matches("button, h1, h2, h3, p, li") && one.textContent !== "" && !one.matches(".level-stop")) wrong.push(`${nameOf(one)} wider than its box`);
    if (one.tagName === "BUTTON" && Math.min(a.width, a.height) < 39) wrong.push(`${nameOf(one)} only ${Math.round(Math.min(a.width, a.height))} pixels`);
    for (const other of all.slice(i + 1)) {
      if (one.contains(other) || other.contains(one) || (one.matches(".who-fox") && other.matches(".who-change"))) continue;
      const b = boxOf(other);
      // The stops of the map are round, and stand closer than their boxes.
      if (one.matches(".map-stop") && other.matches(".map-stop") && Math.hypot((a.left + a.right - b.left - b.right) / 2, (a.top + a.bottom - b.top - b.bottom) / 2) >= (a.right - a.left + b.right - b.left) / 2) continue;
      if (a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1) wrong.push(`${nameOf(one)} over ${nameOf(other)}`);
    }
  }
  return wrong;
}

// ------------------------------------------------------------------ the choice

async function one() {
  await inPage({}, async ({ go, must, run }) => {
    await go("", {});
    await must(`document.querySelector(".level, .languages") !== null`);
    if (await run(isChoice)) return console.log("     one: skipped, as there are several languages");
    await must(isLevel);
    tell(!(await run(`document.querySelector(".level-globe") !== null`)) && (await run(`localStorage.getItem("piano-fox-language")`)) === null, "one language: nobody is asked, there is no globe, and nothing is kept, so the question can come later");
    tell((await run("document.documentElement.lang + document.documentElement.dir")) === "en-GBltr", "the page says that it is in English");
  });
}

async function choice({ folder, codes }) {
  await inPage({ root: folder, chrome: ["--accept-lang=tr-TR,hr,nl"] }, async ({ use, go, must, run, keep, tap, press, send, address }) => {
    const loaded = () => run(`performance.getEntriesByType("resource").map(({ name }) => /assets\\/(${codes.join("|")})-[^/]*\\.js$/.exec(name)?.[1]).filter(Boolean)`);
    for (const device of devices) {
      await use(device);
      await go("", {});
      await must(isChoice);
      await wait(0.6);
      const seen = await run(`[...document.querySelectorAll(".language-list button")].map((one) => one.dataset.code)`);
      const wrong = await run(`(${wrongIn})(".language-list button, .language-globe", true)`);
      tell(seen.length === codes.length && wrong.length === 0, `${device}: ${seen.length} languages to choose, all to be seen at once: ${wrong.join("; ")}`);
      await keep(`choice-${device}`);
    }
    const device = values.device ?? "phone-upright";
    await use(device);
    await go("", {});
    await must(isChoice);
    await wait(0.5);
    tell((await run(`[...document.querySelectorAll(".language-list button")].slice(0, 3).map((one) => one.dataset.code).join()`)) === "tr,bcs,en" && (await run(`document.querySelector(".language-marked").dataset.code`)) === "tr", "the languages of the browser come first, and the first of them is marked");
    tell((await loaded()).length === 0 && (await run(`document.querySelector("#app").children.length`)) === 0, "before the choice, no texts are loaded, and nothing else is there");
    tell((await run(`document.querySelector(".languages").innerText.trim().split("\\n").length`)) === codes.length, "there is nothing to read but the names");
    await press("Escape");
    tell(await run(isChoice), "Escape does not lead past the first choice");
    await tap('[data-code="de"]');
    await must(isLevel);
    await wait(1);
    tell((await loaded()).join() === "de" && (await run("document.documentElement.lang + document.documentElement.dir")) === "deltr", `only the chosen language is loaded: ${await loaded()}`);
    await keep(`choice-${device}-level`);
    await go();
    await must(isLevel);
    tell((await loaded()).join() === "de", "opened anew, nobody is asked again");

    // Who has played before there was a choice.
    await go("", { "piano-fox": PLAYED });
    await must(isChoice);
    await tap('[data-code="fr"]');
    await must(isLevel);
    await wait(1);
    const next = async () => {
      await run(showFor("[data-name]"));
      return await run(`document.querySelector('.level-stop[data-state="next"]')?.dataset.name`);
    };
    tell((await next()) === "eye", `who has played before is asked once, and goes on where it was: ${await next()}`);

    // The globe.
    const before = await run(`localStorage.getItem("piano-fox")`);
    await tap(".level-globe");
    await must(isChoice);
    await wait(0.4);
    await keep(`choice-${device}-globe`);
    tell((await run(`document.querySelector('.languages [aria-current="true"]').dataset.code`)) === "fr", "behind the globe, the language of now is marked");
    await tap(".language-back");
    tell(await run(isLevel), "the cross leads back");
    await tap(".level-globe");
    await press("Escape");
    tell(await run(isLevel), "so does Escape");
    await tap(".level-globe");
    await tap('[data-code="fr"]');
    tell((await run(isLevel)) && (await loaded()).join() === "fr", "so does the same language");
    await run("window.isOld = true");
    await tap(".level-globe");
    await must(isChoice);
    // From "tr" at the first place, back over the edge to the last one; from "fr", the fifth, four back.
    for (let i = 0; i < 12 && (await run("document.activeElement.dataset.code")) !== "ar"; i++) await press("ArrowRight");
    await keep(`choice-${device}-by-keys`);
    await press("Enter");
    await must(`window.isOld !== true && ${isLevel}`);
    await wait(1);
    tell((await loaded()).join() === "ar" && (await run("document.documentElement.dir")) === "rtl", "by the keys of the computer, another language is chosen, and the page is loaded anew");
    tell((await next()) === "eye" && (await run(`localStorage.getItem("piano-fox")`)) === before, "and all is there which was won");
    tell((await run(`performance.getEntriesByType("resource").filter(({ name }) => name.includes("/voice/")).length`)) === 0 && !(await run(`document.querySelector(".words-again, .words-call") !== null`)), "without a voice, no English one is loaded, and there is no loudspeaker");
    await go("?language=ja");
    await must(isLevel);
    tell((await loaded()).join() === "ja" && (await run(`localStorage.getItem("piano-fox-language")`)) === "ar", "a language in the address holds only for it");
    const voices = await run(`performance.getEntriesByType("resource").flatMap(({ name }) => /\\/voice\\/(\\w+)\\//.exec(name)?.[1] ?? [])`);
    tell(voices.length > 0 && voices.every((code) => code === "ja"), `its voice is loaded, and no other: ${voices.length} files`);
    await run("window.isOld = true");
    await tap(".level-globe");
    await tap('[data-code="en"]');
    await must(`window.isOld !== true && ${isLevel}`);
    tell((await loaded()).join() === "en" && !(await run("location.search")).includes("language"), "and goes when another one is chosen");

    // The page turned by us.
    await use("phone-upright");
    await send("DeviceOrientation.setDeviceOrientationOverride", { alpha: 0, beta: 0, gamma: -72 });
    await go("", {});
    await must(isChoice);
    await wait(1.5);
    const turned = await run(`(${wrongIn})(".language-list button, .language-globe", true)`);
    tell((await run("document.body.dataset.turn")) === "90" && turned.length === 0, `turned with the phone: ${turned.join("; ") || "all to be seen"}`);
    await keep("choice-turned");
    await tap('[data-code="hi"]');
    await must(isLevel);
    await wait(1.2);
    await keep("choice-turned-level");
    tell((await loaded()).join() === "hi", "and a finger finds the language there");
    await send("DeviceOrientation.setDeviceOrientationOverride", { alpha: 0, beta: 72, gamma: 0 });
    // The pages for the developers.
    for (const page of ["beat", "fox", "games", "notes", "record", "sounds", "test"]) {
      await send("Page.navigate", { url: `${address}${page}.html` });
      await wait(1.2);
      if ((await run("problems.length")) > 0 || (await loaded()).join() !== "en" || (await run(`document.querySelector("#app, body").innerText.length`)) < 40) tell(false, `${page}.html: ${await run("problems.join()")} ${await loaded()}`);
    }
    tell(true, "the pages for the developers were opened in English");
  });
}

async function storage({ folder }) {
  const profile = mkdtempSync(join(tmpdir(), "piano-fox-forbidden-"));
  try {
    mkdirSync(join(profile, "Default"));
    writeFileSync(join(profile, "Default", "Preferences"), JSON.stringify({ profile: { default_content_setting_values: { cookies: 2 } } }));
    await inPage({ root: folder, chrome: [`--user-data-dir=${profile}`] }, async ({ use, go, must, run, tap, send }) => {
      await use(values.device ?? "computer");
      await go();
      await must(isChoice);
      tell(await run(`(() => { try { return localStorage === undefined; } catch { return true; } })()`), "the browser forbids to store");
      await tap('[data-code="de"]');
      await must(isLevel);
      await tap(".level-who");
      await tap(".who-new");
      await tap(".who input");
      await send("Input.insertText", { text: "Ana" });
      await tap(".who-go");
      await must(isLevel);
      await run("window.isOld = true");
      await tap(".level-globe");
      await tap('[data-code="tr"]');
      await must(`window.isOld !== true && document.querySelector(".level, .languages") !== null`);
      await must(`document.querySelector(".who .who-name, .languages")`);
      tell(!(await run(isChoice)) && (await run("document.documentElement.lang")) === "tr" && (await run(`[...document.querySelectorAll(".who-name")].some((one) => one.textContent === "Ana")`)), "the language is changed without asking again, and the child is still there");
    });
  } finally {
    // The helpers of Chrome live a little longer than it, and still write.
    for (let tries = 1; ; tries++) {
      try {
        rmSync(profile, { recursive: true, force: true });
        break;
      } catch (error) {
        if (tries === 40) throw error;
        await wait(0.25);
      }
    }
  }
}

// ------------------------------------------------------------------ how it looks

/** Runs in the page before all else: with "#unturned" in the address, the direction stays from left to right, with the same words. */
function unturned() {
  const { set, get } = Object.getOwnPropertyDescriptor(HTMLElement.prototype, "dir");
  Object.defineProperty(HTMLElement.prototype, "dir", { configurable: true, get, set(value) { if (location.hash !== "#unturned" || this !== document.documentElement) set.call(this, value); } });
}

/** Runs in the page: where all stands which is no text, as numbers. */
function placesOf(selector) {
  return [...document.querySelectorAll(selector)].filter((one) => one.checkVisibility()).map((one) => {
    const { left, top, width, height } = one.getBoundingClientRect();
    return `${(one.getAttribute("class") ?? one.tagName).split(" ")[0]} ${[left, top, width, height].map((value) => Math.round(value / 3)).join(" ")}`;
  });
}

async function mirror({ folder }) {
  await inPage({ root: folder }, async ({ use, go, must, run, keep, address, send }) => {
    await send("Page.addScriptToEvaluateOnNewDocument", { source: `(${unturned})()` });
    for (const device of devices) {
      await use(device);
      const compare = async (what, open, selector) => {
        const [left, right] = [[], []];
        for (const [direction, places] of [["ltr", left], ["rtl", right]]) {
          await open(direction === "ltr" ? "ar#unturned" : "ar");
          if ((await run("getComputedStyle(document.documentElement).direction")) !== direction) throw new Error("The direction is not as wanted.");
          places.push(...(await run(`(${placesOf})(${JSON.stringify(selector)})`)));
          await keep(`mirror-${device}-${what}-${direction}`);
        }
        const other = left.map((one, i) => [one, right[i]]).filter(([a, b]) => a !== b);
        tell(left.length > 0 && other.length === 0 && left.length === right.length, `${device}, ${what}: ${left.length} things stand where they do from left to right${other.length === 0 ? "" : `, but ${other.slice(0, 4).map((pair) => pair.join(" -> ")).join("; ")}`}`);
      };
      await compare("level", async (code) => {
        await go(`?language=${code}`, { "piano-fox": PLAYED });
        await must(isLevel);
        await wait(1.5);
      }, ".level-stop, .level-path path, .level-way, .level-who, .level-globe, .meadow > div");
      for (const [game, selector] of [["stones", ".game-sheet svg, .game-sheet path[data-name], .screen-key-white, .game-heard, .game-beat, .game-buttons"], ["burrows", ".screen-key-white, .game-heard, [class*=burrow]"], ["hurdles", ".game-sheet svg, .game-beat"]]) {
        await compare(game, async (code) => {
          // Another "#" alone would not load the page anew.
          await send("Page.navigate", { url: "about:blank" });
          await send("Page.navigate", { url: `${address}games.html?seed=1&language=${code}` });
          await wait(0.6);
          await must(`document.querySelector("#app button") !== null`);
          await run(`(() => { const [game, tones, player] = document.querySelectorAll("#app select"); game.value = ${JSON.stringify(game)}; player.value = "you"; document.querySelector("#app button").click(); })()`);
          await must(`document.querySelector(".game .game-card")?.hidden === true || document.querySelector(".game-upright") !== null`, 30);
          await wait(0.8);
        }, selector);
      }
    }
  });
}

async function look(built) {
  const languages = values.language === undefined ? ["ar", "de", "hi", "ja", "pl"] : values.language.split(",");
  await inPage(built === undefined ? {} : { root: built.folder }, async ({ use, go, must, run, keep, tap, address, send }) => {
    for (const language of languages) {
      for (const device of devices) {
        await use(device);
        const found = [];
        const check = async (what, selector, isWhole = true) => {
          await wait(0.5);
          found.push(...(await run(`(${wrongIn})(${JSON.stringify(selector)}, ${isWhole})`)).map((one) => `${what}: ${one}`));
          await keep(`${language}-${device}-${what}`);
        };
        await go(`?language=${language}`, { "piano-fox": SEVERAL, "piano-fox-way": { version: 1, by: "claps", at: Date.now() } });
        await must(`document.querySelector(".who .who-foxes") !== null`);
        await check("who", ".who-words, .who-fox, .who-change", !/phone/.test(device));
        await tap(".who-card:nth-child(2) .who-change");
        await check("dress", ".who-words, .who-seen > canvas, .who-option, .who-label, .who-go, .who-back, .level-adult");
        await tap(".who .level-adult button");
        // On the lowest one, one may have to scroll: it is for an adult.
        await check("delete", ".who-words, .who-delete, .who-sum input, .who-buttons button", device !== "phone-with-bars");
        await tap(".who-keep");
        await tap(".who-back");
        await tap(".who-fox");
        await must(isLevel);
        await wait(1);
        await check("map", ".level-who, .level-way, .level-globe, .level-head h1, .map-world, .level-stop, .level-words");
        await run(showFor("[data-name]"));
        await wait(0.5);
        await check("level", ".level-back, .level-way, .level-head h1, .level-stars, .level-stop, .level-name, .level-words");
        await tap(".level-way");
        await check("ways", ".level-card h2, .level-ways button, .level-adult button, .level-close", device !== "phone-with-bars");
        await tap(".level-adult button:nth-of-type(3)");
        await check("sum", ".backup h2, .backup input, .backup button", false);
        await run(`(() => { const input = document.querySelector(".backup-gate input"); const [a, b] = document.querySelector(".backup-gate").textContent.match(/\\d+/g); input.value = a * b; input.dispatchEvent(new Event("input")); document.querySelector(".backup-gate .backup-plain").click(); })()`);
        await must(`document.querySelector(".parents-boxes") !== null`);
        await check("parents", ".parents h2, .parents h3, .parents p, .parents label, .parents button", false);
        await run(`[...document.querySelectorAll(".parents-boxes:last-child .backup-box:last-child button")][0].click()`);
        await must(`document.querySelector(".backup-both") !== null`);
        await check("backup", ".backup h2, .backup h3, .backup p, .backup button", false);
        // In a game: the count-in, and the pause.
        await go(`?language=${language}`, { "piano-fox": PLAYED });
        await must(isLevel);
        await wait(1);
        await tap(".level-way");
        await must(`document.querySelector(".level-ways button") !== null`, 5);
        await tap(".level-ways button:nth-child(3)");
        await wait(0.5);
        await tap("[data-name=ear]");
        await must(`document.querySelector(".game:not(.level) .game-card")?.hidden === true`, 30);
        await wait(0.5);
        await check("game", ".game:not(.level) .game-buttons button, .game:not(.level) .game-message > span, .game:not(.level) .game-heard");
        await run(`window.dispatchEvent(new KeyboardEvent("keydown", { code: "Escape", key: "Escape" }))`);
        await check("pause", ".game:not(.level) .game-card:not(.game-turn) :is(h2, button)");
        // Whatever an adult reads there.
        await send("Page.navigate", { url: `${address}games.html?language=${language}` });
        await must(`document.querySelectorAll("#app p button").length > 1`);
        await run(`document.querySelectorAll("#app p button")[1].click()`);
        await must(`document.querySelector(".hello") !== null`);
        await wait(1);
        await check("hello", ".hello h2, .hello-choices button, .hello .game-buttons button");
        tell(found.length === 0, `look, ${language}, ${device}: ${found.join("; ") || "nothing covered, cut off or outside"}`);
      }
    }
  });
}

if (isWanted("one")) await one();
const isBuilt = ["choice", "storage", "mirror"].some(isWanted) || (isWanted("look") && values.language === undefined);
const built = isBuilt ? await buildStandIns() : undefined;
try {
  if (isWanted("choice")) await choice(built);
  if (isWanted("storage")) await storage(built);
  if (isWanted("mirror")) await mirror(built);
  if (isWanted("look")) await look(values.language === undefined ? built : undefined);
} finally {
  if (built !== undefined) rmSync(built.folder, { recursive: true, force: true });
}
process.exitCode = failed > 0 ? 1 : 0;
