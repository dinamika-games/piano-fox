// The way of a digital piano through the real Web MIDI of Chrome, on the built page: a virtual piano of ALSA (Linux only) is switched on
// late, plays "Hello, piano!" an octave too high, then "Stepping stones", and is switched off and on in the midst of it. The whole level,
// with a made-up Web MIDI: `level.mjs midi`. Also: what the page may do without being allowed, and whether its policies let it.
//
// Usage: npm run build && node tools/game/midi.mjs [--port 4398]

import { spawn } from "node:child_process";
import { loadavg } from "node:os";
import { createInterface } from "node:readline";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { DEVICES, openPage, wait } from "./browser.mjs";

const { values } = parseArgs({ options: { port: { type: "string", default: "4398" } } });
const OCTAVE = 12;
let failed = 0;
const tell = (isGood, text) => {
  if (!isGood) failed++;
  console.log(`${isGood ? "ok  " : "BAD "} ${text}; load ${loadavg()[0].toFixed(1)}`);
};
const piano = spawn("python3", [fileURLToPath(new URL("virtualpiano.py", import.meta.url))], { stdio: ["pipe", "pipe", "inherit"] });
const struck = [];
createInterface({ input: piano.stdout }).on("line", (line) => struck.push(line.split(" ").map(Number)));
const say = (word) => piano.stdin.write(`${word}\n`);

const page = await openPage({ port: Number(values.port) });
const { run, send } = page;
async function must(condition, seconds = 15) {
  for (let i = 0; i < 20 * seconds; i++) {
    if (await run(condition)) return;
    await wait(0.05);
  }
  throw new Error(`Never came: ${condition}; instead ${await run("document.body.innerText.slice(0, 600)")}`);
}
const click = (selector) => run(`document.querySelector(${JSON.stringify(selector)}).click()`);
const level = `${page.address}?watch&level=1-01`;
const { origin } = new URL(level);
const allow = (setting) => send("Browser.setPermission", { permission: { name: "midi" }, setting, origin });
async function open() {
  await send("Page.navigate", { url: "about:blank" });
  await send("Page.navigate", { url: level });
  await wait(1);
  await must(`(document.querySelector(".level-words")?.textContent ?? "") !== ""`);
}

try {
  await page.resize(DEVICES.computer);
  await send("Page.addScriptToEvaluateOnNewDocument", {
    source: `window.stamps = []; window.asked = 0;
      if (window.MIDIInput !== undefined) {
        const { set, get } = Object.getOwnPropertyDescriptor(MIDIInput.prototype, "onmidimessage");
        Object.defineProperty(MIDIInput.prototype, "onmidimessage", { configurable: true, get, set(then) {
          set.call(this, then && ((event) => { if (event.data[2] > 0) stamps.push(performance.timeOrigin + event.timeStamp); then.call(this, event); }));
        } });
        const { requestMIDIAccess } = Navigator.prototype;
        Navigator.prototype.requestMIDIAccess = function (...all) { asked++; return requestMIDIAccess.apply(this, all); };
      }`,
  });
  await allow("prompt");
  await open();
  await run(`localStorage.clear(); indexedDB.deleteDatabase("piano-fox"); localStorage.setItem("piano-fox", ${JSON.stringify(JSON.stringify({ app: "piano-fox", version: 1, last: "a", sessions: [{ id: "a", created: 0, updated: 0, levels: { "1-01": { stars: {}, done: { listen: "2026-01-02", ear: "2026-01-02" }, begun: {} } } }] }))})`);
  await open();
  const policy = await run(`({ isAllowed: document.featurePolicy?.allowsFeature("midi"), state: undefined })`);
  const state = await run(`navigator.permissions.query({ name: "midi" }).then(({ state }) => state)`);
  await click("[data-name=eye]");
  await must(`document.querySelector(".hello-adult button") !== null`);
  await wait(1);
  tell(policy.isAllowed === true && state === "prompt" && (await run("asked")) === 0, `the page may use MIDI by its policies (${policy.isAllowed}), and asks for it only after an adult has tapped (${state})`);

  await allow("denied");
  await click(".hello-adult button");
  await must(`document.querySelector('.hello[data-scene="trouble"]') !== null`);
  tell(true, `refused: "${await run(`document.querySelector(".hello-words").textContent`)}" ${await run(`document.querySelector(".hello-details")?.textContent`)}`);

  // NOTE: With "midi" alone, Chrome 159 without a window says "granted", and refuses all the same.
  await send("Browser.grantPermissions", { permissions: ["midi", "midiSysex"], origin });
  await open();
  await click("[data-name=eye]");
  await must(`document.querySelector(".hello-adult button") !== null`);
  await click(".hello-adult button");
  await must(`document.querySelector('.hello[data-scene="trouble"]') !== null`);
  say("on");
  await must(`document.querySelector('.hello[data-scene="key"]') !== null`);
  tell(true, "switched on after the question, it is found without another tap");
  for (let i = 0; i < 3; i++) {
    say(60 + OCTAVE);
    await wait(0.3);
  }
  await must(`document.querySelector('.hello[data-scene="confirm"]') !== null`, 5);
  tell(true, `an octave too high: "${await run(`document.querySelector(".hello-adult p").textContent`)}"`);
  await click(".hello-choices button");
  await must(`document.querySelector('.hello[data-scene="done"]') !== null`, 5);
  tell(true, `kept: ${await run(`localStorage.getItem("piano-fox-midi")`)}`);
  await click(".hello-choices button");

  let right = 0;
  let answered = 0;
  const isOver = `document.querySelector(".game:not(.level)") === null`;
  const news = () => run(`gameEvents.slice(${answered}).map(({ event, keys, how }) => ({ event, keys, how }))`);
  for (let i = 0; i < 3000 && !(await run(isOver)); i++) {
    for (const { event, keys, how } of await news()) {
      answered++;
      if (event === "verdict") tell(how === "right", `${keys}: ${how}`);
      if (event === "verdict" && how === "right") right++;
      if (event !== "ask") continue;
      await wait(0.7);
      if (right === 5 && !struck.wasOff) {
        struck.wasOff = true;
        say("off");
        await must(`document.querySelector(".game:not(.level) .game-card")?.hidden === false`, 5);
        tell(true, `switched off: "${await run(`document.querySelector(".game:not(.level) .game-card h2").textContent`)}"`);
        await wait(1);
        say("on");
        await must(`document.querySelector(".game:not(.level) .game-card").hidden`, 5);
        tell(true, "switched on again, it goes on by itself");
        break;
      }
      say(keys[0] + OCTAVE);
    }
    await wait(0.03);
  }
  tell((await run(isOver)) && struck.wasOff === true, `"Stepping stones" was won with ${right} right keys`);
  const stamps = await run("stamps");
  const late = struck.slice(-stamps.length).map(([, at], i) => stamps[i] - at).sort((a, b) => a - b);
  tell(late.length > 10 && late[0] > -5 && late[late.length >> 1] < 20, `the time stamps are ${late[0].toFixed(1)} to ${late.at(-1).toFixed(1)} ms after the strike, in the middle ${late[late.length >> 1].toFixed(1)} (${late.length} strikes)`);
  const loaded = await run(`performance.getEntriesByType("resource").map(({ name }) => name).filter((name) => /\\.(onnx|wasm)/.test(name)).length`);
  const problems = await run("problems");
  tell(loaded === 0 && problems.length === 0, `${loaded} files of the network were loaded; errors in the page: ${problems.join("; ") || "none"}`);
} finally {
  piano.stdin.end();
  await page.close();
}
console.log(failed === 0 ? "All was as it should be." : `${failed} were BAD.`);
process.exitCode = failed === 0 ? 0 : 1;
