// Tries "Hurdles" on the built page in Chrome:
//
// * play: the computer plays, without and with mistakes, at 60, 80 and 120 beats a minute
// * look: whether the fox, a hurdle or an answer covers a note, and how black on what lies behind the notes is to read
// * hear: from the sound to the picture. A file with recorded claps is the microphone, and "claps" a song with and without
//   mistakes. How long after a clap is its answer on the screen, and when does the fox leave the ground?
//
// Usage: npm run build && node tools/game/hurdles.mjs [play] [look] [hear] [--film DIRECTORY]
//   --film   only: pictures of the computer playing, for a film (needs ffmpeg); also --device phone, --song, --player, --seconds
// "hear" needs the claps of tools/claps/fetch.py.

import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { loadavg, tmpdir } from "node:os";
import { join } from "node:path";
import { parseArgs } from "node:util";
import { DEVICES, openPage, wait } from "./browser.mjs";

const { values, positionals } = parseArgs({ allowPositionals: true, options: { film: { type: "string" }, song: { type: "string" }, device: { type: "string", default: "phone" }, player: { type: "string", default: "mistakes" }, seconds: { type: "string", default: "24" } } });
const isWanted = (name) => values.film === undefined && (positionals.length === 0 || positionals.includes(name));
/** Only for the film. */
const SLOWER = 4;
let failed = 0;
const tell = (isGood, text) => {
  if (!isGood) failed++;
  console.log(`${isGood ? "ok  " : "BAD "} ${text}`);
};
const load = () => `load ${loadavg()[0].toFixed(1)}`;

/** One after the other, so that each is a try of its own: at which beats there is a clap, and what should come of it. */
const HALVES = [0, 2, 4];
const QUARTERS = [0, 1, 2, 3, 4, 5, 6, 7];
const SLOTS = [
  { name: "one in the rest", claps: [...HALVES, 6], how: ["forgiven"] },
  { name: "one in the rest again", claps: [...HALVES, 6], how: ["same again"] },
  { name: "right", claps: HALVES, how: ["phrase won"] },
  // The game may not know the delay yet, and then forgives it.
  { name: "the second one 0.3 s too early", claps: [0, 1.6, 4], how: ["same again", "getting to know"] },
  { name: "right", claps: HALVES, how: ["phrase won"] },
  { name: "the fourth one missing", claps: QUARTERS.filter((beat) => beat !== 3), how: ["forgiven"] },
  { name: "the same again", claps: QUARTERS.filter((beat) => beat !== 3), how: ["same again"] },
  { name: "right", claps: QUARTERS, how: ["phrase won"] },
  { name: "the second one 0.3 s too late", claps: [0, 2.4, 4], how: ["same again"] },
  { name: "right", claps: HALVES, how: ["all won"] },
];

if (isWanted("play") || isWanted("look") || values.film !== undefined) {
  const page = await openPage({ port: 4395 });
  try {
    if (isWanted("play")) for (const tempo of [60, 80, 120]) for (const player of ["right", "mistakes"]) await play(page, tempo, player);
    if (isWanted("look")) for (const device of Object.keys(DEVICES)) for (const song of ["songs/1-01", "World 3"]) await look(page, device, song);
    if (values.film !== undefined) await film(page, values.film);
  } finally {
    await page.close();
  }
}
if (isWanted("hear")) await hear();
process.exitCode = failed > 0 ? 1 : 0;

async function play(page, tempo, player) {
  await page.open("computer", { game: "hurdles", song: "songs/1-01", player, tempo });
  await page.untilPlaying();
  const began = performance.now();
  // Four phrases: each has 4 beats of count-in and 8 of music; with mistakes, more tries. A minute is enough to see it.
  while (performance.now() - began < 60_000) {
    await wait(0.5);
    if (await page.run(`gameEvents.some(({ how }) => how === "all won")`)) break;
  }
  const events = await page.run("gameEvents");
  const hows = events.filter(({ event }) => event === "verdict").map(({ how }) => how);
  const overs = events.filter(({ event }) => event === "over").map(({ how }) => how);
  const problems = await page.run("problems");
  const isGood = problems.length === 0 && (player === "right" ? overs.join() === "phrase won,phrase won,phrase won,all won" && hows.every((how) => how === "right") : hows.includes("mistake") && overs.includes("same again"));
  tell(isGood, `play, ${tempo} beats a minute, ${player}: ${hows.filter((how) => how === "right").length} of ${hows.length} right; ${overs.join(", ")}${problems.length > 0 ? `; ${problems.join("; ")}` : ""}`);
}

async function look(page, device, song) {
  await page.open(device, { game: "hurdles", song, player: "mistakes" });
  await page.untilPlaying();
  // NOTE: By the outlines of all but the fox, so it rather tells too much.
  // For 16 seconds, about ten times in each: what lies over a head, a stem, a flag or a rest?
  const found = await page.run(`(async () => {
    const covered = {};
    let looked = 0;
    let gap = Infinity;
    const isOver = (a, b) => a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1;
    const until = performance.now() + 16000;
    while (performance.now() < until) {
      await new Promise((resolve) => setTimeout(resolve, 70));
      await new Promise(requestAnimationFrame);
      const notes = [...document.querySelectorAll(".sheet-line-shown :is(.abcjs-note, .abcjs-rest, .abcjs-beam-elem)")].map((one) => one.getBoundingClientRect()).filter(({ width }) => width > 0);
      if (notes.length === 0) continue;
      looked++;
      const add = (what) => (covered[what] = (covered[what] ?? 0) + 1);
      for (const one of document.querySelectorAll(".hurdles-obstacles > *, .hurdles-answers > *")) {
        const box = one.getBoundingClientRect();
        // What still pops up or falls is on its way.
        if (one.getAnimations().some(({ playState }) => playState === "running")) continue;
        if (notes.some((note) => isOver(box, note))) add(one.getAttribute("class") || one.src.split("/").pop());
      }
      const fox = document.querySelector(".game-fox");
      if (fox.hidden) continue;
      const at = fox.getBoundingClientRect();
      const ratio = fox.width / at.width;
      for (const note of notes.filter((note) => isOver(at, note))) {
        const [x, y, width, height] = [Math.max(note.left, at.left) - at.left, Math.max(note.top, at.top) - at.top, note.width, note.height].map((one) => Math.max(1, Math.round(one * ratio)));
        const { data } = fox.getContext("2d").getImageData(x, y, width, height);
        let count = 0;
        for (let i = 3; i < data.length; i += 4) if (data[i] > 128) count++;
        if (count > 4) add("fox");
      }
    }
    const [head] = document.querySelectorAll(".sheet-line-shown .abcjs-notehead");
    const fox = document.querySelector(".game-fox").getBoundingClientRect().height / 1.42;
    return { covered, looked, head: head.getBoundingClientRect().height, fox, lines: document.querySelectorAll(".sheet-line-shown").length };
  })()`);
  const names = Object.entries(found.covered).map(([name, count]) => `${name} ${count} times`);
  const problems = await page.run("problems");
  tell(names.length === 0 && problems.length === 0 && found.looked > 20, `look, ${device}, ${song}: ${names.length === 0 ? "nothing" : names.join(", ")} over a note in ${found.looked} pictures; ${found.lines} lines, a head is ${found.head.toFixed(0)} px high, the fox ${found.fox.toFixed(0)} px${problems.length > 0 ? `; ${problems.join("; ")}` : ""}`);
}

/**
 * Pictures as fast as Chrome gives them, then a film of 25 a second.
 * NOTE: The game is played four times slower, and the film is so much faster: so it has enough pictures also on a busy computer, and shows 80 beats
 * a minute. Between two tries, the game knows no tempo, so there the film is as fast as the game.
 */
async function film(page, directory) {
  mkdirSync(directory, { recursive: true });
  await page.open(values.device, { game: "hurdles", song: values.song ?? "songs/1-01", player: values.player, tempo: 80 / SLOWER });
  // What falls and pops up, too.
  await page.send("Animation.enable");
  await page.send("Animation.setPlaybackRate", { playbackRate: 1 / SLOWER });
  const { width, height } = DEVICES[values.device];
  await page.resize({ width, height, dots: 1.5 });
  await page.untilPlaying();
  const seconds = Number(values.seconds);
  const names = [];
  let last = performance.now();
  for (let at = 0; at < seconds; ) {
    const name = `${String(names.length).padStart(4, "0")}.jpg`;
    const { data } = await page.send("Page.captureScreenshot", { format: "jpeg", quality: 92, optimizeForSpeed: true });
    writeFileSync(join(directory, name), Buffer.from(data, "base64"));
    names.push({ name, at });
    const isBetween = await page.run(`gameEvents.at(-1)?.event === "over"`);
    const now = performance.now();
    at += (now - last) / 1000 / (isBetween ? 1 : SLOWER);
    last = now;
  }
  const list = names.map(({ name, at }, i) => `file '${name}'\nduration ${((names[i + 1]?.at ?? at + 0.1) - at).toFixed(4)}`).join("\n");
  writeFileSync(join(directory, "list.txt"), `${list}\n`);
  execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-f", "concat", "-i", join(directory, "list.txt"), "-vf", "fps=25", "-c:v", "libvpx-vp9", "-b:v", "0", "-crf", "34", "-deadline", "good", "-cpu-used", "4", join(directory, "film.webm")]);
  console.log(`${names.length} pictures for ${seconds} s, ${load()}: ${join(directory, "film.webm")}`);
}

async function hear() {
  const { recordings } = await import("../claps/sounds.mjs");
  const RATE = 48000;
  const TEMPO = 80;
  const spb = 60 / TEMPO;
  const [MARKS, FIRST, SLOT] = [[8, 9, 10], 13, 14.5];
  // One person of the part for study, one way of clapping, each time another clap.
  const people = Object.values(Object.groupBy(recordings("study").filter(({ kind }) => kind === "clap, no room"), ({ id }) => id.replace(/_\d+\.wav$/, "")));
  const sound = new Float32Array(Math.ceil((FIRST + SLOTS.length * SLOT + 3) * RATE));
  let used = 0;
  const own = people[0];
  const clapAt = (seconds) => {
    const { samples, rate } = own[used++ % own.length].load();
    // Its loudest moment is the clap.
    const peak = samples.reduce((best, value, i) => (Math.abs(value) > Math.abs(samples[best]) ? i : best), 0);
    const loudest = Math.abs(samples[peak]);
    for (let i = 0; i < (samples.length * RATE) / rate; i++) {
      const at = Math.round(seconds * RATE + i - (peak * RATE) / rate);
      if (at >= 0 && at < sound.length) sound[at] += (0.4 * (samples[Math.floor((i * rate) / RATE)] ?? 0)) / loudest;
    }
  };
  for (const at of MARKS) clapAt(at);
  const starts = SLOTS.map((_, i) => FIRST + i * SLOT + 4 * spb + 0.5);
  SLOTS.forEach(({ claps }, i) => claps.forEach((beat) => clapAt(starts[i] + beat * spb)));
  // A quiet room.
  for (let i = 0; i < sound.length; i++) sound[i] += 0.0005 * (Math.random() * 2 - 1);
  const folder = mkdtempSync(join(tmpdir(), "piano-fox-claps-"));
  const path = join(folder, "claps.wav");
  writeFileSync(path, wavOf(sound, RATE));

  const page = await openPage({ port: 4396, chrome: ["--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream", `--use-file-for-fake-audio-capture=${path}%noloop`] });
  try {
    await page.send("Page.addScriptToEvaluateOnNewDocument", { source: `(${watch})()` });
    await page.open("computer", { game: "hurdles", song: "songs/1-01", player: "you", microphone: true, tempo: TEMPO });
    await page.untilPlaying();
    const escape = `window.dispatchEvent(new KeyboardEvent("keydown", { code: "Escape" }))`;
    await page.run(escape);
    // Three claps tell when the file began.
    while ((await page.run("seen.claps.length")) < MARKS.length) await wait(0.1);
    const offset = await page.run(`seen.claps.slice(0, ${MARKS.length}).map((at, i) => at - ${JSON.stringify(MARKS)}[i]).sort((a, b) => a - b)[1]`);
    const delays = [];
    for (const [i, { name, claps, how }] of SLOTS.entries()) {
      // `goOn` begins the count-in after 0.25 s.
      const goesOn = starts[i] + offset - 4 * spb - 0.25;
      await page.run(`(async () => {
        while (seen.context.currentTime < ${goesOn}) await new Promise((resolve) => setTimeout(resolve, 4));
        ${escape};
      })()`);
      const until = starts[i] + offset + 8 * spb + 1.2;
      await page.run(`(async () => { while (seen.context.currentTime < ${until} && !gameEvents.slice(window.told ?? 0).some(({ event, how }) => event === "over" && how !== "stopped")) await new Promise((resolve) => setTimeout(resolve, 20)); })()`);
      const events = await page.run(`(() => { const all = gameEvents.slice(window.told ?? 0); window.told = gameEvents.length; return all; })()`);
      await wait(0.4);
      const { answers, leaps } = await page.run(`({ answers: seen.answers.splice(0), leaps: seen.leaps.splice(0) })`);
      const over = events.filter(({ event, how: came }) => event === "over" && came !== "stopped").at(-1)?.how;
      const times = claps.map((beat) => starts[i] + offset + beat * spb);
      // An answer to a clap comes after it, before the next one.
      const waits = answers.filter(({ what }) => what.includes("paw")).map(({ at }) => at - times.filter((time) => time < at).at(-1)).filter(Number.isFinite);
      delays.push(...waits);
      const dues = events.filter(({ event, due }) => event === "ask" && due !== undefined).map(({ due }) => due);
      const offs = dues.map((due) => leaps.map((at) => at - due).sort((a, b) => Math.abs(a) - Math.abs(b))[0]).filter((off) => off !== undefined && Math.abs(off) < 0.3);
      const verdicts = events.filter(({ event }) => event === "verdict").map(({ how, result }) => (how === "right" ? how : `${how} (${result})`));
      tell(how.includes(over) && offs.length >= dues.length - 1, `hear, ${name}: ${over}; ${verdicts.join(", ")}; answers after ${waits.map((one) => (1000 * one).toFixed(0)).join(", ")} ms; the fox leaves the ground ${offs.map((off) => `${(1000 * off).toFixed(0)}`).join(", ")} ms after the notes are due`);
      // It must not begin by itself.
      await page.run(escape);
    }
    delays.sort((a, b) => a - b);
    const at = (share) => (1000 * delays[Math.floor(share * (delays.length - 1))]).toFixed(0);
    tell(delays.length > 20, `hear: from a right clap to its paw print, ${at(0.5)} ms (median of ${delays.length}; ${at(0)} to ${at(1)}); the screen itself not counted; ${load()}`);
    const problems = await page.run("problems");
    if (problems.length > 0) tell(false, problems.join("; "));
  } finally {
    await page.close();
    rmSync(folder, { recursive: true });
  }
}

/** Runs in the page before all else. All times are those of the AudioContext, as in the sound of the microphone. */
function watch() {
  const seen = (window.seen = { claps: [], answers: [], leaps: [], context: undefined });
  window.AudioContext = class extends AudioContext {
    constructor(...all) {
      super(...all);
      seen.context = this;
    }
  };
  window.Worker = class extends Worker {
    constructor(...all) {
      super(...all);
      this.addEventListener("message", ({ data }) => {
        if (data.type === "sound" && data.sound.what === "clap") seen.claps.push(data.sound.seconds);
      });
    }
  };
  const known = new WeakSet();
  let [before, height, isUp] = [NaN, NaN, false];
  const look = () => {
    requestAnimationFrame(look);
    const now = seen.context?.currentTime;
    if (now === undefined) return;
    for (const one of document.querySelectorAll(".hurdles-answers > *")) {
      if (known.has(one)) continue;
      known.add(one);
      // After another line has come, all are drawn once more.
      if (!one.classList.contains("hurdles-new")) continue;
      seen.answers.push({ at: now, what: one.getAttribute("src") ?? one.getAttribute("class") });
    }
    // The fox leaves the ground: until then, its height was the same. A new line is much further away.
    const y = Number(/, (.*)px\)/.exec(document.querySelector(".game-fox")?.style.transform ?? "")?.[1]);
    if (y === before && y !== height) before = height = y;
    const rises = y < height - 0.3 && y > height - 60;
    if (rises && !isUp) seen.leaps.push(now - (seen.context.outputLatency || 0));
    isUp = rises;
    before = y;
  };
  requestAnimationFrame(look);
}

/** 16 bits, one channel. */
function wavOf(samples, rate) {
  const bytes = Buffer.alloc(44 + 2 * samples.length);
  bytes.write("RIFF", 0);
  bytes.writeUInt32LE(36 + 2 * samples.length, 4);
  bytes.write("WAVEfmt ", 8);
  [[16, 4], [1, 2], [1, 2], [rate, 4], [2 * rate, 4], [2, 2], [16, 2]].reduce((at, [value, size]) => bytes.writeUIntLE(value, at, size), 16);
  bytes.write("data", 36);
  bytes.writeUInt32LE(2 * samples.length, 40);
  samples.forEach((value, i) => bytes.writeInt16LE(Math.round(32767 * Math.max(-1, Math.min(1, value))), 44 + 2 * i));
  return bytes;
}
