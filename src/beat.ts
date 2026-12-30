// A page to hear and see the beat, and to try out whether the game hears itself, for the
// developers (docs/BEAT.md). It is built as a game will be: `Judge` → `Air` → tick, picture and recognition.

import { addTo, setText } from "./dom.ts";
import { beatPictureAt } from "./game/beatpicture.ts";
import { createBeatView } from "./game/beatview.ts";
import { wantsLessMotion } from "./game/foxpictures.ts";
import { type GameSound, openGameSound } from "./game/sound.ts";
import type { Span } from "./hearing/deaf.ts";
import { PageClock } from "./input/clock.ts";
import type { Mode, Played } from "./input/played.ts";
import { InTime } from "./judge/intime.ts";
import { Judge } from "./judge/judge.ts";
import { type Expected, type Passage, passageOf } from "./judge/passage.ts";
import { Timekeeper } from "./judge/timekeeper.ts";
import type { News } from "./judge/try.ts";
import { createKeysPanel } from "./keyspanel.ts";
import { loadSong } from "./music/songs.ts";
import type { Playing } from "./sound/piano.ts";
import type { Strike } from "./sound/strike.ts";
import { BEAT_TRIAL_TEXTS as TEXTS, fill } from "./developertexts.ts";
import "./style.css";

type What = "nothing" | "song" | "claps";
const SIZES = [96, 150];
/** The fox plays so much later than asked for, in seconds, so that nothing is swallowed. */
const SOON = 0.2;
/** What is played for a clap. */
const CLAP_KEY = 67;

const app = document.querySelector<HTMLElement>("#app")!;
addTo(app, "h1", TEXTS.title);
addTo(app, "p", TEXTS.hint);
const setting = addTo(app, "p");
function choice<Value extends string>(text: string, options: Readonly<Record<Value, string>>): HTMLSelectElement {
  const select = addTo(addTo(setting, "label", `${text} `), "select");
  for (const [value, name] of Object.entries<string>(options)) select.add(new Option(name, value));
  setting.append(" ");
  return select;
}
function check(text: string, checked: boolean): HTMLInputElement {
  const label = addTo(addTo(app, "p"), "label");
  const box = addTo(label, "input");
  box.type = "checkbox";
  box.checked = checked;
  label.append(` ${text}`);
  return box;
}
const what = choice<What>(TEXTS.what.label, { nothing: TEXTS.what.nothing, song: TEXTS.what.song, claps: TEXTS.what.claps });
const tempo = choice(TEXTS.tempo, { "60": "60", "80": "80", "100": "100", "120": "120" });
tempo.value = "80";
const ticks = check(TEXTS.ticks, true);
const first = check(TEXTS.first, false);
const listens = check(TEXTS.microphone, false);
const still = check(TEXTS.still, wantsLessMotion());
const buttons = addTo(app, "p");
const start = addTo(buttons, "button", TEXTS.start);
buttons.append(" ");
const pause = addTo(buttons, "button", TEXTS.pause);
buttons.append(" ");
const stop = addTo(buttons, "button", TEXTS.stop);
const state = addTo(app, "p", TEXTS.states.idle);
state.setAttribute("role", "status");
const pictures = addTo(app, "p", `${TEXTS.sizes} `);
const delays = addTo(app, "p");
const counts = addTo(app, "p");

let views = makeViews();
function makeViews() {
  const made = SIZES.map((size) => {
    const view = createBeatView({ still: still.checked });
    view.element.style.width = `${size}px`;
    return view;
  });
  pictures.replaceChildren(`${TEXTS.sizes} `, ...made.map(({ element }) => element));
  return made;
}
still.addEventListener("change", () => (views = makeViews()));

const clock = new PageClock();
const keeper = new Timekeeper();

let setup: GameSound | undefined;
let playing: Playing | undefined;
let heardUntil: number | undefined;
let spans: readonly Span[] = [];
const heard = { ignored: 0, counted: 0, unclear: 0 };
/** Which tap is the last one, as loading may take longer than the next tap. */
let tap = 0;
/** What comes after the fox. */
let next: (() => void) | undefined;

const judge = new Judge(onNews);
const addPlayed = (played: Played) => {
  heard.counted++;
  judge.add(played);
};
const open = (mode: Mode): Promise<GameSound> =>
  openGameSound(listens.checked ? mode : undefined, {
    onPlayed: addPlayed,
    onUnclear(seconds) {
      heard.unclear++;
      judge.addUnclear(seconds);
    },
    onLost: (from, to) => judge.addLost(from, to),
    onHeardUntil: (seconds) => (heardUntil = seconds),
    onOnset({ range, seconds }) {
      // Only for the page: how often the game heard itself.
      if (range === "keys" && spans.some(({ from, until }) => seconds >= from && seconds < until)) heard.ignored++;
    },
    onDeaf: (told) => (spans = told),
    onFailure: fail,
  });

async function musicOf(chosen: What): Promise<{ passage: Passage; strikes: Omit<Strike, "seconds">[] }> {
  if (chosen === "song") {
    const song = await loadSong(1, 1);
    const passage = passageOf(song, [song.phrases[0]]);
    return { passage, strikes: song.phrases[0].notes };
  }
  const notes = Array.from({ length: chosen === "claps" ? 8 : 0 }, (_, index): Expected => ({ index, keys: "clap", start: index, length: 1, notes: [], phrase: 0 }));
  return { passage: { notes, length: chosen === "claps" ? 8 : 32, beatsPerBar: 4, upbeat: 0 }, strikes: notes.map(({ length }) => ({ key: CLAP_KEY, length: length / 2 })) };
}

function onNews(news: News): void {
  setup?.air.hear(news);
  if (news.what === "beat") setText(state, TEXTS.states.child);
  if (news.what === "wait") setText(state, TEXTS.states.waits);
  if (news.what === "end") {
    keeper.learn(news.ending);
    const { verdicts, mistakes } = news.ending;
    setText(state, fill(TEXTS.states.ended, { right: verdicts.filter(({ result }) => result === "right").length, mistakes: mistakes.length }));
  }
}

/** Stops all which sounds or is planned. */
function halt(text: string): void {
  tap++;
  next = undefined;
  playing?.stop();
  judge.stop();
  setup?.air.update();
  setText(state, text);
}

function fail(error: unknown): void {
  halt(fill(TEXTS.states.failed, { reason: error instanceof Error ? error.message : String(error) }));
}

async function begin(): Promise<void> {
  halt(TEXTS.states.loading);
  const mine = tap;
  setup?.close();
  setup = undefined;
  heardUntil = undefined;
  Object.assign(heard, { ignored: 0, counted: 0, unclear: 0 });
  const chosen = what.value as What;
  const perMinute = Number(tempo.value);
  const [opened, { passage, strikes }] = await Promise.all([open(chosen === "claps" ? "clapping" : "piano"), musicOf(chosen)]);
  if (mine !== tap) return opened.close();
  setup = opened;
  const { context, air, piano } = opened;
  air.ticks = ticks.checked;
  clock.follow(context);
  await context.resume();
  // NOTE: The count-in has to be planned ahead as well, or its first tick would be too late.
  const play = (at: number) => judge.begin(new InTime(passage, { tempo: perMinute, time: keeper.rule(), waits: true }), at);
  if (!first.checked || strikes.length === 0) return play(clock.now() + SOON);
  const beat = 60 / perMinute;
  playing = piano.play(strikes.map(({ key, length }, i) => ({ key, seconds: passage.notes[i].start * beat, length: length * beat })), context.currentTime + SOON);
  air.add(playing);
  setText(state, TEXTS.states.fox);
  // The beat of the fox goes on: the count-in begins with its next bar.
  const bar = passage.beatsPerBar * beat;
  const { start: from } = playing;
  next = () => play(from + Math.ceil((air.quietAt! - from) / bar - 1e-3) * bar);
}

start.addEventListener("click", () => begin().catch(fail));
stop.addEventListener("click", () => halt(TEXTS.states.idle));
pause.addEventListener("click", () => halt(TEXTS.states.paused));
document.addEventListener("visibilitychange", () => {
  if (document.hidden && setup !== undefined) halt(TEXTS.states.paused);
});
ticks.addEventListener("change", () => {
  if (setup !== undefined) setup.air.ticks = ticks.checked;
});

function draw(): void {
  requestAnimationFrame(draw);
  if (setup === undefined) return;
  const { air, context, listens: isListening } = setup;
  clock.sample();
  air.update();
  if (next !== undefined && !air.isSounding) {
    const go = next;
    next = undefined;
    go();
  }
  judge.setTime(clock.now(), !isListening ? undefined : (heardUntil ?? -Infinity));
  const picture = beatPictureAt(air.pulse, air.audible(clock.now()));
  for (const view of views) view.show(picture);
  const measured = air.measuredDelay === undefined ? TEXTS.notMeasured : fill(TEXTS.measured, { delay: Math.round(1000 * air.measuredDelay) });
  setText(delays, fill(TEXTS.delays, { output: Math.round(1000 * (context.outputLatency || context.baseLatency || 0)), measured }));
  setText(counts, fill(TEXTS.counts, heard));
}
requestAnimationFrame(draw);

app.append(createKeysPanel(clock, addPlayed));
addTo(addTo(app, "p"), "a", TEXTS.back).href = "./test.html";
