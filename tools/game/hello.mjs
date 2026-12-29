// Tries "Hello, piano!" and "Hello, hands!" on the built page in Chrome:
//
// * piano: a recorded piano answers what the screen asks for: in tune, flat, sharp, a semitone flat, soft, with noise, with wrong keys,
//   or not at all. Is the right tuning kept, and does "Stepping stones" then hear this piano?
// * hands: the same with recorded claps, and then "Hurdles"
// * refused: the microphone is refused, missing, in use, silent, or taken away; the network cannot be had
// * file: as "piano", but by the real way to the microphone, from a WAV file. Its strikes come at fixed times, whatever the screen asks
// * look: does a text or a picture lie over another one, or outside of the screen?
//
// Usage: npm run build && node tools/game/hello.mjs [piano] [hands] [refused] [file] [look] [--port 4397] [--only NAME] [--pictures DIRECTORY]
//   --only       only the cases with this in their name
//   --pictures   keeps a picture of each scene
// It needs the tones of tools/decision/fetch.mjs, and "hands" the claps of tools/claps/fetch.py.

import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { loadavg, tmpdir } from "node:os";
import { join } from "node:path";
import { parseArgs } from "node:util";
import { DEVICES, openPage, wait } from "./browser.mjs";
import { RATE, wavOf } from "./pianofile.mjs";
import { clapSamples, KEYS, pianoSamples, room } from "./room.mjs";

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: { port: { type: "string", default: "4397" }, only: { type: "string", default: "" }, pictures: { type: "string" } },
});
const port = Number(values.port);
const isWanted = (name) => positionals.length === 0 || positionals.includes(name);
const load = () => `load ${loadavg()[0].toFixed(1)}`;
let failed = 0;
const tell = (isGood, text) => {
  if (!isGood) failed++;
  console.log(`${isGood ? "ok  " : "BAD "} ${text}`);
};

/** `cents`: how the piano is off, and `own`: how much the recorded one already is (measured on the plain recording); `level`: of its loudest tone, in dB; `off`: so many semitones beside the asked key; `end`: the scene in which it has to end; `cut`: every so many seconds, the microphone gives 10 ms of zeros, as Chrome does when it is late. */
function pianoCases() {
  const usual = { piano: "knight", cents: 0, level: -8, noise: -66, off: 0, end: "done" };
  return [
    { name: "in tune", ...usual },
    { name: "Steinway, 35 cents flat", ...usual, piano: "steinway", cents: -35 },
    { name: "Kawai, 30 cents sharp", ...usual, piano: "kawai", cents: 30, own: -9 },
    { name: "a semitone flat", ...usual, cents: -100, end: "confirm" },
    { name: "two semitones flat", ...usual, cents: -200, end: "failed" },
    { name: "30 dB softer", ...usual, level: -38 },
    { name: "50 dB softer, 20 cents flat", ...usual, level: -58, cents: -20, noise: -90 },
    { name: "a noisy room", ...usual, noise: -38 },
    { name: "too loud", ...usual, level: 12 },
    { name: "an octave too low", ...usual, off: -12, end: "failed" },
    { name: "the first key wrong, once", ...usual, wrongFirst: 2 },
    { name: "nobody plays", ...usual, level: -Infinity, end: "key" },
    { name: "nobody plays, and sound is lost", ...usual, level: -Infinity, cut: 1.37, end: "key" },
    { name: "only noise, and sound is lost", ...usual, level: -Infinity, noise: -30, cut: 1.37, end: "key" },
    { name: "only noise, 0.15 s late", ...usual, level: -Infinity, noise: -30, end: "key" },
  ];
}
function handsCases() {
  const usual = { cents: 0, level: -8, noise: -66, end: "done" };
  return [
    { name: "claps", ...usual },
    { name: "20 dB softer", ...usual, level: -28, noise: -75 },
    { name: "too loud", ...usual, level: 14 },
    { name: "a noisy room", ...usual, noise: -28, end: "done or failed" },
    { name: "only two claps", ...usual, claps: 2, end: "failed" },
    { name: "nobody claps", ...usual, level: -Infinity, end: "failed" },
  ];
}

async function answerAll(what) {
  const cases = (what === "piano" ? pianoCases() : handsCases()).filter(({ name }) => name.includes(values.only));
  const samples = what === "piano" ? await pianoSamples() : await clapSamples();
  for (const one of cases) {
    const page = await openPage({ port });
    try {
      const sounds = samples(one);
      await prepare(page, `(${room})(${JSON.stringify({ sounds, noise: 10 ** (one.noise / 20), delay: 0.12, cut: one.cut })})`);
      const { scene, seconds, scenes, words, choices } = await answer(page, what, one);
      const kept = await page.run(`Object.fromEntries(["piano", "claps", "delay"].map((name) => [name, JSON.parse(localStorage.getItem("piano-fox-" + name))]))`);
      let isGood = one.end.split(" or ").includes(scene);
      let more = "";
      if (one.end === "confirm" && scene === "confirm") {
        await tap(page, 0);
        await until(page, `document.querySelector(".hello").dataset.scene === "done"`, 60);
        Object.assign(kept, await page.run(`({ piano: JSON.parse(localStorage.getItem("piano-fox-piano")) })`));
      }
      if (what === "piano" && one.end !== "failed" && one.end !== "key") {
        isGood &&= kept.piano !== null && Math.abs(kept.piano.cents - one.cents - (one.own ?? 0)) < 4;
        more += `; kept ${kept.piano?.cents.toFixed(1)} cents of ${one.cents + (one.own ?? 0)}, ${kept.piano?.level.toFixed(0)} dB`;
      }
      if (what === "hands" && scene === "done") {
        isGood &&= kept.claps !== null;
        more += `; kept ${kept.claps?.level.toFixed(0)} dB`;
      }
      // NOTE: Without a way on, a child would be stuck.
      if (scene !== "done") isGood &&= choices.length > 0;
      more += `; the game hears itself after ${kept.delay === null ? "?" : (1000 * kept.delay.microphone).toFixed(0)} ms`;
      await keep(page, `${what}-${one.name}`);
      if (isGood && scene !== "failed" && scene !== "key") {
        const { rights, mistakes, unsure, wrong, played, repeats, heard } = await thenPlay(page, what, one);
        isGood &&= mistakes === 0 && rights >= 0.7 * played;
        more += `; then the game: ${rights} of ${played} right, ${mistakes} called wrong${wrong.length === 0 ? "" : ` (${wrong.join("; ")})`}, ${unsure} not sure, ${repeats} struck again`;
        if (heard !== "") console.log(`     ${heard}`);
      }
      const problems = await page.run("problems");
      isGood &&= problems.length === 0;
      tell(isGood, `${what}, ${one.name}: ${scene} after ${seconds.toFixed(0)} s (${scenes.join(" ")})${more}; "${words}"${choices.length > 0 ? ` [${choices.join("] [")}]` : ""}; ${load()}${problems.length > 0 ? `; ${problems.join("; ")}` : ""}`);
    } finally {
      await page.close();
    }
  }
}

async function prepare(page, source, device = "computer", query = "") {
  await page.send("Page.addScriptToEvaluateOnNewDocument", { source });
  await page.resize(DEVICES[device]);
  const address = await page.run("location.href.split('?')[0]");
  await page.send("Page.navigate", { url: `${address}?seed=1${query}` });
  await wait(0.5);
  await until(page, `document.querySelectorAll("#app button").length > 2`, 20);
}

/** As `until`, but whoever goes on without it would look at the wrong scene. */
async function must(page, condition, seconds) {
  if (!(await until(page, condition, seconds))) throw new Error(`Never came: ${condition}; instead ${JSON.stringify(await sceneOf(page))}, ${load()}`);
}

async function until(page, condition, seconds) {
  return await page.run(`(async () => {
    for (let i = 0; i < ${20 * seconds}; i++) {
      if (${condition}) return true;
      await new Promise((resolve) => setTimeout(resolve, 50));
    }
    return false;
  })()`);
}
const openHello = (page, what) => page.run(`[...document.querySelectorAll("#app button")].find(({ textContent }) => textContent === ${JSON.stringify(what === "piano" ? "Hello, piano!" : "Hello, hands!")}).click()`);
const tap = (page, number) => page.run(`document.querySelectorAll(".hello-choices button")[${number}].click()`);
const sceneOf = (page) => page.run(`(() => {
  const hello = document.querySelector(".hello");
  if (hello === null) return { scene: "closed" };
  return { scene: hello.dataset.scene, words: hello.querySelector(".hello-words").textContent, choices: [...hello.querySelectorAll(".hello-choices button")].map(({ textContent }) => textContent) };
})()`);

/** The child looks at the screen, and does what it asks for, until nothing is asked any more. */
async function answer(page, what, { wrongFirst = 0, off = 0, claps = 4, end, level }) {
  await openHello(page, what);
  await tap(page, 0);
  const began = performance.now();
  const result = await page.run(`(async () => {
    const hello = document.querySelector(".hello");
    const scenes = [];
    let answered = 0;
    const until = performance.now() + ${end === "key" ? 45 : 110} * 1000;
    let at = 0;
    while (performance.now() < until) {
      await new Promise((resolve) => setTimeout(resolve, 40));
      const { scene } = hello.dataset;
      const words = hello.querySelector(".hello-words").textContent;
      const now = scene + ": " + words + " " + (hello.querySelector(".hello-keys")?.getAttribute("aria-label") ?? "");
      if (scenes.at(-1) !== now) {
        scenes.push(now);
        at = performance.now();
      }
      if (["done", "failed", "confirm", "trouble"].includes(scene)) break;
      if (${level === -Infinity}) continue;
      if (scene === "key" && performance.now() - at > 700) {
        const number = Number(/\\d/.exec(hello.querySelector(".hello-keys").getAttribute("aria-label"))[0]);
        const asked = ${JSON.stringify(KEYS)}[number - 1];
        playNow(asked + ${off} + (answered++ === 0 ? ${wrongFirst} : 0));
        await new Promise((resolve) => setTimeout(resolve, 1700));
        at = Math.min(at, performance.now() - 500);
      }
      if (scene === "claps" && performance.now() - at > 900) {
        for (let i = 0; i < ${claps}; i++) {
          playNow(answered++);
          await new Promise((resolve) => setTimeout(resolve, 520));
        }
        at = performance.now();
        // Fewer than asked for, and then such a long pause that the next ones do not belong to them.
        await new Promise((resolve) => setTimeout(resolve, ${claps < 4 ? 2600 : 700}));
      }
    }
    return scenes;
  })()`);
  if (end === "key") {
    const all = result.filter((one) => one.startsWith("key"));
    console.log(`     ${all.join(" | ")}`);
    // It may say that it waits, but never that it heard something, and it stays at the first key.
    const wrong = all.filter((one) => /very soft|mixed up|once more|And now this one|another key/.test(one));
    if (wrong.length > 0) tell(false, `nobody plays, but: ${wrong.join(" | ")}`);
  }
  return { ...(await sceneOf(page)), seconds: (performance.now() - began) / 1000, scenes: result.map((one) => one.split(":")[0]).filter((one, i, all) => one !== all[i - 1]) };
}

/** With what was kept, the game has to hear the same child. */
async function thenPlay(page, what, { piano }) {
  if ((await sceneOf(page)).scene !== "closed") {
    await until(page, `document.querySelector(".hello")?.dataset.scene !== "loading"`, 60);
    await page.run(`document.querySelector(".hello-choices button")?.click()`);
  }
  await wait(0.3);
  await page.run(`(() => {
    const [game, tones] = document.querySelectorAll("#app select");
    game.value = ${JSON.stringify(what === "piano" ? "stones" : "hurdles")};
    tones.value = "five";
    if (!document.querySelector("#app input[type=checkbox]").checked) throw new Error("The microphone was not chosen.");
    [...document.querySelectorAll("#app button")].find(({ textContent }) => textContent === "Open the game").click();
  })()`);
  // It loads the song first.
  await until(page, `document.querySelector(".game-card") !== null`, 20);
  await page.untilPlaying(90);
  const { played, repeats } = await page.run(`(async () => {
    let done = 0;
    let count = 0;
    let again = 0;
    let struck = 0;
    let repeats = 0;
    const until = performance.now() + 40000;
    while (performance.now() < until && count < 8) {
      await new Promise((resolve) => setTimeout(resolve, 10));
      const asks = gameEvents.filter(({ event }) => event === "ask");
      const unsure = gameEvents.filter(({ event, how }) => event === "verdict" && how === "unsure").length;
      if (${what === "piano"} && asks.length === done && unsure > again) {
        // It was not sure, and asks for the same once more.
        again = unsure;
        await new Promise((resolve) => setTimeout(resolve, 1200));
        playNow(asks.at(-1).keys[0]);
        struck = performance.now();
      }
      if (${what === "piano"} && done > 0 && asks.length === done && performance.now() - struck > 4000) {
        // Nothing was heard, perhaps as the fox was speaking (docs/VOICE.md), so the child strikes it once more.
        repeats++;
        playNow(asks.at(-1).keys[0]);
        struck = performance.now();
      }
      if (asks.length <= done) continue;
      const { keys, due } = asks.at(-1);
      done = asks.length;
      if (${what === "piano"}) {
        await new Promise((resolve) => setTimeout(resolve, 500));
        playNow(keys[0]);
        struck = performance.now();
      } else {
        // By the clock of the game; what it hears comes 0.12 s later.
        while (gameClock() < due - 0.02) await new Promise((resolve) => setTimeout(resolve, 3));
        playNow(count);
      }
      count++;
    }
    await new Promise((resolve) => setTimeout(resolve, 1500));
    return { played: count, repeats };
  })()`);
  const hows = await page.run(`gameEvents.filter(({ event }) => event === "verdict").map(({ how }) => how)`);
  const mistaken = await page.run(`gameEvents.filter(({ event, how }) => event === "verdict" && how === "mistake")`);
  const wrong = mistaken.map(({ keys, result, heard }) => `${result}, asked for ${keys?.join("+")}, heard ${heard.join(" and ") || "nothing"}`);
  // So whoever looks for the reason of a false mistake, or of a tone which is never heard, sees all of it.
  const heard = mistaken.length === 0 && repeats < 3 ? "" : JSON.stringify(await page.run("gameEvents"));
  const count = (how) => hows.filter((one) => one === how).length;
  return { played, rights: count("right"), mistakes: count("mistake"), unsure: count("unsure"), wrong, repeats, heard };
}

/** The microphone cannot be had, or gives nothing. Each time, there has to be a way on, and it has to work. */
async function refuse() {
  const rejects = (name, message = "") => `navigator.mediaDevices.getUserMedia = async () => { throw new DOMException(${JSON.stringify(message)}, ${JSON.stringify(name)}); }`;
  const silent = `(${room})({ sounds: {}, noise: 0, delay: 0 })`;
  const cases = [
    { name: "Chrome itself refuses", source: "", chrome: ["--deny-permission-prompts"], scene: "trouble", way: "keys" },
    { name: "missing", source: rejects("NotFoundError"), scene: "trouble", way: "keys" },
    { name: "in use", source: rejects("NotReadableError"), scene: "trouble", way: "keys" },
    { name: "the question is not answered", source: "navigator.mediaDevices.getUserMedia = () => new Promise(() => {})", scene: "asks", way: "keys" },
    { name: "silent", source: silent, scene: "key", way: "keys", after: 8 },
    { name: "taken away", source: `${silent}; { const get = navigator.mediaDevices.getUserMedia; navigator.mediaDevices.getUserMedia = async () => { const stream = await get(); setTimeout(() => { for (const track of stream.getTracks()) { track.stop(); track.dispatchEvent(new Event("ended")); } }, 5000); return stream; }; }`, scene: "trouble", way: "keys", after: 7 },
    { name: "no network", source: silent, blocked: ["*piano.onnx*"], scene: "trouble", way: "claps", after: 3 },
    { name: "no piano, from the start", source: silent, scene: "welcome", way: "claps", isUntouched: true },
  ].filter(({ name }) => name.includes(values.only));
  for (const { name, source, chrome = [], scene: expected, way, after = 1.5, blocked, isUntouched = false } of cases) {
    const page = await openPage({ port, chrome });
    try {
      if (blocked !== undefined) {
        // The worker asks for it, so it is taken away before the page.
        await page.send("Page.addScriptToEvaluateOnNewDocument", { source: `window.Worker = class extends Worker { postMessage(message, ...more) { super.postMessage(message.networkUrl === undefined ? message : { ...message, networkUrl: message.networkUrl + ".gone" }, ...more); } };` });
      }
      await prepare(page, source);
      await openHello(page, "piano");
      if (!isUntouched) await tap(page, 0);
      await wait(after);
      const { scene, words, choices } = await sceneOf(page);
      await keep(page, `refused-${name}`);
      const number = choices.findIndex((text) => text.includes(way === "keys" ? "Without the microphone" : "Without a piano"));
      let then = "no such button";
      if (number >= 0) {
        await tap(page, number);
        await wait(0.6);
        then = (await sceneOf(page)).scene;
        if (way === "claps") {
          const what = await page.run(`document.querySelector(".hello")?.dataset.what`);
          then = `${what}: ${then}`;
        } else {
          await page.run(`(() => { document.querySelector("#app select").value = "stones"; document.querySelectorAll("#app select")[2].value = "right"; [...document.querySelectorAll("#app button")].find(({ textContent }) => textContent === "Open the game").click(); })()`);
          await until(page, `document.querySelector(".game-card") !== null`, 20);
          await page.untilPlaying(20);
          await wait(3);
          then += `, then ${await page.run(`gameEvents.filter(({ how }) => how === "right").length`)} right notes in the game`;
        }
      }
      const isGood = scene === expected && (way === "claps" ? then.startsWith("hands: ") : /closed, then [1-9]/.test(then));
      tell(isGood, `refused, ${name}: ${scene}, "${words}" [${choices.join("] [")}]; the way on: ${then}; ${load()}`);
    } finally {
      await page.close();
    }
  }
}

/** The file begins when the page opens the microphone. */
async function file() {
  const { Piano } = await import("../decision/tones.mjs");
  const [FIRST, APART, CENTS] = [7, 2.4, -25];
  const piano = new Piano("steinway");
  const sound = new Float32Array((FIRST + 5 * APART + 20) * RATE);
  KEYS.forEach((key, i) => piano.play(sound, RATE, { seconds: FIRST + i * APART, key, layer: 2, held: 1.2, cents: CENTS }));
  const gain = 0.25 / sound.reduce((most, value) => Math.max(most, Math.abs(value)), 0);
  const folder = mkdtempSync(join(tmpdir(), "piano-fox-hello-"));
  const path = join(folder, "piano.wav");
  writeFileSync(path, wavOf(sound, gain));
  const page = await openPage({ port, chrome: ["--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream", `--use-file-for-fake-audio-capture=${path}%noloop`] });
  try {
    await prepare(page, "");
    await openHello(page, "piano");
    await tap(page, 0);
    await until(page, `!["asks", "opening", "shows", "key"].includes(document.querySelector(".hello").dataset.scene)`, 40);
    const { scene, words } = await sceneOf(page);
    const kept = await page.run(`JSON.parse(localStorage.getItem("piano-fox-piano"))`);
    tell((scene === "done" || scene === "loading") && Math.abs(kept?.cents - CENTS) < 4, `file: ${scene}, "${words}"; kept ${kept?.cents.toFixed(1)} cents of ${CENTS}; ${load()}`);
  } finally {
    await page.close();
    rmSync(folder, { recursive: true });
  }
}

async function keep(page, name) {
  if (values.pictures === undefined) return;
  mkdirSync(values.pictures, { recursive: true });
  writeFileSync(join(values.pictures, `${name.replace(/[^\w-]+/g, "-")}.png`), await page.picture());
}

/** On each device, the scenes one after the other. */
async function look() {
  const samples = (await pianoSamples())({ piano: "knight", cents: -100, level: -8 });
  const claps = (await clapSamples())({ level: -8 });
  const sounds = { ...samples, ...Object.fromEntries(Object.entries(claps).map(([name, sound]) => [name, sound])) };
  for (const device of Object.keys(DEVICES).filter((name) => name.startsWith(values.only))) {
    const page = await openPage({ port });
    const found = [];
    try {
      await prepare(page, `(${room})(${JSON.stringify({ sounds, noise: 0.0005, delay: 0.1 })})`, device);
      const see = async (name) => {
        await wait(0.6);
        const bad = await page.run(`(${overlaps})()`);
        if (bad.length > 0) found.push(`${name}: ${bad.join(", ")}`);
        await keep(page, `${device}-${name}`);
      };
      const scene = (name) => must(page, `document.querySelector(".hello")?.dataset.scene === ${JSON.stringify(name)}`, 60);
      const words = (text) => must(page, `document.querySelector(".hello-words").textContent.includes(${JSON.stringify(text)})`, 60);
      await openHello(page, "piano");
      await see("1-welcome");
      await tap(page, 0);
      await scene("shows");
      await see("2-shows");
      await scene("key");
      await see("3-key");
      // On a busy computer, a strike was lost now and then. A child would play again, too.
      let strikes = 0;
      do await page.run("playNow(64)");
      while (!(await until(page, `document.querySelector(".hello-words").textContent.includes("Once more")`, 4)) && ++strikes < 8);
      if (strikes > 0) console.log(`     look, ${device}: ${strikes} strikes without the right answer; ${load()}`);
      await words("Once more");
      await see("4-other-key");
      for (const [i, key] of KEYS.entries()) {
        // Until another key is asked for, as some sound may be lost.
        const label = `document.querySelector(".hello-keys")?.getAttribute("aria-label")`;
        const before = await page.run(label);
        for (let tries = 0; tries < 5 && (await sceneOf(page)).scene === "key" && (await page.run(label)) === before; tries++) {
          await page.run(`playNow(${key})`);
          await until(page, `${label} !== ${JSON.stringify(before)} || document.querySelector(".hello").dataset.scene !== "key"`, 2.5);
        }
        if (i === 2) await see("5-fourth-key");
        await wait(0.8);
      }
      await scene("confirm");
      await see("6-confirm");
      await tap(page, 2);
      if ((await sceneOf(page)).scene === "loading") await see("7-loading");
      await scene("done");
      await see("8-done");
      await page.run(`document.querySelector(".hello .game-buttons button")?.click()`);
      await openHello(page, "piano");
      await tap(page, 0);
      await scene("key");
      await must(page, `document.querySelectorAll(".hello-choices button").length > 0`, 60);
      await see("9-nobody");
      await tap(page, 0);
      await scene("shows");
      await wait(0.9);
      await see("10-hands-shows");
      await scene("claps");
      await see("11-claps");
      // The fox still speaks, and over its voice only clear claps count: docs/VOICE.md.
      await wait(2.5);
      for (let i = 0; i < 2; i++) {
        await page.run(`playNow(${i})`);
        await wait(0.5);
      }
      await see("12-two-claps");
      await words("Once more");
      await see("13-claps-again");
      await page.run(`document.querySelector(".hello .game-buttons button")?.click()`);
      await page.run(`navigator.mediaDevices.getUserMedia = async () => { throw new DOMException("", "NotAllowedError"); }`);
      await openHello(page, "piano");
      await tap(page, 0);
      await scene("trouble");
      await see("14-refused");
      const problems = await page.run("problems");
      tell(found.length === 0 && problems.length === 0, `look, ${device}: ${found.length === 0 ? "nothing covered or outside" : found.join("; ")}${problems.length > 0 ? `; ${problems.join("; ")}` : ""}; ${load()}`);
    } finally {
      await page.close();
    }
  }
}

/** Runs in the page. */
function overlaps() {
  const parts = { leave: ".hello .game-buttons button", words: ".hello-words", adult: ".hello-adult", piano: ".hello-keys .piano-wood", keys: ".hello-keys .piano-large", hand: ".hello-keys .hand", clapping: ".hello-clapping .hand", paws: ".hello-paws", choices: ".hello-choices button", fox: ".game-fox" };
  const boxes = Object.entries(parts).flatMap(([name, selector]) => [...document.querySelectorAll(selector)].filter((one) => one.checkVisibility({ visibilityProperty: true })).map((one) => ({ name, one, box: one.getBoundingClientRect() })));
  const bad = new Set();
  for (const { name, one, box } of boxes) {
    if (name !== "fox" && (box.left < -1 || box.top < -1 || box.right > innerWidth + 1 || box.bottom > innerHeight + 1)) bad.add(`${name} outside`);
    if (["words", "choices"].includes(name) && one.scrollWidth > one.clientWidth + 1) bad.add(`${name} cut off`);
    if (name === "adult" && one.scrollHeight > one.clientHeight + 1) bad.add(`adult has to be scrolled by ${one.scrollHeight - one.clientHeight}`);
    if (name === "adult" && one.clientHeight < 60) bad.add("adult too low");
  }
  for (const [i, a] of boxes.entries()) {
    for (const b of boxes.slice(i + 1)) {
      if (a.name === b.name || a.name === "fox" || b.name === "fox") continue;
      const across = Math.min(a.box.right, b.box.right) - Math.max(a.box.left, b.box.left);
      const down = Math.min(a.box.bottom, b.box.bottom) - Math.max(a.box.top, b.box.top);
      if (across > 2 && down > 2) bad.add(`${a.name} over ${b.name}`);
    }
  }
  // The fox by its paint, as its picture has wide empty borders.
  const fox = document.querySelector(".hello .game-fox");
  if (fox !== null && fox.width > 0) {
    const at = fox.getBoundingClientRect();
    const ratio = fox.width / at.width;
    for (const { name, box } of boxes) {
      if (name === "fox") continue;
      const [left, top] = [Math.max(at.left, box.left), Math.max(at.top, box.top)];
      const [width, height] = [Math.min(at.right, box.right) - left, Math.min(at.bottom, box.bottom) - top];
      if (width < 1 || height < 1) continue;
      const { data } = fox.getContext("2d").getImageData(Math.round((left - at.left) * ratio), Math.round((top - at.top) * ratio), Math.ceil(width * ratio), Math.ceil(height * ratio));
      let count = 0;
      for (let i = 3; i < data.length; i += 4) if (data[i] > 128) count++;
      if (count > 40 * ratio * ratio) bad.add(`fox over ${name}`);
    }
  }
  return [...bad];
}

// Last, as all above has to be known.
if (isWanted("piano")) await answerAll("piano");
if (isWanted("hands")) await answerAll("hands");
if (isWanted("refused")) await refuse();
if (isWanted("file")) await file();
if (isWanted("look")) await look();
process.exitCode = failed > 0 ? 1 : 0;
