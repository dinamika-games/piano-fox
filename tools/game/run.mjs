// Tries "The run" on the built page in Chrome:
//
// * play: the keys of the computer play, right and with all kinds of mistakes; does each show what it should?
// * touch: the same with a finger on the keys of the screen
// * look: whether the fox or a sign covers a note which is still to be read
// * hear: from the sound to the picture. A recorded piano (tools/decision/fetch.mjs) is the microphone, and plays the song
//   through the real network, with and without mistakes. When does the fox land, and how long after a strike is its answer there?
//
// Usage: npm run build && node tools/game/run.mjs [play] [touch] [look] [hear] [--piano knight] [--quiet 8] [--tempo 80]
//          [--film DIRECTORY | --shots DIRECTORY] [--device phone] [--plan mistakes] [--song ...] [--seconds 24]

import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { loadavg, tmpdir } from "node:os";
import { join } from "node:path";
import { parseArgs } from "node:util";
import { DEVICES, openPage, wait } from "./browser.mjs";

const text = (value) => ({ type: "string", ...(value === undefined ? {} : { default: value }) });
const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: { piano: text(), quiet: text("Infinity"), tempo: text("80"), film: text(), shots: text(), at: text("2,4.4,5.4,6.2"), device: text("phone"), plan: text("mistakes"), song: text("songs/1-01"), seconds: text("24"), still: { type: "boolean", default: false }, port: text("4398") },
});
const isPicture = values.film !== undefined || values.shots !== undefined;
const isWanted = (name) => !isPicture && (positionals.length === 0 || positionals.includes(name));
/** Only for the film. */
const SLOWER = 4;
const port = Number(values.port);
let failed = 0;
const tell = (isGood, what) => {
  if (!isGood) failed++;
  console.log(`${isGood ? "ok  " : "BAD "} ${what}`);
};
const load = () => `load ${loadavg()[0].toFixed(1)}`;
const medianOf = (all) => all.toSorted((a, b) => a - b)[all.length >> 1];

/**
 * What the player does at which question of the game, counted from 0, and at which notes the answers should be told how.
 * "Late" is in seconds, `wrong` in keys away. In the first tries, the delay is not known, and the beat waits.
 */
const PLANS = {
  right: {},
  wrong: { 1: { wrong: 2 } },
  // Three phrases, so that the delay is known; then the beat waits, and later not any more.
  early: { 10: { late: -0.3 } },
  late: { 10: { late: 0.4 } },
  "early at first": { 1: { late: -0.3 } },
  missing: { 1: { late: null } },
  "wrong and early": { 11: { wrong: 2, late: -0.3 } },
  mistakes: { 1: { late: 0.5 }, 7: { wrong: 2 }, 14: { late: -0.3 } },
};

/**
 * One after the other, each a try of its own. `keys` at which beats; `is`: which ends are right, as a tone may also not be heard, and that is
 * no fault of the rules. `do`: "find" is without the beat.
 */
const [C, D, E] = [60, 62, 64];
const LINE = [[E, 0], [D, 2], [C, 4]];
const MIDDLE = [C, C, C, C, D, D, D, D].map((key, i) => [key, i]);
const TRIALS = [
  [
    { name: "right", strikes: LINE, is: ["phrase won", "getting to know"] },
    { name: "the second one 0.5 s late, and the beat waits", strikes: [[E, 0], [D, 2.67], [C, 4.67]], is: ["hesitated"] },
    { name: "right", strikes: LINE, is: ["phrase won"] },
    { name: "the fourth one left out", strikes: MIDDLE.filter((_, i) => i !== 3), is: ["not heard"] },
    { name: "looks for it", do: "find", strikes: [[C, 0], [C, 2]], is: ["to the phrase"] },
    { name: "right", strikes: MIDDLE, is: ["phrase won"] },
  ],
  [
    { name: "right", strikes: LINE, is: ["phrase won", "getting to know"] },
    { name: "right", strikes: LINE, is: ["phrase won"] },
    { name: "right", strikes: MIDDLE, is: ["phrase won"] },
    { name: "C instead of D", strikes: [[E, 0], [C, 2, "wrong"]], is: ["same again"] },
    { name: "looks for it", do: "find", strikes: [[E, 0], [D, 2]], is: ["to the phrase"] },
    { name: "the second one 0.3 s early", strikes: [[E, 0], [D, 1.6, "wrong"]], is: ["more help"] },
    { name: "looks for it", do: "find", strikes: [[E, 0], [D, 2]], is: ["to the phrase"] },
    { name: "right, slower", tempo: 0.8, strikes: LINE, is: ["less help"] },
    { name: "right", strikes: LINE, is: ["all won"] },
  ],
];
/** So often a trial is tried again if the computer was so busy that Chrome lost sound of the file: then nothing is known of the time. */
const TRIES = 4;

if (isWanted("play") || isWanted("touch") || isWanted("look") || isPicture) {
  const page = await openPage({ port });
  try {
    await page.send("Page.addScriptToEvaluateOnNewDocument", { source: `(${player})()` });
    if (isWanted("play")) await play(page);
    if (isWanted("touch")) await touch(page);
    if (isWanted("look")) for (const song of ["songs/1-01", "World 1", "World 3"]) for (const device of Object.keys(DEVICES)) await look(page, device, song);
    if (values.shots !== undefined) await shots(page, values.shots);
    if (values.film !== undefined) await film(page, values.film);
  } finally {
    await page.close();
  }
}
if (isWanted("hear")) await hear();
process.exitCode = failed > 0 ? 1 : 0;

async function begin(page, device, plan, options = {}) {
  await page.open(device, { game: "run", song: values.song, player: "you", tempo: Number(values.tempo), still: values.still, ...options });
  await page.run(`plan = ${JSON.stringify(plan)}`);
  if (!(await page.run(`document.querySelector(".game-turn").checkVisibility()`))) await page.untilPlaying();
}

/** What was told of the notes, and what the ends were. */
async function told(page) {
  const events = await page.run("gameEvents");
  return {
    answers: events.filter(({ event }) => event === "verdict").map(({ how, result, time }) => [how, result, time].filter((one) => one !== undefined).join("/")),
    ends: events.filter(({ event }) => event === "over").map(({ how }) => how),
  };
}

async function play(page) {
  const expected = {
    right: ({ answers, ends }) => ends.join() === "phrase won,phrase won,phrase won,all won" && answers.every((one) => one === "right/right/in time"),
    wrong: ({ answers, ends }) => answers[1] === "mistake/wrong/in time" && ends[0] === "same again" && ends[1] === "to the phrase",
    "early at first": ({ answers, ends }) => answers[1] === "unsure/too early/unsure" && ends[0] === "getting to know",
    early: ({ answers }) => answers[10] === "mistake/too early/too early",
    late: ({ answers, ends }) => answers[10] === "right/hesitated/waited" && ends.includes("hesitated"),
    missing: ({ answers }) => answers[1] === "mistake/missing",
    "wrong and early": ({ answers }) => answers[11] === "mistake/wrong/too early",
  };
  for (const [name, isGood] of Object.entries(expected)) {
    await begin(page, "computer", PLANS[name]);
    const began = performance.now();
    const seconds = name === "right" ? 60 : 32;
    while (performance.now() - began < 1000 * seconds && !(await told(page)).ends.includes("all won")) await wait(0.5);
    const all = await told(page);
    const problems = await page.run("problems");
    tell(isGood(all) && problems.length === 0, `play, ${name}: ${all.answers.join(", ")}; ${all.ends.join(", ")}${problems.length > 0 ? `; ${problems.join("; ")}` : ""}; ${load()}`);
  }
}

/** One phrase with a finger on the keys of the screen, made by Chrome itself, with and without less motion. */
async function touch(page) {
  for (const device of ["phone", "phone-upright"]) for (const still of [false, true]) {
    await begin(page, device, { 0: { late: null }, 1: { late: null }, 2: { late: null } }, { still });
    const tap = async (index) => {
      const { due, x, y } = await page.run(`(async () => {
        for (;;) {
          const ask = gameEvents.filter(({ event }) => event === "ask")[${index}];
          if (ask !== undefined) {
            const { left, right, top, bottom } = document.querySelector('.game-keys [data-key="' + ask.keys[0] + '"]').getBoundingClientRect();
            return { due: ask.due - ask.at, x: (left + right) / 2, y: bottom - 12 };
          }
          await new Promise((resolve) => setTimeout(resolve, 5));
        }
      })()`);
      await wait(Math.max(0, due - 0.03));
      const points = [{ x, y }];
      await page.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: points });
      await page.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    };
    for (let i = 0; i < 3; i++) await tap(i);
    await wait(1.5);
    const { answers, ends } = await told(page);
    const problems = await page.run("problems");
    tell(answers.length === 3 && answers.every((one) => one.startsWith("right/")) && ["phrase won", "hesitated"].includes(ends[0]) && problems.length === 0, `touch, ${device}${still ? ", less motion" : ""}: ${answers.join(", ")}; ${ends.join(", ")}; ${load()}`);
  }
}

/** For 14 seconds, about fifteen times in each: is anything over a note which was not answered yet? */
async function look(page, device, song) {
  await begin(page, device, {}, { song });
  const found = await page.run(`(async () => {
    const covered = {};
    let [looked, most] = [0, 0];
    const headsOf = () => [...document.querySelectorAll(".sheet-line-shown .abcjs-notehead")].map((one) => one.getBoundingClientRect()).filter(({ width }) => width > 0).sort((a, b) => (Math.abs(a.top - b.top) > 150 ? a.top - b.top : a.left - b.left));
    const isOver = (a, b) => a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1;
    const fox = document.querySelector(".game-fox");
    const until = performance.now() + 14000;
    let height = 0;
    while (performance.now() < until) {
      await new Promise((resolve) => setTimeout(resolve, 40));
      await new Promise(requestAnimationFrame);
      const state = gameEvents.filter(({ event }) => event !== "at").at(-1);
      if (document.querySelector(".game-turn").checkVisibility()) return { turn: true };
      if (state === undefined || state.event === "over" || fox.hidden) continue;
      looked++;
      // Those which have a flower were played.
      const flowers = [...document.querySelectorAll(".run-flower")].map((one) => one.getBoundingClientRect());
      const open = headsOf().filter((head) => !flowers.some((one) => isOver(one, head)));
      const at = fox.getBoundingClientRect();
      height = at.height / 1.42;
      const ratio = fox.width / at.width;
      for (const head of open.filter((one) => isOver(at, one))) {
        const [x, y] = [head.left - at.left, head.top - at.top].map((one) => Math.round(one * ratio));
        const [width, tall] = [head.width, head.height].map((one) => Math.max(1, Math.round(one * ratio)));
        const { data } = fox.getContext("2d").getImageData(x, y, width, tall);
        let count = 0;
        for (let i = 3; i < data.length; i += 4) if (data[i] > 128) count++;
        const share = count / (width * tall);
        most = Math.max(most, share);
        if (share > 0.15) covered.fox = (covered.fox ?? 0) + 1;
      }
      for (const one of document.querySelectorAll(".run-answers > *")) if (open.some((head) => isOver(one.getBoundingClientRect(), head))) covered.sign = (covered.sign ?? 0) + 1;
    }
    return { covered, looked, most, height, head: headsOf()[0].height, lines: document.querySelectorAll(".sheet-line-shown").length, flowers: document.querySelectorAll(".run-flower").length };
  })()`);
  const problems = await page.run("problems");
  const name = `look, ${device}, ${song}`;
  if (found.turn) return tell(problems.length === 0, `${name}: the phone has to be turned`);
  const names = Object.entries(found.covered).map(([what, count]) => `${what} ${count} times`);
  tell(names.length === 0 && problems.length === 0 && found.looked > 40, `${name}: ${names.length === 0 ? "nothing" : names.join(", ")} over a note to come in ${found.looked} pictures (at most ${(100 * found.most).toFixed(0)} % of a head); ${found.lines} lines, a head is ${found.head.toFixed(0)} px high, the fox ${found.height.toFixed(0)}${problems.length > 0 ? `; ${problems.join("; ")}` : ""}`);
}

async function shots(page, directory) {
  mkdirSync(directory, { recursive: true });
  await begin(page, values.device, PLANS[values.plan]);
  const began = performance.now();
  for (const at of values.at.split(",")) {
    await wait(Math.max(0, Number(at) - (performance.now() - began) / 1000));
    writeFileSync(join(directory, `${values.device}-${values.plan}-${at}.png`), await page.picture());
  }
  console.log(JSON.stringify(await told(page)), await page.run("problems"));
}

/** As in hurdles.mjs: the game is played slower, and the film is so much faster. */
async function film(page, directory) {
  mkdirSync(directory, { recursive: true });
  await begin(page, values.device, PLANS[values.plan], { tempo: 80 / SLOWER });
  await page.run(`slower = ${SLOWER}`);
  await page.send("Animation.enable");
  await page.send("Animation.setPlaybackRate", { playbackRate: 1 / SLOWER });
  const { width, height } = DEVICES[values.device];
  await page.resize({ width, height, dots: 1.5 });
  const names = [];
  let last = performance.now();
  for (let at = 0; at < Number(values.seconds); ) {
    const name = `${String(names.length).padStart(4, "0")}.jpg`;
    const { data } = await page.send("Page.captureScreenshot", { format: "jpeg", quality: 92, optimizeForSpeed: true });
    writeFileSync(join(directory, name), Buffer.from(data, "base64"));
    names.push({ name, at });
    const isInTime = await page.run(`(() => { const last = gameEvents.filter(({ event }) => event !== "verdict").at(-1); return last !== undefined && last.event !== "over" && (last.event !== "ask" || last.due !== undefined); })()`);
    const now = performance.now();
    at += (now - last) / 1000 / (isInTime ? SLOWER : 1);
    last = now;
  }
  const list = names.map(({ name, at }, i) => `file '${name}'\nduration ${((names[i + 1]?.at ?? at + 0.1) - at).toFixed(4)}`).join("\n");
  writeFileSync(join(directory, "list.txt"), `${list}\n`);
  execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-f", "concat", "-i", join(directory, "list.txt"), "-vf", "fps=25", "-c:v", "libvpx-vp9", "-b:v", "0", "-crf", "34", "-deadline", "good", "-cpu-used", "4", join(directory, "film.webm")]);
  console.log(`${names.length} pictures, ${load()}: ${join(directory, "film.webm")}; ${JSON.stringify(await told(page))}`);
}

/** Runs in the page before all else: plays what the game asks for on the keys of the computer, but for what is in `plan`. */
function player() {
  window.plan = {};
  window.slower = 1;
  const PLACES = "KeyA KeyW KeyS KeyE KeyD KeyF KeyT KeyG KeyY KeyH KeyU KeyJ KeyK KeyO KeyL KeyP Semicolon Quote".split(" ");
  const press = (code) => ["keydown", "keyup"].forEach((type) => dispatchEvent(new KeyboardEvent(type, { code })));
  let [seen, asked, left] = [0, 0, 60];
  let timers = [];
  const strike = (keys) => {
    for (const key of keys) {
      for (; key < left; left -= 12) press("ArrowLeft");
      for (; key > left + 17; left += 12) press("ArrowRight");
      press(PLACES[key - left]);
    }
  };
  setInterval(() => {
    for (const { event, at, due, keys } of (window.gameEvents ?? []).slice(seen)) {
      seen++;
      if (event === "over") {
        timers.forEach(clearTimeout);
        timers = [];
      }
      if (event !== "ask") continue;
      const { late = 0, wrong = 0 } = plan[asked++] ?? {};
      if (late === null) continue;
      const after = due === undefined ? 0.8 : due - at + late * slower;
      timers.push(setTimeout(() => strike(keys.map((key) => key + wrong)), Math.max(0, 1000 * after)));
    }
  }, 5);
}

async function hear() {
  const { Piano } = await import("../decision/tones.mjs");
  const { helloPiano, RATE, wavOf } = await import("./pianofile.mjs");
  const { load: loadSource } = await import("../tuning/network.mjs");
  const { PIANO_STORAGE_KEY } = await loadSource("src/hearing/pianostore.ts");
  const names = values.piano === undefined ? ["knight", "steinway", "yamaha", "kawai"] : [values.piano];
  for (const name of names) {
    for (const [trial, slots] of TRIALS.entries()) {
      for (let count = 1; ; count++) {
        // `--quiet`: only begin when other programs leave the computer alone, as then no sound is lost.
        while (loadavg()[0] > Number(values.quiet)) await wait(5);
        const { displaced, told } = await hearPiano(name, slots, { Piano, helloPiano, RATE, wavOf, PIANO_STORAGE_KEY }).catch(({ message }) => ({ displaced: message, told: [] }));
        for (const [isGood, text] of told) tell(isGood, `hear, ${name} ${trial + 1}, ${text}`);
        if (displaced === undefined) break;
        console.log(`--   hear, ${name} ${trial + 1}: given up, ${displaced}; ${load()}`);
        if (count === TRIES) {
          tell(false, `hear, ${name} ${trial + 1}: could not be tried`);
          break;
        }
      }
    }
  }
}

/** `told`: what came of it, up to where the sound was `displaced`. */
async function hearPiano(name, plan, { Piano, helloPiano, RATE, wavOf, PIANO_STORAGE_KEY }) {
  const told = [];
  const TEMPO = Number(values.tempo);
  const [MARKS, FIRST, SLOT] = [[40, 41, 42], 45, 14.5];
  const piano = new Piano(name);
  const sound = new Float32Array((FIRST + plan.length * SLOT + 3) * RATE);
  const play = (key, seconds, held) => piano.play(sound, RATE, { seconds, key, layer: Math.min(3, piano.layers), held });
  for (const at of MARKS) play(67, at, 0.4);
  const slots = plan.map((slot, i) => {
    const spb = 60 / (TEMPO * (slot.tempo ?? 1));
    // `goOn` begins the count-in after 0.25 s. Without the beat, the child looks for a moment.
    const start = FIRST + i * SLOT + (slot.do === "find" ? 2 : 4 * spb + 0.5);
    const strikes = slot.strikes.map(([key, beat, wrong], n) => ({ key, isWrong: wrong !== undefined, seconds: start + beat * spb, held: 0.85 * spb * ((slot.strikes[n + 1]?.[1] ?? beat + 2) - beat) }));
    for (const { key, seconds, held } of strikes) play(key, seconds, held);
    return { ...slot, spb, start, strikes, goesOn: start - (slot.do === "find" ? 1 : 4 * spb + 0.25) };
  });
  const gain = 0.4 / sound.reduce((most, value) => Math.max(most, Math.abs(value)), 0);
  const folder = mkdtempSync(join(tmpdir(), "run-"));
  const path = join(folder, "piano.wav");
  writeFileSync(path, wavOf(sound, gain));

  const page = await openPage({ port, chrome: ["--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream", `--use-file-for-fake-audio-capture=${path}%noloop`] });
  try {
    await page.send("Page.addScriptToEvaluateOnNewDocument", { source: `localStorage.setItem(${JSON.stringify(PIANO_STORAGE_KEY)}, ${JSON.stringify(JSON.stringify(helloPiano(piano, gain)))}); (${watch})();` });
    await page.open("computer", { game: "run", song: "songs/1-01", player: "you", microphone: true, tempo: TEMPO });
    await page.run(`(async () => {
      for (let i = 0; !document.querySelector(".game-card").hidden; i++) {
        if (i > 720) throw new Error("It does not begin: " + document.querySelector(".game-card").textContent);
        await new Promise((resolve) => setTimeout(resolve, 50));
      }
    })()`);
    const escape = `window.dispatchEvent(new KeyboardEvent("keydown", { code: "Escape" }))`;
    await page.run(escape);
    // Three tones a second apart tell when the file began.
    const offset = await page.run(`(async () => {
      for (;;) {
        await new Promise((resolve) => setTimeout(resolve, 50));
        const third = seen.onsets.find((at) => [1, 2].every((before) => seen.onsets.some((one) => Math.abs(at - one - before) < 0.04)));
        if (third !== undefined) return third - ${MARKS[2]};
      }
    })()`);
    const [answers, landings, counts] = [[], [], { strikes: 0, blamed: 0, heard: 0 }];
    for (const { name: what, is, strikes, spb, start, goesOn, do: kind } of slots) {
      await page.run(`(async () => {
        while (seen.context.currentTime < ${goesOn + offset}) await new Promise((resolve) => setTimeout(resolve, 4));
        ${escape};
      })()`);
      const until = start + offset + 8 * spb + 1.5;
      await page.run(`(async () => { while (seen.context.currentTime < ${until} && !gameEvents.slice(window.told ?? 0).some(({ event, how }) => event === "over" && how !== "stopped")) await new Promise((resolve) => setTimeout(resolve, 20)); })()`);
      await wait(0.3);
      const events = await page.run(`(() => { const all = gameEvents.slice(window.told ?? 0); window.told = gameEvents.length; return all; })()`);
      // It must not begin by itself.
      await page.run(escape);
      // By the onsets alone, whatever the rules made of them: is the file still where we think it is?
      const onsets = await page.run("seen.onsets.splice(0)");
      const offsets = strikes.flatMap(({ seconds }) => onsets.map((at) => at - offset - seconds).filter((one) => Math.abs(one) < 0.35).sort((a, b) => Math.abs(a) - Math.abs(b)).slice(0, 1));
      const displacedBy = offsets.length === 0 ? undefined : medianOf(offsets);
      if (displacedBy === undefined || Math.abs(displacedBy) > 0.05) {
        return { told, displaced: `at "${what}" the sound of the file was ${displacedBy === undefined ? "lost" : `displaced by ${(1000 * displacedBy).toFixed(0)} ms`}` };
      }
      const { shown, moves } = await page.run("({ shown: seen.shown.splice(0), moves: seen.moves.splice(0) })");
      const over = events.filter(({ event, how }) => event === "over" && how !== "stopped").at(-1)?.how;
      const strikeOf = (heard) => strikes.find(({ key, seconds }) => heard.some((one) => Number(one.split(" ")[0]) === key && Math.abs(Number(one.split(" ")[2]) - seconds - offset) < 0.12));
      const verdicts = events.filter(({ event }) => event === "verdict").map((one) => ({ ...one, strike: strikeOf(one.heard) }));
      const right = strikes.filter(({ isWrong }) => !isWrong);
      counts.strikes += right.length;
      counts.heard += right.filter((strike) => verdicts.some((one) => one.strike === strike)).length;
      const blamed = verdicts.filter(({ how, strike }) => how === "mistake" && strike?.isWrong !== true);
      counts.blamed += blamed.length;
      const waits = shown.map((at) => at - offset - (strikes.filter(({ seconds }) => seconds < at - offset).at(-1)?.seconds ?? NaN)).filter((one) => one < 1);
      answers.push(...waits);
      // The last time it moved before it stood there.
      const dues = kind === "find" || what.includes("late") ? [] : events.filter(({ event, due }) => event === "ask" && due !== undefined).map(({ due }) => due);
      const offs = dues.flatMap((due) => moves.filter((at) => at > due - 0.3 && at < due + 0.15).slice(-1).map((at) => at - due));
      landings.push(...offs);
      const ms = (all) => all.map((one) => (1000 * one).toFixed(0)).join(", ");
      told.push([is.includes(over) && blamed.length === 0, `${what}: ${over}; ${verdicts.map(({ how, result, time, why }) => [how, result, time, why].filter((one) => one !== undefined).join("/")).join(", ")}; answers after ${ms(waits)} ms; the fox lands ${ms(offs)} ms after the notes are due`]);
    }
    const range = (all) => `${(1000 * medianOf(all)).toFixed(0)} ms (median of ${all.length}; ${(1000 * Math.min(...all)).toFixed(0)} to ${(1000 * Math.max(...all)).toFixed(0)})`;
    const { behind, lost } = await page.run("seen");
    told.push([counts.blamed === 0, `all: ${counts.blamed} of ${counts.strikes} right strikes called a mistake, ${counts.strikes - counts.heard} without an answer; from a strike to its answer ${range(answers)}; from the due moment to the landing ${range(landings)}; at most ${behind.toFixed(1)} s behind, ${(1000 * lost).toFixed(0)} ms lost; ${load()}`]);
    const problems = await page.run("problems");
    if (problems.length > 0) told.push([false, problems.join("; ")]);
    return { told };
  } finally {
    await page.close();
    rmSync(folder, { recursive: true });
  }
}

/** Runs in the page before all else. All times are those of the AudioContext, as in the sound of the microphone. */
function watch() {
  const seen = (window.seen = { onsets: [], shown: [], moves: [], behind: 0, lost: 0, context: undefined });
  window.AudioContext = class extends AudioContext {
    constructor(...all) {
      super(...all);
      seen.context = this;
    }
  };
  let least = Infinity;
  window.Worker = class extends Worker {
    constructor(...all) {
      super(...all);
      this.addEventListener("message", ({ data }) => {
        if (data.type === "onset") seen.onsets.push(data.onset.seconds);
        if (data.type === "report") seen.lost = data.report.lostSeconds;
        if (data.type !== "heard") return;
        const delay = performance.now() / 1000 - data.heard.seconds;
        least = Math.min(least, delay);
        seen.behind = Math.max(seen.behind, delay - least);
      });
    }
  };
  const known = new WeakSet();
  let before = "";
  const look = () => {
    requestAnimationFrame(look);
    const now = seen.context?.currentTime;
    if (now === undefined) return;
    const fresh = [...document.querySelectorAll(".run-flowers > .run-new, .run-answers > .run-new")].filter((one) => !known.has(one));
    for (const one of fresh) known.add(one);
    // The flower and the paw print come together.
    if (fresh.length > 0) seen.shown.push(now);
    const place = document.querySelector(".game-fox")?.style.transform ?? "";
    if (place !== before) seen.moves.push(now - (seen.context.outputLatency || 0));
    before = place;
  };
  requestAnimationFrame(look);
}
