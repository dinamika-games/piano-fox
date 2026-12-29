// The screen of a level: its six sublevels as stops along a path in the meadow. The fox stands on the next one, and a tap opens its
// game; when that is over, the fox jumps on. What is open and what comes next is decided in `../progress/sublevels.ts`, what is kept in
// `../progress/store.ts`, where all stands in `levelplan.ts`, and what the fox says in `lines.ts`. See docs/LEVEL.md.

import { openBackup } from "../backup/backuppage.ts";
import { addTo } from "../dom.ts";
import { PAINTED } from "../game/coat.ts";
import { FoxActor, type Found } from "../game/foxactor.ts";
import { type FoxPictures, loadFox, wantsLessMotion } from "../game/foxpictures.ts";
import { FoxView } from "../game/foxview.ts";
import { openGame } from "../game/gamepage.ts";
import { ICONS } from "../game/icons.ts";
import { createMeadow } from "../game/meadow.ts";
import { shape } from "../game/shape.ts";
import { dayOf, starCount } from "../game/stars.ts";
import { createThing } from "../game/things.ts";
import { createWaitingSign } from "../game/waiting.ts";
import { watched } from "../game/watched.ts";
import { loadPiano } from "../hearing/pianostore.ts";
import { needsHello, openHello, type Way, type What } from "../hello/hellopage.ts";
import { loadMidi } from "../input/midistore.ts";
import { loadSong } from "../music/songs.ts";
import type { Song } from "../music/song.ts";
import type { SafeStorage } from "../progress/mirror.ts";
import { openHome } from "../keep/homepage.ts";
import { askQuietly, needsHomeNote, putHomeNoteAway } from "../keep/keeping.ts";
import { nameOfLevel, ProgressStore, reachedOf, shareOf } from "../progress/store.ts";
import { canPlay, isOpen, nextOf, type SublevelName, SUBLEVELS, waitsForAnotherDay } from "../progress/sublevels.ts";
import { loadWay, saveWay } from "../progress/way.ts";
import { keepScreenOnWhileUsed } from "../screen.ts";
import { startWithTap, TAPS } from "../sound/start.ts";
import { fill, LEVEL_TEXTS as TEXTS, WHO_TEXTS } from "../texts.ts";
import { filesFor, filesForGame } from "../voice/sentences.ts";
import { createSpeaker, forgetSaid, loadVoice, voiceIsOver } from "../voice/voice.ts";
import { createVoiceSwitch, Words } from "../voice/words.ts";
import { createFox } from "../who/foxes.ts";
import { createSign } from "../who/signs.ts";
import { openWho } from "../who/whopage.ts";
import { whoIs } from "../who/words.ts";
import { gameOf } from "./games.ts";
import { forget, keepingOf } from "./keeping.ts";
import { type LevelPlan, planLevel } from "./levelplan.ts";
import { lineOf, type Return } from "./lines.ts";
import { createPicture } from "./pictures.ts";
import "../game/stage.css";
import "./level.css";

const MOVEMENTS = ["stand", "breathe", "jump", "cheer", "wobble", "run"];
const WAYS = ["piano", "claps", "keys"] as const satisfies readonly Way[];
const WAY_ICONS = { piano: "piano", claps: "clap", keys: "screen" } as const;
/** What one needs for a game, at its picture. */
const NEEDS = { nothing: "ear", piano: "keys", hands: "clap" } as const;
/** As in the games. */
const REST = 25;
const SECONDS_PER_BEAT = 0.6;
/** In seconds: the same words are not said again so soon, unless somebody taps on them. */
const VOICE_RESTS = 20;
/** Of the height of the screen. */
const GROUND = 0.3;
/** In CSS pixels: the head of the fox in the corner. */
const PORTRAIT = 52;

/** It stays on the page, and the games open over it. */
export function openLevel(parent: HTMLElement, { world, level, storage }: { world: number; level: number; storage: SafeStorage }): void {
  const name = nameOfLevel(world, level);
  const store = new ProgressStore(storage);
  const now = () => performance.now() / 1000;
  const today = () => dayOf(new Date());
  let song: Song | undefined;
  /** A game, "Hello, piano!" or the choice of the child lies over it. */
  let isCovered = false;
  /** That choice, which speaks with our sound. */
  let isAsking = false;
  let back: Return | undefined;
  /** What was just won appears with a little show, but only once, not each time when the phone is turned. */
  let isFresh = false;

  const element = addTo(parent, "div", "", "game level");
  const meadow = createMeadow(wantsLessMotion);
  element.append(meadow.element);
  const scene = addTo(element, "div", "", "game-scene");
  const head = addTo(scene, "header", "", "level-head");
  const title = addTo(head, "h1");
  const starRow = addTo(head, "div", "", "level-stars");
  starRow.setAttribute("role", "img");
  const wayButton = addTo(scene, "button", "", "level-way");
  wayButton.addEventListener("click", () => showWays());
  const whoButton = addTo(scene, "button", "", "level-who");
  whoButton.addEventListener("click", () => {
    if (!isCovered) askWho(true);
  });
  const place = addTo(scene, "div", "", "level-place");
  const path = shape("svg", { class: "level-path", "aria-hidden": "true" });
  place.append(path);
  /** Until the song and the fox are here. */
  const waiting = createWaitingSign("song");
  waiting.element.classList.add("level-waiting");
  scene.append(waiting.element);
  let isFoxComing = false;
  function tellWaiting(): void {
    waiting.tell(song === undefined ? "song" : "pictures");
    waiting.element.hidden = song !== undefined ? !isFoxComing : !card.hidden;
  }
  // NOTE: The browser allows no sound before the first tap, and it comes from the child itself. So until then, the loudspeaker beside the words
  // calls for it. A tap anywhere says them; only a tap on a picture goes on to its game at once.
  let context: AudioContext | undefined;
  let endTaps: (() => void) | undefined;
  const speaker = createSpeaker(() => context, { rests: VOICE_RESTS, waits: Infinity });
  const words = new Words("div", "level-words", () => speaker.again(words.text));
  words.isCalling = true;
  scene.append(words.element);
  const note = addTo(scene, "p", "", "level-note");
  // On an iPhone or iPad, in the browser.
  const homeNote = addTo(scene, "div", "", "level-note level-home");
  addTo(homeNote, "span", TEXTS.home.note);
  addTo(homeNote, "button", TEXTS.home.how).addEventListener("click", () => {
    if (!isCovered) showHome();
  });
  const later = addTo(homeNote, "button");
  later.innerHTML = ICONS.close;
  later.setAttribute("aria-label", TEXTS.home.later);
  later.addEventListener("click", () => {
    putHomeNoteAway(storage, today());
    show();
  });
  const card = addTo(element, "div", "", "game-card level-card");
  card.setAttribute("role", "dialog");
  card.hidden = true;

  /** What the fox says. */
  const say = (line: string) => (words.text = line);

  // NOTE: Within the tap and before anything is awaited, or some browsers keep it silent. The games have their own ones.
  const firstTap = () => {
    for (const one of TAPS) window.removeEventListener(one, firstTap, { capture: true });
    context = new AudioContext();
    words.isCalling = false;
    listenToTaps();
  };
  for (const one of TAPS) window.addEventListener(one, firstTap, { capture: true });
  /** Also after a call. */
  function listenToTaps(): void {
    if (context !== undefined && (!isCovered || isAsking)) endTaps ??= startWithTap(context);
  }

  const buttons = SUBLEVELS.map((sublevel) => {
    const button = addTo(place, "button", "", "level-stop");
    button.dataset.name = sublevel.name;
    button.addEventListener("click", () => tap(sublevel.name));
    return button;
  });

  // The fox.
  let foxes: ReadonlyMap<string, FoxPictures> = new Map();
  let turn = 0;
  let plan: LevelPlan | undefined;
  const onTop: readonly Found[] = SUBLEVELS.map((_, i) => ({
    find() {
      const stop = plan?.stops[i];
      return stop === undefined ? undefined : { x: place.offsetLeft + stop.x, y: place.offsetTop + stop.y - 0.97 * stop.radius };
    },
  }));
  const actor = new FoxActor((where) => (where as Found).find(), (sprite) => foxes.get(sprite)?.sprite, () => plan?.fox ?? 1);
  const view = new FoxView();
  scene.append(view.element);

  // ---------------------------------------------------------------- what is shown

  const indexOf = (one: SublevelName | undefined) => SUBLEVELS.findIndex((sublevel) => sublevel.name === one);

  /** Draws all anew, after a game and when the screen has another size. */
  function show(): void {
    // First, as it takes room from the pictures.
    note.textContent = !storage.isSafe ? TEXTS.adult.notKept : store.wasDamaged ? TEXTS.adult.damaged : "";
    note.hidden = note.textContent === "";
    homeNote.hidden = !note.hidden || !needsHomeNote(storage, navigator, store.children, today());
    const progress = store.level(name);
    const reached = reachedOf(progress);
    const way = loadWay(storage);
    const next = nextOf(reached, way, today());
    const { clientWidth, clientHeight } = place;
    meadow.setHeight(GROUND * element.clientHeight);
    plan = planLevel(clientWidth, clientHeight, SUBLEVELS.length, next === undefined ? undefined : indexOf(next));
    path.replaceChildren(shape("path", { d: plan.path }));
    for (const [i, sublevel] of SUBLEVELS.entries()) {
      const isDone = progress.done[sublevel.name] !== undefined;
      const state = sublevel.name === next ? "next" : !isOpen(reached, sublevel.name, way) ? "closed" : isDone ? "done" : "open";
      drawStop(buttons[i], i, state, isDone);
    }
    const { stars } = progress;
    drawStars(starCount(stars), waitsForAnotherDay(stars, today()), isFresh && back !== undefined ? starCount(back.before) : undefined);
    drawWho();
    wayButton.innerHTML = ICONS[WAY_ICONS[way]];
    wayButton.setAttribute("aria-label", fill(TEXTS.way.now, { way: TEXTS.way[way] }));
    // Then this is the one clear next step.
    wayButton.classList.toggle("level-calls", next === undefined && way === "claps");
    if (song !== undefined) say(lineOf(reached, way, today(), back));
  }

  function drawStop(button: HTMLButtonElement, i: number, state: keyof typeof TEXTS.states, isDone: boolean): void {
    const sublevel = SUBLEVELS[i];
    const { x, y, radius } = plan!.stops[i];
    const size = 2 * radius;
    button.dataset.state = state;
    button.dataset.done = String(isDone);
    button.setAttribute("aria-label", `${TEXTS.names[sublevel.name]}: ${TEXTS.states[state]}`);
    if (state === "next") button.setAttribute("aria-current", "step");
    else button.removeAttribute("aria-current");
    Object.assign(button.style, { left: `${x - radius}px`, top: `${y - radius}px`, width: `${size}px`, height: `${size}px` });
    const badge = document.createElement("span");
    badge.className = "level-needs";
    badge.innerHTML = ICONS[state === "next" ? "goOn" : NEEDS[sublevel.with]];
    button.replaceChildren(createPicture(sublevel.name, size, foxes.get("run")), ring(shareOf(store.level(name), sublevel.name)), badge);
    if (isDone) {
      const print = createThing("paw-print", { x: 0.88 * size, y: 0.16 * size }, 1.6 * radius, "level-done");
      if (isFresh && back?.from === sublevel.name && back.isDone) print.classList.add("level-new");
      button.append(print);
    }
    addTo(button, "span", TEXTS.names[sublevel.name], "level-name");
  }

  /** How much of it is won already. */
  function ring(share: number | undefined): SVGElement {
    const svg = shape("svg", { class: "level-ring", viewBox: "0 0 100 100", "aria-hidden": "true" });
    if (share !== undefined) svg.append(shape("circle", { cx: 50, cy: 50, r: 47, pathLength: 100, "stroke-dasharray": `${(100 * share).toFixed(1)} 100` }));
    return svg;
  }

  function drawStars(count: number, isAsleep: boolean, before = count): void {
    starRow.setAttribute("aria-label", fill(TEXTS.stars, { count }));
    starRow.replaceChildren(...[0, 1, 2].map((i) => {
      const box = document.createElement("span");
      const star = createThing(i < count ? "star" : "star-outline", { x: 0, y: 0 }, 100);
      star.removeAttribute("style");
      if (i >= before && i < count) star.className = "level-new";
      box.append(star);
      // It is won on another day: so a moon stands there.
      if (i === 2 && isAsleep) box.insertAdjacentHTML("beforeend", '<svg class="level-moon" viewBox="0 0 32 32"><path d="M19 4A12.500 12.500 0 1 0 28 20A10 10 0 0 1 19 4Z"/></svg>');
      return box;
    }));
  }

  /** Whose level this is, for whoever sits down and sees another fox than its own. */
  function drawWho(): void {
    const { name: called, coat = PAINTED } = store.session;
    whoButton.replaceChildren(createFox("head", PORTRAIT, coat), createSign(coat.scarf));
    const label = fill(WHO_TEXTS.now, { who: whoIs({ name: called, coat }) });
    whoButton.setAttribute("aria-label", label);
    whoButton.title = label;
  }

  /** Where the fox belongs: on the next stop, or where it was, if there is none. */
  function placeFox(isNew = false): void {
    const progress = store.level(name);
    const next = nextOf(reachedOf(progress), loadWay(storage), today());
    const last = SUBLEVELS.map(({ name: one }) => progress.done[one] !== undefined).lastIndexOf(true);
    const goal = next !== undefined ? indexOf(next) : back !== undefined ? indexOf(back.from) : Math.max(0, last);
    if (back === undefined) return isNew || actor.goal === undefined ? actor.stand(onTop[goal]) : void actor.jumpTo(onTop[goal], now(), { secondsPerBeat: SECONDS_PER_BEAT });
    actor.stand(onTop[indexOf(back.from)]);
    const glad = back.isDone ? actor.act("cheer", now(), { secondsPerBeat: SECONDS_PER_BEAT }) : 0;
    window.setTimeout(() => {
      if (!isCovered) actor.jumpTo(onTop[goal], now(), { secondsPerBeat: SECONDS_PER_BEAT });
    }, 1000 * glad);
  }

  // ---------------------------------------------------------------- what is tapped

  function tap(one: SublevelName): void {
    if (isCovered || song === undefined) return;
    const way = loadWay(storage);
    const sublevel = SUBLEVELS[indexOf(one)];
    // It needs a piano, and there was none: perhaps there is one now.
    if (!canPlay(sublevel, way)) return showWays();
    if (!isOpen(reachedOf(store.level(name)), one, way)) {
      back = undefined;
      say(TEXTS.says.closed);
      speaker.again(TEXTS.says.closed);
      actor.act("wobble", now(), { secondsPerBeat: SECONDS_PER_BEAT });
      return;
    }
    const what: What | undefined = sublevel.with === "nothing" ? undefined : sublevel.with;
    // On a digital piano, each key counts as a clap.
    const isByMidi = way === "piano" && loadMidi(storage) !== undefined;
    if (what === undefined || way === "keys" || isByMidi || !needsHello(what, store.session.id)) return play(one);
    sayHello(what, () => {
      if (canPlay(sublevel, loadWay(storage))) play(one);
      else uncover();
    });
  }

  function cover(): void {
    isCovered = true;
    element.hidden = true;
    // What it has begun, it says to its end, and the game waits for that.
    speaker.leave();
    if (isAsking) return;
    endTaps?.();
    endTaps = undefined;
    // It would only cost something.
    void voiceIsOver().then(() => {
      if (isCovered && !isAsking) void context?.suspend();
    });
  }

  /** What lay over it is closed. `isNew`: another child plays now. */
  function uncover(isNew = false): void {
    isCovered = false;
    element.hidden = false;
    listenToTaps();
    isFresh = true;
    show();
    isFresh = false;
    placeFox(isNew);
    planPicture();
    buttons.find(({ dataset }) => dataset.state === "next")?.focus({ preventScroll: true });
  }

  /** `then`: only if they did not simply leave. */
  function sayHello(what: What, then: () => void): void {
    back = undefined;
    cover();
    const { id, coat } = store.session;
    openHello(document.body, {
      what,
      child: id,
      coat,
      onClose(by) {
        if (by === undefined) return uncover();
        changeWay(by, what === "hands");
        then();
      },
    });
  }

  /** `isAboutHands`: it was only about claps, which says nothing about whether there is a piano. */
  function changeWay(by: Way, isAboutHands: boolean): void {
    const isKept = isAboutHands && by === "claps" && loadWay(storage) !== "keys";
    saveWay(storage, isKept ? loadWay(storage) : by);
  }

  /** Opens its game where the child was. */
  function play(one: SublevelName): void {
    if (song === undefined) return;
    cover();
    const sublevel = SUBLEVELS[indexOf(one)];
    const [game] = sublevel.games;
    const way = loadWay(storage);
    saveWay(storage, way);
    const { id, coat } = store.session;
    const before = store.level(name).stars;
    const { kept, keep, onWon, onReached } = keepingOf(store, name, one, game, today);
    const { game: kind, rules } = gameOf(game, song);
    openGame(document.body, {
      game: watched(kind),
      rules,
      fingers: true,
      listens: way !== "keys",
      midi: way === "piano",
      child: id,
      coat,
      kept,
      closes: true,
      keep,
      onWon,
      onReached,
      onAgain() {
        forget(store, name, one);
        play(one);
      },
      onWay: (by) => changeWay(by, sublevel.with === "hands"),
      onClose(isDone) {
        if (isDone) forget(store, name, one);
        back = { from: one, isDone, before };
        uncover();
        // Now there is something to lose, and nobody is in the midst of a game.
        void askQuietly(navigator.storage, storage, navigator, store.children, today());
      },
    });
  }

  // ---------------------------------------------------------------- who plays

  /** `isPlaying`: somebody does already, so it can also go back. */
  function askWho(isPlaying: boolean): void {
    store.keep();
    const { id, coat } = store.session;
    isAsking = true;
    cover();
    openWho(document.body, {
      store, storage, isPlaying,
      context: () => context,
      onClose() {
        isAsking = false;
        const now = store.session;
        const isOther = now.id !== id;
        if (isOther || !isPlaying) {
          back = undefined;
          forgetSaid();
        }
        if (foxes.size === 0 || isOther || JSON.stringify(now.coat) !== JSON.stringify(coat)) loadFoxes();
        uncover(isOther || !isPlaying);
      },
    });
  }

  // ---------------------------------------------------------------- for an adult

  function showHome(): void {
    cover();
    openHome(document.body, {
      onBackup: () => backUp(showHome),
      onClose(isForGood) {
        if (isForGood) putHomeNoteAway(storage, "always");
        uncover();
      },
    });
  }

  /** `then`: if nothing was restored. */
  function backUp(then: () => void = uncover): void {
    card.hidden = true;
    cover();
    openBackup(document.body, {
      store, storage,
      onClose(isChanged) {
        if (!isChanged) return then();
        back = undefined;
        forgetSaid();
        // There are other children now, or their foxes have changed.
        if (store.children.length > 1) return askWho(false);
        loadFoxes();
        uncover(true);
      },
    });
  }

  // ---------------------------------------------------------------- how the child plays

  function hideCard(): void {
    card.hidden = true;
    wayButton.focus({ preventScroll: true });
  }

  function showWays(): void {
    const way = loadWay(storage);
    card.replaceChildren();
    card.setAttribute("aria-label", TEXTS.way.title);
    addTo(card, "h2", TEXTS.way.title);
    const row = addTo(card, "div", "", "game-choices level-ways");
    for (const one of WAYS) {
      const button = addTo(row, "button");
      button.innerHTML = ICONS[WAY_ICONS[one]];
      addTo(button, "span", TEXTS.way[one]);
      button.setAttribute("aria-pressed", String(one === way));
      button.addEventListener("click", () => choose(one));
    }
    const adult = addTo(card, "section", "", "level-adult");
    addTo(adult, "h3", TEXTS.adult.title);
    for (const what of ["piano", "hands"] as const) {
      addTo(adult, "button", TEXTS.adult[what]).addEventListener("click", () => {
        card.hidden = true;
        sayHello(what, () => uncover());
      });
    }
    addTo(adult, "button", TEXTS.adult.backup).addEventListener("click", () => backUp());
    addTo(card, "div", "", "voice-row").append(createVoiceSwitch(() => speaker.stop()));
    addTo(adult, "a", TEXTS.adult.test).href = "./test.html";
    const close = addTo(card, "button", "", "level-close");
    close.innerHTML = ICONS.close;
    close.setAttribute("aria-label", TEXTS.way.close);
    close.addEventListener("click", hideCard);
    card.hidden = false;
    row.querySelector<HTMLElement>('[aria-pressed="true"]')?.focus();
  }

  function choose(way: Way): void {
    hideCard();
    // Nobody can play at a piano which we do not know.
    if (way === "piano" && loadPiano(storage) === undefined && loadMidi(storage) === undefined) return sayHello("piano", () => uncover());
    saveWay(storage, way);
    back = undefined;
    show();
    placeFox();
  }

  // ---------------------------------------------------------------- all the time

  let isPlanned = false;
  // NOTE: Not in each `requestAnimationFrame`, see `../game/gamepage.ts`.
  function planPicture(): void {
    if (isPlanned) return;
    isPlanned = true;
    window.setTimeout(() => requestAnimationFrame(() => {
      isPlanned = false;
      if (isCovered) return;
      if (card.hidden) speaker.follow(words.text);
      view.show(actor.pictureAt(now(), wantsLessMotion()), foxes, plan?.fox ?? 1);
      planPicture();
    }), REST);
  }

  window.addEventListener("keydown", ({ code, repeat }) => {
    if (code === "Escape" && !repeat && !card.hidden) hideCard();
  });
  // Another day may have begun, or the child has played in another tab.
  document.addEventListener("visibilitychange", () => {
    if (document.hidden || isCovered) return;
    // Or this child was deleted there.
    if (store.isGone) askWho(false);
    else show();
  });
  new ResizeObserver(() => {
    if (!isCovered) show();
  }).observe(place);

  function load(): void {
    card.hidden = true;
    tellWaiting();
    loadSong(world, level).then(
      (loaded) => {
        song = loaded;
        tellWaiting();
        // What comes next, too, so that it is there at the tap.
        const next = nextOf(reachedOf(store.level(name)), loadWay(storage), today());
        const [game] = next === undefined ? [] : SUBLEVELS[indexOf(next)].games;
        loadVoice([...filesFor("level"), ...(game === undefined ? [] : filesForGame(gameOf(game, loaded).rules.kind))]);
        title.textContent = loaded.written.titles[0] ?? "";
        if (!isCovered) show();
      },
      (error: unknown) => {
        console.error(error);
        say("");
        card.replaceChildren();
        addTo(card, "p", fill(TEXTS.failed, { reason: String(error) }));
        addTo(card, "button", TEXTS.tryAgain).addEventListener("click", load);
        card.hidden = false;
        tellWaiting();
      },
    );
  }

  // For as long as the page is open: it holds from tap to tap, and also from one game to the next.
  keepScreenOnWhileUsed();
  show();
  // With one child, or none yet, nobody is asked.
  if (store.children.length > 1) askWho(false);
  else {
    placeFox();
    planPicture();
    loadFoxes();
  }
  load();

  /** The fox of this child. */
  function loadFoxes(): void {
    const { coat } = store.session;
    const mine = ++turn;
    foxes = new Map();
    isFoxComing = true;
    tellWaiting();
    // NOTE: Without the fox, all the rest still works.
    Promise.all(MOVEMENTS.map(async (sprite) => [sprite, await loadFox(sprite, (plan?.fox ?? 1) * devicePixelRatio, coat)] as const)).then(
      (all) => {
        // Another child was faster.
        if (mine !== turn) return;
        foxes = new Map(all);
        isFoxComing = false;
        tellWaiting();
        if (!isCovered) show();
      },
      (error: unknown) => {
        console.error(error);
        if (mine !== turn) return;
        isFoxComing = false;
        tellWaiting();
      },
    );
  }
}
