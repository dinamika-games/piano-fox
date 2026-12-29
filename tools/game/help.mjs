// Tries the help (docs/GAMES.md, "The help") on the built page in Chrome:
//
// * look: does the picture of the keys, a hand, a button or the corner lie on anything of the music, or on each other? In all
//   games with notes, on all sizes of screens, with one and two staffs, at a piano and with the keys on the screen. NOTE: At a piano,
//   a worker of our own tells in time that it is silent, as a busy computer is late with the real one. So nothing is heard here
// * steps: does the help come when it is due, get less, and is a phrase only won without it?
// * corner: what does the corner with the tone heard last show?
//
// Usage: npm run build && node tools/game/help.mjs [look] [steps] [corner] [--only "at a piano, The run, phone"] [--shots DIRECTORY]

import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { loadavg, tmpdir } from "node:os";
import { join } from "node:path";
import { parseArgs } from "node:util";
import { DEVICES, openPage, wait } from "./browser.mjs";
import { RATE, wavOf } from "./pianofile.mjs";

const { values, positionals } = parseArgs({ allowPositionals: true, options: { shots: { type: "string" }, port: { type: "string", default: "4399" }, only: { type: "string", default: "" } } });
const isWanted = (name) => positionals.length === 0 || positionals.includes(name);
let failed = 0;
const tell = (isGood, what) => {
  if (!isGood) failed++;
  console.log(`${isGood ? "ok  " : "BAD "} ${what}`);
};

const folder = mkdtempSync(join(tmpdir(), "piano-fox-silence-"));
writeFileSync(join(folder, "silence.wav"), wavOf(new Float32Array(5 * RATE), 1));
const page = await openPage({ port: Number(values.port), chrome: ["--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream", `--use-file-for-fake-audio-capture=${join(folder, "silence.wav")}`] });
const press = (code) => page.run(`["keydown", "keyup"].forEach((type) => dispatchEvent(new KeyboardEvent(type, { code: "${code}" })))`);
// Only for the look "at a piano", see above.
const SILENT = `{
  const contexts = [];
  window.AudioContext = class extends AudioContext { constructor(...all) { super(...all); contexts.push(this); } };
  window.Worker = class extends EventTarget {
    onmessage = null;
    constructor() {
      super();
      const tell = (data) => { const event = new MessageEvent("message", { data }); this.onmessage?.(event); this.dispatchEvent(event); };
      const none = () => new Float32Array(88);
      setTimeout(() => tell({ type: "network", network: { state: "ready", threads: 1 } }), 200);
      this.timer = setInterval(() => tell({ type: "heard", heard: { seconds: contexts.at(-1)?.currentTime ?? 0, computeMs: 1, struck: none(), sounding: none() } }), 32);
    }
    postMessage() {}
    terminate() { clearInterval(this.timer); }
  };
}`;
if (values.shots !== undefined) mkdirSync(values.shots, { recursive: true });
try {
  if (isWanted("look")) await look();
  if (isWanted("steps")) await steps();
  if (isWanted("corner")) await corner();
} finally {
  await page.close();
  rmSync(folder, { recursive: true, force: true });
}
console.log(`load ${loadavg()[0].toFixed(1)}`);
process.exitCode = failed > 0 ? 1 : 0;

/** What of the help one sees now: the signs on the keys, the hands, the button and the corner. */
function shown() {
  return page.run(`(() => {
    const isSeen = (one) => one !== null && one.checkVisibility({ visibilityProperty: true }) && getComputedStyle(one).opacity > 0.05;
    const piano = document.querySelector(".game-help > .piano");
    const isShown = piano?.classList.contains("help-shown") ?? false;
    return {
      now: isShown ? piano.querySelectorAll(".piano-disc, .piano-arrow").length : 0,
      others: isShown ? piano.querySelectorAll(".piano-ring, .piano-small.piano-other").length : 0,
      hands: [...document.querySelectorAll(".game-help .hand")].filter((one) => !one.hidden).map((one) => one.dataset.shows + ":" + [...one.querySelectorAll(".hand-number")].map(({ textContent }) => textContent).join("")),
      button: isSeen(document.querySelector(".help-button")),
      corner: document.querySelector(".heard")?.getAttribute("aria-label"),
    };
  })()`);
}

async function look() {
  const scenes = [
    { name: "The run", game: "run", stuck: true },
    { name: "The run, two staffs", game: "run", song: "World 3", stuck: true },
    { name: "The concert", game: "concert", stuck: true },
    { name: "Stepping stones", game: "stones", wrong: true },
  ];
  for (const microphone of [false, true]) {
    if (microphone) await page.send("Page.addScriptToEvaluateOnNewDocument", { source: SILENT });
    for (const { name, wrong, ...scene } of scenes) for (const device of Object.keys(DEVICES)) await lookAt(name, scene, device, microphone, wrong);
  }
}

async function lookAt(name, scene, device, microphone, wrong) {
  const title = `look, ${microphone ? "at a piano" : "keys on the screen"}, ${name}, ${device}`;
  if (!title.includes(values.only)) return;
  await page.open(device, { player: "you", still: true, microphone, ...scene });
  if (await page.run(`document.querySelector(".game-turn").checkVisibility()`)) {
    tell(!(await page.run(`document.querySelector(".game-help").checkVisibility()`)), `${title}: the phone has to be turned`);
    return;
  }
  try {
    await page.untilPlaying(microphone ? 60 : 10);
  } catch (error) {
    tell(false, `${title}: ${error.message}`);
    return;
  }
  // Three times a key which is never asked for.
  if (wrong) for (let i = 0; i < 3; i++) {
    await wait(0.7);
    await press("KeyK");
  }
  await wait(1);
  const found = await page.run(`(() => {
    const boxOf = (one) => one.getBoundingClientRect();
    const isSeen = (one) => one.checkVisibility({ visibilityProperty: true });
    const boxes = (query) => [...document.querySelectorAll(query)].filter(isSeen).map(boxOf).filter(({ width, height }) => width + height > 0);
    const isOver = (a, b) => a.left < b.right - 0.5 && b.left < a.right - 0.5 && a.top < b.bottom - 0.5 && b.top < a.bottom - 0.5;
    const music = boxes(".sheet-line-shown svg :is(path, text)");
    const parts = {
      "the whole piano": boxes(".help-shown > .piano-wood"),
      "the large keys": boxes(".help-shown > .piano-large, .screen-keys"),
      "a sign": boxes(".help-shown .piano-signs > *"),
      "a hand": boxes(".game-help .hand svg"),
      "a button": boxes(".game-buttons button"),
      "the corner": boxes(".heard"),
      "the beat": boxes(".game-beat-shown"),
      "the words": boxes(".game-message > span"),
    };
    const bad = [];
    for (const [name, all] of Object.entries(parts)) {
      if (all.some((one) => music.some((other) => isOver(one, other)))) bad.push(name + " lies on the music");
      if (all.some(({ left, top, right, bottom }) => left < -1 || top < -1 || right > innerWidth + 1 || bottom > innerHeight + 1)) bad.push(name + " is not all on the screen");
    }
    const pairs = [["a hand", "the large keys"], ["a hand", "the whole piano"], ["the whole piano", "the large keys"], ["the words", "the whole piano"], ["the words", "the large keys"], ["the corner", "the beat"], ["a button", "the words"], ["the words", "the corner"], ["the words", "the beat"], ["the words", "a hand"]];
    for (const [one, other] of pairs) if (parts[one].some((a) => parts[other].some((b) => isOver(a, b)))) bad.push(one + " lies on " + other);
    const sizeOf = (name) => parts[name].length === 0 ? "-" : Math.round(parts[name][0].width) + " x " + Math.round(parts[name][0].height);
    return { bad, piano: sizeOf("the whole piano"), key: sizeOf("the large keys"), sign: sizeOf("a sign"), hand: sizeOf("a hand"), free: Math.round(Math.min(...["the whole piano", "the large keys", "a hand"].flatMap((name) => parts[name]).map(({ top }) => top)) - Math.max(...music.map(({ bottom }) => bottom))) };
  })()`);
  const { now, button } = await shown();
  const problems = await page.run("problems");
  tell(found.bad.length === 0 && now > 0 && problems.length === 0, `${title}: ${[...found.bad, ...problems].join("; ") || "nothing covered"}; the whole piano ${found.piano}, a large key ${found.key}, a hand ${found.hand}${button ? ", a button" : ""}, ${found.free} px below the music; ${now} signs`);
  if (values.shots !== undefined) writeFileSync(join(values.shots, `${title.slice(6).replaceAll(/[ ,]+/g, "-")}.png`), await page.picture());
}

async function steps() {
  // The song from the last stage of the help on, played by the computer without mistakes.
  await page.open("computer", { game: "run", player: "right", stuck: true });
  await page.untilPlaying();
  const seen = [];
  let count = 0;
  const from = performance.now();
  while (performance.now() - from < 85000) {
    await wait(0.15);
    const events = await page.run("gameEvents.filter(({ event }) => event === 'begin' || event === 'over').map(({ event, how }) => how ?? event)");
    const ends = events.filter((one) => one !== "begin");
    if (ends.length > count) {
      seen[count] = { ...seen[count], end: ends[count] };
      count = ends.length;
      if (count === 6) break;
    }
    if (events.at(-1) !== "begin") continue;
    const { now, others, hands } = await shown();
    const before = seen[count] ?? { now: 0, others: 0, hands: new Set() };
    seen[count] = { now: Math.max(before.now, now), others: Math.max(before.others, others), hands: before.hands.add(hands[1]) };
  }
  for (const [i, { now, others, hands, end }] of seen.entries()) console.log(`     try ${i + 1}: ${now > 0 ? "the next key" : others > 0 ? "the keys of the phrase" : "no keys"}; right hand ${[...hands].join(" ")}; ${end}`);
  const kinds = seen.map(({ now, others }) => (now > 0 ? "next" : others > 0 ? "all" : "none"));
  const isLess = kinds.join().startsWith("next,all,none");
  tell(isLess && seen.every(({ now, others, end }) => (now === 0 && others === 0) || end !== "phrase won"), "steps: the help gets less with each try, and no phrase is won with it");

  // Stepping stones: nothing before, and the key after three wrong ones.
  await page.open("phone", { game: "stones", player: "you" });
  await page.untilPlaying();
  const counts = [];
  for (let i = 0; i < 4; i++) {
    await wait(0.8);
    const { now, others } = await shown();
    counts.push(now + others);
    if (i < 3) await press("KeyK");
  }
  tell(counts.slice(0, 3).every((one) => one === 0) && counts[3] > 0, `steps, Stepping stones: ${counts.join(", ")} signs after 0 to 3 wrong keys`);

  // The button on a phone: it pauses, shows the hands, and the same phrase begins again.
  await page.open("phone", { game: "run", player: "you" });
  await page.untilPlaying();
  await wait(0.5);
  await page.run(`document.querySelector(".help-button").click()`);
  await wait(0.5);
  const card = await page.run(`({ hands: document.querySelectorAll(".game-card .hand").length, piano: document.querySelectorAll(".game-card .piano").length, inside: [...document.querySelectorAll(".game-card > *")].every((one) => one.getBoundingClientRect().top >= 0 && one.getBoundingClientRect().bottom <= innerHeight) })`);
  if (values.shots !== undefined) writeFileSync(join(values.shots, "button.png"), await page.picture());
  await page.run(`document.querySelector(".game-card button").click()`);
  await wait(0.7);
  const goesOn = await page.run(`document.querySelector(".game-card").hidden && gameEvents.at(-1).event !== "over"`);
  tell(card.hands === 2 && card.piano === 0 && card.inside && goesOn, `steps, the button: ${card.hands} hands, ${card.piano === 0 ? "no keys, as they are not due" : "BUT ALSO THE KEYS"}; ${goesOn ? "it goes on" : "IT DOES NOT GO ON"}`);
  tell((await page.run("problems")).length === 0, "steps: no errors");
}

async function corner() {
  const labels = [];
  await page.open("phone", { game: "stones", player: "you" });
  await page.untilPlaying();
  await wait(0.5);
  labels.push((await shown()).corner);
  for (const key of ["KeyS", "KeyW", "KeyK"]) {
    await press(key);
    await wait(0.3);
    labels.push((await shown()).corner);
  }
  tell(labels.join() === "Nothing heard yet,Heard last: D4,Heard last: C♯4,Heard last: C5", `corner, Stepping stones: ${labels.join("; ")}`);
  const colours = await page.run(`(() => { const { color, backgroundColor } = getComputedStyle(document.querySelector(".heard")); return color + backgroundColor; })()`);
  await page.open("phone", { game: "listen", player: "you" });
  await page.untilPlaying();
  await wait(4);
  const listening = await shown();
  tell(listening.corner.startsWith("The game itself sounds") && !listening.button && listening.hands.length === 0, `corner, Listen: ${listening.corner}`);
  await page.open("phone", { game: "hurdles", player: "you" });
  await page.untilPlaying();
  await wait(1);
  await press("Space");
  await wait(0.3);
  const clapped = await shown();
  tell(clapped.corner === "Heard last: a clap" && !clapped.button, `corner, Hurdles: ${clapped.corner}`);
  await page.open("phone", { game: "burrows", player: "you" });
  await page.untilPlaying();
  await wait(3);
  await press("KeyS");
  await wait(0.3);
  const called = await shown();
  const colour = await page.run(`(() => { const { color, backgroundColor } = getComputedStyle(document.querySelector(".heard")); return color + backgroundColor; })()`);
  tell(called.corner === "Heard last: D4" && colour === colours, `corner, Hide and seek: ${called.corner}, in the same colour as always`);
}
