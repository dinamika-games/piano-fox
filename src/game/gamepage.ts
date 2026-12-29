// Opens a game over the whole screen: loads the fox and the sound, opens the microphone, and ends all of it
// again. It draws about 30 pictures a second, and only while something is going on. What a pause, a
// turned phone and a page in the background mean for the game is in `frame.ts`.

import { addTo } from "../dom.ts";
import { PageClock } from "../input/clock.ts";
import { Keys } from "../input/keys.ts";
import { attachKeys } from "../input/pagekeys.ts";
import type { Mode } from "../input/played.ts";
import type { Beat } from "../judge/beat.ts";
import type { Passage } from "../judge/passage.ts";
import type { RepetitionState } from "../judge/repetition.ts";
import { Timekeeper, type TimekeeperState } from "../judge/timekeeper.ts";
import type { Hand } from "../music/abc.ts";
import type { BandNote } from "../music/band.ts";
import { keepScreenOn } from "../screen.ts";
import type { Strike } from "../sound/strike.ts";
import { fill, GAME_TEXTS as TEXTS, noteName, TROUBLE_OFFER_TEXTS, TROUBLE_TEXTS } from "../texts.ts";
import type { Coat } from "./coat.ts";
import { loadFox } from "./foxpictures.ts";
import { loadThings } from "./things.ts";
import { Frame, type Status } from "./frame.ts";
import type { GameKind } from "./game.ts";
import { type Part, type RulesChoice, rulesOf } from "./rules.ts";
import { type GameSound, openGameSound } from "./sound.ts";
import { createScreenKeys } from "./screenkeys.ts";
import { type Performance, PerformanceWatcher } from "./stars.ts";
import { Stage } from "./stage.ts";

/** Plain data, to be kept with the session of the child. */
export interface KeptGame {
  rules?: unknown;
  time?: Partial<TimekeeperState>;
  /** For the stars. */
  watched?: unknown;
}

export interface GameOptions {
  game: GameKind;
  rules: RulesChoice;
  fingers: boolean;
  /** With the microphone; otherwise only the keys and the screen. */
  listens: boolean;
  coat?: Coat;
  /** From an earlier `keep`. */
  kept?: KeptGame;
  /** After each change, so that the child goes on at the same place whenever the page is closed. */
  keep?(state: KeptGame): void;
  /** A song or the concert is won. It comes before the band plays, so nothing is lost if the child leaves then. For `starsAfter`. */
  onWon?(performance: Performance): void;
  /** `isDone`: it was played to its end. */
  onClose(isDone: boolean): void;
}

/** What each game may show. */
const USUAL_MOVEMENTS = ["stand", "breathe", "jump", "stumble", "cheer"];
/** Until the woodpecker has a sound of its own, it knocks on this key. */
const KNOCK_KEY = 67;
/**
 * In milliseconds, between two pictures: about 30 a second. On a phone with 90, the browser alone would need a good part of the
 * processor for them, and that belongs to the hearing (docs/GAMES.md). The fox has only 15 to 24 pictures a second anyway.
 */
const REST = 25;

/** `element` is that of the stage, on the page until `close`. */
export function openGame(parent: HTMLElement, options: GameOptions): { element: HTMLElement; close(): void } {
  const { game: kind, rules: choice, fingers, coat, kept = {}, keep, onWon, onClose } = options;
  const isClapped = choice.kind === "clapping" || choice.kind === "woodpecker";
  /** Nobody is judged, so the microphone stays off. */
  const isListened = choice.kind === "listen";
  const own = "song" in choice ? choice.song : undefined;
  const rules = rulesOf(choice, kept.rules);
  const song = own ?? ("song" in rules.next ? rules.next.song : undefined);
  const rhythm: Hand | undefined = isClapped && song !== undefined ? ((choice as { hand?: Hand }).hand ?? song.written.hands[0].hand) : undefined;
  const watcher = choice.kind === "song" || choice.kind === "concert" ? new PerformanceWatcher(choice.kind, choice.song, kept.watched) : undefined;
  const clock = new PageClock();
  const keeper = new Timekeeper(kept.time);
  let sound: GameSound | undefined;
  let frame: Frame | undefined;
  /** The phone is held upright, but the notes need its long side. */
  let isTurned = false;
  /** It was only that which paused the game. */
  let isPausedByTurn = false;
  let isClosed = false;
  /** The next picture is planned: by a timer, and then by the browser. */
  let isDrawing = false;
  let timer = 0;
  let nextPicture = 0;

  const stage = new Stage(parent, {
    song, fingers, rhythm,
    track: kind.track,
    room: kind.room,
    upright: kind.upright,
    whole: choice.kind === "concert" || isListened,
    moment: () => frame?.moment() ?? { now: clock.now(), isWaiting: false, secondsPerBeat: 0.75 },
    pulse: () => sound?.air.pulse,
    foxHeight: kind.foxHeight,
    again: () => frame?.again(),
    press(key, { pointerId, timeStamp }) {
      if (!isPlaying()) return;
      keys.fingerDown(pointerId, key, timeStamp);
      keys.fingerUp(pointerId);
    },
  });
  stage.fit();
  const game = kind.make(stage);
  stage.listenToPlaces(() => game.placed?.());

  const pauseButton = addTo(stage.buttons, "button", "❚❚");
  pauseButton.setAttribute("aria-label", TEXTS.pause);
  pauseButton.addEventListener("click", () => frame?.pause());
  const card = addTo(stage.element, "div", "", "game-card");
  card.setAttribute("role", "dialog");
  // It lies over the card, whatever that says.
  const turn = addTo(stage.element, "div", "", "game-card game-turn");
  addTo(turn, "h2", "↻ 📱");
  addTo(turn, "p", TEXTS.turn);

  function show(title: string, text = "", buttons: readonly (readonly [text: string, onTap: () => void])[] = []): void {
    card.replaceChildren();
    card.setAttribute("aria-label", title);
    addTo(card, "h2", title);
    if (text !== "") addTo(card, "p", text);
    for (const [name, onTap] of buttons) addTo(card, "button", name).addEventListener("click", onTap);
    card.hidden = false;
    card.querySelector("button")?.focus();
  }

  const keys = new Keys((timeStamp) => clock.secondsAt(timeStamp), { onPlayed: (played) => frame?.add(played), onChange() {} });
  const isEar = choice.kind === "ear";
  // Only without the microphone: who sits at a piano needs them not. For the ear, they show which key it is, as no note does.
  const asked = "drawn" in choice ? choice.drawn.tones : (song?.phrases.flatMap(({ notes }) => notes.map(({ key }) => key)) ?? []);
  const screenKeys = isClapped || isListened || asked.length === 0 ? undefined : createScreenKeys(asked, keys);
  const isPlaying = () => frame?.status.is === "playing" || frame?.status.is === "between";
  const isDrawn = () => isPlaying() || frame?.status.is === "late";
  const endKeys = attachKeys(keys, isPlaying);
  const ended = new AbortController();
  const { signal } = ended;
  window.addEventListener("keydown", ({ code, repeat }) => {
    if (repeat || code !== "Escape") return;
    if (isPlaying()) frame?.pause();
    else if (frame?.status.is === "paused" && !isTurned) goOn();
  }, { signal });
  // For clapping, the whole screen is the place to tap.
  stage.element.addEventListener("pointerdown", (event) => {
    if (!isClapped || !isPlaying() || (event.target as Element).closest("button") !== null) return;
    keys.fingerDown(event.pointerId, "clap", event.timeStamp);
    keys.fingerUp(event.pointerId);
  }, { signal });
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) frame?.pause();
  }, { signal });
  const letScreenOff = keepScreenOn();

  const observer = new ResizeObserver(() => {
    if (!isClosed && !stage.isFitted) fit();
  });
  observer.observe(stage.element);

  function fit(): void {
    const fits = stage.fit();
    if (!fits && !isTurned) {
      isTurned = true;
      isPausedByTurn = isPlaying();
      frame?.pause();
    } else if (fits && isTurned) {
      isTurned = false;
      if (frame?.status.is === "waiting") offerStart();
      else if (isPausedByTurn) goOn();
    }
    frame?.draw();
  }

  /** The browser may have stopped the sound meanwhile, e.g., for a call. */
  function goOn(): void {
    void sound?.context.resume().then(() => {
      if (!isClosed && !isTurned) frame?.resume();
    }, () => {});
  }

  /** What the game itself plays: tones, or knocks. */
  function play({ notes }: Passage, beat: Beat, band: readonly BandNote[] = []) {
    const { piano } = sound as GameSound;
    const strikes = notes.flatMap(({ keys, start, length }): Strike[] => {
      const seconds = start * beat.length;
      if (keys === "clap") return [{ key: KNOCK_KEY, seconds, length: Math.min(0.2, (length * beat.length) / 2) }];
      return keys.map((key) => ({ key, seconds, length: length * beat.length }));
    });
    const others = band.map(({ key, start, length }): Strike => ({ key, seconds: start * beat.length, length: length * beat.length }));
    return piano.play([...strikes, ...others], beat.start);
  }

  function onStatus(status: Status): void {
    pauseButton.hidden = status.is !== "playing" && status.is !== "between";
    if (status.is === "playing") {
      card.hidden = true;
      tellHelp(status.part);
    }
    if (status.is === "paused") show(TEXTS.paused, "", [[TEXTS.goOn, goOn], [TEXTS.leave, () => leave(false)]]);
    if (status.is === "offer") {
      const { why, canPlay, trouble } = status.offer;
      const isUnsure = why === "not sure";
      const texts = isUnsure && trouble !== undefined ? TROUBLE_TEXTS[trouble] : "";
      show(isUnsure ? TROUBLE_OFFER_TEXTS.title : TEXTS.offer, texts, [
        ...(canPlay ? [[TEXTS.choices.game, () => frame?.answer("game")] as const] : []),
        [TEXTS.choices.again, () => frame?.answer("again")],
        [TEXTS.choices.break, () => frame?.answer("break")],
      ]);
    }
    // It goes on by itself as soon as it can.
    if (status.is === "late") show(TEXTS.late, TEXTS.lateHint, [[TEXTS.withKeys, () => reload(false)], [TEXTS.leave, () => leave(false)]]);
    if (status.is === "done") show(TEXTS.done, "", [[TEXTS.back, () => leave(true)]]);
    if (!isDrawing && isDrawn()) plan(0);
  }

  /** For the ear, the names of the keys would be the answer. NOTE: Provisional: the keyboard picture is a later task, and shall come into `stage.help`. */
  function tellHelp(part: Part): void {
    const names = part.passage.notes.flatMap(({ keys }) => (keys === "clap" ? [] : keys)).map(noteName);
    // These texts are about the microphone.
    const trouble = sound?.listens === true ? part.trouble : undefined;
    stage.sayBehind(part.do === "ready" ? TEXTS.ready : trouble !== undefined ? TROUBLE_TEXTS[trouble] : part.showKeys && !isEar ? fill(TEXTS.showKeys, { keys: [...new Set(names)].join(" ") }) : "");
  }

  /** NOTE: Only while it is played. In a pause, and while the child reads a question, the processor rests. */
  function plan(milliseconds: number): void {
    isDrawing = true;
    // NOTE: Not in each `requestAnimationFrame`, as already the empty ones cost something.
    timer = window.setTimeout(() => (nextPicture = requestAnimationFrame(draw)), milliseconds);
  }
  function draw(): void {
    isDrawing = false;
    if (!isDrawn()) return;
    // During a call, the browser holds the sound.
    if (sound?.context.state !== "running") return frame?.pause();
    plan(REST);
    clock.sample();
    frame?.update();
  }

  async function load(listens: boolean): Promise<void> {
    show(TEXTS.loading);
    const mode: Mode = isClapped ? "clapping" : "piano";
    const names = [...new Set([...USUAL_MOVEMENTS, ...(kind.movements ?? [])])];
    let opened: GameSound;
    try {
      const [foxes, ready] = await Promise.all([
        Promise.all(names.map(async (name) => [name, await loadFox(name, (kind.large?.movements.includes(name) ? 2 : 1) * stage.foxPixels, coat)] as const)),
        openGameSound(listens && !isListened ? mode : undefined, {
          onPlayed: (played) => frame?.add(played),
          onUnclear: (seconds) => frame?.addUnclear(seconds),
          onLost: (from, to) => frame?.addLost(from, to),
          onHeardUntil: (seconds) => frame?.setHeardUntil(seconds),
          onTooSoft: () => rules.setTooSoft(),
          onOnset: ({ range, seconds }) => {
            if (range === "keys") frame?.addOnset(seconds);
          },
          onFailure: (error) => fail(error, listens),
        }),
        loadThings(kind.things ?? [], stage.foxSize),
        loadThings(kind.large?.things ?? [], 2 * stage.foxSize),
      ]);
      stage.setFoxes(new Map(foxes));
      opened = ready;
    } catch (error) {
      if (!isClosed) fail(error instanceof Error ? error : new Error(String(error)), listens);
      return;
    }
    if (isClosed) return opened.close();
    sound = opened;
    stage.showKeys(opened.listens && !isEar ? undefined : screenKeys);
    clock.follow(opened.context);
    frame = new Frame({
      rules, keeper,
      air: opened.air,
      games: watcher === undefined ? [stage, game] : [stage, game, watcher],
      now: () => clock.now(),
      sound: play,
      written: song?.written,
      onStatus,
      onChange(change) {
        keep?.({ rules: rules.state, time: keeper.state, watched: watcher?.state });
        if (change === "all won" && watcher !== undefined) onWon?.(watcher.resultOf((rules.state as RepetitionState).finished));
      },
    });
    // Until the first report, the microphone has told nothing.
    if (opened.listens) frame.setHeardUntil(-Infinity);
    if (!isTurned) offerStart();
  }

  function offerStart(): void {
    // NOTE: Most often the tap which opened the game has already allowed the sound.
    if (sound?.context.state === "running") return begin();
    show(TEXTS.start.slice(2), TEXTS.startHint, [[TEXTS.start, () => sound?.context.resume().then(begin, () => {})]]);
  }

  function begin(): void {
    if (isClosed) return;
    card.hidden = true;
    frame?.start();
  }

  function endSound(): void {
    frame?.pause();
    sound?.close();
    sound = undefined;
    frame = undefined;
  }

  /** The place is kept in `rules`, so the same goes on with another way to play. */
  function reload(listens: boolean): void {
    endSound();
    void load(listens);
  }

  function fail(error: Error, listened: boolean): void {
    console.error(error);
    endSound();
    const again = (listens: boolean) => () => void load(listens);
    show(fill(listened ? TEXTS.noMicrophone : TEXTS.failed, { reason: error.message }), "", [
      [TEXTS.tryAgain, again(listened)],
      ...(listened ? [[TEXTS.withKeys, again(false)] as const] : []),
      [TEXTS.leave, () => leave(false)],
    ]);
  }

  function close(): void {
    if (isClosed) return;
    isClosed = true;
    clearTimeout(timer);
    cancelAnimationFrame(nextPicture);
    observer.disconnect();
    ended.abort();
    endKeys();
    letScreenOff();
    if (frame === undefined) stage.end();
    else frame.stop();
    sound?.close();
  }
  const leave = (isDone: boolean) => {
    close();
    onClose(isDone);
  };

  isTurned = stage.plan?.turn ?? false;
  void load(options.listens);
  return { element: stage.element, close };
}
