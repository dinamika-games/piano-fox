// The screens "Hello, piano!" and "Hello, hands!" over the whole page, in the look of the games: the fox listens, and shows by
// pictures what to do. When which scene comes is in `flow.ts`, where things stand in `helloplan.ts`. How to open them: docs/GAMES.md.

import { addTo, setText } from "../dom.ts";
import { startWithTap } from "../sound/start.ts";
import { filesFor } from "../voice/sentences.ts";
import { createSpeaker, loadVoice, spokenNow, voiceIsOver } from "../voice/voice.ts";
import type { Spoken } from "../voice/speaker.ts";
import { Words } from "../voice/words.ts";
import type { Coat } from "../game/coat.ts";
import { FoxActor, type Found } from "../game/foxactor.ts";
import { type FoxPictures, loadFox, wantsLessMotion } from "../game/foxpictures.ts";
import { FoxView } from "../game/foxview.ts";
import { type HandPicture, createHand } from "../game/hands.ts";
import type { LandscapeName } from "../game/landscapes.ts";
import { createMeadow } from "../game/meadow.ts";
import { PianoPicture } from "../game/pianopicture.ts";
import { shape } from "../game/shape.ts";
import { createThing } from "../game/things.ts";
import { createWaitingSign } from "../game/waiting.ts";
import { forgetClaps, loadClaps, saveClaps } from "../hearing/clapstore.ts";
import { gameStorage, loadPiano, savePiano } from "../hearing/pianostore.ts";
import { ASKED_KEYS } from "../hearing/tuning.ts";
import { askForMidi, canUseMidi, MidiKeys } from "../input/midi.ts";
import { forgetMidi, loadMidi, saveMidi } from "../input/midistore.ts";
import { describeProblem, platformOf } from "../input/problems.ts";
import { keepScreenOnWhileUsed } from "../screen.ts";
import { saveDelay } from "../sound/delaystore.ts";
import { fill, fillCounted, HELLO_TEXTS as TEXTS, keyName } from "../texts.ts";
import { type Ears, openEars, problemIn } from "./ears.ts";
import { type Choice, HelloFlow, type Scene, type Way, type What } from "./flow.ts";
import { arrowFrom, KEYS_SHOWN, planPiano } from "./helloplan.ts";
import "../game/stage.css";
import "./hello.css";

export type { Way, What } from "./flow.ts";

export interface HelloOptions {
  what: What;
  coat?: Coat;
  /** Whose claps these are, as in `Clapping`; the `id` of its session. */
  child?: string;
  /** That of the screen behind it; otherwise the meadow. */
  landscape?: LandscapeName;
  /**
   * How the child can play now: `openGame` with `listens: by !== "keys"`; with "claps", only the clapping games. `undefined`: they
   * left. What was learnt is kept already, and the games find it by themselves.
   */
  onClose(by: Way | undefined): void;
}

/** Since the page was loaded. Whoever has just seen it, or left it, is not asked again by itself. */
const seen = new Set<string>();
/** The piano is the same for all, but each claps with another loudness. */
const nameOf = (what: What, child: string) => (what === "piano" ? what : `${what} ${child}`);

/** Whether to open it by itself before a game with the microphone. It can be repeated at any time, whatever this says. */
export function needsHello(what: What, child = ""): boolean {
  if (seen.has(nameOf(what, child))) return false;
  const storage = gameStorage();
  if (what === "piano" && loadMidi(storage) !== undefined) return false;
  return (what === "piano" ? loadPiano(storage) : loadClaps(storage, { child })) === undefined;
}

const MOVEMENTS = ["stand", "breathe", "jump", "cheer", "listen"];
/** As in the games. */
const REST = 25;
const SECONDS_PER_BEAT = 0.55;
/** In seconds: what the game shows first. */
const KEY_EVERY = 0.5;
const CLAP_EVERY = 0.6;
const CLAPS = 4;
/** A clap of the game sounds as this key, struck shortly. */
const KNOCK_KEY = 67;
/** In seconds: nobody has to touch the screen at the end. */
const DONE_FOR = 7;
/** In seconds, without a tap, before we ask for one. */
const HELD_FOR = 0.7;
const MEGABYTE = 1e6;
/** In seconds: the same words are not said again so soon. And what comes later than this is not said. */
const VOICE_RESTS = 30;
const VOICE_WAITS = 3;
/** Less than this is not worth a word, in cents. */
const IN_TUNE = 5;

/** `element` is on the page until `close`. */
export function openHello(parent: HTMLElement, options: HelloOptions): { element: HTMLElement; close(): void } {
  const { coat, child = "", landscape = "meadow", onClose } = options;
  const storage = gameStorage();
  const now = () => performance.now() / 1000;
  let flow: HelloFlow;
  let ears: Ears | undefined;
  /** Instead of `ears`: the digital piano on its cable, and its name. */
  let midi: MidiKeys | undefined;
  let midiName = "";
  /** Counts how often the microphone was opened, as an earlier one may still be on its way. */
  let turn = 0;
  let isClosed = false;
  let timer = 0;
  let nextPicture = 0;

  const element = addTo(parent, "div", "", "game hello");
  element.setAttribute("role", "dialog");
  const meadow = createMeadow(wantsLessMotion, landscape);
  element.append(meadow.element);
  const scene = addTo(element, "div", "", "game-scene");
  // NOTE: This was opened by a tap. The voice always has this one, as that of the microphone goes when the microphone does, also in the midst of a word.
  const own = new AudioContext();
  const endTaps = startWithTap(own);
  const speaker = createSpeaker(() => own, { rests: VOICE_RESTS, waits: VOICE_WAITS, onSpeak: tellEars });
  loadVoice(filesFor("hello"), true);
  const words = new Words("h2", "hello-words", () => {
    if (!isShowing()) speaker.again(words.text);
  });
  scene.append(words.element);
  const middle = addTo(scene, "div", "", "hello-middle");
  const place = addTo(scene, "div", "", "hello-fox");
  const foot = addTo(scene, "div", "", "hello-foot");
  const paws = addTo(foot, "div", "", "hello-paws");
  const opening = createWaitingSign("microphone");
  foot.append(opening.element);
  const choices = addTo(foot, "div", "", "hello-choices");
  const leaveButton = addTo(addTo(scene, "div", "", "game-buttons"), "button", "✕");
  leaveButton.setAttribute("aria-label", TEXTS.leave);
  leaveButton.addEventListener("click", () => leave(undefined));

  /** The microphone must not take it for a key or a clap. */
  function tellEars(spoken: Spoken): void {
    if (ears === undefined) return;
    const { context } = ears;
    const start = context.currentTime;
    ears.addVoice({
      start,
      // Each AudioContext has a clock of its own.
      get end() {
        return context.currentTime + spoken.left;
      },
    });
  }

  /** What the fox says, "" if nothing. */
  const say = (line: string) => (words.text = line);

  // The fox.
  let foxes: ReadonlyMap<string, FoxPictures> = new Map();
  let foxHeight = 100;
  let home = { x: 0, y: 0 };
  /** It hops to and fro between these two. */
  const spots: Found[] = [0, 0.55].map((by) => ({ find: () => ({ x: home.x + by * foxHeight, y: home.y }) }));
  let spot = 0;
  let mood: "listen" | undefined;
  let busyUntil = 0;
  const actor = new FoxActor((where) => (where as Found).find(), (name) => foxes.get(name)?.sprite, () => foxHeight);
  actor.stand(spots[0]);
  const view = new FoxView();
  scene.append(view.element);
  function act(name: string): void {
    busyUntil = now() + actor.act(name, now(), { secondsPerBeat: SECONDS_PER_BEAT });
    isPosing = false;
  }
  function hop(): void {
    // One after the other: a hop which comes too early would only look nervous.
    if (now() < busyUntil) return;
    spot = 1 - spot;
    busyUntil = actor.jumpTo(spots[spot], now(), { secondsPerBeat: 0.45 }) + 0.08;
    isPosing = false;
  }
  let isPosing = false;
  function pose(): void {
    if (mood !== undefined && !isPosing && now() >= busyUntil) {
      actor.act(mood, now(), { secondsPerBeat: 0.75, loop: true });
      isPosing = true;
    } else if (mood === undefined && isPosing) {
      actor.rest(now());
      isPosing = false;
    }
  }

  // The pictures, made only once: so they do not blink from scene to scene.
  const keys = document.createElement("div");
  keys.className = "hello-keys";
  keys.setAttribute("role", "img");
  const piano = new PianoPicture();
  const arrow = shape("path", { class: "hello-arrow" });
  const finger = createHand("right");
  keys.append(piano.element, finger.element);
  let plan = planPiano(1, 1);

  const clapping = document.createElement("div");
  clapping.className = "hello-clapping";
  clapping.setAttribute("role", "img");
  const both: Record<"left" | "right", HandPicture> = { left: createHand("left"), right: createHand("right") };
  const rays = shape("svg", { class: "hello-rays", viewBox: "-50 -30 100 30", "aria-hidden": "true" });
  rays.append(shape("path", { d: "M-34 -4L-46 -9M-20 -14L-28 -25M0 -17V-30M20 -14L28 -25M34 -4L46 -9" }));
  clapping.append(both.left.element, both.right.element, rays);
  /** So many claps the hands still show without a sound, and when. */
  let invites: number[] = [];
  function clapOnce(): void {
    if (!wantsLessMotion()) {
      for (const [hand, side] of [[both.left, -1], [both.right, 1]] as const) {
        const at = (part: number) => `translateX(${side * part}%) rotate(${side * -16}deg)`;
        hand.element.animate([{ transform: at(30) }, { transform: at(-38), offset: 0.3 }, { transform: at(-38), offset: 0.45 }, { transform: at(30) }], { duration: 420, easing: "ease-in-out" });
      }
    }
    rays.animate([{ opacity: 0 }, { opacity: 0, offset: 0.25 }, { opacity: 1, offset: 0.35 }, { opacity: 0 }], { duration: 560 });
  }

  /** What the game plays first, and what of it was already seen. */
  let shown: { times: readonly number[]; next: number } | undefined;

  function adult(texts: readonly string[], isList = false): HTMLElement {
    const box = document.createElement("section");
    box.className = "hello-adult";
    addTo(box, "h3", TEXTS.adult);
    const inner = isList ? addTo(box, "ol") : box;
    for (const text of texts) addTo(inner, isList ? "li" : "p", text);
    return box;
  }

  const bar = document.createElement("progress");
  bar.max = 1;
  const loaded = document.createElement("p");
  const loadingBox = document.createElement("section");
  loadingBox.className = "hello-adult hello-loading";
  addTo(loadingBox, "h3", TEXTS.adult);
  loadingBox.append(bar, loaded, createWaitingSign().element);

  function tellProgress(): void {
    const { progress } = flow;
    if (progress === undefined) return;
    const { loaded: here, total } = progress;
    const numbers = { loaded: Math.floor(here / MEGABYTE), total: Math.ceil((total ?? 0) / MEGABYTE) };
    // NOTE: Without a value, the browser shows that something goes on, but not how far it is.
    if (total === undefined || here >= total) bar.removeAttribute("value");
    else bar.value = here / total;
    setText(loaded, total === undefined ? fill(TEXTS.loading.unknown, numbers) : here >= total ? (flow.after === "program" ? TEXTS.loading.program : TEXTS.loading.ready) : fill(TEXTS.loading.some, numbers));
  }

  function showKey(key: number | undefined, heard?: number): void {
    const number = ASKED_KEYS.findIndex((one) => one === key) + 1;
    piano.show({ now: key === undefined ? [] : [{ key, finger: number }], others: [] });
    finger.point(key === undefined ? [] : [number]);
    arrow.remove();
    if (key === undefined) return;
    keys.setAttribute("aria-label", fill(TEXTS.key, { number, key: keyName(key) }));
    if (heard === undefined) return;
    arrow.setAttribute("d", arrowFrom(heard, key, plan.keys));
    piano.element.append(arrow);
  }

  function showPaws(count: number, all: number): void {
    if (paws.childElementCount !== all) {
      paws.replaceChildren(...Array.from({ length: all }, () => {
        const print = createThing("paw-print", { x: 0, y: 0 }, 150);
        print.removeAttribute("style");
        return print;
      }));
    }
    [...paws.children].forEach((print, i) => print.classList.toggle("hello-done", i < count));
  }

  let drawn: Scene | undefined;
  /** What the browser said, for a bug report. */
  let details = "";

  function draw(): void {
    const { scene: current, what } = flow;
    const { says } = TEXTS;
    const isNew = current !== drawn;
    drawn = current;
    element.dataset.scene = current.is;
    const isPiano = what === "piano";
    element.setAttribute("aria-label", TEXTS.titles[what]);
    const put = (...parts: Element[]) => {
      if (parts.length !== middle.childElementCount || parts.some((part, i) => part !== middle.children[i])) middle.replaceChildren(...parts);
    };
    mood = undefined;
    opening.element.hidden = current.is !== "opening";
    paws.hidden = !(current.is === "key" || current.is === "claps" || current.is === "shows");
    if (isPiano) showPaws(flow.keysDone.length, ASKED_KEYS.length);
    else showPaws(current.is === "claps" ? current.claps : 0, CLAPS);

    switch (current.is) {
      case "welcome": {
        say(says.adult);
        const { place, placeForHands, permission, privacy, download } = TEXTS.before;
        // For who cannot read: what the fox talks about.
        if (!isNew) break;
        const box = adult([isPiano ? place : placeForHands, permission, privacy, ...(isPiano ? [download] : [])]);
        // Where the browser cannot do it, nothing is said about it.
        if (isPiano && canUseMidi()) addTo(box, "button", TEXTS.midi.offer).addEventListener("click", () => void connect());
        put(isPiano ? keys : clapping, box);
        break;
      }
      case "asks":
        say(says.adult);
        if (isNew) put(adult(flow.isByMidi ? [TEXTS.midi.asks] : [TEXTS.asks, TEXTS.before.privacy]));
        break;
      case "opening":
        say("");
        mood = "listen";
        put(isPiano ? keys : clapping);
        if (isNew && isPiano) showKey(undefined);
        break;
      case "shows":
        say("");
        put(isPiano ? keys : clapping);
        break;
      case "key": {
        mood = "listen";
        const { key, again, isGlad, heard } = current;
        const { notice } = flow;
        if (notice === "silent") say(says.adult);
        else if (notice !== undefined) say(says.turn);
        // Whether it is further left or right, the arrow shows.
        else if (again !== undefined) say(again === "soft" ? says.louder : says.again);
        else say(key === ASKED_KEYS[0] ? says.turn : says.next);
        put(keys, ...silence());
        // The arrow on the small piano nods.
        keys.classList.toggle("hello-look", notice === "nobody" || notice === "nobody for long");
        if (!isNew) break;
        showKey(key, heard);
        if (isGlad) act("cheer");
        break;
      }
      case "claps": {
        mood = "listen";
        const { claps, again } = current;
        say(flow.notice === "silent" ? says.adult : claps > 0 ? says.next : again === undefined ? says.turn : again === "soft" ? says.louder : says.again);
        put(clapping, ...silence());
        clapping.setAttribute("aria-label", fill(TEXTS.claps, { claps }));
        if (!isNew) break;
        if (claps > 0) {
          invites = [];
          clapOnce();
        } else invite(1.2);
        break;
      }
      case "confirm": {
        say(says.adult);
        if ("semitones" in current) {
          const { semitones } = current;
          if (isNew) put(adult([fillCounted(semitones < 0 ? TEXTS.midi.low : TEXTS.midi.high, Math.abs(semitones)), TEXTS.midi.question]));
          break;
        }
        const cents = Math.abs(Math.round(current.cents));
        if (isNew) put(adult([fillCounted(current.cents < 0 ? TEXTS.confirm.flat : TEXTS.confirm.sharp, cents), TEXTS.confirm.question]));
        break;
      }
      case "failed":
        say(says.adult);
        if (isNew) put(adult([TEXTS.failed[current.problem], ...(isPiano ? [] : [TEXTS.anyway])]));
        break;
      case "loading":
        say(flow.notice === "silent" ? says.adult : "");
        mood = "listen";
        put(loadingBox, ...silence());
        break;
      case "done": {
        say("");
        if (!isNew) break;
        act("cheer");
        keepDelay();
        put(adult(resultOf(current)));
        break;
      }
      case "trouble": {
        say(says.adult);
        if (!isNew) break;
        if (current.problem === "midi") {
          const box = adult(TEXTS.midi.steps, true);
          if (details !== "") addTo(box, "p", details, "hello-details");
          put(box);
          break;
        }
        if (current.problem === "network") put(adult([TEXTS.network]));
        else {
          const { title, steps } = describeProblem(current.problem, platformOf(navigator));
          const box = adult(steps, true);
          box.querySelector("h3")!.after(Object.assign(document.createElement("p"), { textContent: title }));
          if (current.problem === "unknown" || current.problem === "broken") addTo(box, "p", details, "hello-details");
          put(box);
        }
      }
    }
    tellProgress();
    offer(flow.choices);
    if (element.classList.contains("hello-held")) say(TEXTS.stopped);
  }

  let silenceBox: HTMLElement | undefined;
  function silence(): HTMLElement[] {
    if (flow.notice !== "silent") return [];
    silenceBox ??= adult(describeProblem("silent", platformOf(navigator)).steps, true);
    return [silenceBox];
  }

  function resultOf({ cents, but }: Extract<Scene, { is: "done" }>): string[] {
    const { done } = TEXTS;
    const texts: string[] = [];
    if (flow.isByMidi) texts.push(fill(TEXTS.midi.done, { name: midiName }));
    if (cents !== undefined) {
      const size = Math.abs(Math.round(cents));
      texts.push(size < IN_TUNE ? done.inTune : fillCounted(cents < 0 ? done.flat : done.sharp, size));
    }
    if (but !== undefined) texts.push(flow.what === "piano" ? done[but] : but === "soft" ? done.softClaps : done.loudClaps);
    texts.push(storage.isKept ? done.kept : done.notKept);
    return texts;
  }

  let offered = "";
  function offer(all: readonly Choice[]): void {
    if (all.join() === offered) return;
    offered = all.join();
    choices.replaceChildren();
    for (const one of all) addTo(choices, "button", TEXTS.choices[one]).addEventListener("click", () => choose(one));
    const main = all[0];
    // NOTE: Not in the midst of playing: there, the space bar should do nothing.
    if (main !== undefined && flow.scene.is !== "key" && flow.scene.is !== "claps") choices.querySelector("button")?.focus({ preventScroll: true });
  }

  function choose(choice: Choice): void {
    const { is } = flow.scene;
    if (choice === "again" && is === "trouble" && flow.isByMidi) void connect();
    else if (choice === "listen" || (choice === "again" && (is === "trouble" || is === "key" || is === "claps"))) void listen();
    else if (choice === "again") flow.measureAgain();
    else if (choice === "yes") flow.confirm();
    else if (choice === "keys") leave("keys");
    else if (choice === "claps") {
      const wasOpen = ears !== undefined;
      endEars();
      begin("hands");
      if (wasOpen) void listen();
    } else if (is === "done") leave(flow.what === "piano" ? "piano" : "claps");
    else flow.goOn();
  }

  function begin(what: What): void {
    seen.add(nameOf(what, child));
    drawn = shown = undefined;
    invites = [];
    flow = new HelloFlow(what, {
      onChange: draw,
      onKey: (key) => ears?.measureKey(key),
      onTuning({ cents, certainty, level }) {
        savePiano(storage, { cents, certainty, level, measuredAt: Date.now() });
      },
      onLevel(level) {
        if (level === undefined) forgetClaps(storage, child);
        else saveClaps(storage, { child, microphone: ears?.microphone ?? "" }, { level: level.level, measuredAt: Date.now() });
      },
      onMidi: (shift) => saveMidi(storage, { name: midiName, shift }),
    });
    element.dataset.what = what;
    draw();
  }

  async function listen(): Promise<void> {
    endEars();
    const mine = ++turn;
    const own = flow;
    const isMine = () => !isClosed && mine === turn;
    /** What comes while the page is in the background is not meant for us. */
    const heard = <All extends unknown[]>(then: (...all: All) => void) => (...all: All) => {
      if (isMine() && !document.hidden) then(...all);
    };
    own.ask();
    try {
      const opened = await openEars(own.what, {
        onMeasured: heard((measured) => own.addMeasured(measured)),
        onSound: heard((sound) => {
          screen.used();
          own.addSound(sound);
        }),
        onStrike: heard((seconds) => {
          screen.used();
          own.addStrike(seconds);
          if (own.scene.is === "loading") hop();
        }),
        // Nobody has to answer before the fox has finished.
        onHeardUntil: heard((seconds) => {
          if (!speaker.isBusy) own.setHeardUntil(seconds);
        }),
        onNetwork(network) {
          if (network.state === "loading" && isMine()) screen.used();
          if (network.state === "broken") details = network.message;
          if (isMine()) own.setNetwork(network);
        },
        onStep(step) {
          if (isMine()) opening.tell(step);
        },
        onSoundState: heard((state) => own.setSound(state)),
        onMuted: heard((isMuted) => own.setSilent(isMuted)),
        onFailure(problem, error) {
          if (isMine()) fail(problem, error);
        },
      }, () => {
        if (!isMine()) return false;
        own.allowed();
        return true;
      });
      if (opened === undefined) return;
      if (!isMine() || own.scene.is === "trouble") return opened.stop();
      ears = opened;
      // It may still say what it began before.
      const spoken = spokenNow();
      if (spoken !== undefined) tellEars(spoken);
      show();
    } catch (error) {
      if (isMine()) fail(problemIn(error), error);
    }
  }

  /** An adult has chosen the digital piano. Whenever it is plugged in or switched on, it goes on by itself. */
  async function connect(): Promise<void> {
    endEars();
    details = "";
    const mine = turn;
    const own = flow;
    own.askForMidi();
    try {
      const access = await askForMidi();
      if (isClosed || mine !== turn) return;
      const look = () => {
        if (keysOfIt.names.length > 0) own.plugged();
        else own.unplugged();
      };
      const keysOfIt = new MidiKeys(access, (timeStamp) => timeStamp / 1000, {
        onPlayed({ what }, name) {
          if (document.hidden || what === "clap") return;
          screen.used();
          midiName = name;
          own.addKey(what);
        },
        onChange: look,
      });
      midi = keysOfIt;
      look();
    } catch (error) {
      if (isClosed || mine !== turn) return;
      console.warn(error);
      details = String(error);
      own.unplugged();
    }
  }

  function fail(problem: Parameters<HelloFlow["fail"]>[0], error: unknown): void {
    console.error(error);
    details = String(error);
    endEars();
    flow.fail(problem);
  }

  /** The game plays or claps itself, or is just going to. */
  const isShowing = () => flow.scene.is === "shows" && toShow === undefined;
  /** Waits until the voice has said what comes now. */
  let toShow: (() => void) | undefined;

  /** The game shows it first. That also tells how late the device hears itself. */
  function show(): void {
    toShow = play;
    flow.shows();
  }
  function play(): void {
    if (ears === undefined) return;
    const isPiano = flow.what === "piano";
    const strikes = isPiano
      ? ASKED_KEYS.map((key, i) => ({ key, seconds: i * KEY_EVERY, length: 0.8 * KEY_EVERY }))
      : Array.from({ length: CLAPS }, (_, i) => ({ key: KNOCK_KEY, seconds: i * CLAP_EVERY, length: 0.15 }));
    const { start } = ears.play(strikes);
    shown = { times: strikes.map(({ seconds }) => start + seconds), next: 0 };
  }

  /** The hands clap four times without a sound, as often as nobody else does. */
  function invite(after: number): void {
    invites = Array.from({ length: CLAPS }, (_, i) => now() + after + i * CLAP_EVERY);
  }

  function keepDelay(): void {
    const delay = ears?.delay;
    if (ears !== undefined && delay !== undefined) saveDelay(storage, ears.microphone, delay);
  }

  function endEars(): void {
    turn++;
    shown = toShow = undefined;
    keepDelay();
    ears?.stop();
    ears = undefined;
    midi?.stop();
    midi = undefined;
  }

  let heldSince: number | undefined;
  let doneAt: number | undefined;
  /** With each picture. */
  function update(): void {
    ears?.update();
    // Nobody has to answer before the fox has finished.
    if (midi !== undefined && !document.hidden && !speaker.isBusy) flow.setHeardUntil(now());
    if (!isShowing()) speaker.follow(words.text);
    if (toShow !== undefined && !speaker.isBusy) {
      const then = toShow;
      toShow = undefined;
      then();
    }
    const isHeld = ears?.isHeld ?? false;
    heldSince = isHeld ? (heldSince ?? now()) : undefined;
    const asksForTap = heldSince !== undefined && now() - heldSince > HELD_FOR;
    if (asksForTap !== element.classList.contains("hello-held")) {
      element.classList.toggle("hello-held", asksForTap);
      if (asksForTap) say(TEXTS.stopped);
      else draw();
    }
    const { scene: current } = flow;
    if (ears !== undefined && shown !== undefined && !isHeld) {
      const { times } = shown;
      while (shown.next < times.length && ears.audible >= times[shown.next]) {
        if (flow.what === "piano") showKey(ASKED_KEYS[shown.next]);
        else clapOnce();
        hop();
        shown.next++;
      }
      if (shown.next === times.length && !ears.isSounding) {
        shown = undefined;
        flow.listens();
      }
    }
    if (current.is === "claps" && current.claps === 0) {
      while (invites.length > 0 && now() >= invites[0]) {
        invites.shift();
        clapOnce();
        if (invites.length === 0) invite(2.4);
      }
    }
    doneAt = current.is === "done" ? (doneAt ?? now()) : undefined;
    if (doneAt !== undefined && now() - doneAt > DONE_FOR && !speaker.isBusy) return leave(flow.what === "piano" ? "piano" : "claps");
    pose();
    view.show(actor.pictureAt(now(), wantsLessMotion()), foxes, foxHeight);
  }

  // NOTE: Not in each `requestAnimationFrame`, see `../game/gamepage.ts`.
  function planPicture(): void {
    timer = window.setTimeout(() => (nextPicture = requestAnimationFrame(() => {
      if (isClosed) return;
      planPicture();
      update();
    })), REST);
  }

  function fit(): void {
    const { clientWidth, clientHeight } = element;
    meadow.setHeight(0.24 * clientHeight);
    foxHeight = Math.round(Math.min(230, 0.3 * clientHeight, 0.3 * clientWidth));
    element.style.setProperty("--fox", `${foxHeight}px`);
    // NOTE: Not `getBoundingClientRect`, which tells places on the screen, not on the page as we may have turned it. The scene is the `offsetParent`.
    home = { x: place.offsetLeft + 0.62 * foxHeight, y: place.offsetTop + place.offsetHeight - 0.03 * clientHeight };
    if (keys.isConnected) placeKeys();
  }

  function placeKeys(): void {
    const { clientWidth, clientHeight } = keys;
    keys.classList.toggle("hello-too-low", clientHeight < 90);
    if (clientWidth === 0 || clientHeight === 0) return;
    plan = planPiano(clientWidth, clientHeight);
    piano.draw({ ...plan, ...KEYS_SHOWN, tapped: false });
    const { hand } = plan;
    finger.element.hidden = hand === undefined;
    if (hand !== undefined) Object.assign(finger.element.style, { left: `${hand.x}px`, top: `${hand.y}px`, width: `${hand.width}px`, height: `${hand.height}px` });
    const { scene: current } = flow;
    if (current.is === "key") showKey(current.key, current.heard);
    else showKey(undefined);
  }

  const observer = new ResizeObserver(fit);
  const ended = new AbortController();
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) flow.wake();
  }, { signal: ended.signal });
  window.addEventListener("keydown", ({ code, repeat }) => {
    if (code === "Escape" && !repeat) leave(undefined);
  }, { signal: ended.signal });
  const screen = keepScreenOnWhileUsed();

  /** `hushes`: whoever leaves wants quiet. Otherwise, the fox finishes its phrase over the next screen. */
  function close(hushes = true): void {
    if (isClosed) return;
    isClosed = true;
    clearTimeout(timer);
    cancelAnimationFrame(nextPicture);
    endEars();
    observer.disconnect();
    if (hushes) speaker.stop();
    else speaker.leave();
    endTaps();
    void voiceIsOver().then(() => own.close());
    ended.abort();
    screen.stop();
    element.remove();
  }
  function leave(by: Way | undefined): void {
    if (isClosed) return;
    // From now on, the microphone hears the piano.
    if (by === "piano" && !flow.isByMidi) forgetMidi(storage);
    close(by === undefined);
    onClose(by);
  }

  begin(options.what);
  observer.observe(element);
  observer.observe(place);
  observer.observe(keys);
  fit();
  planPicture();
  // NOTE: Without the fox, all the rest still works.
  Promise.all(MOVEMENTS.map(async (name) => [name, await loadFox(name, foxHeight * devicePixelRatio, coat)] as const)).then(
    (all) => (foxes = new Map(all)),
    (error: unknown) => console.error(error),
  );
  return { element, close };
}
