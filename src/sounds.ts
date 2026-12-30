// A page to listen to the piano of the game, for the developers (docs/SOUNDS.md). What to
// listen for is in TODO.md.

import { addTo, setText } from "./dom.ts";
import { deviceStorage, loadPiano } from "./hearing/pianostore.ts";
import { MOST_CENTS } from "./hearing/tuning.ts";
import type { Song } from "./music/song.ts";
import { MUSIC, openMusic } from "./notes/music.ts";
import { GamePiano, type Playing } from "./sound/piano.ts";
import { computedPiano, loadPianoSound, type PianoSound } from "./sound/pianofile.ts";
import { startWithTap } from "./sound/start.ts";
import { HIGHEST_SOUNDED, isSounded, LOWEST_SOUNDED, type Strike, strikesOf } from "./sound/strike.ts";
import { fill, keyName, SOUNDS_TEXTS as TEXTS } from "./developertexts.ts";
import "./style.css";

const app = document.querySelector<HTMLElement>("#app")!;
addTo(app, "h1", TEXTS.title);
addTo(app, "p", TEXTS.hint);
const state = addTo(app, "p", TEXTS.states.waiting);
state.setAttribute("role", "status");
const problem = addTo(app, "p");
const stop = addTo(app, "button", TEXTS.stop);

const context = new AudioContext();
startWithTap(context);

const measured = loadPiano(deviceStorage())?.cents;
let sound: PianoSound | undefined;
let playing: Playing | undefined;
/** Which tap is the last one, as loading may take longer than the next tap. */
let tap = 0;

async function play(strikes: readonly Strike[]): Promise<void> {
  const mine = ++tap;
  playing?.stop();
  if (sound === undefined || sound.problem !== undefined) {
    setText(state, TEXTS.states.loading);
    sound = computed.checked ? computedPiano(context, TEXTS.setting.computed) : await loadPianoSound(context);
    if (mine !== tap) return;
  }
  setText(problem, sound.problem === undefined ? "" : fill(TEXTS.problem, { reason: sound.problem }));
  const now = new GamePiano(context, sound, Number(tuning.value)).play(strikes);
  playing = now;
  setText(state, TEXTS.states.sounding);
  await now.quiet;
  if (playing === now && mine === tap) setText(state, stoppedAt === undefined ? TEXTS.states.quiet : fill(TEXTS.states.stopped, { ms: Math.round(performance.now() - stoppedAt) }));
  if (playing === now) stoppedAt = undefined;
}

let stoppedAt: number | undefined;
stop.addEventListener("click", () => {
  if (playing === undefined || context.currentTime >= playing.silentAt) return;
  stoppedAt = performance.now();
  playing.stop();
});

function part(title: string): HTMLElement {
  addTo(app, "h2", title);
  return addTo(app, "p");
}

function button(parent: Element, text: string, strikes: () => Strike[]): void {
  addTo(parent, "button", text).addEventListener("click", () => {
    stoppedAt = undefined;
    void play(strikes());
  });
  parent.append(" ");
}

const inTurn = (chords: readonly (readonly number[])[], distance: number, length = distance): Strike[] =>
  chords.flatMap((keys, i) => keys.map((key) => ({ key, seconds: i * distance, length })));
const ALL = Array.from({ length: HIGHEST_SOUNDED - LOWEST_SOUNDED + 1 }, (_, i) => LOWEST_SOUNDED + i);

const examples = part(TEXTS.examples.title);
button(examples, TEXTS.examples.all, () => inTurn(ALL.map((key) => [key]), 0.45));
button(examples, TEXTS.examples.far, () => inTurn([40, 81, 43, 76, 48, 72, 55, 67].map((key) => [key]), 0.8));
button(examples, TEXTS.examples.chords, () => inTurn([[60, 64, 67], [59, 62, 67], [48, 60, 64, 67], [43, 59, 62, 67], [40, 47, 52, 64, 68, 71], [48, 55, 60, 64, 72]], 1.5));
button(examples, TEXTS.examples.again, () => inTurn(Array.from({ length: 12 }, () => [64]), 0.3));
button(examples, TEXTS.examples.long, () => [{ key: LOWEST_SOUNDED, seconds: 0, length: 6 }]);

const single = part(TEXTS.key.title);
const key = addTo(addTo(single, "label", `${TEXTS.key.label} `), "select");
for (const value of ALL) key.add(new Option(keyName(value), String(value), value === 60, value === 60));
single.append(" ");
button(single, TEXTS.play, () => [{ key: Number(key.value), seconds: 0, length: 1.5 }]);

const line = part(TEXTS.phrase.title);
const music = addTo(addTo(line, "label", `${TEXTS.phrase.music} `), "select");
for (const name of MUSIC) music.add(new Option(name));
const phrase = addTo(addTo(line, "label", ` ${TEXTS.phrase.phrase} `), "select");
const tempo = addTo(addTo(line, "label", ` ${TEXTS.phrase.tempo} `), "input");
Object.assign(tempo, { type: "number", min: "20", max: "240" });
line.append(" ");
let song: Song | undefined;
async function chooseSong(): Promise<void> {
  const name = music.value;
  let opened: Song;
  try {
    opened = await openMusic(name);
  } catch (error) {
    setText(problem, error instanceof Error ? error.message : String(error));
    return;
  }
  // Loading may take longer than the next choice.
  if (music.value !== name) return;
  song = opened;
  phrase.replaceChildren();
  // NOTE: Some of the made-up music goes lower than any song.
  song.phrases.forEach(({ notes }, i) => {
    if (notes.every(({ key }) => isSounded(key))) phrase.add(new Option(String(i + 1), String(i)));
  });
  chooseTempo();
}
function chooseTempo(): void {
  if (song !== undefined) tempo.value = String(Math.round(song.phrases[Number(phrase.value)].tempo.song));
}
music.addEventListener("change", () => void chooseSong());
phrase.addEventListener("change", chooseTempo);
void chooseSong();
button(line, TEXTS.play, () => song === undefined ? [] : strikesOf(song.phrases[Number(phrase.value)], Math.min(240, Math.max(20, tempo.valueAsNumber || 60))));

const setting = part(TEXTS.setting.title);
const tuningLabel = addTo(setting, "label");
const tuningText = addTo(tuningLabel, "span");
const tuning = addTo(tuningLabel, "input");
Object.assign(tuning, { type: "range", min: String(-MOST_CENTS), max: String(MOST_CENTS), step: "1" });
function setTuning(cents: number): void {
  tuning.value = String(cents);
  setText(tuningText, `${fill(TEXTS.setting.tuning, { cents: tuning.value })} `);
}
tuning.addEventListener("input", () => setTuning(Number(tuning.value)));
setTuning(measured ?? 0);
setting.append(" ");
for (const [text, cents] of [[TEXTS.setting.inTune, 0], [TEXTS.setting.measured, measured]] as const) {
  const choose = addTo(setting, "button", text);
  choose.disabled = cents === undefined;
  choose.addEventListener("click", () => setTuning(cents ?? 0));
  setting.append(" ");
}
const computedLabel = addTo(addTo(app, "p"), "label");
const computed = addTo(computedLabel, "input");
computed.type = "checkbox";
computedLabel.append(` ${TEXTS.setting.computed}`);
computed.addEventListener("change", () => (sound = undefined));

addTo(addTo(app, "p"), "a", TEXTS.back).href = "./test.html";
