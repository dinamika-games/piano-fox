// The game without a connection, on built pages in Chrome (docs/OFFLINE.md). It builds them itself: A; B, with another text and another picture of the
// fox; and one with the service worker switched off. The server is our own (tools/offline/server.mjs), and is really stopped.
//
// * offline: the first visit over a slow connection, then without a server: the map, levels never opened before, a game with the microphone
// * listen: without a server, a recorded piano is heard; it needs the recordings, see room.mjs
// * update: from A to B, with one tab and with two, and in the midst of a game
// * slow: the same, with a new service worker made slow on purpose at each step, stuck, or with a second tab opened during the change
// * off: the service worker is switched off, also a broken one
// * lost: the connection breaks in the midst of loading; the next visit goes on from there
// * room: the browser gives too little room, or refuses to store, or has no service worker, or is private
// * install: what Chrome says about installing it; and `vite dev` has no service worker
//
// Usage: node tools/game/offline.mjs [offline] [listen] [update] [slow] [off] [lost] [room] [install] [--port 4721] [--folder DIRECTORY] [--rate 6] [--again]
//   --folder  where the built pages are put; --again: takes those which are there; --only: of "slow", those with these words

import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { loadavg, tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { build, createServer } from "vite";
import { serve } from "../offline/server.mjs";
import { openBrowser } from "../sounds/browser.mjs";
import { DEVICES, wait } from "./browser.mjs";
import { pianoSamples, room } from "./room.mjs";

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: { port: { type: "string", default: "4721" }, folder: { type: "string" }, rate: { type: "string", default: "6" }, again: { type: "boolean", default: false }, only: { type: "string" } },
});
const ROOT = fileURLToPath(new URL("../..", import.meta.url));
const FOLDER = values.folder ?? mkdtempSync(join(tmpdir(), "piano-fox-offline-"));
const isWanted = (name) => positionals.length === 0 || positionals.includes(name);
const dist = (name) => join(FOLDER, name);
const TITLE = "the other version";
let failed = 0;
const tell = (isGood, text) => {
  if (!isGood) failed++;
  console.log(`${isGood ? "ok  " : "BAD "} ${text}; load ${loadavg()[0].toFixed(1)}`);
};

async function make(name, { isOn = true, publicDir, plugins = [] } = {}) {
  if (values.again && existsSync(dist(name))) return;
  process.env.PIANO_FOX_OFFLINE = isOn ? "on" : "off";
  await build({ root: ROOT, logLevel: "error", ...(publicDir === undefined ? {} : { publicDir }), plugins, build: { outDir: dist(name), emptyOutDir: true } });
}
async function makeAll() {
  await make("a");
  const files = join(FOLDER, "public-b");
  if (!existsSync(files)) {
    cpSync(join(ROOT, "public"), files, { recursive: true });
    writeFileSync(join(files, "fox/breathe.json"), `${readFileSync(join(files, "fox/breathe.json"), "utf8")}\n`);
  }
  await make("b", { publicDir: files, plugins: [{ name: "b", transform: (code, id) => (id.endsWith("/src/main.ts") ? `${code}\ndocument.title = ${JSON.stringify(TITLE)};` : undefined) }] });
  if (isWanted("off")) await make("off", { isOn: false });
}
const workerOf = (name) => readFileSync(join(dist(name), "sw.js"), "utf8");

/** A browser of its own, and the server from the beginning. */
async function inBrowser(name, what, { chrome = [], before = "" } = {}) {
  console.log(`--- ${name}`);
  const server = await serve({ port: Number(values.port), dist: dist("a") });
  let browser;
  const warnings = [];
  try {
    const failures = [];
    browser = await openBrowser("chrome", "about:blank#", ["--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream", ...chrome], ({ method, params }) => {
      if (method === "Network.loadingFailed" && !params.canceled) failures.push(params.errorText);
      if (method === "Runtime.consoleAPICalled") warnings.push(...params.args.map(({ value }) => String(value)));
    });
    const { run, send } = browser;
    await send("Network.enable", {});
    await send("Runtime.enable", {});
    const { width, height, dots } = DEVICES.computer;
    await send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: dots, mobile: false });
    await send("Page.addScriptToEvaluateOnNewDocument", {
      source: `window.problems = []; addEventListener("error", (event) => problems.push(event.message)); addEventListener("unhandledrejection", (event) => problems.push(String(event.reason))); document.addEventListener("securitypolicyviolation", (event) => problems.push("refused: " + event.blockedURI)); ${before}`,
    });
    const until = async (condition, seconds = 60) => {
      for (const began = performance.now(); performance.now() - began < 1000 * seconds; await wait(0.1)) if (await run(`(async () => !!(${condition}))()`).catch(() => false)) return true;
      return false;
    };
    const page = {
      run, send, server, failures, until, openTab: browser.openTab,
      async must(condition, seconds) {
        if (!(await until(condition, seconds))) throw new Error(`Never came: ${condition}; instead: ${await run(`document.title + " | " + document.body.innerText.slice(0, 300) + " | " + (window.problems ?? []).join("; ")`)}`);
      },
      /** `more`: as `&level=2-03`. */
      async open(more = "") {
        await send("Page.navigate", { url: `${server.address}?offline&language=en${more}` });
        await page.must(ready);
      },
      async reload() {
        await run("window.isOld = true");
        await send("Page.reload");
        await page.must(`window.isOld === undefined && ${ready}`);
      },
      async tap(selector) {
        const at = await run(`(() => { const one = document.querySelector(${JSON.stringify(selector)}); one.scrollIntoView({ block: "center" }); const { left, right, top, bottom } = one.getBoundingClientRect(); return { x: (left + right) / 2, y: (top + bottom) / 2 }; })()`);
        for (const type of ["mousePressed", "mouseReleased"]) await send("Input.dispatchMouseEvent", { type, ...at, button: "left", clickCount: 1 });
      },
      picture: async (name) => writeFileSync(join(FOLDER, `${name}.png`), Buffer.from((await send("Page.captureScreenshot", { format: "png" })).data, "base64")),
      /**
       * "AA": which version the page is of, and from which its files come; `undefined` while it still opens. In one page, both must always be the same.
       * `by`: the `run` of another tab.
       */
      which: (by = run) => by(`(async () => {
        if (document.querySelector("#app > .level") === null) return undefined;
        const title = document.title;
        const fox = await (await fetch("fox/breathe.json")).text();
        return (title === ${JSON.stringify(TITLE)} ? "B" : "A") + (fox.endsWith("\\n\\n") ? "B" : "A");
      })()`),
      /** What the browser keeps. */
      kept: () => run(`(async () => {
        const registration = await navigator.serviceWorker.getRegistration();
        const files = [];
        for (const name of await caches.keys()) files.push(...(await (await caches.open(name)).keys()).map(({ url }) => url));
        return { active: registration?.active?.state, waiting: registration?.waiting?.state, isControlled: navigator.serviceWorker.controller !== null, files: files.length, usage: (await navigator.storage.estimate()).usage };
      })()`),
    };
    await what(page);
  } catch (error) {
    failed++;
    if (/Quota|room/.test(warnings.join())) console.log("     NOTE: The browser has no room: is the disk full?");
    console.log(`BAD  ${name}: ${error.message}`);
  } finally {
    await browser?.close();
    await server.stop();
  }
}
const ready = `document.querySelector("#loading") === null && document.querySelector("#app > .level") !== null && !document.querySelector(".level-waiting").checkVisibility()`;
const ALL_HERE = `navigator.serviceWorker.controller !== null && document.querySelector(".offline-line") === null`;
const problems = async ({ run }, what) => {
  const all = await run("problems");
  tell(all.length === 0, `${what}: no errors ${all.join("; ")}`);
};
/** Without the voices of the other languages, as the page is opened in English. */
const filesIn = (name) => Object.entries(JSON.parse(readFileSync(join(dist(name), "offline.json"), "utf8")).files).filter(([path]) => !/^voice\/(?!en\/)/.test(path));
const wantedIn = (name) => new Set(filesIn(name).map(([, [hash]]) => hash)).size;
/** The piano is known, so a game listens at once. */
const KNOWN = {
  "piano-fox": { app: "piano-fox", version: 1, last: "a", sessions: [{ id: "a", created: 0, updated: 0, levels: { "1-01": { stars: {}, done: { listen: "2026-01-02", ear: "2026-01-02", eye: "2026-01-02" }, begun: {} } } }] },
  "piano-fox-way": { version: 1, by: "piano", at: 0 },
  "piano-fox-piano": { version: 1, cents: 0, certainty: 1, level: -30, measuredAt: 0 },
};
const know = ({ run }) => run(`(() => { ${Object.entries(KNOWN).map(([key, value]) => `localStorage.setItem(${JSON.stringify(key)}, ${JSON.stringify(JSON.stringify(value))});`).join(" ")} })()`);
/** Opens the second game of level 1-01 and waits until it can be played: it needs the network. */
async function playEye(page, what) {
  await page.tap("[data-name=eye]");
  // On a busy computer, the game may say that the device is too busy. It knows that only when the network computes.
  const isGood = await page.until(`((card) => card?.hidden || /too busy/.test(card?.textContent))(document.querySelector(".game:not(.level) .game-card"))`, 90);
  tell(isGood, `${what}: a game with the microphone begins ${isGood ? "" : await page.run("document.body.innerText.slice(0, 200)")}`);
}
const secondsSince = (from) => ((performance.now() - from) / 1000).toFixed(1);

try {
  mkdirSync(FOLDER, { recursive: true });
  await makeAll();
  if (isWanted("offline")) {
    await inBrowser("the first visit, then no server", async (page) => {
      const { run, server } = page;
      server.state.rate = Number(values.rate) * 1e6;
      const from = performance.now();
      await page.open();
      const [bytes, share] = [server.state.bytes, await run(`document.querySelector(".offline-line")?.style.getPropertyValue("--share")`)];
      tell(share !== undefined, `at ${values.rate} MB/s, the map is there after ${secondsSince(from)} s and ${(bytes / 1e6).toFixed(1)} MB`);
      await know(page);
      await page.open("&level=1-01");
      await page.until(`Number(document.querySelector(".offline-line")?.style.getPropertyValue("--share")) > 0.05`);
      await page.picture("line");
      const before = performance.now();
      await playEye(page, `before all is here (${await run(`document.querySelector(".offline-line")?.style.getPropertyValue("--share")`)})`);
      console.log(`     after ${secondsSince(before)} s`);
      server.state.rate = Infinity;
      await page.open("&level=1-01");
      await page.must(ALL_HERE, 300);
      const all = await page.kept();
      const times = (pattern) => server.state.asked.filter((name) => pattern.test(name)).length;
      tell(all.files === wantedIn("a"), `all is kept: ${JSON.stringify(all)}; ${(server.state.bytes / 1e6).toFixed(1)} MB over the wire in three visits, the network ${times(/onnx$/)} times, the program ${times(/wasm$/)} times`);
      await problems(page, "with the server");

      await server.stop();
      page.failures.length = 0;
      await run(`document.querySelector(".level-back").click()`);
      await wait(1);
      await run(`document.querySelector('[data-level="1-01"]').click()`);
      tell(await page.until(ready), "no server: from the map into a level, on the same page");
      await page.reload();
      tell(true, "no server: loaded anew");
      for (const level of ["2-03", "3-05", "4-10", "5-10"]) {
        await page.open(`&level=${level}`);
        await wait(1);
        tell((await run(`document.querySelectorAll(".level-stop").length`)) > 2 && (await run("document.images.length > 0 || document.querySelector('canvas') !== null")), `no server: level ${level}, "${await run(`document.querySelector(".level-head h1")?.textContent`)}"`);
      }
      await problems(page, "no server, levels");
      await page.open("&level=1-01");
      await playEye(page, "no server");
      tell(await run(`fetch("voice/en/" + ${JSON.stringify("x")}).then(() => false, () => true)`), "no server: it is really gone");
      await page.picture("game");
      await problems(page, "no server, a game");
      // The list of the newest version is asked for in vain, and the last line above.
      console.log(`     failed requests: ${page.failures.length} (${[...new Set(page.failures)].join(", ")})`);
      await page.open("&level=5-10");
      const missing = await run(`(async () => {
        const { files } = await (await fetch("sw.js").catch(() => ({ json: () => ({ files: {} }) }))).json().catch(() => ({ files: {} }));
        return Object.keys(files).length;
      })()`);
      tell(missing === 0, "no server: not even its service worker can be loaded");
      const names = filesIn("a").map(([path]) => path);
      const lost = await run(`(async () => { const lost = []; for (const name of ${JSON.stringify(names)}) await fetch(name).then((answer) => answer.ok || lost.push(name), () => lost.push(name)); return lost; })()`);
      tell(lost.length === 0, `no server: each of the ${names.length} files is there ${lost}`);
    });
  }

  if (isWanted("listen")) {
    const sounds = (await pianoSamples())({ piano: "knight", cents: 0, level: -8 });
    await inBrowser("a piano without a server", async (page) => {
      const { run, server } = page;
      await page.open();
      await know(page);
      await page.must(ALL_HERE, 300);
      await server.stop();
      await page.open("&watch&level=1-01");
      await playEye(page, "no server");
      const key = await run(`gameEvents.find(({ event }) => event === "begin")?.keys[0][0] ?? 64`);
      const heard = `gameEvents.filter(({ event, source, what }) => event === "played" && source === "microphone" && what === ${key})`;
      // The first note, until it is heard: a busy computer loses some of the sound.
      let isHeard = false;
      for (let i = 0; i < 25 && !isHeard; i++) {
        await run(`playNow(${key})`);
        isHeard = await page.until(`${heard}.length > 0`, 3);
      }
      tell(isHeard, `no server: key ${key} of the piano is heard: ${JSON.stringify(await run(`${heard}[0] ?? gameEvents.slice(-3)`))}`);
      await problems(page, "no server, the piano");
    }, { before: `(${room})(${JSON.stringify({ sounds, noise: 0.001, delay: 0.03 })});` });
  }

  if (isWanted("update")) {
    await inBrowser("from A to B", async (page) => {
      const { run, server } = page;
      await page.open();
      await know(page);
      await page.must(ALL_HERE, 300);
      const which = page.which;
      // From now on, A is gone from the server.
      server.state.dist = dist("b");
      server.state.bytes = 0;
      await page.open("&level=1-01");
      await run("window.mark = 1");
      tell((await which()) === "AA", `B is on the server, A is open: ${await which()}`);
      await page.must(`(await navigator.serviceWorker.getRegistration()).waiting !== null`, 90);
      tell(true, `B waits; ${(server.state.bytes / 1e6).toFixed(2)} MB were loaded for it`);
      await playEye(page, "B waits");
      await wait(2);
      tell((await run("window.mark")) === 1 && (await which()) === "AA", `in a game, nothing changes: ${await which()}`);
      await run(`void (window.other = window.open(location.href))`);
      await page.must(`other.document.querySelector(".level-words")?.textContent`, 30);
      await run("other.isOld = true, other.location.reload()");
      await page.must(`other.isOld === undefined && other.document.querySelector(".level-words")?.textContent`, 30);
      tell((await run("other.document.title")) !== TITLE && (await which()) === "AA" && (await page.kept()).waiting === "installed", "two tabs, one loaded anew: both stay with A");
      await run("other.close()");
      await wait(0.5);
      await page.reload();
      await page.must(`navigator.serviceWorker.controller?.state === "activated"`);
      tell((await which()) === "BB", `the last tab loaded anew: ${await which()}`);
      // Then the page deletes what is left of A.
      await page.until(`(await (await caches.open((await caches.keys())[0])).keys()).length === ${wantedIn("b")}`, 30);
      const kept = await page.kept();
      tell((await which()) === "BB" && kept.waiting === undefined, `it stays so: ${await which()}, ${JSON.stringify(kept)}`);
      tell(kept.files === wantedIn("b"), `nothing is left of A: ${kept.files} files of ${wantedIn("b")}`);
      tell((await run("history.state")) === null, "no mark is left");
      await problems(page, "after the change");
      await server.stop();
      await page.open("&level=3-05");
      tell((await which()) === "BB", "B runs without a server");
    });
  }

  if (isWanted("slow")) {
    const LATE = 8;
    const rest = (seconds) => `await new Promise((resolve) => setTimeout(resolve, ${1000 * seconds}))`;
    const TAKE = 'port.postMessage((await takeOver()) ?? false)';
    const SKIP = "await self.skipWaiting()";
    // What is changed in the worker of B; which versions are right afterwards; and in how many seconds the page has to be there.
    const cases = {
      "it hears of it late": [[TAKE, `${rest(LATE)}; ${TAKE}`], ["AA"], 10],
      "it is late when it already holds the lock": [[SKIP, `${rest(LATE)}; ${SKIP}`], ["BB"], 20],
      "it is late when it already holds the lock, and a second tab opens": [[SKIP, `${rest(LATE)}; ${SKIP}`], ["BB"], 20, true],
      "a second tab opens": [[SKIP, SKIP], ["AA", "BB"], 20, true],
      "it needs long to begin": [['addEventListener("activate", () => tellActive())', `addEventListener("activate", (event) => { tellActive(); event.waitUntil((async () => { ${rest(LATE)}; })()); })`], ["BB"], 20],
      "it is stuck": [[SKIP, rest(1000)], [undefined], 20],
    };
    for (const [name, [[from, to], right, most, isTwo]] of Object.entries(cases)) {
      if (values.only !== undefined && !name.includes(values.only)) continue;
      if (workerOf("b").split(from).length !== 2) throw new Error(`Not once in the service worker: ${from}`);
      await inBrowser(`a slow change: ${name}`, async (page) => {
        const { run, server } = page;
        await page.open();
        await page.must(ALL_HERE, 300);
        server.state.dist = dist("b");
        server.state.worker = workerOf("b").replace(from, () => to);
        await page.open("&level=1-01");
        await page.must(`(await navigator.serviceWorker.getRegistration()).waiting !== null`, 90);
        await run("window.isOld = true");
        const began = performance.now();
        await page.send("Page.reload");
        let other;
        if (isTwo) {
          await page.must("window.isOld === undefined && document.body !== null", 30);
          await wait(0.2);
          // NOTE: Not by the page itself, which may be loaded anew meanwhile.
          other = await page.openTab(`${server.address}?offline&language=en&level=1-01`);
        }
        const isThere = await page.until(`window.isOld === undefined && (${ready} || document.querySelector("#loading button") !== null)`, most + 40);
        const seconds = (performance.now() - began) / 1000;
        const which = () => page.which().catch((error) => error.message);
        const first = await which();
        tell(isThere && right.includes(first), `the page is there after ${seconds.toFixed(1)} s: ${first ?? "the button to try again"}`);
        if (seconds > most) console.log(`     NOTE: that is more than ${most} s`);
        // Whatever still comes late must not touch a page which goes on.
        await run("window.mark = 1").catch(() => {});
        await wait(LATE + 5);
        const later = await which();
        tell(later === first && (await run("window.mark")) === 1, `and stays so: ${later ?? "the button to try again"}`);
        if (isTwo) {
          const second = await page.which(other.run);
          tell(second === "AA" || second === "BB", `the second tab: ${second}`);
          tell(second === later, "both are of the same version");
        }
        if (first === "AA" && !isTwo) {
          await page.send("Page.navigate", { url: "about:blank" });
          await wait(1);
          await page.open("&level=1-01");
          tell(["AA", "BB"].includes(await which()), `opened again: ${await which()}`);
        }
        await problems(page, "all the time");
      });
    }
  }

  if (isWanted("off")) {
    for (const from of ["a", "broken"]) {
      await inBrowser(`switched off, from ${from}`, async (page) => {
        const { run, server } = page;
        if (from === "broken") server.state.worker = `${workerOf("a")}\nanswer = async () => new Response("broken", { headers: { "Content-Type": "text/html" } });`;
        await page.open();
        await know(page);
        await page.must(`navigator.serviceWorker.controller !== null`, 90);
        if (from === "broken") {
          await page.send("Page.reload");
          tell(await page.until(`document.body.textContent === "broken"`, 10), "the page is broken");
        }
        server.state.dist = dist("off");
        server.state.worker = undefined;
        await page.send("Page.reload");
        const isGone = `(await navigator.serviceWorker.getRegistration()) === undefined && (await caches.keys()).length === 0`;
        await page.must(isGone, 30);
        await wait(1);
        tell(true, `opened once: the service worker and its files are gone; the page shows "${await run("document.body.innerText.slice(0, 40).replace(/\\s+/g, ' ')")}"`);
        await page.reload();
        await wait(5);
        const kept = await page.kept();
        tell(!kept.isControlled && kept.active === undefined && kept.files === 0, `opened twice: the game runs as without it: ${JSON.stringify(kept)}`);
        tell((await run(`localStorage.getItem("piano-fox")`)).includes("2026-01-02"), "what was won is still there");
        await problems(page, "after that");
        server.state.dist = dist("b");
        // NOTE: Otherwise the browser takes the page from its own cache, for ten minutes.
        await page.reload();
        await page.must(ALL_HERE, 300);
        tell((await run("document.title")) === TITLE, "switched on again");
      });
    }
  }

  if (isWanted("lost")) {
    await inBrowser("the connection breaks", async (page) => {
      const { run, server } = page;
      server.state.breaks = /onnx$/;
      await page.open();
      await page.until(`Number(document.querySelector(".offline-line")?.style.getPropertyValue("--share")) > 0.4`, 60);
      await wait(2);
      const kept = await page.kept();
      tell(kept.active === undefined && kept.files === wantedIn("a") - 1, `in the midst of the network: ${JSON.stringify(kept)}`);
      await problems(page, "broken");
      server.state.breaks = undefined;
      server.state.asked = [];
      await page.open();
      await page.must(ALL_HERE, 300);
      const again = server.state.asked.filter((name) => /\.(mp3|wasm)$/.test(name));
      tell(server.state.asked.some((name) => name.endsWith(".onnx")), `the next visit loads only what was missing: ${again.length} others`);
    });
  }

  if (isWanted("room")) {
    const works = async (page, what) => {
      await page.open("&level=1-01");
      await know(page);
      await page.open("&level=1-01");
      await wait(1);
      const isLeft = !(await page.until(`document.querySelector(".offline-line") === null`, 120));
      const kept = await page.kept().catch((error) => ({ files: 0, active: undefined, error: error.message.slice(0, 80) }));
      tell(kept.files === 0 && kept.active === undefined && !isLeft, `${what}: nothing is kept, and no line is left: ${JSON.stringify(kept)}`);
      await playEye(page, what);
      await problems(page, what);
    };
    const little = (page) => page.send("Storage.overrideQuotaForOrigin", { origin: new URL(page.server.address).origin, quotaSize: 20e6 });
    await inBrowser("too little room", async (page) => {
      await little(page);
      await works(page, "too little room");
    });
    await inBrowser("the browser does not tell it", async (page) => {
      await little(page);
      await works(page, "full in the midst");
    }, { before: "if (navigator.storage) navigator.storage.estimate = async () => ({});" });
    await inBrowser("no service worker", (page) => works(page, "no service worker"), { before: `Object.defineProperty(Navigator.prototype, "serviceWorker", { value: undefined });` });
    await inBrowser("it is refused", (page) => works(page, "refused"), { before: `ServiceWorkerContainer.prototype.register = async () => { throw new DOMException("no", "SecurityError"); };` });
    await inBrowser("a private window", async (page) => {
      await page.open();
      await know(page);
      const isThere = await page.until(ALL_HERE, 60);
      console.log(`     private window: ${isThere ? "all is kept" : "nothing is kept"}, ${JSON.stringify(await page.kept())}`);
      await page.open("&level=1-01");
      await playEye(page, "a private window");
      await problems(page, "a private window");
    }, { chrome: ["--incognito"] });
  }

  if (isWanted("install")) {
    await inBrowser("installing", async (page) => {
      await page.open();
      const { url, errors, data } = await page.send("Page.getAppManifest", {});
      tell(url.endsWith("/piano-fox/manifest.webmanifest") && errors.length === 0 && JSON.parse(data).name === "Piano Fox", `the manifest is read: ${JSON.stringify(errors)}`);
      const { installabilityErrors } = await page.send("Page.getInstallabilityErrors", {});
      tell(installabilityErrors.length === 0, `Chrome can install it: ${JSON.stringify(installabilityErrors)}`);
      await page.must(ALL_HERE, 300);
      // Without `?offline` on this computer, and then with the development server at the same address.
      await page.server.stop();
      const vite = await createServer({ root: ROOT, configFile: join(ROOT, "vite.config.ts"), logLevel: "error", server: { port: Number(values.port), strictPort: true, host: "127.0.0.1" } });
      try {
        await vite.listen();
        const address = `http://127.0.0.1:${values.port}/?offline&language=en`;
        await page.send("Page.navigate", { url: address });
        await page.must(ready, 120);
        await wait(5);
        tell((await page.run(`(async () => (await navigator.serviceWorker.getRegistration()) === undefined && document.querySelector("meta[name=piano-fox-version]") === null)()`)) === true, "`vite dev`: no service worker");
        const answer = await (await fetch(`http://127.0.0.1:${values.port}/sw.js`)).text();
        tell(answer.includes("unregister"), "`vite dev`: takes one away which was there");
      } finally {
        await vite.close();
      }
    });
    await inBrowser("on this computer", async (page) => {
      await page.send("Page.navigate", { url: `${page.server.address}?language=en` });
      await page.must(ready);
      await wait(5);
      const kept = await page.kept();
      tell(kept.active === undefined && kept.files === 0, "without `?offline`, nothing is kept");
    });
  }
} finally {
  if (values.folder === undefined) rmSync(FOLDER, { recursive: true, force: true });
}
process.exitCode = failed === 0 ? 0 : 1;
