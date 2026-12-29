// Tries "Hide and seek" on the built page in Chrome:
//
// * play: a child on the keys of the computer, one who knows every tone, one who guesses, and one who always strikes the same key: how long does
//   it take to the end, and what does the fox say meanwhile?
// * wrong: another burrow, a black key, and keys below and above the octave: what is to be seen?
// * touch: a finger on the keys of the screen, on a burrow, and on the button which calls again
// * look: whether all is on the screen, the buttons can be reached, and nothing tells which burrow it is
// * hear: a recorded piano answers through the microphone, which also hears the game itself. The real network listens. Is the
//   call ever taken for an answer, and how soon after it may the child play?
// * guess: the same piano, played by a child who guesses, to the end
//
// Usage: npm run build && node tools/game/hideandseek.mjs [play] [wrong] [touch] [look] [hear] [guess]
//          [--piano knight] [--echo 0.12] [--film DIRECTORY] [--pictures DIRECTORY]
//   --echo      only for "hear" and "guess": how much later than the page the microphone hears the game, in seconds
//   --lane      another number for each one which runs beside this one
//   --film      only: pictures of a whole game with some wrong keys on a phone, for a film (needs ffmpeg)
//   --pictures  only: one picture for each device, for people
// "hear" and "guess" need the tones of tools/decision/fetch.mjs. NOTE: Look at the load which is told: on a busy computer, the browser loses sound.

import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { loadavg } from "node:os";
import { join } from "node:path";
import { parseArgs } from "node:util";
import { DEVICES, openPage, wait } from "./browser.mjs";

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: { piano: { type: "string", default: "knight" }, echo: { type: "string", default: "0.12" }, lane: { type: "string", default: "0" }, film: { type: "string" }, pictures: { type: "string" } },
});
const isOnlyPictures = values.film !== undefined || values.pictures !== undefined;
const isWanted = (name) => !isOnlyPictures && (positionals.length === 0 || positionals.includes(name));
const OCTAVE = [60, 62, 64, 65, 67, 69, 71, 72];
const CODES = Object.fromEntries("KeyA KeyW KeyS KeyE KeyD KeyF KeyT KeyG KeyY KeyH KeyU KeyJ KeyK KeyO KeyL".split(" ").map((code, i) => [60 + i, code]));
/** The answers of the child, in seconds after the end of the call. */
const AFTER = [0.02, 0.15, 0.3, 0.6, 1.2, -0.15, 0.6];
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
  if (isWanted("play")) for (const who of ["knows", "guesses", "same"]) await play(who);
  if (isWanted("wrong")) await wrong();
  if (isWanted("touch")) await touch();
  if (isWanted("look")) for (const device of Object.keys(DEVICES)) for (const still of [false, true]) await look(device, still);
  if (isWanted("hear")) await hear(false);
  if (isWanted("guess")) await hear(true);
  if (values.film !== undefined) await film(values.film);
  if (values.pictures !== undefined) await pictures(values.pictures);
} finally {
  await page.close();
}
process.exitCode = failed > 0 ? 1 : 0;

/**
 * Runs in the page: a child which strikes a key `thinks` seconds after each call. "guesses": any key where no animal is seen yet, as it does not
 * remember where the fox has just looked. `via`: on the keys of the computer, or on the recorded piano.
 */
function child(who, via, codes, octave, thinks) {
  let next = 0;
  let key;
  let found = [];
  window.struck = 0;
  window.shownWords = [];
  setInterval(() => {
    const words = document.querySelector(".game .words:not([hidden])")?.textContent.trim();
    if (words && words !== shownWords.at(-1)?.words) shownWords.push({ words });
    else if (!words && shownWords.at(-1)?.words) shownWords.push({});
    for (const { event, keys, how, end, at } of gameEvents.slice(next)) {
      next++;
      if (event === "begin") [[key]] = keys;
      if (event === "over" && how === "won") found.push(key);
      if (event !== "sounds") continue;
      const any = octave.filter((one) => !found.includes(one));
      const chosen = who === "knows" ? key : who === "same" ? 60 : any[Math.floor(Math.random() * any.length)];
      struck++;
      if (via === "piano") strikeAt(chosen, end + thinks);
      else setTimeout(() => { for (const type of ["keydown", "keyup"]) dispatchEvent(new KeyboardEvent(type, { code: codes[chosen] })); }, 1000 * (end - at + thinks));
    }
  }, 20);
}
async function letPlay(who, via, thinks) {
  await page.run(`(${child})(${JSON.stringify(who)}, ${JSON.stringify(via)}, ${JSON.stringify(CODES)}, ${JSON.stringify(OCTAVE)}, ${thinks})`);
}

/** What came of a game which a child has played, and what was to be read. */
async function outcome() {
  const events = await page.run("gameEvents");
  const words = (await page.run("shownWords")).flatMap(({ words }) => words ?? []);
  const hows = (event) => events.filter((one) => one.event === event).map(({ how }) => how);
  return { seconds: (events.filter(({ event }) => event === "over").at(-1)?.at ?? NaN) - events[0].at, struck: await page.run("struck"), hows: hows("verdict"), overs: hows("over"), words };
}

async function problems() {
  const all = await page.run("problems");
  return all.length === 0 ? "" : `; ${all.join("; ")}`;
}

async function play(who) {
  await page.open("computer", { game: "burrows", player: "you" });
  await page.untilPlaying();
  await letPlay(who, "keys", 1);
  const isDone = await until(count("over", `one.how === "all won"`), 260);
  await wait(0.8);
  const { seconds, struck, hows, overs, words } = await outcome();
  const more = await problems();
  // Each phrase once at most.
  const isShort = words.length <= 4 && new Set(words).size === words.length;
  tell(isDone && isShort && overs.length === OCTAVE.length && (who !== "knows" || !hows.includes("mistake")) && more === "", `play, ${who}: ${struck} keys, ${overs.length} calls, ${isDone ? "all found" : "not to the end"} ${seconds.toFixed(0)} s after the beginning; the fox said ${words.join(" ")}${more}`);
}

async function wrong() {
  await page.open("computer", { game: "burrows", player: "you" });
  await page.untilPlaying();
  await until(count("ask"));
  const call = await callNow();
  /** What is to be seen: whether there is an arrow and where it points, and over which part of the keys the fox stands. */
  const seen = () => page.run(`(() => {
    const arrow = document.querySelector(".hide-arrow");
    const box = (selector) => document.querySelector(selector).getBoundingClientRect();
    const keys = box(".screen-keys");
    const fox = box(".game-fox");
    return { arrow: arrow.hidden ? "none" : arrow.getBoundingClientRect().x < innerWidth / 2 ? "left" : "right", fox: ((fox.x + fox.width / 2 - keys.x) / keys.width) * 8, animals: document.querySelectorAll(".hide-row img").length - 8, sign: document.querySelectorAll(".hide-lit, .hide-shown, .hide-played").length };
  })()`);
  const other = OCTAVE.find((key) => key !== call);
  const cases = [[other, "none"], [61, "none"], [74, "right"]];
  // The arrows of the keyboard move the keys by an octave: from there, the lowest one is an octave too low.
  for (const [key, arrow] of [...cases, ["low", "left"]]) {
    const before = await page.run(count("sounds"));
    if (key === "low") await press("ArrowLeft");
    await press(key === "low" ? CODES[62] : key);
    // The octave of the asked key is known only when nothing else came for 0.6 s.
    await until(`${count("verdict")} > ${cases.findIndex(([one]) => one === key) < 0 ? cases.length : cases.findIndex(([one]) => one === key)}`, 3);
    await wait(0.8);
    const now = await seen();
    const isThere = arrow !== "none" ? now.fox < 0 : Math.abs(now.fox - (key === 61 ? 1 : OCTAVE.indexOf(key) + 0.5)) < 0.8;
    const isAgain = await until(`${count("sounds")} > ${before}`, 4);
    tell(now.arrow === arrow && isThere && now.animals === 0 && now.sign === 0 && isAgain, `wrong, ${key}: arrow ${now.arrow}, the fox at ${now.fox.toFixed(1)} keys, ${now.animals} animals, the call ${isAgain ? "comes again" : "does not come again"}`);
    await wait(1.5);
  }
  await press("ArrowRight");
  await press(call);
  tell(await until(count("over", `one.how === "won"`), 3), `wrong: and then the right one is found${await problems()}`);
}

async function touch() {
  await page.open("phone", { game: "burrows", player: "you" });
  await page.untilPlaying();
  await page.send("Emulation.setTouchEmulationEnabled", { enabled: true });
  const tapAt = async ({ x, y }) => {
    await page.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y }] });
    await wait(0.08);
    await page.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  };
  const middleOf = (selector, i = 0) => page.run(`(() => { const box = document.querySelectorAll(${JSON.stringify(selector)})[${i}].getBoundingClientRect(); return { x: box.x + box.width / 2, y: box.y + 0.8 * box.height }; })()`);
  await until(count("ask"));
  await tapAt(await middleOf(".hide-again"));
  const isAgain = await until(count("sounds", `one.why === "again"`), 3);
  await wait(1.2);
  await press("Space");
  const isAgainBySpace = await until(`${count("sounds", `one.why === "again"`)} === 2`, 3);
  tell(isAgain && isAgainBySpace && (await page.run(count("verdict"))) === 0, `touch: the button and the space bar call again, and nothing counts`);
  await wait(1.2);
  await tapAt(await middleOf(`[data-key="${await callNow()}"]`));
  tell(await until(count("over", `one.how === "won"`), 3), "touch: a finger on the right key finds it");
  await until(`${count("ask")} > 1`);
  await tapAt(await middleOf(".hide-touch", OCTAVE.indexOf(await callNow())));
  const isFound = await until(count("over") + " > 1", 3);
  tell(isFound && (await problems()) === "", `touch: a finger on the right burrow finds it${await problems()}`);
  await page.send("Emulation.setTouchEmulationEnabled", { enabled: false });
}

async function look(device, still) {
  await page.open(device, { game: "burrows", player: "you", still });
  await page.untilPlaying();
  const isSounding = await until(`document.querySelector(".hide-sounds") !== null`);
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
      if (box.width < 40 && !one.classList.contains("screen-key-black")) bad.push(name + " is narrow: " + box.width.toFixed(0));
    }
    if (Object.keys(seen).length !== 14) bad.push("not 13 keys");
    const burrows = [...document.querySelectorAll(".hide-row img")].map((one) => one.getBoundingClientRect());
    if (burrows.length !== 8 || new Set(burrows.map(({ top, width }) => top.toFixed(0) + " " + width.toFixed(0))).size !== 1) bad.push("not eight equal burrows in a row");
    const whites = [...document.querySelectorAll(".screen-key-white")].map((one) => one.getBoundingClientRect());
    burrows.forEach((box, i) => {
      if (Math.abs(box.x + box.width / 2 - whites[i].x - whites[i].width / 2) > 3) bad.push("burrow " + i + " is not over its key");
    });
    const words = document.querySelector(".game-message > span");
    if (words !== null && !words.hidden) {
      const [a, b] = [words, document.querySelector(".hide-again")].map((one) => one.getBoundingClientRect());
      if (a.right > width || (a.right > b.left && a.bottom > b.top && a.top < b.bottom)) bad.push("the words do not fit");
    }
    if (!document.querySelector(".hide-arrow").hidden || document.querySelector(".hide-lit, .hide-shown") !== null) bad.push("something tells the answer");
    return bad;
  })()`);
  if (!isSounding) bad.push("no call");
  // On a turned device, the places are others, and all is still there.
  const more = await problems();
  tell(bad.length === 0 && more === "", `look, ${device}${still ? ", with less motion" : ""}: ${bad.length === 0 ? "all is in its place" : bad.join(", ")}${more}`);
}

async function hear(guesses) {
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
  const tones = Object.fromEntries(OCTAVE.map((key) => [key, play(key, 1.6, 0)]));
  const gain = 0.4 / Math.max(...Object.values(tones).map((sound) => sound.reduce((most, value) => Math.max(most, Math.abs(value)), 0)));
  const levels = [60, 62, 64, 65, 67].map((key) => measureKey(play(key, samplesNeeded(RATE) / RATE, 0.005).map((value) => value * gain), RATE, key).level);
  const stored = { version: 1, cents: 0, certainty: 1, level: median(levels.filter((level) => level !== undefined)), measuredAt: 0 };
  const texts = Object.fromEntries(Object.entries(tones).map(([key, sound]) => [key, Buffer.from(sound.map((value) => value * gain).buffer).toString("base64")]));
  const { identifier } = await page.send("Page.addScriptToEvaluateOnNewDocument", { source: `(${loopBack})(${JSON.stringify(PIANO_STORAGE_KEY)}, ${JSON.stringify(stored)}, ${JSON.stringify(texts)}, ${Number(values.echo)})` });
  await page.open("computer", { game: "burrows", player: "you", microphone: true });
  await until(`gameEvents.length > 0`, 60);
  if (guesses) {
    await letPlay("guesses", "piano", 1);
    const isDone = await until(count("over", `one.how === "all won"`), 260);
    await wait(0.8);
    const { seconds, struck, hows, words } = await outcome();
    await page.send("Page.removeScriptToEvaluateOnNewDocument", { identifier });
    const of = (how) => hows.filter((one) => one === how).length;
    return tell(isDone && words.length <= 4, `guess, ${values.piano}: ${struck} strikes, ${of("mistake")} empty, ${of("right")} found, ${of("unsure")} not sure, ${isDone ? "all found" : "not to the end"} after ${seconds.toFixed(0)} s; the fox said ${words.join(" ")}; ${load()}${await problems()}`);
  }
  const wanted = OCTAVE.length;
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

/** A whole game: some wrong keys at the first calls, then all are found. */
async function film(directory) {
  mkdirSync(directory, { recursive: true });
  await page.open("phone", { game: "burrows", player: "you", seed: 2 });
  await page.resize({ ...DEVICES.phone, dots: 1.5 });
  await page.untilPlaying();
  const list = [];
  const began = performance.now();
  // Beside the pictures, by itself, a child plays: another burrow, a key which is too high, a black one.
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
      if (sounds === undefined || sounds === answered || !own().some(({ event }) => event === "ask") || own().some(({ event }) => event === "over")) continue;
      answered = sounds;
      await new Promise((resolve) => setTimeout(resolve, 900));
      const [[key]] = begin.keys;
      press({ 0: key === 67 ? 62 : 67, 2: 74, 4: 63 }[calls++] ?? key);
    }
  })()`);
  let endsAt = 60_000;
  while (performance.now() - began < endsAt) {
    if (endsAt === 60_000 && (await page.run(count("over", `one.how === "all won"`))) > 0) endsAt = performance.now() - began + 3000;
    const name = `${String(list.length).padStart(4, "0")}.jpg`;
    const at = performance.now();
    const { data } = await page.send("Page.captureScreenshot", { format: "jpeg", quality: 90, optimizeForSpeed: true });
    writeFileSync(join(directory, name), Buffer.from(data, "base64"));
    list.push({ name, at });
  }
  writeFileSync(join(directory, "list.txt"), `${list.map(({ name, at }, i) => `file '${name}'\nduration ${(((list[i + 1]?.at ?? at + 100) - at) / 1000).toFixed(4)}`).join("\n")}\n`);
  execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-f", "concat", "-i", join(directory, "list.txt"), "-vf", "fps=25", "-c:v", "libvpx-vp9", "-b:v", "0", "-crf", "34", "-deadline", "good", "-cpu-used", "4", join(directory, "film.webm")]);
  console.log(`${list.length} pictures in ${((performance.now() - began) / 1000).toFixed(0)} s, ${load()}: ${join(directory, "film.webm")}`);
}

/** The computer: the call sounds. The phone sideways: a key too high. Upright: found. Before, some animals were found. */
async function pictures(directory) {
  mkdirSync(directory, { recursive: true });
  for (const [device, found] of [["computer", 2], ["phone", 3], ["phone-upright", 4]]) {
    await page.open(device, { game: "burrows", player: "you", seed: 4 });
    await page.untilPlaying();
    for (let i = 0; i < found; i++) {
      await until(`${count("ask")} > ${i}`);
      await press(await callNow());
      await until(`${count("over")} > ${i}`);
    }
    if (device === "computer") await until(`document.querySelector(".hide-sounds") !== null && ${count("begin")} > ${found}`);
    else if (device === "phone") {
      await until(`${count("ask")} > ${found}`);
      await wait(1.5);
      await press(74);
    }
    await wait(0.9);
    writeFileSync(join(directory, `${device}.png`), await page.picture());
  }
}
