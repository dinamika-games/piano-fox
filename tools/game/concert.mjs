// Tries "Listen" and "The concert" on the built page in Chrome:
//
// * listen: is it played three times to its end, without the microphone, and does the fox stand on each note when it sounds?
// * play: the keys of the computer play the concert, right and with mistakes: does it go on from the same phrase? Then the band plays
// * touch: the first phrase with a finger on the keys of the screen
// * look: whether the fox, a friend or a sign covers a note which is still to be read, or a friend stands on the notes or the keys
// * hear: a recorded piano (tools/decision/fetch.mjs) is the microphone, and plays the whole song through the real network
//
// Usage: npm run build && node tools/game/concert.mjs [listen] [play] [touch] [look] [hear] [--piano knight] [--wrong] [--quiet 8]
//          [--film DIRECTORY | --shots DIRECTORY --at 2,5] [--game concert] [--device phone] [--plan mistake] [--seconds 24] [--still]

import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { loadavg, tmpdir } from "node:os";
import { join } from "node:path";
import { parseArgs } from "node:util";
import { DEVICES, openPage, wait } from "./browser.mjs";
import { player, watch } from "./player.mjs";

const text = (value) => ({ type: "string", ...(value === undefined ? {} : { default: value }) });
const flag = { type: "boolean", default: false };
const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: { piano: text(), quiet: text("Infinity"), film: text(), shots: text(), at: text("2,6,12"), game: text("concert"), device: text("phone"), plan: text("right"), song: text("songs/1-01"), seconds: text("24"), still: flag, wrong: flag, port: text("4397") },
});
const isPicture = values.film !== undefined || values.shots !== undefined;
const isWanted = (name) => !isPicture && (positionals.length === 0 || positionals.includes(name));
const TEMPO = 108;
/** So often a piano is tried again if Chrome lost sound of the file: then nothing is known of the time. */
const TRIES = 3;
/** Only for the film. */
const SLOWER = 4;
/** At which question of the game what goes wrong, as in run.mjs. */
const PLANS = { right: {}, mistake: { 5: { wrong: 2 } }, "in the third phrase": { 9: { wrong: 2 } }, "always the same": { 3: { wrong: 2 }, 6: { wrong: 2 } } };
let failed = 0;
const tell = (isGood, what) => {
  if (!isGood) failed++;
  console.log(`${isGood ? "ok  " : "BAD "} ${what}; load ${loadavg()[0].toFixed(1)}`);
};
const eventsOf = (page) => page.run("gameEvents");
const endsOf = (events) => events.filter(({ event }) => event === "over").map(({ how }) => how);
const problemsOf = async (page) => (await page.run("problems")).map((one) => `; ${one}`).join("");
const medianOf = (all) => all.toSorted((a, b) => a - b)[all.length >> 1];

if (isPicture || ["listen", "play", "touch", "look"].some(isWanted)) {
  const page = await openPage({ port: Number(values.port) });
  try {
    await page.send("Page.addScriptToEvaluateOnNewDocument", { source: `(${player})(); (${watch})();` });
    if (isWanted("listen")) await listen(page);
    if (isWanted("play")) await play(page);
    if (isWanted("touch")) for (const device of ["phone", "phone-upright"]) await touch(page, device);
    if (isWanted("look")) for (const song of [values.song, "World 1", "World 3"]) for (const device of Object.keys(DEVICES)) await look(page, device, song);
    if (values.shots !== undefined) await shots(page, values.shots);
    if (values.film !== undefined) await film(page, values.film);
  } finally {
    await page.close();
  }
}
if (isWanted("hear")) for (const name of values.piano?.split(",") ?? ["knight", "steinway", "kawai", "yamaha"]) {
  for (let count = 1; !(await hear(name)); count++) if (count === TRIES) {
    tell(false, `hear, ${name}: could not be tried`);
    break;
  }
}
process.exitCode = failed > 0 ? 1 : 0;

async function begin(page, device, { game = "concert", plan = {}, ...options } = {}) {
  await page.open(device, { game, song: values.song, player: "you", still: values.still, ...options });
  await page.run(`plan = ${JSON.stringify(plan)}`);
  if (!(await page.run(`document.querySelector(".game-turn").checkVisibility()`))) await page.untilPlaying();
}
/** Until the game tells its end, but at most so many seconds. */
async function untilDone(page, seconds) {
  for (const began = performance.now(); performance.now() - began < 1000 * seconds; await wait(0.5)) {
    if (await page.run(`!document.querySelector(".game-card").hidden`)) return true;
  }
  return false;
}
async function listen(page) {
  await page.send("Browser.resetPermissions").catch(() => {});
  await begin(page, "computer", { game: "listen", microphone: true });
  // Where the fox lands at each note, and when the flower opens.
  const isOver = await untilDone(page, 110);
  const events = await eventsOf(page);
  const { shown, moves } = await page.run("seen");
  const flowers = shown.length;
  const problems = await problemsOf(page);
  tell(isOver && endsOf(events).join() === "heard,heard,all won" && flowers === 3 * 17 && !events.some(({ event }) => event === "verdict") && problems === "", `listen: ${endsOf(events).join(", ")}; ${flowers} flowers opened, ${moves.length} pictures of the fox${problems}`);
}

async function play(page) {
  for (const [name, plan] of Object.entries(PLANS)) {
    await begin(page, "computer", { plan });
    const isOver = await untilDone(page, 110);
    const events = await eventsOf(page);
    const ends = endsOf(events);
    const [won] = events.filter(({ event }) => event === "won");
    const begins = events.filter(({ event }) => event === "begin").map(({ keys }) => keys.length);
    const isGood = isOver && ends.at(-1) === "heard" && ends.at(-2) === "all won" && won?.phrases.length === 4 && events.findIndex(({ event }) => event === "sounds") > events.map(({ event }) => event).lastIndexOf("verdict");
    // After the mistake, no note of a finished phrase comes again.
    const isShorter = name === "right" ? begins.join() === "17,17" : begins.slice(1, -1).every((count) => count <= 14);
    const problems = await problemsOf(page);
    tell(isGood && isShorter && problems === "", `play, ${name}: ${ends.join(", ")}; notes in each try: ${begins.join(", ")}; helped: ${won?.phrases.map(({ helped }) => Number(helped)).join("")}${problems}`);
  }
}

async function touch(page, device) {
  await begin(page, device, { plan: Object.fromEntries(Array.from({ length: 17 }, (_, i) => [i, { late: null }])) });
  for (let i = 0; i < 6; i++) {
    const { after, x, y } = await page.run(`(async () => {
      for (;;) {
        const ask = gameEvents.filter(({ event }) => event === "ask")[${i}];
        if (ask !== undefined) {
          const { left, right, bottom } = document.querySelector('.game-keys [data-key="' + ask.keys[0] + '"]').getBoundingClientRect();
          return { after: ask.due - ask.at, x: (left + right) / 2, y: bottom - 12 };
        }
        await new Promise((resolve) => setTimeout(resolve, 5));
      }
    })()`);
    await wait(Math.max(0, after - 0.03));
    await page.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y }] });
    await page.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  }
  await wait(0.5);
  const answers = (await eventsOf(page)).filter(({ event }) => event === "verdict").map(({ how }) => how);
  const friends = await page.run(`document.querySelectorAll(".friend:not([hidden])").length`);
  const problems = await problemsOf(page);
  tell(answers.length === 6 && answers.every((one) => one === "right") && friends === 2 && problems === "", `touch, ${device}: ${answers.join(", ")}; ${friends} friends came${problems}`);
}

/** All friends are there from the start, as this is the worst case. */
async function look(page, device, song) {
  await begin(page, device, { song, plan: {} });
  const found = await page.run(`(async () => {
    if (document.querySelector(".game-turn").checkVisibility()) return { turn: true };
    const covered = {};
    let looked = 0;
    const count = (what) => (covered[what] = (covered[what] ?? 0) + 1);
    const boxOf = (one) => one.getBoundingClientRect();
    const isOver = (a, b) => a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1;
    let hare = 0;
    const moments = [];
    const fox = document.querySelector(".game-fox");
    const until = performance.now() + 14000;
    while (performance.now() < until && document.querySelector(".game-card").hidden) {
      await new Promise((resolve) => setTimeout(resolve, 50));
      // Each try sends away those who have not come yet; here, all have to have their place.
      for (const one of document.querySelectorAll(".friend")) one.hidden = false;
      // As it was painted: after all which the game does for this picture, not between the new notes and the fox.
      await new Promise((resolve) => requestAnimationFrame(() => setTimeout(resolve)));
      if (gameEvents.at(-1)?.event === "over") continue;
      looked++;
      const flowers = [...document.querySelectorAll(".run-flower")].map(boxOf);
      const heads = [...document.querySelectorAll(".sheet-line-shown .abcjs-notehead")].map(boxOf).filter(({ width }) => width > 0);
      const open = heads.filter((head) => !flowers.some((one) => isOver(one, head)));
      const at = boxOf(fox);
      const ratio = fox.width / at.width;
      if (!fox.hidden) for (const head of open.filter((one) => isOver(at, one))) {
        const { data } = fox.getContext("2d").getImageData(Math.round((head.left - at.left) * ratio), Math.round((head.top - at.top) * ratio), Math.max(1, Math.round(head.width * ratio)), Math.max(1, Math.round(head.height * ratio)));
        let dots = 0;
        for (let i = 3; i < data.length; i += 4) if (data[i] > 128) dots++;
        if (dots / (data.length / 4) > 0.15) {
          count("fox");
          // Is it the note on which it lands (0), or one which is to be read yet?
          moments.push(open.indexOf(head) + " " + (dots / (data.length / 4)).toFixed(2));
        }
      }
      for (const one of document.querySelectorAll(".run-answers > *")) if (open.some((head) => isOver(boxOf(one), head))) count("sign");
      const music = [...document.querySelectorAll(".sheet-line-shown svg :is(path, text)")].map(boxOf).filter(({ width, height }) => width + height > 0);
      const keys = [...document.querySelectorAll(".screen-key-white")].map(boxOf);
      const friends = [...document.querySelectorAll(".friend img")].map(boxOf);
      hare = Math.max(hare, friends.at(-1)?.height ?? 0);
      if (friends.some((one) => music.some((other) => isOver(one, other)))) count("friend on the notes");
      if (friends.some((one) => keys.some((other) => isOver(one, other)))) count("friend on the keys");
      if (friends.some((one) => one.left < 0 || one.right > innerWidth)) count("friend outside");
      if (friends.some((one, i) => friends.some((other, k) => k > i && Math.min(one.right, other.right) - Math.max(one.left, other.left) > 0.2 * Math.min(one.width, other.width)))) count("friend before another one");
    }
    return { covered, looked, hare, moments, lines: document.querySelectorAll(".sheet-line-shown").length };
  })()`);
  const problems = await problemsOf(page);
  if (found.turn) return tell(problems === "", `look, ${device}, ${song}: the phone has to be turned`);
  const names = Object.entries(found.covered).map(([what, count]) => `${what} ${count} times`);
  tell(names.length === 0 && problems === "" && found.looked > 40 && found.hare > 10, `look, ${device}, ${song}: ${names.join(", ") || "nothing covered"} in ${found.looked} pictures; ${found.lines} lines, the hare is ${found.hare.toFixed(0)} px high${found.moments.length > 0 ? `; which open note after the last flower, and how much of it: ${found.moments.join(", ")}` : ""}${problems}`);
}

async function shots(page, directory) {
  mkdirSync(directory, { recursive: true });
  await begin(page, values.device, { game: values.game, plan: PLANS[values.plan] });
  const began = performance.now();
  for (const at of values.at.split(",")) {
    await wait(Math.max(0, Number(at) - (performance.now() - began) / 1000));
    writeFileSync(join(directory, `${values.game}-${values.device}-${values.plan}-${at}.png`), await page.picture());
  }
  console.log(JSON.stringify(endsOf(await eventsOf(page))), await page.run("problems"));
}

/** As in run.mjs: the game is played slower, and the film is so much faster. */
async function film(page, directory) {
  mkdirSync(directory, { recursive: true });
  await begin(page, values.device, { game: values.game, plan: PLANS[values.plan], tempo: TEMPO / SLOWER });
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
    const isInTime = await page.run(`(() => { const last = gameEvents.filter(({ event }) => event !== "verdict").at(-1); return last !== undefined && last.event !== "over" && last.event !== "won" && (last.event !== "ask" || last.due !== undefined); })()`);
    const now = performance.now();
    at += (now - last) / 1000 / (isInTime ? SLOWER : 1);
    last = now;
  }
  const list = names.map(({ name, at }, i) => `file '${name}'\nduration ${((names[i + 1]?.at ?? at + 0.1) - at).toFixed(4)}`).join("\n");
  writeFileSync(join(directory, "list.txt"), `${list}\n`);
  execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-f", "concat", "-i", join(directory, "list.txt"), "-vf", "fps=25", "-c:v", "libvpx-vp9", "-b:v", "0", "-crf", "34", "-deadline", "good", "-cpu-used", "4", join(directory, "film.webm")]);
  console.log(`${names.length} pictures: ${join(directory, "film.webm")}; ${endsOf(await eventsOf(page)).join(", ")}`);
}

/** The whole song, from the strike on which its count-in ends. With `--wrong`, first one tone of the second phrase is another one. Returns whether the file was where we think it is. */
async function hear(name) {
  const { Piano } = await import("../decision/tones.mjs");
  const { helloPiano, RATE, wavOf } = await import("./pianofile.mjs");
  const { load } = await import("../tuning/network.mjs");
  const { PIANO_STORAGE_KEY } = await load("src/hearing/pianostore.ts");
  while (loadavg()[0] > Number(values.quiet)) await wait(5);
  const [C, D, E] = [60, 62, 64];
  const line = [[E, 0, 2], [D, 2, 2], [C, 4, 2]];
  const middle = [C, C, C, C, D, D, D, D].map((key, i) => [key, i, 1]);
  const song = [line, line, middle, line].flatMap((phrase, i) => phrase.map(([key, beat, length]) => ({ key, beat: 8 * i + beat, length })));
  const beatLength = 60 / TEMPO;
  const piano = new Piano(name);
  const [MARKS, FIRST] = [[40, 41, 42], 46];
  const LENGTH = 32 * beatLength;
  /** Two tries: where the child begins, from when on the game counts in, and what is played. */
  const wrongSong = song.map((one, i) => (i === 4 ? { ...one, key: C, isWrong: true } : one)).slice(0, 5);
  const plan = values.wrong ? [{ notes: wrongSong, start: FIRST }, { notes: [{ key: E, beat: 0, length: 2 }, { key: D, beat: 2, length: 2 }], start: FIRST + 12, find: true }, { notes: song.slice(3).map((one) => ({ ...one, beat: one.beat - 8 })), start: FIRST + 24 }] : [{ notes: song, start: FIRST }];
  const sound = new Float32Array(Math.ceil((plan.at(-1).start + LENGTH + 4) * RATE));
  const strike = (key, seconds, held) => piano.play(sound, RATE, { seconds, key, layer: Math.min(3, piano.layers), held });
  for (const at of MARKS) strike(67, at, 0.4);
  const tries = plan.map((one) => ({ ...one, strikes: one.notes.map(({ key, beat, length, isWrong = false }) => ({ key, isWrong, seconds: one.start + beat * beatLength, held: 0.85 * length * beatLength })) }));
  for (const { strikes } of tries) for (const { key, seconds, held } of strikes) strike(key, seconds, held);
  const gain = 0.4 / sound.reduce((most, value) => Math.max(most, Math.abs(value)), 0);
  const folder = mkdtempSync(join(tmpdir(), "concert-"));
  const path = join(folder, "piano.wav");
  writeFileSync(path, wavOf(sound, gain));
  const page = await openPage({ port: Number(values.port), chrome: ["--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream", `--use-file-for-fake-audio-capture=${path}%noloop`] });
  try {
    await page.send("Page.addScriptToEvaluateOnNewDocument", { source: `localStorage.setItem(${JSON.stringify(PIANO_STORAGE_KEY)}, ${JSON.stringify(JSON.stringify(helloPiano(piano, gain)))}); (${watch})();` });
    await page.open("computer", { game: "concert", song: values.song, player: "you", microphone: true });
    const escape = `window.dispatchEvent(new KeyboardEvent("keydown", { code: "Escape" }))`;
    const offset = await page.run(`(async () => {
      for (let i = 0; !document.querySelector(".game-card").hidden; i++) {
        if (i > 720) throw new Error("It does not begin: " + document.querySelector(".game-card").textContent);
        await new Promise((resolve) => setTimeout(resolve, 50));
      }
      ${escape};
      for (;;) {
        await new Promise((resolve) => setTimeout(resolve, 50));
        const third = seen.onsets.find((at) => [1, 2].every((before) => seen.onsets.some((one) => Math.abs(at - one - before) < 0.04)));
        if (third !== undefined) return third - ${MARKS[2]};
      }
    })()`);
    let [struck, blamed, unheard, wrongTold] = [0, 0, 0, 0];
    const answers = [];
    const displaced = [];
    for (const { strikes, start, find = false, notes } of tries) {
      const goesOn = start + offset - (find ? 1 : 4 * beatLength + 0.25);
      await page.run(`(async () => {
        while (seen.context.currentTime < ${goesOn}) await new Promise((resolve) => setTimeout(resolve, 4));
        window.told = gameEvents.length;
        ${escape};
      })()`);
      const until = start + offset + (notes.at(-1).beat + notes.at(-1).length) * beatLength + 1.5;
      await page.run(`(async () => { while (seen.context.currentTime < ${until} && !gameEvents.slice(told).some(({ event, how }) => event === "over" && how !== "stopped")) await new Promise((resolve) => setTimeout(resolve, 20)); })()`);
      await wait(0.3);
      const events = await page.run("gameEvents.slice(told)");
      const end = endsOf(events).filter((how) => how !== "stopped").at(-1);
      // Until the end, the game goes on by itself.
      if (end !== "all won") await page.run(escape);
      const onsets = await page.run("seen.onsets.splice(0)");
      const offs = strikes.map(({ seconds }) => onsets.map((at) => at - offset - seconds).filter((one) => Math.abs(one) < 0.2).sort((a, b) => Math.abs(a) - Math.abs(b)).at(0) ?? NaN);
      displaced.push(...offs.filter((one) => !Number.isNaN(one)));
      const strikeOf = (heard) => strikes.find(({ key, seconds }) => heard.some((one) => Number(one.split(" ")[0]) === key && Math.abs(Number(one.split(" ")[2]) - seconds - offset) < 0.12));
      const verdicts = events.filter(({ event }) => event === "verdict").map((one) => ({ ...one, strike: strikeOf(one.heard) }));
      const right = strikes.filter(({ isWrong }) => !isWrong);
      struck += right.length;
      blamed += verdicts.filter(({ how, strike }) => how === "mistake" && strike?.isWrong !== true).length;
      wrongTold += verdicts.filter(({ how, strike }) => how === "mistake" && strike?.isWrong === true).length;
      unheard += right.filter((strike) => !verdicts.some((one) => one.strike === strike)).length;
      answers.push(...(await page.run("seen.shown.splice(0)")).map((at) => at - offset - (strikes.filter(({ seconds }) => seconds < at - offset).at(-1)?.seconds ?? NaN)).filter((one) => one < 1));
      console.log(`     ${name}: ${verdicts.map(({ how, result, time, why, heard }) => [how, result, time, why, ...(how === "mistake" ? [heard.join("+")] : [])].filter((one) => one !== undefined).join("/")).join(", ")}; ${end}`);
    }
    // A single onset may be another sound, but two in a row tell that the file has moved.
    if (displaced.length === 0 || displaced.some((one, i) => Math.abs(one) > 0.05 && Math.abs(displaced[i + 1] ?? displaced[i - 1] ?? 1) > 0.05)) {
      console.log(`--   hear, ${name}: does not count, the onsets are off by ${displaced.map((one) => (1000 * one).toFixed(0)).join(", ")} ms; ${blamed} of ${struck} right strikes called a mistake; load ${loadavg()[0].toFixed(1)}`);
      return false;
    }
    const last = endsOf(await eventsOf(page)).filter((how) => how !== "stopped").at(-1);
    // The band is heard by nobody: with the microphone still open, it plays to its end.
    const isOver = last !== "all won" || (await untilDone(page, 60));
    const events = await eventsOf(page);
    const late = await page.run("({ behind: seen.behind, lost: seen.lost })");
    const problems = await problemsOf(page);
    const [won] = events.filter(({ event }) => event === "won");
    tell(blamed === 0 && isOver && problems === "", `hear, ${name}: ${blamed} of ${struck} right strikes called a mistake, ${unheard} without an answer${values.wrong ? `, ${wrongTold} of 1 wrong one told` : ""}; ${endsOf(events).join(", ")}; on the piano: ${won?.phrases.map(({ onPiano }) => Number(onPiano)).join("") ?? "not won"}; answers after ${(1000 * medianOf(answers)).toFixed(0)} ms (median of ${answers.length}); the onsets are off by ${(1000 * Math.min(...displaced)).toFixed(0)} to ${(1000 * Math.max(...displaced)).toFixed(0)} ms, at most ${late.behind.toFixed(1)} s behind, ${(1000 * late.lost).toFixed(0)} ms lost${problems}`);
    return true;
  } finally {
    await page.close();
    rmSync(folder, { recursive: true });
  }
}
