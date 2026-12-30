// Waits for a game on the built page in Chrome, as a child with a known piano does, and looks at what it sees meanwhile:
//
// * slow: over a connection of 10 MB/s, with nothing in the cache: what is told, one after the other?
// * cached: once more, with all in the cache; and then a second game after the first: how long do they take?
// * busy: does the sign turn while the page itself hangs, and with less motion?
// * lost: the connection breaks in the midst of the network: does the message come?
//
// The server is our own, as slow as wanted, and sends what GitHub Pages does: no isolation (so one thread), and files to keep for ten minutes.
//
// Usage: npm run build && node tools/game/waiting.mjs [slow] [cached] [busy] [lost] [--rate 10] [--device computer] [--pictures DIRECTORY]

import { createReadStream, existsSync, mkdirSync, statSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { loadavg } from "node:os";
import { extname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { openBrowser } from "../sounds/browser.mjs";
import { load } from "../tuning/network.mjs";
import { DEVICES, wait } from "./browser.mjs";

const { values, positionals } = parseArgs({ allowPositionals: true, options: { rate: { type: "string", default: "10" }, device: { type: "string", default: "computer" }, pictures: { type: "string" } } });
const isWanted = (name) => positionals.length === 0 || positionals.includes(name);
const GAME_TEXTS = (await load("src/texts/en.ts")).default.game;
let failed = 0;
const tell = (isGood, text) => {
  if (!isGood) failed++;
  console.log(`${isGood ? "ok  " : "BAD "} ${text}; load ${loadavg()[0].toFixed(1)}`);
};

const DIST = fileURLToPath(new URL("../../dist", import.meta.url));
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".mjs": "text/javascript", ".css": "text/css", ".wasm": "application/wasm", ".json": "application/json", ".webp": "image/webp", ".png": "image/png", ".svg": "image/svg+xml" };
/** In bytes a second, for all together; `isLost`: the network breaks after a third. */
const net = { rate: Infinity, isLost: false };
let free = 0;
const server = createServer((request, answer) => {
  const name = decodeURIComponent(new URL(request.url, "http://x").pathname);
  const file = join(DIST, name.endsWith("/") ? `${name}index.html` : name);
  if (!file.startsWith(DIST) || !existsSync(file)) return answer.writeHead(404).end();
  const { size } = statSync(file);
  answer.writeHead(200, { "Content-Type": TYPES[extname(file)] ?? "application/octet-stream", "Content-Length": size, "Cache-Control": "max-age=600" });
  let sent = 0;
  const stream = createReadStream(file, { highWaterMark: 64 * 1024 });
  answer.on("close", () => stream.destroy());
  stream.on("data", (piece) => {
    sent += piece.length;
    if (net.isLost && file.endsWith(".onnx") && sent > size / 3) return answer.destroy();
    stream.pause();
    const now = performance.now();
    free = Math.max(free, now) + (1000 * piece.length) / net.rate;
    setTimeout(() => answer.write(piece, () => stream.resume()), free - now);
  });
  stream.on("end", () => setTimeout(() => answer.end(), Math.max(0, free - performance.now())));
});
await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
const address = `http://127.0.0.1:${server.address().port}/`;

/** When each picture of the page came: made by the browser, whatever the page does. */
let frames = [];
const browser = await openBrowser("chrome", `${address}test.html`, ["--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream"], ({ method, params }) => {
  if (method !== "Page.screencastFrame") return;
  frames.push({ at: params.metadata.timestamp, data: params.data });
  void browser.send("Page.screencastFrameAck", { sessionId: params.sessionId });
});
const { run, send } = browser;
// NOTE: Or Chrome goes on, if this is stopped.
process.on("SIGTERM", () => {
  browser.kill();
  process.exit(1);
});

/** Runs in the page before all else: writes down what is shown, and how long the page hangs. */
function watch() {
  window.problems = [];
  addEventListener("error", (event) => problems.push(event.message));
  document.addEventListener("securitypolicyviolation", (event) => problems.push(`refused: ${event.blockedURI}`));
  window.waited = { texts: [], hung: 0 };
  let before = performance.now();
  const look = () => {
    const now = performance.now();
    waited.hung = Math.max(waited.hung, now - before);
    before = now;
    const isSeen = (one) => one !== undefined && one.checkVisibility();
    const text = [...document.querySelectorAll(".game:not(.level) .waiting p, .level .waiting p, #loading")].filter(isSeen).map((one) => one.textContent.trim())[0] ?? "";
    if (waited.texts.at(-1)?.text !== text) waited.texts.push({ at: Math.round(now), text });
    requestAnimationFrame(look);
  };
  requestAnimationFrame(look);
}
await send("Page.addScriptToEvaluateOnNewDocument", { source: `(${watch})()` });
const { dots, ...size } = DEVICES[values.device];
await send("Emulation.setDeviceMetricsOverride", { ...size, deviceScaleFactor: dots, mobile: dots > 1 });

const stored = {
  "piano-fox": { app: "piano-fox", version: 1, last: "a", sessions: [{ id: "a", created: 0, updated: 0, coat: { fur: "night", scarf: "pink" }, levels: { "1-01": { stars: {}, done: { listen: "2026-01-02", ear: "2026-01-02", eye: "2026-01-02" }, begun: {} } } }] },
  "piano-fox-way": { version: 1, by: "piano", at: 0 },
  "piano-fox-piano": { version: 1, cents: 0, certainty: 1, level: -30, measuredAt: 0 },
};
await run(`(() => { ${Object.entries(stored).map(([key, value]) => `localStorage.setItem(${JSON.stringify(key)}, ${JSON.stringify(JSON.stringify(value))});`).join(" ")} })()`);

async function until(condition, seconds) {
  for (const began = performance.now(); performance.now() - began < 1000 * seconds; await wait(0.05)) if (await run(condition)) return true;
  return false;
}
async function keep(name) {
  if (values.pictures === undefined) return;
  mkdirSync(values.pictures, { recursive: true });
  writeFileSync(join(values.pictures, `${name}.png`), Buffer.from((await send("Page.captureScreenshot", { format: "png" })).data, "base64"));
}
const openLevel = async () => {
  await send("Page.navigate", { url: "about:blank" });
  await send("Page.navigate", { url: `${address}?language=en&level=1-01` });
  if (values.pictures !== undefined) for (const name of ["page", "level"]) {
    await wait(0.45);
    await keep(name);
  }
  if (!(await until(`document.querySelector(".level-words")?.textContent !== "" && document.querySelector(".level-stop") !== null && !document.querySelector(".level-waiting").checkVisibility()`, 60))) throw new Error("The level does not come.");
};
const tap = async (selector) => {
  const at = await run(`(() => { const { left, right, top, bottom } = document.querySelector(${JSON.stringify(selector)}).getBoundingClientRect(); return { x: (left + right) / 2, y: (top + bottom) / 2 }; })()`);
  await run("waited.hung = 0, waited.texts = [], waited.began = performance.now()");
  for (const type of ["mousePressed", "mouseReleased"]) await send("Input.dispatchMouseEvent", { type, ...at, button: "left", clickCount: 1 });
};
// NOTE: On a busy computer, one thread may be too slow for the hearing, and the game then says so. That is no matter of the loading.
const isLoaded = `[true, ${JSON.stringify(GAME_TEXTS.late)}].includes(((card) => card?.hidden || card?.querySelector("h2")?.textContent)(document.querySelector(".game:not(.level) .game-card")))`;
/** Taps on the picture of a game, and waits until it can be played. */
async function play(sublevel, what, seconds = 90) {
  await tap(`[data-name=${sublevel}]`);
  const isGood = await until(isLoaded, seconds);
  const { texts, hung, took, problems } = await run(`({ texts: waited.texts.map(({ at, text }) => [at - Math.round(waited.began), text]), hung: waited.hung, took: performance.now() - waited.began, problems })`);
  tell(isGood && problems.length === 0, `${what}: ${(took / 1000).toFixed(1)} s until the game begins; the page hung for ${Math.round(hung)} ms at most ${problems.join("; ")}`);
  let last = "";
  for (const [at, text] of texts) {
    const kind = text.replace(/\d+/, "");
    if (kind !== last && text !== "") console.log(`       ${(at / 1000).toFixed(1).padStart(5)} s  ${text}`);
    last = kind;
  }
  return texts;
}
const leave = async () => {
  await run(`document.querySelector('.game:not(.level) .game-buttons button').click()`);
  await run(`[...document.querySelectorAll(".game:not(.level) .game-card button:not(.voice-row *)")].at(-1).click()`);
  await until(`!document.querySelector(".level").hidden`, 5);
};
/** The longest time in which the browser showed no new picture, in ms. */
async function stillest(seconds, meanwhile = "") {
  frames = [];
  await send("Page.startScreencast", { format: "jpeg", quality: 40, maxWidth: 400, maxHeight: 300 });
  await wait(0.5);
  const from = Date.now() / 1000;
  if (meanwhile !== "") await run(meanwhile);
  else await wait(seconds);
  const until = Date.now() / 1000;
  await wait(0.3);
  await send("Page.stopScreencast");
  const changed = frames.filter(({ data }, i) => i === 0 || data !== frames[i - 1].data).map(({ at }) => at).filter((at) => at > from && at < until);
  return { pictures: changed.length, gap: Math.round(1000 * [from, ...changed, until].reduce((most, at, i, all) => (i === 0 ? 0 : Math.max(most, at - all[i - 1])), 0)) };
}

try {
  if (isWanted("slow")) {
    net.rate = Number(values.rate) * 1e6;
    await openLevel();
    const texts = await play("eye", `with nothing in the cache, ${values.rate} MB/s`);
    tell(["Loading the piano model, ", "Loading the program", "Starting the piano model"].every((one) => texts.some(([, text]) => text.startsWith(one))), "all steps were told");
    net.rate = Infinity;
  }
  if (isWanted("cached")) {
    await openLevel();
    await play("eye", "with all in the cache");
    await leave();
    await play("eye", "a second game after it");
  }
  if (isWanted("busy")) {
    for (const motion of ["no-preference", "reduce"]) {
      await send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: motion }] });
      net.rate = 3e6;
      await send("Network.clearBrowserCache");
      await openLevel();
      await tap("[data-name=eye]");
      await until(`(document.querySelector(".game:not(.level) .waiting p")?.textContent ?? "").includes(" MB")`, 20);
      await keep(`waiting-${motion}`);
      const { pictures, gap } = await stillest(0, `new Promise((resolve) => setTimeout(() => { const end = performance.now() + 2000; while (performance.now() < end); resolve(); }))`);
      tell(pictures > 15 && gap < 400, `${motion}: while the page hangs for 2 s, the sign has ${pictures} pictures, ${gap} ms apart at most`);
      net.rate = Infinity;
      const all = stillest(3);
      const { pictures: more, gap: most } = await all;
      tell(most < 500, `${motion}: while the network comes and starts, ${more} pictures in 3 s, ${most} ms apart at most`);
    }
    await send("Emulation.setEmulatedMedia", { features: [] });
  }
  if (isWanted("lost")) {
    net.isLost = true;
    await send("Network.clearBrowserCache");
    await openLevel();
    await tap("[data-name=eye]");
    const isTold = await until(`document.querySelector(".game:not(.level) .game-card h2")?.textContent.startsWith("I cannot hear anything") === true`, 20);
    tell(isTold && !(await run(`document.querySelector(".game:not(.level) .waiting") !== null`)), `the connection breaks: "${await run(`document.querySelector(".game:not(.level) .game-card")?.innerText.replace(/\\s+/g, " ")`)}"`);
    await keep("lost");
    net.isLost = false;
    await run(`document.querySelector(".game:not(.level) .game-card button").click()`);
    tell(await until(isLoaded, 60), `"Try again", and it plays`);
  }
} finally {
  await browser.close();
  server.closeAllConnections();
  server.close();
}
process.exitCode = failed === 0 ? 0 : 1;
