// Plays the whole level on the built page in Chrome, from the first screen to the end of the concert, as a child would:
//
// * keys: on the keys of the computer; touch: with a finger on a phone; piano: a recorded piano and recorded claps in a virtual room,
//   with "Hello, piano!" and "Hello, hands!"; claps: only clapping, so only two sublevels
//   In between the page is closed and opened again: is the child at the same place?
// * mistakes: as "keys", but the child strikes wrong keys, leaves notes out, and comes too late, less and less often: does it get to the
//   end all the same, is the help seen on the way, and is nothing called a mistake which was right? For the many kinds of children,
//   test/robot.test.ts plays the rules without a browser
// * midi: a made-up digital piano on a cable, which is switched on late and whose cable is pulled out again and again: does the game wait
//   without calling anything a mistake, and does it ask for no microphone and load no network? "midi-mistakes": the same, with mistakes
// * silent: nobody plays, and the fox says its words again and again into the open microphone: is any of it taken for a key or a clap?
// * over: the child answers while the fox speaks: does it count, and does the fox finish all the same?
// * voice: the whole level on the keys of the computer without a break, and at each phrase the child also strikes a wrong key and taps on the
//   screen: how long was each phrase to be, how long did it sound, and did any begin over another one?
// * pause: go on, begin again, leave; a page in the background; what was reached must be there afterwards
// * killed: in each sublevel, Chrome is killed right after a phrase was won, as by an empty battery: does the child go on there?
// * saving: the page is left, another tab plays on, and the button of the browser leads back; the storage is full, or forbidden; and how
//   long does it take to save?
// * look: is anything covered or outside of the screen, in all states and on all devices?
//
// Usage: npm run build && node tools/game/level.mjs [keys] [mistakes] [touch] [piano] [claps] [midi] [midi-mistakes] [silent] [over] [voice] [pause] [killed] [saving] [look] [--port 4399] [--device computer] [--piano knight]
//          [--from beat] [--seed 1] [--still] [--mute] [--pictures DIRECTORY]
//   --seed   which mistakes are made
//   --mute   for "silent": the fox does not speak either, to compare
//   --from   the sublevels before it are won already
// Whole levels take about eight minutes each: start them side by side, each with a port of its own. "piano", "claps", "silent" and "over" need the recordings, see room.mjs.

import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { loadavg, tmpdir } from "node:os";
import { join } from "node:path";
import { parseArgs } from "node:util";
import { DEVICES, openPage, wait } from "./browser.mjs";
import { load } from "../tuning/network.mjs";
import { clapSamples, KEYS, pianoSamples, room } from "./room.mjs";

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: { port: { type: "string", default: "4399" }, device: { type: "string" }, piano: { type: "string", default: "knight" }, from: { type: "string", default: "listen" }, still: { type: "boolean", default: false }, seed: { type: "string", default: "1" }, mute: { type: "boolean", default: false }, pictures: { type: "string" } },
});
const TEXTS = (await load("src/texts/en.ts")).default.game;
const NAMES = ["listen", "ear", "eye", "beat", "phrases", "concert"];
/** In these, the page is closed when so many tries went well. */
const REOPENED = { ear: 4, eye: 2, beat: 1, phrases: 2, concert: 2 };
let failed = 0;
const tell = (isGood, text) => {
  if (!isGood) failed++;
  console.log(`${isGood ? "ok  " : "BAD "} ${text}; load ${loadavg()[0].toFixed(1)}`);
};
const isWanted = (name) => positionals.length === 0 || positionals.includes(name);

async function inPage(what, chrome = []) {
  const page = await openPage({ port: Number(values.port), chrome });
  await page.send("Page.addScriptToEvaluateOnNewDocument", { source: `(${watchVoice})()` });
  try {
    await what(page);
    const problems = await page.run("problems");
    tell(problems.length === 0, `no errors in the page: ${problems.join("; ")}`);
  } finally {
    await page.close();
  }
}

/** Runs in the page before all else: writes in `spoken` when the fox speaks, what, how long it was to be, and how long it was (`length`). */
function watchVoice() {
  window.spoken = [];
  const { start, stop } = AudioBufferSourceNode.prototype;
  const all = new WeakMap();
  const names = new WeakMap();
  const { fetch } = window;
  window.fetch = async (...what) => {
    const answer = await fetch(...what);
    const name = /voice\/en\/(.+)\.mp3/.exec(answer.url)?.[1];
    if (name === undefined) return answer;
    const { arrayBuffer } = Response.prototype;
    answer.arrayBuffer = async () => {
      const bytes = await arrayBuffer.call(answer);
      names.set(bytes, name);
      return bytes;
    };
    return answer;
  };
  const { decodeAudioData } = BaseAudioContext.prototype;
  BaseAudioContext.prototype.decodeAudioData = async function (bytes, ...more) {
    const name = names.get(bytes);
    const sound = await decodeAudioData.call(this, bytes, ...more);
    names.set(sound, name);
    return sound;
  };
  // Whoever closes or suspends it silences the fox, too.
  for (const how of ["close", "suspend"]) {
    const act = AudioContext.prototype[how];
    AudioContext.prototype[how] = function () {
      for (const one of spoken) if (one.context === this) one.length = Math.max(0, Math.min(one.length, this.currentTime - one.clock));
      return act.call(this);
    };
  }
  AudioBufferSourceNode.prototype.start = function (at, ...more) {
    // Only its files have this rate.
    if (this.buffer?.sampleRate === 22050) {
      const one = { from: performance.now() / 1000 + at - this.context.currentTime, clock: at, name: names.get(this.buffer), planned: this.buffer.duration, length: this.buffer.duration };
      Object.defineProperty(one, "context", { value: this.context });
      all.set(this, one);
      spoken.push(one);
      window.onSpoken?.(one);
    }
    return start.call(this, at, ...more);
  };
  AudioBufferSourceNode.prototype.stop = function (at = 0, ...more) {
    const one = all.get(this);
    if (one !== undefined) one.length = Math.max(0, Math.min(one.length, at - one.clock));
    return stop.call(this, at, ...more);
  };
}
/** So many pieces, and how long they were to be heard. */
const spokenIn = (page) => page.run(`({ pieces: spoken.filter(({ length }) => length > 0.05).length, seconds: spoken.reduce((sum, { length }) => sum + length, 0) })`);

// ------------------------------------------------------------------ the page

async function open(page, device) {
  await page.resize(DEVICES[device]);
  await page.send("Emulation.setTouchEmulationEnabled", { enabled: device !== "computer" });
  await page.send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: values.still ? "reduce" : "no-preference" }] });
  // Another address first, so that it is loaded anew.
  await page.send("Page.navigate", { url: "about:blank" });
  await page.send("Page.navigate", { url: `${page.address}?watch&language=en&level=1-01` });
  await wait(0.5);
  await must(page, `(document.querySelector(".level-words")?.textContent ?? "") !== ""`, 20);
  // The fox is painted last, up to a second later.
  await wait(1.5);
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
async function must(page, condition, seconds) {
  if (await until(page, condition, seconds)) return;
  await keep(page, "failed");
  throw new Error(`Never came: ${condition}; instead ${await page.run(`document.body.innerText.slice(0, 500)`)}, load ${loadavg()[0].toFixed(1)}`);
}
/** What the child sees on the screen of the level. */
const seen = (page) => page.run(`({
  states: Object.fromEntries([...document.querySelectorAll(".level-stop")].map(({ dataset }) => [dataset.name, dataset.state])),
  next: document.querySelector('.level-stop[data-state="next"]')?.dataset.name,
  ring: document.querySelector('.level-stop[data-state="next"] .level-ring circle')?.getAttribute("stroke-dasharray"),
  stars: document.querySelector(".level-stars").getAttribute("aria-label"),
  words: document.querySelector(".level-words").textContent,
})`);
const isOnLevel = `!document.querySelector(".level").hidden && document.querySelector(".game:not(.level)") === null`;
const saved = (page) => page.run(`JSON.parse(localStorage.getItem("piano-fox"))?.sessions[0].levels["1-01"]`);

async function keep(page, name) {
  if (values.pictures === undefined) return;
  mkdirSync(values.pictures, { recursive: true });
  writeFileSync(join(values.pictures, `${name}.png`), await page.picture());
}

/** With the mouse or a finger, in the middle of it: so it must not be covered. */
async function tap(page, selector, device = "computer") {
  const found = await page.run(`(() => {
    const element = document.querySelector(${JSON.stringify(selector)});
    if (element === null) return undefined;
    const { left, right, top, bottom } = element.getBoundingClientRect();
    return { x: (left + right) / 2, y: (top + bottom) / 2 };
  })()`);
  if (found === undefined) throw new Error(`There is no ${selector}`);
  await touch(page, found, device);
}
async function touch(page, { x, y }, device) {
  if (device === "computer") {
    for (const type of ["mousePressed", "mouseReleased"]) await page.send("Input.dispatchMouseEvent", { type, x, y, button: "left", clickCount: 1 });
    return;
  }
  await page.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y }] });
  await page.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
}

/** Won before, as if it had been yesterday. */
async function begin(page, device, from = values.from, more = {}) {
  await open(page, device);
  const done = Object.fromEntries(NAMES.slice(0, NAMES.indexOf(from)).map((name) => [name, "2026-01-02"]));
  await page.run(`localStorage.clear(); indexedDB.deleteDatabase("piano-fox"); localStorage.setItem("piano-fox", ${JSON.stringify(JSON.stringify({ app: "piano-fox", version: 1, last: "a", sessions: [{ id: "a", created: 0, updated: 0, levels: { "1-01": { stars: {}, done, begun: {}, ...more } } }] }))})`);
  if (from === "listen" && Object.keys(more).length === 0) await page.run(`localStorage.clear(); indexedDB.deleteDatabase("piano-fox")`);
  await open(page, device);
}

// ------------------------------------------------------------------ the child

/** In seconds: so late the loudspeaker is. Who plays at the piano follows what it hears, so it is as late, by the clock of the game. */
const DELAY = 0.12;

/** Runs in the page before all else: plays what the game asks for, `by` "keys", "piano" or "touch" (which only notes it for `fingers`). `seed`: it makes mistakes. */
function child(by, late, seed) {
  const PLACES = "KeyA KeyW KeyS KeyE KeyD KeyF KeyT KeyG KeyY KeyH KeyU KeyJ KeyK".split(" ");
  let count = 0;
  const strike = (keys) => {
    count++;
    if (by === "touch") window.toTouch = { keys, count };
    else if (by === "midi") {
      madeUpMidi.play(keys === "clap" ? 67 : keys[0]);
      if (count % 9 === 0) madeUpMidi.pullOut();
    } else if (by === "piano") for (const key of keys === "clap" ? [`clap ${count % 8}`] : keys) playNow(key);
    else for (const code of keys === "clap" ? ["Space"] : keys.map((key) => PLACES[key - 60])) for (const type of ["keydown", "keyup"]) dispatchEvent(new KeyboardEvent(type, { code }));
  };
  let next = 0;
  let timers = [];
  /** Without a beat: what is still to be found. */
  let open;
  const plan = (keys, seconds, isRight = true) => {
    const at = performance.now() + 1000 * seconds;
    timers.push(setTimeout(() => {
      // The page itself may hang, which is no fault of the game.
      if (!isRight || performance.now() - at > 80) erred("wrong");
      strike(keys);
    }, Math.max(0, 1000 * seconds)));
  };
  let hasErred = false;
  const erred = (how) => {
    hasErred = true;
    gameEvents.push({ event: "erred", how });
  };
  // Mulberry32 by Tommy Ettinger, as in test/sounds.ts.
  let state = seed;
  const random = () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), state | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32;
  };
  /** It is kept over loading the page anew, as the child learns: each mistake makes the next ones rarer. */
  let made = seed === undefined ? 0 : Number(sessionStorage.getItem("robot-made") ?? 0);
  function answer(keys, seconds, isInTime) {
    if (seed === undefined || random() >= 0.35 * 0.93 ** made) return plan(keys, seconds);
    sessionStorage.setItem("robot-made", ++made);
    const kind = random();
    if (isInTime && kind < 0.3) return erred("left out");
    if (isInTime && kind < 0.5) return plan(keys, seconds + 0.45, false);
    // A clap has no wrong key, so it comes twice.
    if (keys === "clap") {
      plan(keys, seconds);
      return plan(keys, seconds + 0.35, false);
    }
    plan([keys[0] === 60 ? 62 : keys[0] - 2], seconds, false);
  }
  setInterval(() => {
    for (const { event, at, due, keys, how, end, result } of (window.gameEvents ?? []).slice(next)) {
      next++;
      if (event === "begin" || event === "over") {
        timers.forEach(clearTimeout);
        [timers, open] = [[], undefined];
      }
      if (event === "begin") hasErred = false;
      if (event === "over" && how === "offer") setTimeout(() => {
        const again = [...document.querySelectorAll(".game-card:not([hidden]) button")].find(({ textContent }) => textContent === AGAIN);
        again?.click();
      }, 4000);
      if (event === "verdict" && how === "mistake" && !hasErred) gameEvents.push({ event: "unjust", keys, result });
      if (event === "ask") {
        open = due === undefined ? { keys, since: performance.now() + 700 } : undefined;
        answer(keys, due === undefined ? 0.7 : due - at + late, due !== undefined);
      }
      if (event === "verdict" && how === "right") open = undefined;
      // The call came again: the child listens first.
      if (event === "sounds" && open !== undefined) open.since = performance.now() + 1000 * (end - at) - 2500;
    }
    // It was not heard, so it is played once more.
    if (open === undefined || performance.now() - open.since < 3500) return;
    open.since = performance.now();
    strike(open.keys);
  }, 5);
}

/** Runs in the page before all else: a digital piano, which is there once the page has asked for it. It sends what real ones do. */
function digitalPiano() {
  const GRANTED = "trial-midi";
  window.asked = { midi: 0, microphone: 0, pulledOut: 0 };
  const access = { inputs: new Map(), onstatechange: null };
  const changed = () => access.onstatechange?.({});
  const piano = {
    id: "1", name: "Digital Piano", state: "connected", connection: "closed", onmidimessage: null,
    async open() {
      piano.connection = "open";
      changed();
      return piano;
    },
  };
  const send = (...data) => piano.onmidimessage?.({ data: Uint8Array.from(data), timeStamp: performance.now() });
  const isPlugged = () => access.inputs.size > 0;
  window.madeUpMidi = {
    plug() {
      piano.state = "connected";
      access.inputs.set("1", piano);
      changed();
    },
    unplug() {
      piano.state = "disconnected";
      piano.connection = "closed";
      access.inputs.clear();
      changed();
    },
    pullOut() {
      asked.pulledOut++;
      setTimeout(madeUpMidi.unplug, 300);
      setTimeout(madeUpMidi.plug, 2500);
    },
    play(key) {
      if (!isPlugged()) return;
      send(0x90, key, 70);
      // A second voice, and the noise between the tones.
      send(0x91, key, 70);
      send(0xfe);
      send(0xf8);
      send(0x90, key, 0);
    },
  };
  if (localStorage.getItem(GRANTED) !== null) madeUpMidi.plug();
  navigator.requestMIDIAccess = async () => {
    asked.midi++;
    localStorage.setItem(GRANTED, "yes");
    return access;
  };
  const { query } = Permissions.prototype;
  Permissions.prototype.query = function (what) {
    return what.name === "midi" ? Promise.resolve({ state: localStorage.getItem(GRANTED) === null ? "prompt" : "granted" }) : query.call(this, what);
  };
  const { getUserMedia } = MediaDevices.prototype;
  MediaDevices.prototype.getUserMedia = function (...all) {
    asked.microphone++;
    return getUserMedia.apply(this, all);
  };
}
/** An adult connects it in "Hello, piano!", and switches it on a little later. */
async function connectMidi(page, device) {
  await must(page, `document.querySelector(".hello-adult button") !== null`, 10);
  await keep(page, "midi-welcome");
  await page.run(`document.querySelector(".hello-adult button").scrollIntoView()`);
  await tap(page, ".hello-adult button", device);
  await must(page, `document.querySelector('.hello[data-scene="trouble"]') !== null`, 5);
  await keep(page, "midi-off");
  await page.run("madeUpMidi.plug()");
  for (const key of KEYS) {
    await must(page, `document.querySelector('.hello[data-scene="key"]') !== null`, 5);
    await wait(0.8);
    await page.run(`madeUpMidi.play(${key})`);
  }
  await must(page, `document.querySelector('.hello[data-scene="done"]') !== null`, 5);
  await keep(page, "midi-done");
  await tap(page, ".hello-choices button", device);
}
/** What must never happen with a digital piano. */
async function tellMidi(page, by) {
  const { asked, loaded } = await page.run(`({ asked, loaded: performance.getEntriesByType("resource").map(({ name }) => name).filter((name) => /\.(onnx|wasm)/.test(name)) })`);
  tell(asked.microphone === 0 && loaded.length === 0, `${by}: the microphone was asked for ${asked.microphone} times, and ${loaded.length} files of the network were loaded; the cable was pulled out ${asked.pulledOut} times`);
}

/** Taps with a real finger what the child wants to play, as soon as it wants it. */
function fingers(page, device) {
  let isOver = false;
  let count = 0;
  const done = (async () => {
    while (!isOver) {
      const wish = await page.run(`(async () => {
        for (let i = 0; i < 100; i++) {
          if ((window.toTouch?.count ?? 0) > ${count}) {
            const { keys, count } = toTouch;
            const box = document.querySelector(keys === "clap" ? ".game-scene .game-sheet" : '.game-keys [data-key="' + keys[0] + '"]')?.getBoundingClientRect();
            return { count, at: box && { x: (box.left + box.right) / 2, y: box.bottom - 12 } };
          }
          await new Promise((resolve) => setTimeout(resolve, 4));
        }
      })()`).catch(() => undefined);
      if (wish === undefined) {
        // The page was loaded anew, and counts from the start.
        if ((await page.run("window.toTouch === undefined").catch(() => false))) count = 0;
        continue;
      }
      count = wish.count;
      if (wish.at !== undefined) await touch(page, wish.at, device);
    }
  })();
  return async () => {
    isOver = true;
    await done;
  };
}

/** "Hello, piano!" or "Hello, hands!", if it has opened. Returns whether it has. */
async function answerHello(page, device, way = "listen") {
  if (!(await until(page, `document.querySelector(".hello") !== null`, 1))) return false;
  await tap(page, `.hello-choices button:nth-child(${1 + ["listen", "claps", "keys"].indexOf(way)})`, device);
  if (way === "claps") {
    await wait(0.5);
    await tap(page, ".hello-choices button", device);
  }
  if (way === "keys") return true;
  const last = await page.run(`(async () => {
    const until = performance.now() + 150000;
    let [at, last] = [performance.now(), ""];
    for (let hello; (hello = document.querySelector(".hello")) !== null && performance.now() < until; ) {
      const { scene } = hello.dataset;
      const now = scene + (hello.querySelector(".hello-keys")?.getAttribute("aria-label") ?? "") + hello.querySelector(".hello-words").textContent;
      if (now !== last) [at, last] = [performance.now(), now];
      if (["failed", "trouble", "confirm"].includes(scene)) return scene;
      if (scene === "done") hello.querySelector(".hello-choices button").click();
      if (scene === "key" && performance.now() - at > 700) {
        playNow(${JSON.stringify(KEYS)}[/\\d/.exec(hello.querySelector(".hello-keys").getAttribute("aria-label"))[0] - 1]);
        await new Promise((resolve) => setTimeout(resolve, 1700));
        at = performance.now() - 300;
      }
      if (scene === "claps" && performance.now() - at > 900) {
        for (let i = 0; i < 4; i++) {
          playNow("clap " + i);
          await new Promise((resolve) => setTimeout(resolve, 520));
        }
        await new Promise((resolve) => setTimeout(resolve, 700));
        at = performance.now();
      }
      await new Promise((resolve) => setTimeout(resolve, 40));
    }
    return document.querySelector(".hello") === null ? "done" : "never done: " + last;
  })()`);
  if (last !== "done") throw new Error(`Hello: ${last}`);
  return true;
}

/** The page gets a microphone, which hears the game, the piano and the claps. */
async function openRoom(page) {
  const tones = (await pianoSamples())({ piano: values.piano, cents: -15, level: -8 });
  // There are only a few of one person, so they come again.
  const own = Object.values((await clapSamples())({ level: -8 }));
  const claps = Object.fromEntries(Array.from({ length: 8 }, (_, i) => [`clap ${i}`, own[i % own.length]]));
  await page.send("Page.addScriptToEvaluateOnNewDocument", { source: `if (location.protocol !== "about:") (${room})(${JSON.stringify({ sounds: { ...tones, ...claps }, noise: 0.0005, delay: DELAY })})` });
}

/** Opens one sublevel, with the microphone. */
async function openGame(page, name, device) {
  await begin(page, device, name);
  await tap(page, `[data-name=${name}]`, device);
  await answerHello(page, device);
  await must(page, `document.querySelector(".game:not(.level):not(.hello)") !== null`, 20);
  // A busy computer has to catch up first.
  await must(page, `gameEvents.some(({ event }) => event === "ask")`, 200);
}
const heardIn = (page) => page.run(`gameEvents.filter(({ event }) => event === "played")`);

async function silent(page) {
  const device = values.device ?? "computer";
  await openRoom(page);
  if (values.mute) await page.send("Page.addScriptToEvaluateOnNewDocument", { source: `if (location.protocol !== "about:") localStorage.setItem("piano-fox-voice", "off")` });
  // NOTE: Not "ear": there, the fox says four very short phrases, and each only once.
  const names = ["eye", "beat", "phrases"];
  for (const name of names.slice(names.indexOf(values.from === "listen" ? "eye" : values.from))) {
    await openGame(page, name, device);
    await page.run("spoken.length = 0; gameEvents.length = 0");
    // NOTE: A click by the page itself, as the words may be gone just then.
    for (let i = 0; i < 40; i++) {
      if (!values.mute) await page.run(`document.querySelector(".game:not(.level) .words:not([hidden])")?.click()`);
      await wait(1.5);
    }
    const { pieces, seconds } = await spokenIn(page);
    const heard = await heardIn(page);
    const verdicts = await page.run(`gameEvents.filter(({ event, how }) => event === "verdict" && how === "right").length`);
    // NOTE: B♭5 and B5 are the tick of the count-in, which lies between them and which the network now and then takes for a key, also with "--mute": docs/BEAT.md.
    const others = heard.filter(({ what, isOverVoice }) => what < 82 || isOverVoice);
    tell((values.mute ? seconds === 0 : seconds > 5) && verdicts === 0 && others.length === 0, `silent, ${name}: ${pieces} pieces, ${seconds.toFixed(0)} s of voice in a minute; ${heard.length} false keys or claps${heard.map(({ what, certainty, isOverVoice }) => ` (${what}, ${certainty.toFixed(2)}${isOverVoice ? ", over the voice" : ""})`).join("")}, ${verdicts} of them counted as right`);
  }
}

async function over(page) {
  const device = values.device ?? "computer";
  await openRoom(page);
  await openGame(page, "eye", device);
  const counted = [];
  let cuts = 0;
  for (let i = 0; i < 12; i++) {
    await must(page, `gameEvents.findLast(({ event }) => event !== "played")?.event === "ask" && document.querySelector(".game:not(.level) .words:not([hidden])") !== null`, 30);
    const { isRight, isCut } = await page.run(`(async () => {
      const seconds = (some) => new Promise((resolve) => setTimeout(resolve, 1000 * some));
      await seconds(1);
      const { length } = gameEvents;
      const [key] = gameEvents.findLast(({ event }) => event === "ask").keys;
      const before = spoken.length;
      const text = document.querySelector(".game:not(.level) .words:not([hidden])")?.textContent;
      document.querySelector(".game:not(.level) .words:not([hidden])").click();
      await seconds(0.4);
      playNow(key);
      await seconds(1.5);
      const isRight = gameEvents.slice(length).some(({ event, how }) => event === "verdict" && how === "right");
      const last = spoken[before];
      // Otherwise the child tries again when the fox has finished.
      if (!isRight) {
        await seconds(3);
        playNow(key);
        await seconds(1);
      }
      window.lately = { text, waited: before, spoken: spoken.slice(before), played: gameEvents.slice(length).map(({ event, how, what, certainty, isOverVoice, at }) => [event, how ?? what, certainty, isOverVoice, at]), key };
      return { isRight, isCut: last === undefined ? undefined : last.length < last.planned - 0.01 };
    })()`);
    if (values.pictures !== undefined) console.log(JSON.stringify(await page.run("lately")));
    if (isCut === undefined) continue;
    counted.push(isRight);
    if (isCut) cuts++;
  }
  const right = counted.filter((one) => one).length;
  // NOTE: Not all, as the network is less certain over a voice, and what is not certain does not count: docs/VOICE.md. The first run gave 7 of 12.
  tell(right >= 0.5 * counted.length && counted.length >= 6 && cuts === 0, `over, at the piano: ${right} of ${counted.length} keys struck half a second after the fox began counted at once; ${cuts} phrases were cut`);
}

async function play(page, by) {
  const device = values.device ?? (by === "touch" ? "phone" : "computer");
  const began = performance.now();
  let allErred = 0;
  const listens = by === "piano" || by === "claps";
  const isMidi = by.startsWith("midi");
  const isVoice = by === "voice";
  const isWrong = by.endsWith("mistakes");
  /** Whoever errs needs longer. */
  const patience = isWrong ? 4 : 1;
  if (listens) await openRoom(page);
  if (isMidi) await page.send("Page.addScriptToEvaluateOnNewDocument", { source: `if (location.protocol !== "about:") (${digitalPiano})()` });
  await page.send("Page.addScriptToEvaluateOnNewDocument", { source: `const AGAIN = ${JSON.stringify(TEXTS.choices.again)}; (${child})(${JSON.stringify(listens ? "piano" : isMidi ? "midi" : isWrong || isVoice ? "keys" : by)}, ${listens ? DELAY : 0}${isWrong ? `, ${Number(values.seed)}` : ""})` });
  if (isVoice) await page.send("Page.addScriptToEvaluateOnNewDocument", { source: `(${playsOver})()` });
  await begin(page, device);
  const end = by === "touch" ? fingers(page, device) : undefined;
  const all = by === "claps" ? ["listen", "beat"] : NAMES.slice(NAMES.indexOf(values.from));
  try {
    if (by === "keys" || by === "mistakes" || isVoice) await chooseWay(page, 3, device);
    for (const name of all) {
      // The others choose in "Hello, piano!", when it asks for the microphone.
      if (by === "claps" && name === "beat") {
        await tap(page, "[data-name=ear]", device);
        await answerHello(page, device, "claps");
        await must(page, isOnLevel, 5);
        await wait(1.5);
      }
      const start = performance.now();
      const before = await seen(page);
      await keep(page, `${by}-before-${name}`);
      tell(before.next === name, `${by}, ${device}: the next one is ${name} (${before.next}); "${before.words}"`);
      await tap(page, `[data-name=${name}]`, device);
      if (isMidi && name === (values.from === "listen" ? "ear" : values.from)) await connectMidi(page, device);
      const said = by !== "keys" && !isVoice && !isMidi && !isWrong && (await answerHello(page, device, by === "touch" ? "keys" : "listen")) ? "after Hello, " : "";
      await must(page, `document.querySelector(".game:not(.level):not(.hello)") !== null`, 20);
      const events = [];
      if (REOPENED[name] !== undefined && by !== "claps" && !isVoice) {
        await must(page, `(JSON.parse(localStorage.getItem("piano-fox")).sessions[0].levels["1-01"].begun[${JSON.stringify(name)}]?.state.progress?.won ?? 0) >= ${REOPENED[name]}`, 150 * patience);
        // As if the battery were empty.
        const kept = (await saved(page)).begun[name];
        events.push(...(await page.run("gameEvents")));
        if (isMidi) await tellMidi(page, by);
        await open(page, device);
        const again = await seen(page);
        await keep(page, `${by}-reopened-${name}`);
        const { won, of } = kept?.state.progress ?? {};
        tell(again.next === name && won >= 1 && again.ring === `${((100 * won) / of).toFixed(1)} 100`, `${by}: reopened in the midst of ${name}, with ${won} of ${of} won; "${again.words}"`);
        await tap(page, `[data-name=${name}]`, device);
        if (listens && (await answerHello(page, device))) tell(false, `${by}: Hello came once more`);
      }
      await must(page, isOnLevel, 240 * patience);
      await wait(1.2);
      events.push(...(await page.run("gameEvents")));
      const counts = (how) => events.filter((one) => one.event === "verdict" && one.how === how).length;
      const after = await seen(page);
      await keep(page, `${by}-after-${name}`);
      const { done, begun, stars } = await saved(page);
      const { pieces, seconds } = await spokenIn(page);
      const mistakes = events.filter(({ event, how }) => event === "verdict" && how === "mistake");
      tell(done[name] !== undefined && begun[name] === undefined, `${by}: ${said}${name} won in ${((performance.now() - start) / 1000).toFixed(0)} s; ${counts("right")} right, ${counts("unsure")} not sure, ${mistakes.length} mistakes${mistakes.map(({ keys, result, time, heard }) => ` (${keys}: ${result}, ${time}, ${heard})`).join("")}; the fox spoke ${pieces} pieces, ${seconds.toFixed(0)} s since the page was opened; ${after.stars} ${JSON.stringify(stars)}; "${after.words}"`);
      if (isWrong) {
        const own = events.filter(({ event }) => event === "erred").length;
        const unjust = events.filter(({ event }) => event === "unjust");
        const changes = Object.entries(Object.groupBy(events.filter(({ event, how }) => event === "over" && how !== undefined), ({ how }) => how)).map(([how, all]) => `${how} ${all.length}`);
        allErred += own;
        tell(unjust.length === 0, `${by}, seed ${values.seed}: the child made ${own} mistakes in ${name}, and ${unjust.length} right strikes were called a mistake${unjust.map(({ keys, result }) => ` (${keys}: ${result})`).join("")}; ${changes.join(", ")}`);
      }
      if (isMidi) await tellMidi(page, by);
      if (by === "midi") tell(mistakes.length === 0 && counts("unsure") === 0, `${by}: nothing was called a mistake in ${name}`);
      // Only the clear next step has to change; there is time for the fox to get there.
      await wait(1.5);
    }
    if (isVoice) await tellPhrases(page);
    const { stars, states } = await seen(page);
    // Otherwise it would have shown nothing.
    if (isWrong) tell(allErred >= 5, `${by}: ${allErred} mistakes were made on purpose`);
    const wanted = by === "piano" || isMidi ? "2 of 3 stars" : "0 of 3 stars";
    tell(stars === wanted, `${by}: ${stars} at the end, ${JSON.stringify(states)}, after ${((performance.now() - began) / 60000).toFixed(1)} minutes`);
    if (listens) tell(await page.run(`(() => { const [claps, all] = ["piano-fox-claps", "piano-fox"].map((key) => JSON.parse(localStorage.getItem(key))); return claps.claps.length === 1 && claps.claps[0].child === all.sessions[0].id; })()`), `${by}: the loudness of the claps is kept for this child`);
    await keep(page, `${by}-end`);
  } finally {
    await end?.();
  }
}

/** Runs in the page: at each phrase, the child strikes a key and taps on the screen while the fox still speaks. */
function playsOver() {
  window.onSpoken = ({ planned }) => setTimeout(() => {
    for (const type of ["keydown", "keyup"]) dispatchEvent(new KeyboardEvent(type, { code: "KeyK" }));
    document.querySelector(".game:not([hidden]):not(.level) .game-scene")?.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, pointerId: 9 }));
  }, 500 * planned);
}
async function tellPhrases(page) {
  const all = await page.run("spoken");
  all.forEach(({ from, name, planned, length }, i) => {
    const { from: before = 0, length: lasted = 0 } = all[i - 1] ?? {};
    tell(length > planned - 0.01 && from >= before + lasted, `voice: at ${from.toFixed(1)} s "${name}", ${planned.toFixed(2)} s long, sounded ${length.toFixed(2)} s, ${i === 0 ? "the first one" : `${(from - before - lasted).toFixed(2)} s after the one before`}`);
  });
  tell(all.length >= 15, `voice: ${all.length} phrases, ${all.reduce((sum, { length }) => sum + length, 0).toFixed(0)} s in ${(await page.run("performance.now() / 60000")).toFixed(1)} minutes`);
}

/** By its number from the left. */
async function chooseWay(page, number, device) {
  await tap(page, ".level-way", device);
  await wait(0.2);
  await tap(page, `.level-ways button:nth-child(${number})`, device);
  await wait(0.2);
}

// ------------------------------------------------------------------ the pause

async function pause(page) {
  const device = values.device ?? "phone";
  await page.send("Page.addScriptToEvaluateOnNewDocument", { source: `(${child})("keys")` });
  await begin(page, device, "eye");
  await chooseWay(page, 3, device);
  await tap(page, "[data-name=eye]", device);
  const won = async () => (await saved(page)).begun.eye?.state.progress?.won ?? 0;
  const isCardShown = `document.querySelector(".game-card:not(.game-turn):not(.level-card)")?.hidden === false && document.querySelector(".game-choices") !== null`;
  const button = (number) => `.game:not(.level) .game-choices button:nth-child(${number})`;
  await must(page, `gameEvents.some(({ how }) => /won$/.test(how))`, 60);
  await wait(1);
  await tap(page, '.game-buttons button[aria-label="Pause"]', device);
  await must(page, isCardShown, 5);
  await keep(page, "pause");
  const events = await page.run("gameEvents.length");
  await wait(2);
  tell((await page.run("gameEvents.length")) === events && (await won()) === 1, "in the pause, nothing goes on, and one phrase is won");
  await tap(page, button(1), device);
  await must(page, `gameEvents.filter(({ how }) => /won$/.test(how)).length === 2`, 60);
  tell((await won()) === 2, "after going on, the second phrase is won");
  // The phone rings: another page is in front.
  const { targetId } = await page.send("Target.createTarget", { url: "about:blank" });
  await page.send("Target.activateTarget", { targetId });
  await page.run(`Object.defineProperty(document, "hidden", { configurable: true, get: () => true }); document.dispatchEvent(new Event("visibilitychange"))`);
  await must(page, isCardShown, 5);
  await page.send("Target.closeTarget", { targetId });
  await page.run(`delete document.hidden; document.dispatchEvent(new Event("visibilitychange"))`);
  tell(await page.run(isCardShown), "after the phone rang, it waits for a tap");
  await tap(page, button(2), device);
  await wait(0.3);
  await keep(page, "pause-again");
  tell((await won()) === 2, "asked whether really to begin again, nothing is lost yet");
  await tap(page, button(1), device);
  await must(page, `document.querySelector(".game:not(.level) .game-card").hidden`, 5);
  await tap(page, '.game-buttons button[aria-label="Pause"]', device);
  await must(page, isCardShown, 5);
  await tap(page, button(3), device);
  await must(page, isOnLevel, 5);
  await wait(1);
  const left = await seen(page);
  await keep(page, "pause-left");
  tell(left.next === "eye" && left.ring === "40.0 100" && (await won()) === 2, `left, with two of five won: ${left.ring}, "${left.words}"`);
  await tap(page, "[data-name=eye]", device);
  await must(page, `document.querySelector('.game-buttons button[aria-label="Pause"]')?.hidden === false`, 20);
  await tap(page, '.game-buttons button[aria-label="Pause"]', device);
  await must(page, isCardShown, 5);
  await tap(page, button(2), device);
  await wait(0.3);
  await tap(page, button(2), device);
  await must(page, `gameEvents.filter(({ how }) => /won$/.test(how)).length === 3`, 60);
  tell((await won()) === 1, `begun again, one phrase is won (${await won()})`);
  await page.send("Page.navigate", { url: "about:blank" });
}

// ------------------------------------------------------------------ what is won must not be lost

const wonIn = (page, name) => page.run(`JSON.parse(localStorage.getItem("piano-fox") ?? "null")?.sessions[0].levels["1-01"]?.begun[${JSON.stringify(name)}]?.state.progress?.won ?? 0`);
const childWithKeys = (page) => page.send("Page.addScriptToEvaluateOnNewDocument", { source: `if (location.pathname === "/") (${child})("keys", 0)` });
/** The helpers of Chrome live a little longer than it, and still write. */
async function removeProfile(profile) {
  for (let tries = 1; ; tries++) {
    try {
      return rmSync(profile, { recursive: true, force: true });
    } catch (error) {
      if (tries === 40) throw error;
      await wait(0.25);
    }
  }
}
/** On the keys, with the sublevels before it won. */
async function enter(page, name, device) {
  await begin(page, device, name);
  await chooseWay(page, 3, device);
  await tap(page, `[data-name=${name}]`, device);
}

async function killed() {
  const device = values.device ?? "computer";
  for (const name of NAMES.slice(NAMES.indexOf(values.from))) {
    const profile = mkdtempSync(join(tmpdir(), "piano-fox-saving-"));
    const chrome = [`--user-data-dir=${profile}`];
    try {
      const page = await openPage({ port: Number(values.port), chrome });
      await childWithKeys(page);
      await enter(page, name, device);
      const wanted = name === "listen" ? 1 : 2;
      // In the page itself, as each question from outside takes its time.
      const last = await page.run(`(async () => {
        const seen = () => JSON.parse(localStorage.getItem("piano-fox"))?.sessions[0].levels["1-01"]?.begun[${JSON.stringify(name)}]?.state;
        for (let i = 0; (seen()?.progress?.won ?? 0) < ${wanted}; i++) {
          if (i > 12000) throw new Error("Nothing is won.");
          await new Promise((resolve) => setTimeout(resolve, 10));
        }
        return seen();
      })()`);
      await wait(0.2);
      page.kill();
      await page.close();
      const again = await openPage({ port: Number(values.port), chrome });
      try {
        await childWithKeys(again);
        // What Chrome itself had written.
        await again.run(`(location.href = "sounds.html", 0)`);
        await wait(1);
        const written = await wonIn(again, name);
        await open(again, device);
        const { next, ring, words } = await seen(again);
        const state = (await saved(again))?.begun[name]?.state;
        tell(next === name && JSON.stringify(state) === JSON.stringify(last), `${name}: killed 0.2 s after ${wanted} were won; ${state?.progress?.won} of ${state?.progress?.of} are there (localStorage alone: ${written}), ring ${ring}, "${words}"`);
        await keep(again, `saving-${name}-level`);
        await chooseWay(again, 3, device);
        await tap(again, `[data-name=${name}]`, device);
        await must(again, `gameEvents.some(({ event }) => event === "begin")`, 60);
        await wait(0.6);
        await keep(again, `saving-${name}-game`);
        await must(again, `(JSON.parse(localStorage.getItem("piano-fox")).sessions[0].levels["1-01"].begun[${JSON.stringify(name)}]?.state.progress.won ?? 99) > ${wanted}`, 120);
        tell(true, `${name}: and it goes on from there`);
      } finally {
        await again.close();
      }
    } finally {
      await removeProfile(profile);
    }
  }
}

/** The page is left in the midst of a game, another tab plays on, and then the button of the browser leads back. */
async function goBack(page) {
  const device = values.device ?? "computer";
  await childWithKeys(page);
  await page.send("Page.addScriptToEvaluateOnNewDocument", { source: `addEventListener("pageshow", ({ persisted }) => (window.wasFrozen = persisted))` });
  await enter(page, "eye", device);
  await must(page, `gameEvents.some(({ how }) => /won$/.test(how))`, 60);
  await page.send("Page.navigate", { url: `${page.address}test.html` });
  await wait(1.5);
  await page.run(`(() => {
    const all = JSON.parse(localStorage.getItem("piano-fox"));
    const { state } = all.sessions[0].levels["1-01"].begun.eye;
    state.rules.rounds.open = state.rules.rounds.open.slice(-1);
    state.progress.won = 4;
    localStorage.setItem("piano-fox", JSON.stringify(all));
  })()`);
  await page.run("(history.back(), 0)");
  await wait(2);
  const wasFrozen = await page.run("window.wasFrozen");
  if (wasFrozen) {
    await keep(page, "saving-back");
    const count = await page.run("gameEvents.length");
    await page.run(`document.querySelector(".game:not(.level) .game-choices button")?.click()`);
    await must(page, `gameEvents.slice(${count}).some(({ how }) => /won$/.test(how))`, 60);
    await page.run(`dispatchEvent(new KeyboardEvent("keydown", { code: "Escape", key: "Escape" }))`);
    await wait(0.5);
  }
  tell((await wonIn(page, "eye")) === 4, `back by the button of the browser (${wasFrozen ? "from its memory, and the old game won another phrase" : "loaded anew"}): ${await wonIn(page, "eye")} of 5 are kept, as the other tab won 4`);
}

/** `isFull`: only localStorage; otherwise Chrome forbids to store anything. */
async function refused(page, isFull) {
  await childWithKeys(page);
  const device = values.device ?? "computer";
  if (isFull) await page.run(`(() => { localStorage.clear(); for (let size = 2 ** 22; size >= 1; size /= 2) try { for (let i = 0; ; i++) localStorage.setItem("x" + size + "-" + i, "x".repeat(size)); } catch {} })()`);
  await open(page, device);
  const note = () => page.run(`(({ hidden, textContent }) => hidden ? "" : textContent)(document.querySelector(".level-note"))`);
  const what = isFull ? "full" : "forbidden";
  await tap(page, "[data-name=listen]", device);
  await must(page, `gameEvents.some(({ event, how }) => event === "over" && how === "heard")`, 60);
  await page.run(`dispatchEvent(new KeyboardEvent("keydown", { code: "Escape", key: "Escape" }))`);
  await wait(0.5);
  await page.run(`document.querySelector(".game:not(.level) .game-choices button:nth-child(3)").click()`);
  await must(page, isOnLevel, 5);
  await wait(1);
  const { ring } = await seen(page);
  tell(ring === "33.3 100" && ((await note()) !== "") !== isFull, `${what}: the game goes on where it was, ring ${ring}; to the adult: "${await note()}"`);
  if (isFull) {
    await open(page, device);
    tell((await seen(page)).ring === "33.3 100", "full: opened anew, it is still there, from the copy");
    return;
  }
  for (const one of Object.keys(DEVICES)) {
    await open(page, one);
    const found = await page.run(`(${overlaps})()`);
    tell(found.length === 0, `forbidden, ${one}: ${found.join("; ") || "nothing covered or outside"}`);
    await keep(page, `saving-forbidden-${one}`);
  }
}

/** Chrome is slowed down six times. `children`: 1, with what it has today; more: each with ten levels, all begun. */
async function savingTime(page, children) {
  await childWithKeys(page);
  // From reading the progress until it is stored. Each time, it is read once just before.
  await page.send("Page.addScriptToEvaluateOnNewDocument", { source: `
    window.savings = [];
    const { getItem, setItem } = Storage.prototype;
    let since = 0;
    Storage.prototype.getItem = function (key) { if (key === "piano-fox") since = performance.now(); return getItem.call(this, key); };
    Storage.prototype.setItem = function (key, value) { setItem.call(this, key, value); if (key === "piano-fox-kept-at") savings.push(performance.now() - since); };` });
  await enter(page, "eye", "computer");
  await must(page, `gameEvents.some(({ how }) => /won$/.test(how))`, 60);
  const length = await page.run(`(() => {
    if (${children} === 1) return localStorage.getItem("piano-fox").length;
    const all = JSON.parse(localStorage.getItem("piano-fox"));
    const [one] = all.sessions;
    const [{ state }] = Object.values(one.levels["1-01"].begun);
    for (const [name, game] of [["ear", "burrows"], ["beat", "hurdles"], ["phrases", "run"], ["concert", "concert"]]) one.levels["1-01"].begun[name] = { game, on: "2026-01-02", state };
    for (let i = 2; i <= 10; i++) one.levels["1-" + String(i).padStart(2, "0")] = one.levels["1-01"];
    for (let i = 1; i < ${children}; i++) all.sessions.push({ ...one, id: "child " + i });
    localStorage.setItem("piano-fox", JSON.stringify(all));
    return localStorage.getItem("piano-fox").length;
  })()`);
  await page.send("Emulation.setCPUThrottlingRate", { rate: 6 });
  await page.run("savings.length = 0");
  await must(page, `gameEvents.filter(({ how }) => /won$/.test(how)).length >= 4`, 200);
  const all = (await page.run("savings")).sort((a, b) => a - b);
  tell(all.length >= 2 && all[all.length >> 1] < 100, `saving took ${all[all.length >> 1].toFixed(1)} ms in the middle, at most ${all.at(-1).toFixed(1)} ms, ${all.length} times, with ${children} children (${(length / 1000).toFixed(1)} kB) and Chrome slowed down six times`);
}

async function saving() {
  for (const children of [1, 9]) await inPage((page) => savingTime(page, children));
  await inPage(goBack);
  await inPage((page) => refused(page, true));
  const profile = mkdtempSync(join(tmpdir(), "piano-fox-forbidden-"));
  try {
    mkdirSync(join(profile, "Default"));
    writeFileSync(join(profile, "Default", "Preferences"), JSON.stringify({ profile: { default_content_setting_values: { cookies: 2 } } }));
    await inPage((page) => refused(page, false), [`--user-data-dir=${profile}`]);
  } finally {
    await removeProfile(profile);
  }
}

// ------------------------------------------------------------------ the look

async function look(page) {
  const DAY = "2026-01-02";
  const today = await page.run(`(() => { const now = new Date(); return [now.getFullYear(), now.getMonth() + 1, now.getDate()].map((one) => String(one).padStart(2, "0")).join("-"); })()`);
  const all = Object.fromEntries(NAMES.map((name) => [name, DAY]));
  const states = {
    first: ["listen", {}],
    midst: ["eye", { begun: { eye: { game: "stones", on: DAY, state: { progress: { won: 2, of: 5 } } } } }],
    "one-star": ["concert", { stars: { notes: DAY } }],
    "two-stars": ["concert", { done: all, stars: { notes: today, beat: today } }],
    "three-stars": ["concert", { done: all, stars: { notes: DAY, beat: DAY, heart: DAY } }],
  };
  for (const device of values.device === undefined ? Object.keys(DEVICES) : [values.device]) {
    const found = [];
    for (const [name, [from, more]] of Object.entries(states)) {
      await begin(page, device, from, more);
      await wait(0.6);
      found.push(...(await page.run(`(${overlaps})()`)).map((one) => `${name}: ${one}`));
      await keep(page, `${device}-${name}`);
    }
    await tap(page, ".level-way", device);
    await wait(0.4);
    found.push(...(await page.run(`[...document.querySelectorAll(".level-card > *, .level-card button")].filter((one) => { const box = one.getBoundingClientRect(); return box.left < 0 || box.top < 0 || box.right > innerWidth + 0.5 || box.bottom > innerHeight + 0.5; }).map((one) => "card outside: " + one.textContent)`)));
    await keep(page, `${device}-way`);
    tell(found.length === 0, `look, ${device}: ${found.join("; ") || "nothing covered or outside"}`);
  }
}

/** Runs in the page: what lies over something else, or outside. */
function overlaps() {
  const boxes = [];
  const add = (name, element) => {
    const { left, top, right, bottom } = element.getBoundingClientRect();
    if (right > left) boxes.push({ name, left, top, right, bottom });
  };
  add("title", document.querySelector(".level-head h1"));
  add("stars", document.querySelector(".level-stars"));
  add("way", document.querySelector(".level-way"));
  add("back", document.querySelector(".level-back"));
  add("words", document.querySelector(".level-words"));
  for (const stop of document.querySelectorAll(".level-place .level-stop:not([hidden])")) {
    add(stop.dataset.name, stop);
    add(`name of ${stop.dataset.name}`, stop.querySelector(".level-name"));
  }
  const wrong = [];
  for (const [i, a] of boxes.entries()) {
    if (a.left < 0 || a.top < 0 || a.right > innerWidth || a.bottom > innerHeight) wrong.push(`${a.name} outside`);
    if (/^(listen|ear|eye|beat|phrases|concert)$/.test(a.name) && a.right - a.left < 72) wrong.push(`${a.name} only ${Math.round(a.right - a.left)} pixels`);
    for (const b of boxes.slice(i + 1)) if (a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1) wrong.push(`${a.name} over ${b.name}`);
  }
  return wrong;
}

for (const by of ["keys", "mistakes", "touch", "piano", "claps", "midi", "midi-mistakes", "voice"].filter(isWanted)) await inPage((page) => play(page, by));
if (isWanted("silent")) await inPage(silent);
if (isWanted("over")) await inPage(over);
if (isWanted("pause")) await inPage(pause);
if (isWanted("killed")) await killed();
if (isWanted("saving")) await saving();
if (isWanted("look")) await inPage(look);
process.exitCode = failed > 0 ? 1 : 0;
