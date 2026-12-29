// Tries "Hide and seek" on the built page in Chrome:
//
// * play: the computer plays on its keys, without and with mistakes, to the end
// * touch: a finger on the keys of the screen, on a burrow, and on the button which calls again
// * look: whether all is on the screen, the buttons can be reached, and nothing tells beforehand which burrow it is
// * hear: a recorded piano answers through the microphone, which also hears the game itself. The real network listens. Is the
//   call ever taken for an answer, and how soon after it may the child play?
//
// Usage: npm run build && node tools/game/hideandseek.mjs [play] [touch] [look] [hear]
//          [--piano knight] [--echo 0.12] [--calls 12] [--film DIRECTORY] [--pictures DIRECTORY]
//   --echo      only for "hear": how much later than the page the microphone hears the game, in seconds
//   --lane      another number for each one which runs beside this one
//   --film      only: pictures of a game with one mistake on a phone, for a film (needs ffmpeg)
//   --pictures  only: one picture for each device, for people; with --device phone-upright only that one
// "hear" needs the tones of tools/decision/fetch.mjs. NOTE: Look at the load which is told: on a busy computer, the browser loses sound.

import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { loadavg } from "node:os";
import { join } from "node:path";
import { parseArgs } from "node:util";
import { DEVICES, openPage, wait } from "./browser.mjs";

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: { piano: { type: "string", default: "knight" }, echo: { type: "string", default: "0.12" }, calls: { type: "string", default: "12" }, lane: { type: "string", default: "0" }, film: { type: "string" }, device: { type: "string" }, pictures: { type: "string" } },
});
const isOnlyPictures = values.film !== undefined || values.pictures !== undefined;
const isWanted = (name) => !isOnlyPictures && (positionals.length === 0 || positionals.includes(name));
const CODES = { 60: "KeyA", 62: "KeyS", 64: "KeyD", 65: "KeyF", 67: "KeyG" };
/** The answers of the child, in seconds after the end of the call. */
const AFTER = [0.02, 0.15, 0.3, 0.6, 1.2, -0.15];
let failed = 0;
const tell = (isGood, text) => {
  if (!isGood) failed++;
  console.log(`${isGood ? "ok  " : "BAD "} ${text}`);
};
const load = () => `load ${loadavg()[0].toFixed(1)}`;

const page = await openPage({ port: 4397 + Number(values.lane), chrome: ["--autoplay-policy=no-user-gesture-required"] });
const until = (what, seconds = 20) => page.run(`(async () => { for (let i = 0; i < ${seconds * 50}; i++) { if (${what}) return true; await new Promise((resolve) => setTimeout(resolve, 20)); } return false; })()`);
const count = (event, more = "true") => `gameEvents.filter((one) => one.event === "${event}" && ${more}).length`;
const callNow = () => page.run(`gameEvents.filter(({ event }) => event === "begin").at(-1).keys[0][0]`);
const press = (key) => page.run(`for (const type of ["keydown", "keyup"]) window.dispatchEvent(new KeyboardEvent(type, { code: ${JSON.stringify(CODES[key] ?? key)}, timeStamp: performance.now() }))`);
try {
  if (isWanted("play")) for (const player of ["right", "mistakes"]) await play(player);
  if (isWanted("touch")) await touch();
  if (isWanted("look")) for (const device of Object.keys(DEVICES)) for (const tones of ["three", "five"]) await look(device, tones);
  if (isWanted("hear")) await hear();
  if (values.film !== undefined) await film(values.film);
  if (values.pictures !== undefined) await pictures(values.pictures);
} finally {
  await page.close();
}
process.exitCode = failed > 0 ? 1 : 0;

async function problems() {
  const all = await page.run("problems");
  return all.length === 0 ? "" : `; ${all.join("; ")}`;
}

async function play(player) {
  await page.open("computer", { game: "burrows", tones: "three", player });
  await page.untilPlaying();
  const isDone = await until(count("over", `one.how === "all won"`), 240);
  const events = await page.run("gameEvents");
  const overs = events.filter(({ event }) => event === "over").map(({ how }) => how);
  const mistakes = events.filter(({ how }) => how === "mistake").length;
  const [from, to] = [events[0].at, events.at(-1).at];
  const more = await problems();
  tell(isDone && more === "" && (player === "right" ? overs.length === 14 && mistakes === 0 : mistakes > 0), `play, ${player}: ${overs.length} calls, ${mistakes} mistakes, ${isDone ? "all found" : "not to the end"} in ${(to - from).toFixed(0)} s${more}`);
}

async function touch() {
  await page.open("phone", { game: "burrows", tones: "three", player: "you" });
  await page.untilPlaying();
  await page.send("Emulation.setTouchEmulationEnabled", { enabled: true });
  const tap = async (selector) => {
    const { x, y } = await page.run(`(() => { const box = document.querySelector(${JSON.stringify(selector)}).getBoundingClientRect(); return { x: box.x + box.width / 2, y: box.y + 0.8 * box.height }; })()`);
    await page.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y }] });
    await wait(0.08);
    await page.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  };
  await until(count("ask"));
  await tap(".hide-again");
  const isAgain = await until(count("sounds", `one.why === "again"`), 3);
  await wait(1.2);
  await press("Space");
  const isAgainBySpace = await until(`${count("sounds", `one.why === "again"`)} === 2`, 3);
  tell(isAgain && isAgainBySpace && (await page.run(count("verdict"))) === 0, `touch: the button and the space bar call again, and nothing counts`);
  await wait(1.2);
  await tap(`[data-key="${await callNow()}"]`);
  tell(await until(count("over", `one.how === "won"`), 3), "touch: a finger on the right key finds it");
  await until(`${count("ask")} > 1`);
  // A burrow stands for its key. The burrows lie from the highest to the lowest.
  const call = await callNow();
  await tap(`.hide-burrow:nth-of-type(${call === 64 ? 2 : 4}) .hide-touch`);
  const isFound = await until(count("over") + " > 1", 3);
  tell(isFound && (await problems()) === "", `touch: a finger on the right burrow finds it${await problems()}`);
  await page.send("Emulation.setTouchEmulationEnabled", { enabled: false });
}

async function look(device, tones) {
  await page.open(device, { game: "burrows", tones, player: "you", still: tones === "five" });
  await page.untilPlaying();
  await until(count("ask"));
  const bad = await page.run(`(() => {
    const bad = [];
    const { innerWidth: width, innerHeight: height } = window;
    const seen = { "the button": ".hide-again", ...Object.fromEntries([...document.querySelectorAll("[data-key]")].map(({ dataset: { key } }) => ["key " + key, '[data-key="' + key + '"]'])) };
    for (const [name, selector] of Object.entries(seen)) {
      const one = document.querySelector(selector);
      const box = one.getBoundingClientRect();
      if (box.left < -1 || box.right > width + 1 || box.top < 0 || box.bottom > height + 1) bad.push(name + " is not on the screen");
      const hit = document.elementFromPoint(box.x + box.width / 2, box.y + 0.8 * box.height);
      if (!one.contains(hit)) bad.push(name + " is covered");
      if (box.width < 40 && (name === "the button" || one.classList.contains("hide-key"))) bad.push(name + " is narrow: " + box.width.toFixed(0));
    }
    const burrows = [...document.querySelectorAll(".hide-burrow > img")].map((one) => one.getBoundingClientRect());
    for (const box of burrows) if (box.left < -1 || box.right > width + 1 || box.top < 40) bad.push("a burrow is not on the screen");
    const fox = document.querySelector(".game-fox").getBoundingClientRect();
    if (fox.width === 0) bad.push("no fox");
    if (document.querySelector(".hide-hole > *, .hide-shown, .hide-lit, .hide-arrow") !== null) bad.push("something tells the answer");
    return bad;
  })()`);
  // The same moment of a wrong tone: the arrow, and no animal.
  const call = await callNow();
  await press(call === 60 ? 64 : 60);
  const isTold = await until(`document.querySelector(".hide-arrow") !== null && document.querySelector(".hide-hole > *") === null`, 3);
  const isCompared = await until(count("sounds", `one.why === "compare"`), 4);
  if (!isTold || !isCompared) bad.push("a wrong tone is not explained");
  const words = await page.run(`(() => { const box = document.querySelector(".game-message > span").getBoundingClientRect(); return box.right <= innerWidth && box.bottom <= innerHeight && box.height < 60; })()`);
  if (!words) bad.push("the words do not fit");
  const more = await problems();
  tell(bad.length === 0 && more === "", `look, ${device}, ${tones}${tones === "five" ? ", with less motion" : ""}: ${bad.length === 0 ? "all is in its place" : bad.join(", ")}${more}`);
}

async function hear() {
  const { Piano } = await import("../decision/tones.mjs");
  const { load: loadCode } = await import("../tuning/network.mjs");
  const { PIANO_STORAGE_KEY } = await loadCode("src/hearing/pianostore.ts");
  const { measureKey, median, samplesNeeded } = await loadCode("src/hearing/tuning.ts");
  const RATE = 48000;
  const piano = new Piano(values.piano);
  const layer = Math.min(3, piano.layers);
  const play = (key, seconds, at) => {
    const sound = new Float32Array(seconds * RATE);
    piano.play(sound, RATE, { seconds: at, key, layer, held: 0.7 });
    return sound;
  };
  const tones = Object.fromEntries([60, 62, 64].map((key) => [key, play(key, 1.6, 0)]));
  const gain = 0.4 / Math.max(...Object.values(tones).map((sound) => sound.reduce((most, value) => Math.max(most, Math.abs(value)), 0)));
  const levels = [60, 62, 64, 65, 67].map((key) => measureKey(play(key, samplesNeeded(RATE) / RATE, 0.005).map((value) => value * gain), RATE, key).level);
  const stored = { version: 1, cents: 0, certainty: 1, level: median(levels.filter((level) => level !== undefined)), measuredAt: 0 };
  const texts = Object.fromEntries(Object.entries(tones).map(([key, sound]) => [key, Buffer.from(sound.map((value) => value * gain).buffer).toString("base64")]));
  const { identifier } = await page.send("Page.addScriptToEvaluateOnNewDocument", { source: `(${loopBack})(${JSON.stringify(PIANO_STORAGE_KEY)}, ${JSON.stringify(stored)}, ${JSON.stringify(texts)}, ${Number(values.echo)})` });
  await page.open("computer", { game: "burrows", tones: "three", player: "you", microphone: true });
  await until(`gameEvents.length > 0`, 60);
  const wanted = Number(values.calls);
  const results = [];
  for (let i = 0; i < wanted; i++) {
    const after = AFTER[i % AFTER.length];
    const begun = i + 1;
    if (!(await until(`${count("begin")} >= ${begun}`, 60))) break;
    // The child answers the first call, and if it was not heard, each later one after 0.6 s.
    const result = await page.run(`(async () => {
      const own = () => gameEvents.slice(gameEvents.findLastIndex(({ event }) => event === "begin"));
      const [{ keys: [[key]] }] = own();
      let answered = 0;
      const strikes = [];
      for (let i = 0; i < 3000; i++) {
        const sounds = own().filter(({ event }) => event === "sounds");
        if (own().some(({ event }) => event === "over")) break;
        if (sounds.length > answered) {
          answered = sounds.length;
          const { keys, end } = sounds.at(-1);
          const at = end + (answered === 1 ? ${after} : 0.6);
          strikes.push(strikeAt(key, at));
        }
        await new Promise((resolve) => setTimeout(resolve, 20));
      }
      const verdicts = own().filter(({ event }) => event === "verdict");
      return { key, calls: answered, verdicts: verdicts.map(({ how, heard }) => how + " " + heard.join(" ")), hows: verdicts.map(({ how }) => how), waits: verdicts.length > 0 ? verdicts.at(-1).at - strikes.at(-1) : undefined, over: own().find(({ event }) => event === "over")?.how, late: document.querySelector(".game-card").checkVisibility() };
    })()`);
    results.push({ after, ...result });
    console.log(`     answer ${after} s after the end of the call ${result.key}: ${result.over}, after ${result.calls} call${result.calls === 1 ? "" : "s"}; ${result.verdicts.join(", ")}; ${load()}`);
  }
  // Nobody answers for a while: nothing counts, and it does not call again because of its own sound.
  await until(`${count("begin")} > ${wanted} && gameEvents.at(-1).event === "ask"`, 30);
  await wait(4.5);
  const silent = await page.run(`gameEvents.slice(gameEvents.findLastIndex(({ event }) => event === "begin")).map(({ event }) => event).join()`);
  tell(silent === "begin,sounds,ask", `hear, ${values.piano}: 4.5 s without an answer: ${silent}`);
  const heard = await page.run("({ ...looped, delay: undefined })");
  await page.send("Page.removeScriptToEvaluateOnNewDocument", { identifier });
  const blamed = results.filter(({ hows }) => hows.includes("mistake")).length;
  const more = await problems();
  tell(blamed === 0 && results.length === wanted && results.every(({ over }) => over !== undefined) && more === "", `hear, ${values.piano}, the game ${values.echo} s late in its own microphone, as loud as ${heard.level.toFixed(2)} of the piano: ${results.length} calls, ${blamed} false mistakes; by the first answer: ${AFTER.map((after) => `${after} s: ${results.filter((one) => one.after === after && one.calls === 1 && one.over === "won").length} of ${results.filter((one) => one.after === after).length}`).join(", ")}; ${load()}${more}`);
}

/**
 * Runs in the page before all else: the microphone hears what the game sounds, a little later, and the recorded piano. What was
 * told of a `sounds` gets its `end`.
 */
function loopBack(storageKey, stored, texts, delay) {
  localStorage.setItem(storageKey, JSON.stringify(stored));
  const looped = (window.looped = { level: 0 });
  const real = AudioContext;
  const room = new real({ sampleRate: 48000 });
  void room.resume();
  const ear = room.createMediaStreamDestination();
  const later = room.createDelay(1);
  later.delayTime.value = delay;
  later.connect(ear);
  // A quiet room.
  const noise = room.createBufferSource();
  noise.buffer = room.createBuffer(1, 48000, 48000);
  noise.buffer.getChannelData(0).forEach((_, i, all) => (all[i] = 0.0005 * (Math.random() * 2 - 1)));
  noise.loop = true;
  noise.connect(ear);
  noise.start();
  navigator.mediaDevices.getUserMedia = async () => ear.stream;
  const outs = new WeakMap();
  let game;
  const connect = AudioNode.prototype.connect;
  AudioNode.prototype.connect = function (to, ...more) {
    if (to instanceof AudioDestinationNode && this.context !== room && this.context instanceof real) {
      game = this.context;
      let out = outs.get(game);
      if (out === undefined) {
        out = game.createMediaStreamDestination();
        outs.set(game, out);
        connect.call(room.createMediaStreamSource(out.stream), later);
        const meter = game.createAnalyser();
        looped.meter = meter;
      }
      connect.call(this, out);
      connect.call(this, looped.meter);
      const values = new Float32Array(2048);
      setInterval(() => {
        looped.meter.getFloatTimeDomainData(values);
        looped.level = Math.max(looped.level, values.reduce((most, value) => Math.max(most, Math.abs(value)), 0) / 0.4);
      }, 100);
    }
    return connect.call(this, to, ...more);
  };
  const buffers = Object.fromEntries(
    Object.entries(texts).map(([key, text]) => {
      const bytes = Uint8Array.from(atob(text), (one) => one.charCodeAt(0));
      const samples = new Float32Array(bytes.buffer);
      const buffer = room.createBuffer(1, samples.length, 48000);
      buffer.copyToChannel(samples, 0);
      return [key, buffer];
    }),
  );
  /** By the clock of the game; returns when. It sounds in the air at once, so it is not later than the game itself. */
  window.strikeAt = (key, at) => {
    const source = room.createBufferSource();
    source.buffer = buffers[key];
    source.connect(ear);
    const wait = Math.max(0, at - game.currentTime);
    source.start(room.currentTime + wait);
    return game.currentTime + wait;
  };
}

/** The first call is missed once, and the next one found: with all what a child sees. */
async function film(directory) {
  mkdirSync(directory, { recursive: true });
  await page.open("phone", { game: "burrows", tones: "three", player: "you", seed: 2 });
  const { width, height } = DEVICES.phone;
  await page.resize({ width, height, dots: 1.5 });
  await page.untilPlaying();
  const list = [];
  const began = performance.now();
  // Beside the pictures, by itself, a child plays.
  await page.run(`void (async () => {
    const own = () => gameEvents.slice(gameEvents.findLastIndex(({ event }) => event === "begin"));
    const codes = ${JSON.stringify(CODES)};
    const press = (key) => ["keydown", "keyup"].forEach((type) => window.dispatchEvent(new KeyboardEvent(type, { code: codes[key] })));
    let calls = 0;
    let answered;
    for (;;) {
      await new Promise((resolve) => setTimeout(resolve, 50));
      const [begin] = own();
      const sounds = own().filter(({ event }) => event === "sounds").at(-1);
      if (sounds === undefined || sounds === answered || own().some(({ event }) => event === "over")) continue;
      if (!own().some(({ event }) => event === "ask")) continue;
      answered = sounds;
      await new Promise((resolve) => setTimeout(resolve, sounds.why === undefined ? 900 : 2600));
      const [[key]] = begin.keys;
      press(calls++ === 0 ? (key === 60 ? 64 : 60) : key);
    }
  })()`);
  while (performance.now() - began < 24_000) {
    const name = `${String(list.length).padStart(4, "0")}.jpg`;
    const at = performance.now();
    const { data } = await page.send("Page.captureScreenshot", { format: "jpeg", quality: 90, optimizeForSpeed: true });
    writeFileSync(join(directory, name), Buffer.from(data, "base64"));
    list.push({ name, at });
  }
  writeFileSync(join(directory, "list.txt"), `${list.map(({ name, at }, i) => `file '${name}'\nduration ${(((list[i + 1]?.at ?? at + 100) - at) / 1000).toFixed(4)}`).join("\n")}\n`);
  execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-f", "concat", "-i", join(directory, "list.txt"), "-vf", "fps=25", "-c:v", "libvpx-vp9", "-b:v", "0", "-crf", "34", "-deadline", "good", "-cpu-used", "4", join(directory, "film.webm")]);
  console.log(`${list.length} pictures in 24 s, ${load()}: ${join(directory, "film.webm")}`);
}

/** The computer: a burrow tells its tone. The phone sideways: after a wrong tone. Upright: found. */
async function pictures(directory) {
  mkdirSync(directory, { recursive: true });
  const save = async (name) => writeFileSync(join(directory, `${name}.png`), await page.picture());
  const all = values.device !== undefined ? [[values.device, "three"]] : [["computer", "five"], ["phone", "three"], ["phone-upright", "three"]];
  for (const [device, tones] of all) {
    // To the last burrows.
    await page.open(device, { game: "burrows", tones, player: "right", seed: 4 });
    await page.untilPlaying();
    const stages = tones === "five" ? 14 : 6;
    await until(`${count("over")} >= ${stages} && gameEvents.at(-1).event !== "over"`, 200);
    if (device === "computer") await until(`document.querySelectorAll(".hide-tells").length > 0 && document.querySelector(".hide-tells") === document.querySelectorAll(".hide-burrow")[1]`, 10);
    if (device === "phone-upright") {
      await until(`document.querySelector(".hide-out") !== null`, 20);
      await wait(0.5);
    }
    if (device === "phone") {
      await page.open(device, { game: "burrows", tones, player: "you", seed: 4 });
      await page.untilPlaying();
      await until(count("ask"));
      await press((await callNow()) === 60 ? 64 : 60);
      await until(`document.querySelector(".hide-calls") !== null`, 6);
      await wait(0.2);
    }
    await save(device);
  }
}
