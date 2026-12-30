// The main screen, which stays on the page while the games open over it: the landscape, the buttons in the corners, the words of the fox and the fox itself. In
// it stands one view: the map (`mappage.ts`), or a level (`../level/levelpage.ts`). Whatever both need is here: who plays, how, the voice, and what is for an
// adult. See docs/WORLDS.md.

import { openBackup } from "../backup/backuppage.ts";
import { addTo } from "../dom.ts";
import { PAINTED } from "../game/coat.ts";
import { FoxActor, type Found } from "../game/foxactor.ts";
import { type FoxPictures, loadFox, wantsLessMotion } from "../game/foxpictures.ts";
import { FoxView } from "../game/foxview.ts";
import { type IconName, ICONS } from "../game/icons.ts";
import type { LandscapeName } from "../game/landscapes.ts";
import { createMeadow, loadLandscape } from "../game/meadow.ts";
import { type Day, dayOf } from "../game/stars.ts";
import { createWaitingSign } from "../game/waiting.ts";
import { loadPiano } from "../hearing/pianostore.ts";
import { openHello, type Way, type What } from "../hello/hellopage.ts";
import { loadMidi } from "../input/midistore.ts";
import { openHome } from "../keep/homepage.ts";
import { needsHomeNote, putHomeNoteAway } from "../keep/keeping.ts";
import { needsWorldNote, putWorldNoteAway } from "../keep/worldnote.ts";
import { LEVELS } from "../music/songs.ts";
import { openParents } from "../parents/parentspage.ts";
import type { SafeStorage } from "../progress/mirror.ts";
import { Sitting } from "../progress/sitting.ts";
import { nameOfLevel, ProgressStore } from "../progress/store.ts";
import { loadWay, saveWay } from "../progress/way.ts";
import { keepScreenOnWhileUsed } from "../screen.ts";
import { startWithTap, TAPS } from "../sound/start.ts";
import { fill, LEVEL_TEXTS as TEXTS, MAP_TEXTS, WHO_TEXTS } from "../texts.ts";
import { filesFor } from "../voice/sentences.ts";
import { createSpeaker, forgetSaid, loadVoice, voiceIsOver } from "../voice/voice.ts";
import { createVoiceSwitch, Words } from "../voice/words.ts";
import { createFox } from "../who/foxes.ts";
import { createSign } from "../who/signs.ts";
import { openWho } from "../who/whopage.ts";
import { whoIs } from "../who/words.ts";
import type { World } from "./worlds.ts";
import "../game/stage.css";
import "../level/level.css";
import "./map.css";

const MOVEMENTS = ["stand", "breathe", "jump", "cheer", "wobble", "run"];
const WAYS = ["piano", "claps", "keys"] as const satisfies readonly Way[];
const WAY_ICONS = { piano: "piano", claps: "clap", keys: "screen" } as const;
/** As in the games. */
const REST = 25;
export const SECONDS_PER_BEAT = 0.6;
/** In seconds: the same words are not said again so soon, unless somebody taps on them. */
const VOICE_RESTS = 20;
/** Of the height of the screen. */
const GROUND = 0.3;
/** In CSS pixels: the head of the fox in the corner, and the largest fox of any view. */
const PORTRAIT = 52;
const LARGEST_FOX = 137;

/** All levels which have a song, by `nameOfLevel`, in their order. */
export const ALL_LEVELS: readonly string[] = LEVELS.map(({ world, level }) => nameOfLevel(world, level));

/** What stands on the main screen. */
export interface View {
  readonly name: "map" | "level" | "notebook";
  /** Its title and what belongs to it, between the buttons in the corners. */
  readonly head: HTMLElement;
  /** Where the fox walks. */
  readonly place: HTMLElement;
  /** Its landscape; it may change from one `draw` to the next. */
  readonly world: World;
  /** The one which the child may see next: it is fetched as soon as its own is there. */
  readonly coming?: World;
  /** What it still loads. */
  readonly waitsFor: "song" | undefined;
  /** In CSS pixels. */
  readonly foxHeight: number;
  /** Draws all anew: after a game, and when the screen has another size. `isFresh`: what was just won may appear with a little show, but only now. */
  draw(isFresh: boolean): void;
  /** Where the fox belongs. `isNew`: another child plays now, or it has just come. */
  placeFox(isNew: boolean): void;
  /** What the keyboard finds first. */
  next(): HTMLElement | undefined;
  /** Escape, and nothing lies over it. */
  leave?(): void;
  /** The child is here, and nothing lies over it: after opening the page, after a game or a card, or when it comes back to the page. */
  arrive?(): void;
}

export interface MainScreenOptions {
  storage: SafeStorage;
  /** Behind the globe. Resolves if the language stays as it is. Without it, there is no globe. */
  chooseLanguage?(): Promise<void>;
  /** An adult wants to open levels: that is on the map. */
  openLevels(): void;
}

export interface MainScreen {
  readonly storage: SafeStorage;
  readonly store: ProgressStore;
  /** How long each child has played without a rest. */
  readonly sitting: Sitting;
  readonly actor: FoxActor;
  readonly card: HTMLElement;
  /** For the picture of the run; `undefined` until it is loaded. */
  readonly running: FoxPictures | undefined;
  readonly isCovered: boolean;
  /** What it shows now. */
  readonly landscape: LandscapeName;
  now(): number;
  today(): Day;
  way(): Way;
  /** Instead of the one before. */
  show(view: View, isNew?: boolean): void;
  /** Draws the view again. */
  draw(): void;
  /** What the fox says; `isAgain`: also if it has just said it. */
  say(line: string, isAgain?: boolean): void;
  /** A game lies over it now. */
  cover(): void;
  uncover(isNew?: boolean): void;
  /** "Hello, piano!" or "Hello, hands!"; `then`: only if they did not simply leave. */
  sayHello(what: What, then: () => void): void;
  /** `isAboutHands`: it was only about claps, which says nothing about whether there is a piano. */
  changeWay(by: Way, isAboutHands: boolean): void;
  /** How do we play? And what is for an adult. */
  showWays(): void;
  hideCard(): void;
  /** Shows these on the card, with a cross. */
  openCard(title: string, ...parts: readonly HTMLElement[]): void;
  /** The same with a phrase of the fox above, which it also says. `onClose`: the child has closed it, and chosen nothing. */
  ask(says: string, parts: readonly HTMLElement[], onClose: () => void): void;
  /** Beside `place`: a place of the view, as one for the fox. */
  spot(find: () => { x: number; y: number } | undefined): Found;
}

export function createMainScreen(parent: HTMLElement, { storage, chooseLanguage, openLevels }: MainScreenOptions): MainScreen & { begin(): void } {
  const store = new ProgressStore(storage);
  const sitting = new Sitting(storage, Date.now, (child, seconds) => {
    // For the page for the parents.
    if (child === store.session.id) store.addPlayed(seconds);
  });
  const now = () => performance.now() / 1000;
  const today = () => dayOf(new Date());
  const way = () => loadWay(storage);
  let view!: View;
  /** A game, "Hello, piano!" or the choice of the child lies over it. */
  let isCovered = false;
  /** That choice, which speaks with our sound. */
  let isAsking = false;

  const element = addTo(parent, "div", "", "game level");
  const meadow = createMeadow(wantsLessMotion);
  element.append(meadow.element);
  const scene = addTo(element, "div", "", "game-scene");
  const corner = (name: string, onTap: () => void) => {
    const button = addTo(scene, "button", "", `level-corner level-${name}`);
    button.addEventListener("click", () => {
      if (!isCovered) onTap();
    });
    return button;
  };
  const wayButton = corner("way", showWays);
  if (chooseLanguage !== undefined) {
    const globe = corner("globe", () => {
      cover();
      void chooseLanguage().then(() => {
        uncover();
        globe.focus({ preventScroll: true });
      });
    });
    globe.innerHTML = ICONS.globe;
    globe.setAttribute("aria-label", TEXTS.language);
  }
  const whoButton = corner("who", () => askWho(true));
  const backButton = corner("back", () => view.leave?.());
  backButton.innerHTML = ICONS.map;
  backButton.setAttribute("aria-label", MAP_TEXTS.back);
  /** Until the song and the fox are here. */
  const waiting = createWaitingSign("song");
  waiting.element.classList.add("level-waiting");
  scene.append(waiting.element);
  let isFoxComing = false;
  function tellWaiting(): void {
    waiting.tell(view.waitsFor ?? "pictures");
    waiting.element.hidden = !(view.waitsFor !== undefined || isFoxComing) || !card.hidden;
  }
  // NOTE: The browser allows no sound before the first tap, and it comes from the child itself. So until then, the loudspeaker beside the words
  // calls for it. A tap anywhere says them; only a tap on a picture goes on to its game at once.
  let context: AudioContext | undefined;
  let endTaps: (() => void) | undefined;
  const speaker = createSpeaker(() => context, { rests: VOICE_RESTS, waits: Infinity });
  const words = new Words("div", "level-words", () => speaker.again(words.text));
  words.isCalling = true;
  scene.append(words.element);
  const note = addTo(scene, "p", "", "level-note level-told");
  /** One line for an adult, with a button and a cross. */
  function createNote(name: string, texts: { note: string; how: string; later: string }, onHow: () => void, onLater: () => void): HTMLElement {
    const line = addTo(scene, "div", "", `level-note level-ask ${name}`);
    addTo(line, "span", texts.note);
    addTo(line, "button", texts.how).addEventListener("click", () => {
      if (!isCovered) onHow();
    });
    const later = addTo(line, "button");
    later.innerHTML = ICONS.close;
    later.setAttribute("aria-label", texts.later);
    later.addEventListener("click", () => {
      onLater();
      draw();
    });
    return line;
  }
  // On an iPhone or iPad, in the browser.
  const homeNote = createNote("level-home", TEXTS.home, showHome, () => putHomeNoteAway(storage, today()));
  const worldNote = createNote("level-won", MAP_TEXTS.won, () => backUp(), () => putWorldNoteAway(storage, store.children, ALL_LEVELS));
  const card = addTo(element, "div", "", "game-card level-card");
  card.setAttribute("role", "dialog");
  card.hidden = true;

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

  // The fox.
  let foxes: ReadonlyMap<string, FoxPictures> = new Map();
  let turn = 0;
  const actor = new FoxActor((where) => (where as Found).find(), (sprite) => foxes.get(sprite)?.sprite, () => view.foxHeight);
  const foxView = new FoxView();
  scene.append(foxView.element);

  // ---------------------------------------------------------------- what is shown

  function show(next: View, isNew = true): void {
    const isFirst = (view as View | undefined) === undefined;
    if (!isFirst) {
      view.head.remove();
      view.place.remove();
      observer.unobserve(view.place);
    }
    view = next;
    element.dataset.view = view.name;
    scene.prepend(view.head, view.place);
    draw(!isFirst);
    view.placeFox(isNew);
    observer.observe(view.place);
    if (!isFirst) view.arrive?.();
  }

  function draw(isFresh = false): void {
    // First, as it takes room from the pictures.
    note.textContent = store.isOutdated ? TEXTS.adult.outdated : !storage.isSafe ? TEXTS.adult.notKept : store.wasDamaged ? TEXTS.adult.damaged : "";
    note.hidden = note.textContent === "";
    homeNote.hidden = !note.hidden || !needsHomeNote(storage, navigator, store.children, today());
    worldNote.hidden = !note.hidden || !homeNote.hidden || view.name !== "map" || !needsWorldNote(storage, store.children, ALL_LEVELS);
    drawWho();
    const by = way();
    wayButton.innerHTML = ICONS[WAY_ICONS[by]];
    wayButton.setAttribute("aria-label", fill(TEXTS.way.now, { way: TEXTS.way[by] }));
    view.draw(isFresh);
    dressMeadow();
    // Then the next step is another level.
    backButton.classList.toggle("level-calls", view.next() === undefined && view.waitsFor === undefined);
    tellWaiting();
  }

  function dressMeadow(): void {
    const { world: { landscape, tint, path }, coming } = view;
    meadow.setHeight(GROUND * element.clientHeight);
    meadow.element.style.setProperty("--tint", tint);
    element.style.setProperty("--path", path);
    void meadow.show(landscape).then(() => coming && loadLandscape(coming.landscape));
  }

  /** Whose progress this is, for whoever sits down and sees another fox than its own. */
  function drawWho(): void {
    const { name: called, coat = PAINTED } = store.session;
    whoButton.replaceChildren(createFox("head", PORTRAIT, coat), createSign(coat.scarf));
    const label = fill(WHO_TEXTS.now, { who: whoIs({ name: called, coat }) });
    whoButton.setAttribute("aria-label", label);
    whoButton.title = label;
  }

  function say(line: string, isAgain = false): void {
    words.text = line;
    if (isAgain) speaker.again(line);
  }

  // ---------------------------------------------------------------- what lies over it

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
    draw(true);
    view.placeFox(isNew);
    planPicture();
    view.next()?.focus({ preventScroll: true });
    view.arrive?.();
  }

  function sayHello(what: What, then: () => void): void {
    cover();
    const { id, coat } = store.session;
    openHello(document.body, {
      what,
      child: id,
      coat,
      landscape: view.world.landscape,
      onClose(by) {
        if (by === undefined) return uncover();
        changeWay(by, what === "hands");
        then();
      },
    });
  }

  function changeWay(by: Way, isAboutHands: boolean): void {
    const isKept = isAboutHands && by === "claps" && way() !== "keys";
    saveWay(storage, isKept ? way() : by);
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
        if (isOther || !isPlaying) forgetSaid();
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
        // Whoever was here has seen it.
        putWorldNoteAway(storage, store.children, ALL_LEVELS);
        if (isChanged) goOnRestored();
        else then();
      },
    });
  }

  /** There are other children now, or their foxes have changed. */
  function goOnRestored(): void {
    forgetSaid();
    if (store.children.length > 1) return askWho(false);
    store.play(store.children[0].id);
    loadFoxes();
    uncover(true);
  }

  function showParents(): void {
    card.hidden = true;
    store.keep();
    const { id } = store.session;
    cover();
    openParents(document.body, {
      storage, child: id, way: way(), today, levels: ALL_LEVELS, chooseLanguage,
      onClose(to) {
        if (to.what === "restored") return goOnRestored();
        // The adult may have looked at another child, but only what belongs to that one goes on with it.
        const child = to.what === "hands" || to.what === "levels" ? to.child : id;
        store.play(child);
        if (child !== id) {
          forgetSaid();
          loadFoxes();
        }
        if (to.what === "piano" || to.what === "hands") return sayHello(to.what, () => uncover(child !== id));
        uncover(child !== id);
        if (to.what === "levels") openLevels();
      },
    });
  }

  // ---------------------------------------------------------------- how the child plays

  /** Of the card which is open. */
  let cardSays = "";
  let onCardClosed: (() => void) | undefined;

  function hideCard(): void {
    if (card.hidden) return;
    card.hidden = true;
    onCardClosed?.();
    draw();
    (view.next() ?? wayButton).focus({ preventScroll: true });
    view.arrive?.();
  }

  /** Shows this on the card, with a cross. */
  function openCard(title: string, ...parts: readonly HTMLElement[]): void {
    cardSays = "";
    onCardClosed = undefined;
    card.setAttribute("aria-label", title);
    card.replaceChildren(...parts);
    const close = addTo(card, "button", "", "level-close");
    close.innerHTML = ICONS.close;
    close.setAttribute("aria-label", TEXTS.way.close);
    close.addEventListener("click", hideCard);
    card.hidden = false;
    tellWaiting();
  }

  function ask(says: string, parts: readonly HTMLElement[], onClose: () => void): void {
    const title = new Words("h2", "level-asks", () => speaker.again(says));
    title.text = says;
    openCard(says, title.element, ...parts);
    cardSays = says;
    onCardClosed = onClose;
  }

  function showWays(): void {
    const by = way();
    const title = document.createElement("h2");
    title.textContent = TEXTS.way.title;
    const row = document.createElement("div");
    row.className = "game-choices level-ways";
    for (const one of WAYS) {
      const button = addTo(row, "button");
      button.innerHTML = ICONS[WAY_ICONS[one] satisfies IconName];
      addTo(button, "span", TEXTS.way[one]);
      button.setAttribute("aria-pressed", String(one === by));
      button.addEventListener("click", () => choose(one));
    }
    const adult = document.createElement("section");
    adult.className = "level-adult";
    addTo(adult, "h3", TEXTS.adult.title);
    for (const what of ["piano", "hands"] as const) {
      addTo(adult, "button", TEXTS.adult[what]).addEventListener("click", () => {
        card.hidden = true;
        sayHello(what, () => uncover());
      });
    }
    addTo(adult, "button", TEXTS.adult.parents).addEventListener("click", showParents);
    addTo(adult, "button", TEXTS.adult.open).addEventListener("click", () => {
      hideCard();
      openLevels();
    });
    addTo(adult, "a", TEXTS.adult.test).href = "./test.html";
    const voice = document.createElement("div");
    voice.className = "voice-row";
    voice.append(createVoiceSwitch(() => speaker.stop()));
    openCard(TEXTS.way.title, title, row, adult, voice);
    row.querySelector<HTMLElement>('[aria-pressed="true"]')?.focus();
  }

  function choose(by: Way): void {
    hideCard();
    // Nobody can play at a piano which we do not know.
    if (by === "piano" && loadPiano(storage) === undefined && loadMidi(storage) === undefined) return sayHello("piano", () => uncover());
    saveWay(storage, by);
    draw();
    view.placeFox(false);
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
      else if (cardSays !== "") speaker.follow(cardSays);
      foxView.show(actor.pictureAt(now(), wantsLessMotion()), foxes, view.foxHeight);
      planPicture();
    }), REST);
  }

  window.addEventListener("keydown", ({ code, repeat }) => {
    if (code !== "Escape" || repeat || isCovered) return;
    if (!card.hidden) hideCard();
    else view.leave?.();
  });
  // Another day may have begun, or the child has played in another tab.
  document.addEventListener("visibilitychange", () => {
    if (document.hidden || isCovered) return;
    // Or this child was deleted there.
    if (store.isGone) askWho(false);
    else {
      draw();
      if (card.hidden) view.arrive?.();
    }
  });
  const observer = new ResizeObserver(() => {
    if (!isCovered) draw();
  });

  /** The fox of this child. */
  function loadFoxes(): void {
    const { coat } = store.session;
    const mine = ++turn;
    foxes = new Map();
    isFoxComing = true;
    const end = () => {
      isFoxComing = false;
      if (isCovered) tellWaiting();
      else draw();
    };
    // NOTE: Without the fox, all the rest still works.
    Promise.all(MOVEMENTS.map(async (sprite) => [sprite, await loadFox(sprite, LARGEST_FOX * devicePixelRatio, coat)] as const)).then(
      (all) => {
        // Another child was faster.
        if (mine !== turn) return;
        foxes = new Map(all);
        end();
      },
      (error: unknown) => {
        console.error(error);
        if (mine === turn) end();
      },
    );
  }

  return {
    storage, store, sitting, actor, card, now, today, way, show, say, cover, uncover, sayHello, changeWay, showWays, hideCard, openCard, ask,
    draw: () => draw(),
    get running() {
      return foxes.get("run");
    },
    get landscape() {
      return view.world.landscape;
    },
    get isCovered() {
      return isCovered;
    },
    spot: (find) => ({
      find() {
        const at = find();
        return at === undefined ? undefined : { x: view.place.offsetLeft + at.x, y: view.place.offsetTop + at.y };
      },
    }),
    /** After the first view is there. */
    begin() {
      // For as long as the page is open: it holds from tap to tap, and also from one game to the next.
      keepScreenOnWhileUsed();
      loadVoice(filesFor("level", "map"));
      // With one child, or none yet, nobody is asked.
      if (store.children.length > 1) return askWho(false);
      planPicture();
      loadFoxes();
      tellWaiting();
      view.arrive?.();
    },
  };
}
