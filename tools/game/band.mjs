// Tries the band which plays along with the child (docs/GAMES.md, "The band plays along") on the built page in Chrome: a concert to its end, with a
// mistake and a pause on the way, by the keys of the computer, by a finger on the screen, and by a made-up digital piano. We write down what the
// page asks the AudioContext to play, and when, and compare it with the music of the band.
//
// Usage: npm run build && node tools/game/band.mjs [keys] [touch] [midi] [off] [microphone] [--songs 1-01,3-01,5-01] [--game concert] [--device phone]
//          [--pictures DIRECTORY] [--port 4402]

import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { loadavg } from "node:os";
import { join } from "node:path";
import { parseArgs } from "node:util";
import { load } from "../tuning/network.mjs";
import { openPage, wait } from "./browser.mjs";
import { player } from "./player.mjs";

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: { songs: { type: "string", default: "1-01,3-01,5-01" }, game: { type: "string", default: "concert" }, device: { type: "string", default: "computer" }, pictures: { type: "string" }, port: { type: "string", default: "4402" } },
});
const WAYS = ["keys", "touch", "midi", "off", "microphone"].filter((one) => positionals.length === 0 || positionals.includes(one));
const { namesIn, SONGS } = await load("tools/songs/folder.ts");
const { readSong } = await load("src/music/song.ts");
const { rulesOf } = await load("src/game/rules.ts");
const { LEAD, TONES } = await load("src/sound/pianotones.ts");
const { ALONG, BAND_STORAGE_KEY } = await load("src/sound/bandsetting.ts");
const { MIDI_STORAGE_KEY } = await load("src/input/midistore.ts");
/** In seconds: a page which is so late may have left out a note of the band. */
const HUNG = 0.2;
let failed = 0;
const tell = (isGood, what) => {
  if (!isGood) failed++;
  console.log(`${isGood ? "ok  " : "BAD "} ${what}; load ${loadavg()[0].toFixed(0)}`);
};

/** Runs in the page before all else: writes down each tone and tick, when it is asked for, when it begins, and when it is stopped. */
function listenIn() {
  const heard = (window.heard = { tones: [], ticks: [], hung: [], busy: 0 });
  const { start, stop } = AudioBufferSourceNode.prototype;
  const known = new WeakMap();
  AudioBufferSourceNode.prototype.start = function (when = 0, offset, ...more) {
    const { context, buffer, playbackRate } = this;
    window.lastContext = context;
    if (buffer.duration > 10) {
      const tone = { at: when, asked: context.currentTime, offset, rate: playbackRate.value, gain: window.lastGain, ends: Infinity };
      known.set(this, tone);
      heard.tones.push(tone);
    } else if (buffer.duration < 0.1) heard.ticks.push(when);
    return start.call(this, when, offset, ...more);
  };
  AudioScheduledSourceNode.prototype.stop = function (when = 0) {
    const tone = known.get(this);
    if (tone !== undefined) Object.assign(tone, { ends: when, stoppedAt: this.context.currentTime });
    return stop.call(this, when);
  };
  AudioBufferSourceNode.prototype.stop = AudioScheduledSourceNode.prototype.stop;
  const { setValueAtTime } = AudioParam.prototype;
  AudioParam.prototype.setValueAtTime = function (value, when) {
    if (when === 0) window.lastGain = value;
    return setValueAtTime.call(this, value, when);
  };
  const frame = window.requestAnimationFrame;
  let last = performance.now();
  window.requestAnimationFrame = (then) => frame.call(window, (at) => {
    const from = performance.now();
    if (from - last > 200) heard.hung.push([last / 1000, from / 1000]);
    last = from;
    then(at);
    heard.busy += performance.now() - from;
  });
}

/** A digital piano on a cable. */
function digitalPiano() {
  const piano = { id: "1", name: "Digital Piano", state: "connected", connection: "open", onmidimessage: null, open: async () => piano };
  navigator.requestMIDIAccess = async () => ({ inputs: new Map([["1", piano]]), onstatechange: null });
  const { query } = Permissions.prototype;
  Permissions.prototype.query = function (what) {
    return what.name === "midi" ? Promise.resolve({ state: "granted" }) : query.call(this, what);
  };
  window.playMidi = (key, timeStamp) => [[0x90, key, 70], [0x90, key, 0]].forEach((data) => piano.onmidimessage?.({ data: Uint8Array.from(data), timeStamp }));
}

/**
 * Plays what the game asks for when it is due; `plan` as in player.mjs, by the number of the question with a beat. NOTE: The time stamp is the moment
 * for which the strike was planned: a real piano or screen also tells when it was struck, however late a busy page hears of it.
 */
function child(way) {
  window.plan = {};
  let [seen, asked] = [0, 0];
  let timers = [];
  const strike = (key, timeStamp) => {
    if (way === "midi") return playMidi(key, timeStamp);
    const one = document.querySelector(`.game-keys [data-key="${key}"]`);
    if (one === null) return;
    const { left, right, bottom } = one.getBoundingClientRect();
    const at = { bubbles: true, pointerId: 100 + key, button: 0, clientX: (left + right) / 2, clientY: bottom - 5 };
    one.setPointerCapture = () => {};
    one.dispatchEvent(Object.defineProperty(new PointerEvent("pointerdown", at), "timeStamp", { value: timeStamp }));
    one.dispatchEvent(new PointerEvent("pointerup", at));
  };
  setInterval(() => {
    for (const { event, at, due, keys } of (window.gameEvents ?? []).slice(seen)) {
      seen++;
      if (event === "over") {
        timers.forEach(clearTimeout);
        timers = [];
      }
      if (event !== "ask") continue;
      const wrong = due === undefined ? 0 : (plan[asked++]?.wrong ?? 0);
      // `at` is what one hears now, and the clock of the sound is ahead of it by the delay of the loudspeaker.
      const after = Math.max(0, 1000 * (due === undefined ? 0.8 : due - (window.lastContext?.currentTime ?? at)));
      const moment = performance.now() + after;
      timers.push(setTimeout(() => keys.forEach((key) => strike(key + wrong, moment)), after));
    }
  }, 5);
}

const keyOf = ({ offset, rate }) => {
  const tone = TONES.reduce((best, other) => (Math.abs(other.start - offset) < Math.abs(best.start - offset) ? other : best));
  return tone.key + Math.round(12 * Math.log2(rate));
};

async function play(name, way) {
  const song = readSong(name, readFileSync(join(SONGS, name), "utf8"));
  const choice = { kind: "concert", song, encore: true };
  const { along } = rulesOf(choice).next;
  const chords = song.phrases.some(({ notes }) => notes.some((one) => notes.some((other) => other !== one && other.start === one.start)));
  const page = await openPage({ port: Number(values.port), chrome: way === "microphone" ? ["--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream"] : [] });
  if (values.pictures !== undefined) mkdirSync(values.pictures, { recursive: true });
  const title = `${way}, ${name.slice(0, 4)} ${values.game} ${values.device}`;
  try {
    const kept = { "piano-fox-voice": "off", ...(way === "off" ? { [BAND_STORAGE_KEY]: "off" } : {}), ...(way === "midi" ? { [MIDI_STORAGE_KEY]: JSON.stringify({ version: 1, name: "Digital Piano", shift: 0 }) } : {}) };
    // NOTE: Several keys at once come one after the other from the keys of the computer, and with the arrows between them; the screen is quicker.
    const by = way === "touch" || way === "midi" || chords ? `(${child})(${JSON.stringify(way === "midi" ? "midi" : "touch")})` : `(${player})()`;
    await page.send("Page.addScriptToEvaluateOnNewDocument", { source: `if (location.protocol !== "about:") for (const [key, value] of Object.entries(${JSON.stringify(kept)})) localStorage.setItem(key, value); (${listenIn})(); ${way === "midi" ? `(${digitalPiano})();` : ""} ${by};` });
    await page.open(values.device, { game: values.game, song: `songs/${name.slice(0, 4)}`, player: "you", microphone: way === "midi" || way === "microphone" });
    await page.untilPlaying(60);
    if (way === "microphone") {
      await wait(12);
      const { tones, ticks } = await page.run("heard");
      return tell(tones.length === 0 && ticks.length > 4, `${title}: with the microphone, ${ticks.length} ticks and ${tones.length} tones of the game`);
    }
    // One wrong key, in the midst of the song.
    const wrongAt = Math.floor(song.phrases[0].notes.length * 1.5);
    await page.run(`plan = { ${wrongAt}: { wrong: 1 } }`);
    const began = performance.now();
    let isPaused = false;
    let paused;
    for (; performance.now() - began < 480000; await wait(0.1)) {
      if (await page.run(`!document.querySelector(".game-card").hidden && document.querySelector(".game-choices") === null`)) break;
      // After the mistake, in the midst of the next try: a pause of two seconds.
      if (isPaused || !(await page.run(`gameEvents.filter(({ event }) => event === "begin").length > 2 && lastContext.currentTime > (gameEvents.filter(({ event }) => event === "begin").at(-1).at + 5)`))) continue;
      isPaused = true;
      paused = await page.run(`(async () => {
        dispatchEvent(new KeyboardEvent("keydown", { code: "Escape" }));
        const at = lastContext.currentTime;
        await new Promise((resolve) => setTimeout(resolve, 1500));
        const button = document.querySelector(".band-switch");
        return { at, text: button?.textContent, pressed: button?.ariaPressed, later: heard.tones.filter((one) => one.asked > at + 0.05).length, sounding: heard.tones.filter((one) => one.ends > at + 0.06 && one.at > at - 1).length };
      })()`);
      if (values.pictures !== undefined) writeFileSync(join(values.pictures, `pause-${way}-${name.slice(0, 4)}-${values.device}.png`), await page.picture());
      paused.until = await page.run(`(dispatchEvent(new KeyboardEvent("keydown", { code: "Escape" })), lastContext.currentTime)`);
    }
    const events = await page.run("gameEvents");
    const { tones, ticks, hung, busy } = await page.run("heard");
    const ends = events.filter(({ event }) => event === "over").map(({ how }) => how);
    const encore = events.find(({ event }) => event === "sounds")?.at ?? Infinity;
    // Which of them is the band: it is planned ahead, and softer than any key of the child.
    const all = tones.filter(({ asked }) => asked < encore - 0.5).map((one) => ({ ...one, key: keyOf(one), at: one.at + LEAD / one.rate }));
    const most = way === "midi" ? ALONG * 1.45 * 1.15 : 0.3;
    const band = all.filter(({ gain }) => gain <= most + 1e-6);
    const own = all.filter((one) => !band.includes(one));
    // The band only plays on the beat, so each of its tones comes together with a tick; but the ticks end with the last note, before its bar is over.
    const beat = 60 / song.phrases[0].tempo.song;
    const offs = band.map(({ at }) => Math.min(...ticks.map((tick) => Math.abs(tick - at))) % beat).map((off) => Math.min(off, beat - off));
    const mistakes = events.filter(({ event, how }) => event === "verdict" && how === "mistake");
    const after = mistakes.map(({ at }) => Math.max(0, ...band.filter((one) => one.at < at + 0.5 && one.at > at - 1.5).map(({ ends }) => ends - at)));
    const run = band.filter(({ at, ends }) => mistakes.some((one) => at > one.at + 0.03 && at < one.at + 1 && ends > at + 0.05)).length;
    const late = band.filter(({ at, asked }) => at < asked).length;
    // What is still struck in the pause does not sound.
    const strikes = events.filter(({ event, at }) => event === "played" && !(at > paused?.at && at < paused.until + 0.1)).length;
    const silent = events.flatMap((one, i) => (one.event === "played" && !(one.at > paused?.at && one.at < paused.until + 0.1) && !own.some(({ asked }) => Math.abs(asked - one.at) < 0.25) ? [`${one.what} at ${one.at.toFixed(2)} after ${events.slice(0, i).filter(({ event }) => event !== "played").at(-1)?.event}`] : []));
    const problems = await page.run("problems");
    const seconds = (performance.now() - began) / 1000;
    const isGood = ends.at(-1) === "heard" && ends.includes("all won") && mistakes.length >= 1 && problems.length === 0 && run === 0 && late === 0 && paused?.later === 0 && paused.sounding === 0;
    const isBand = way === "off" ? band.length === 0 : band.length > 0.6 * along.length && Math.max(...offs) < 0.002;
    tell(isGood && isBand && (way === "midi" ? own.length === 0 : own.length === strikes), `${title}: ${ends.join(", ")}; ${mistakes.length} mistakes; band ${band.length} tones (${along.length} in the song), off the beat by at most ${(1000 * Math.max(0, ...offs)).toFixed(1)} ms, asked ${band.length === 0 ? 0 : (1000 * Math.min(...band.map(({ at, asked }) => at - asked))).toFixed(0)} ms before at least; silent ${after.map((one) => (1000 * one).toFixed(0)).join(", ")} ms after a mistake; ${strikes} strikes, ${own.length} of them sound${way !== "midi" && silent.length > 0 ? ` (not ${silent.slice(0, 6).join(", ")})` : ""}; pause: ${JSON.stringify(paused)}; ${hung.length} times over ${HUNG} s without a picture; ${(busy / seconds).toFixed(1)} ms a second${problems.length > 0 ? `; ${problems.join("; ")}` : ""}`);
  } catch (error) {
    tell(false, `${title}: ${error.message}`);
  } finally {
    await page.close();
  }
}

for (const one of values.songs.split(",")) for (const way of WAYS) await play(namesIn(SONGS).find((name) => name.startsWith(one)), way);
process.exitCode = failed > 0 ? 1 : 0;
