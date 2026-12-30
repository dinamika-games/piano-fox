// Opens a game over the whole screen: loads the fox and the sound, opens the microphone, and ends all of it
// again. It draws about 30 pictures a second, and only while something is going on. What a pause, a
// turned phone and a page in the background mean for the game is in `frame.ts`.

import { addTo } from "../dom.ts";
import { PageClock } from "../input/clock.ts";
import { Keys } from "../input/keys.ts";
import { attachKeys } from "../input/pagekeys.ts";
import { mayUseMidi, MidiKeys } from "../input/midi.ts";
import { CLAP_CERTAINTY } from "../hearing/clapfinder.ts";
import { loadMidi } from "../input/midistore.ts";
import type { Mode, Played } from "../input/played.ts";
import type { Beat } from "../judge/beat.ts";
import { loudnessIn, type Passage } from "../judge/passage.ts";
import { Timekeeper } from "../judge/timekeeper.ts";
import type { Hand } from "../music/abc.ts";
import type { BandNote } from "../music/band.ts";
import { hasClaps } from "../music/song.ts";
import { keepScreenOnWhileUsed } from "../screen.ts";
import { askToTurn, mayAskToTurn } from "../turning.ts";
import { Accompanist } from "../sound/accompanist.ts";
import { ALONG, isBandOn, setBandOn } from "../sound/bandsetting.ts";
import { playKnocks } from "../sound/knock.ts";
import { startSound } from "../sound/start.ts";
import type { Strike } from "../sound/strike.ts";
import { fill, GAME_TEXTS as TEXTS, HELP_TEXTS, HIDE_TEXTS, TROUBLE_OFFER_TEXTS, TROUBLE_TEXTS, VOICE_TEXTS } from "../texts.ts";
import type { Coat } from "./coat.ts";
import { loadFox } from "./foxpictures.ts";
import { gameStorage } from "../hearing/pianostore.ts";
import { loadThings } from "./things.ts";
import { Frame, type Status } from "./frame.ts";
import type { GameKind } from "./game.ts";
import { HeardCorner } from "./heardcorner.ts";
import { Help } from "./help.ts";
import { helpFor } from "./helpsteps.ts";
import { type Part, progressOf, type RulesChoice, rulesOf } from "./rules.ts";
import { openHello, type Way } from "../hello/hellopage.ts";
import { type IconName, ICONS } from "./icons.ts";
import type { LandscapeName } from "./landscapes.ts";
import { type Keeping, keeperOf, type KeptGame } from "./keeping.ts";
import { type GameSound, openGameSound } from "./sound.ts";
import { createScreenKeys } from "./screenkeys.ts";
import { filesForGame } from "../voice/sentences.ts";
import { createSpeaker, loadVoice, voiceIsOver } from "../voice/voice.ts";
import { createVoiceSwitch } from "../voice/words.ts";
import { watchPlayed } from "./watched.ts";
import { PerformanceWatcher } from "./stars.ts";
import { Stage } from "./stage.ts";
import { createWaitingSign } from "./waiting.ts";

export interface GameOptions extends Keeping {
  game: GameKind;
  rules: RulesChoice;
  /** Of the world of this level (`../map/worlds.ts`); otherwise the meadow. */
  landscape?: LandscapeName;
  fingers: boolean;
  /** With the microphone; otherwise only the keys and the screen. */
  listens: boolean;
  /** If `listens`: a digital piano which was connected in "Hello, piano!" is heard instead of the microphone. Not for who claps without a piano. */
  midi?: boolean;
  /** Of the fox of this child. */
  coat?: Coat;
  /** Who plays, for the loudness of its claps: the `id` of its session. */
  child?: string;
  /** From an earlier `keep`. */
  kept?: KeptGame;
  /** In the pause, the child may also begin the whole game anew: it is closed, and has to be opened again without `kept`. */
  onAgain?(): void;
  /** The child now plays in another way than it was opened for, as it chose on the way. */
  onWay?(by: Way): void;
  /** At its end, it closes by itself, as the screen behind it goes on. Otherwise it asks for a tap. */
  closes?: boolean;
  /** `isDone`: it was played to its end. */
  onClose(isDone: boolean): void;
}

/** What each game may show. */
const USUAL_MOVEMENTS = ["stand", "breathe", "jump", "stumble", "cheer"];
/**
 * In milliseconds, between two pictures: about 30 a second. On a phone with 90, the browser alone would need a good part of the
 * processor for them, and that belongs to the hearing (docs/GAMES.md). The fox has only 15 to 24 pictures a second anyway.
 */
const REST = 25;
/** In seconds: less than `LATE` in `frame.ts`, as a digital piano is never heard too late. */
const MOST_BEHIND = 0.95;
/** In seconds: the same words again at every try would only be a noise, see docs/VOICE.md. */
const VOICE_RESTS = 60;
/** In seconds: what comes later than this is not said, as the child has gone on. */
const VOICE_WAITS = 1;
/** In milliseconds: while nothing is drawn, a phrase for a card waits its turn. */
const CARD_WAITS = 100;

/** `element` is that of the stage, on the page until `close`. */
export function openGame(parent: HTMLElement, options: GameOptions): { element: HTMLElement; close(): void } {
  const { game: kind, rules: choice, landscape, fingers, coat, child, kept = {}, onAgain, onWay, closes = false, onClose } = options;
  const isClapped = choice.kind === "clapping" || choice.kind === "woodpecker";
  /** Only in "The mill": the rests are clapped between the keys, by the same child or by somebody beside it. */
  const isMixed = choice.kind === "song" && hasClaps(choice.song);
  /** Nobody is judged, so the microphone stays off. */
  const isListened = choice.kind === "listen";
  const own = "song" in choice ? choice.song : undefined;
  if ("own" in choice) choice.own.open(options.songs);
  if (choice.kind === "reading" && "drawn" in choice) choice.drawn.pace?.open(options.paces);
  const rules = rulesOf(choice, kept.rules);
  const song = own ?? ("song" in rules.next ? rules.next.song : undefined);
  /** What is clapped stands on one line; only in *Fox detective*, it is compared with the tones, so they are there. */
  const rhythm: Hand | undefined = isClapped && song !== undefined && !("cases" in choice) ? ((choice as { hand?: Hand }).hand ?? song.written.hands[0].hand) : undefined;
  // NOTE: A tune with claps is not the whole song, so it brings no star.
  const watcher = (choice.kind === "song" && !isMixed) || choice.kind === "concert" ? new PerformanceWatcher(choice.kind, choice.song, kept.watched) : undefined;
  const clock = new PageClock();
  const keeper = new Timekeeper(kept.time);
  const onKept = keeperOf({ rules, time: keeper, watcher, phrases: song?.phrases.length, progress: kept.progress }, options);
  let sound: GameSound | undefined;
  let frame: Frame | undefined;
  /** Plays along with the child: only in the concert, and only without the microphone, which would take it for the child. */
  let band: Accompanist | undefined;
  /** The phone is held upright, but the notes need its long side. */
  let isTurned = false;
  /** It was only that which paused the game. */
  let isPausedByTurn = false;
  let isClosed = false;
  let hello: { close(): void } | undefined;
  /** The digital piano, if it is the one we hear; without `keys`, the browser does not allow it any more. */
  let midi: { name: string; keys: MidiKeys | undefined } | undefined;
  let mayBeMidi = options.midi === true;
  let isGoneShown = false;
  let drawnAt = -Infinity;
  /** The next picture is planned: by a timer, and then by the browser. */
  let isDrawing = false;
  let timer = 0;
  let nextPicture = 0;

  // Only without the microphone: who sits at a piano needs them not. For the ear, they show which key it is, as no note does.
  const asked = isClapped || isListened ? [] : "drawn" in choice ? choice.drawn.tones : "snowed" in choice ? choice.snowed.keys : "echoes" in choice ? choice.echoes.keys : "unknown" in choice ? choice.unknown.keys : "own" in choice ? choice.tones : ("pieces" in choice ? choice.pieces : song === undefined ? [] : [song]).flatMap(({ phrases }) => phrases.flatMap(({ notes }) => notes.map(({ key }) => key)));
  const helps = helpFor(choice.kind, song, fingers);

  const speaker = createSpeaker(() => sound?.context, { rests: VOICE_RESTS, always: [HIDE_TEXTS.empty], waits: VOICE_WAITS, onSpeak: (spoken) => sound?.air.addVoice(spoken) });
  loadVoice(filesForGame(choice.kind), true);

  const stage = new Stage(parent, {
    landscape,
    song: kind.withoutNotes === true ? undefined : song, fingers, rhythm,
    help: { ...helps, keys: asked },
    track: kind.track,
    room: kind.room,
    upright: kind.upright,
    keepsGround: kind.keepsGround,
    whole: choice.kind === "concert" || isListened || choice.kind === "free",
    moment: () => frame?.moment() ?? { now: clock.now(), isWaiting: false, secondsPerBeat: 0.75 },
    pulse: () => sound?.air.pulse,
    foxHeight: kind.foxHeight,
    again: () => frame?.again(),
    choose: (witness, takes) => frame?.choose(witness, takes),
    sayAgain: () => frame?.sayAgain(),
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
  /** The child wants to see the hands large, so the pause shows them. */
  let looksAtHelp = false;
  const help = new Help(stage, {
    ...helps, song,
    isConcert: choice.kind === "concert",
    onOpen() {
      looksAtHelp = isPlaying();
      frame?.pause();
    },
  });
  stage.listenToHelp(() => help.placed());
  let corner: HeardCorner | undefined;
  /** Whether we would hear something now; the keys of an ear game count also while the game sounds. */
  function listensNow(): boolean {
    if (sound === undefined || isListened || frame === undefined) return false;
    const { status } = frame;
    if (status.is === "late" || (status.is === "playing" && status.part.do === "hear")) return false;
    return ((isEar || choice.kind === "free") && !sound.listens) || !sound.air.isSounding;
  }
  const card = addTo(stage.element, "div", "", "game-card");
  card.setAttribute("role", "dialog");
  // It lies over the card, whatever that says.
  const turn = addTo(stage.element, "div", "", "game-card game-turn");
  addTo(turn, "h2", "↻ 📱");
  addTo(turn, "p", TEXTS.turn);
  const mayTurn = addTo(turn, "button", TEXTS.mayTurn);
  mayTurn.hidden = !mayAskToTurn();
  mayTurn.addEventListener("click", () => {
    // Asked once: whatever the answer is, the browser does not ask again.
    askToTurn().catch(() => {}).finally(() => (mayTurn.hidden = true));
  });

  let cardTitle = "";
  /** Only what the fox says itself has a file; the rest is for an adult. While it is played, the frame tells when it may speak. */
  function sayCard(): void {
    if (!card.hidden && !isTurned && !isPlaying()) speaker.follow(cardTitle);
  }
  const cardTimer = window.setInterval(sayCard, CARD_WAITS);

  function show(title: string, text = "", buttons: readonly (readonly [text: string, onTap: () => void])[] = [], picture?: HTMLElement): void {
    card.replaceChildren();
    card.setAttribute("aria-label", title);
    addTo(card, "h2", title);
    if (text !== "") addTo(card, "p", text);
    if (picture !== undefined) card.append(picture);
    for (const [name, onTap] of buttons) addTo(card, "button", name).addEventListener("click", onTap);
    cardTitle = title;
    card.hidden = false;
    sayCard();
    card.querySelector("button")?.focus();
  }

  /** For whoever cannot read: large pictures side by side, the usual one first. */
  function showChoices(title: string, all: readonly { icon: IconName; text: string; onTap(): void }[]): void {
    show(title);
    const row = addTo(card, "div", "", "game-choices");
    for (const { icon, text, onTap } of all) {
      const button = addTo(row, "button");
      button.innerHTML = ICONS[icon];
      addTo(button, "span", text);
      button.addEventListener("click", onTap);
    }
    row.querySelector("button")?.focus();
  }

  function showPause(): void {
    /** Before the pause itself has words. */
    const canRepeat = speaker.canRepeat;
    showChoices(TEXTS.paused, [
      { icon: "goOn", text: TEXTS.pauses.goOn, onTap: goOn },
      ...(onAgain === undefined ? [] : [{ icon: "again", text: TEXTS.pauses.again, onTap: askAgain } as const]),
      { icon: "level", text: TEXTS.pauses.leave, onTap: () => leave(false) },
    ]);
    const row = addTo(card, "div", "", "voice-row");
    if (canRepeat) {
      const again = addTo(row, "button");
      again.innerHTML = ICONS.says;
      addTo(again, "span", VOICE_TEXTS.again);
      again.addEventListener("click", () => speaker.again());
    }
    row.append(createVoiceSwitch(() => speaker.stop()));
    if (band !== undefined) row.append(createBandSwitch(band));
  }

  /** It shows how it is now, as that of the voice. After the pause, the try begins anew, with the band or without it. */
  function createBandSwitch(one: Accompanist): HTMLButtonElement {
    const button = document.createElement("button");
    button.className = "band-switch";
    const show = () => {
      button.innerHTML = ICONS[one.isOn ? "band" : "noBand"];
      addTo(button, "span", one.isOn ? TEXTS.band.on : TEXTS.band.off);
      button.setAttribute("aria-pressed", String(one.isOn));
    };
    button.addEventListener("click", () => {
      one.isOn = !one.isOn;
      setBandOn(gameStorage(), one.isOn);
      show();
    });
    show();
    return button;
  }

  /** What was won in this game is lost then, so nobody should do it by a slip. */
  function askAgain(): void {
    if ((progressOf(rules, song?.phrases.length)?.won ?? 0) === 0) return beginAgain();
    showChoices(TEXTS.asksAgain, [
      { icon: "goOn", text: TEXTS.pauses.goOn, onTap: goOn },
      { icon: "again", text: TEXTS.pauses.yesAgain, onTap: beginAgain },
    ]);
  }
  function beginAgain(): void {
    close(false);
    onAgain?.();
  }

  function hear(played: Played): void {
    screen.used();
    watchPlayed(clock.now(), played);
    // Over the voice, it may be the voice: then it is better not shown.
    if (!played.isOverVoice) corner?.add(played);
    frame?.add(played);
  }
  const keys = new Keys((timeStamp) => clock.secondsAt(timeStamp), { onPlayed: hear, onChange() {} });
  keys.reach(asked);
  const isEar = choice.kind === "ear";
  /** Also at a piano: without notes, nothing else shows which key is meant. */
  const needsKeys = isEar && song === undefined;
  const screenKeys = asked.length === 0 ? undefined : createScreenKeys(asked, keys);
  const isPianoGone = () => midi !== undefined && midi.keys?.names.includes(midi.name) !== true;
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
  // For clapping, the whole screen is the place to tap; only not its words, which are said again.
  stage.element.addEventListener("pointerdown", (event) => {
    if ((event.target as Element).closest(".words") !== null) return;
    if (!(isClapped || isMixed) || !isPlaying() || (event.target as Element).closest("button, .screen-keys") !== null) return;
    keys.fingerDown(event.pointerId, "clap", event.timeStamp);
    keys.fingerUp(event.pointerId);
  }, { signal });
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) frame?.pause();
  }, { signal });
  const screen = keepScreenOnWhileUsed();

  const observer = new ResizeObserver(() => {
    if (!isClosed && !stage.isFitted) fit();
  });
  observer.observe(stage.element);

  function fit(): void {
    const fits = stage.fit();
    mayTurn.hidden = !mayAskToTurn();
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

  /** The browser may have stopped the sound meanwhile, e.g., for a call. As long as it holds it, the pause stays, and the next tap tries again. */
  function goOn(): void {
    if (sound === undefined) return;
    if (isPianoGone()) return showGone();
    startSound(sound.context).then(() => {
      if (!isClosed && !isTurned && !document.hidden) frame?.resume();
    }, () => {});
  }

  /** Switched off or unplugged. The try was given up, so nothing counts, and it begins again as soon as the piano is there. */
  function showGone(): void {
    isGoneShown = true;
    show(TEXTS.noPiano, TEXTS.noPianoHint, [[TEXTS.connect, sayHello], [TEXTS.withKeys, playByKeys], [TEXTS.leave, () => leave(false)]]);
  }

  /** Something was plugged in or out. That the piano has gone, `draw` sees. */
  function onMidiChange(): void {
    if (!isGoneShown || isPianoGone() || frame?.status.is !== "paused") return;
    isGoneShown = false;
    // If the browser does not let us go on by ourselves.
    showPause();
    goOn();
  }

  /** What the game itself plays: tones, or knocks. */
  function play({ notes, knocks: others = [] }: Passage, beat: Beat, band: readonly BandNote[] = []) {
    const { piano, context } = sound as GameSound;
    // Claps have no pitch: the woodpecker knocks them.
    if (notes.length > 0 && notes.every(({ keys }) => keys === "clap")) return playKnocks(context, notes.map(({ start }) => beat.secondsAt(start)));
    const knocks = [...others, ...notes.filter(({ keys }) => keys === "clap").map(({ start }) => start)];
    /** In seconds from the beginning. */
    const after = (at: number) => beat.secondsAt(at) - beat.start;
    const strikes = notes.flatMap((note): Strike[] => {
      const { keys, start, length } = note;
      const seconds = after(start);
      if (keys === "clap") return [];
      return keys.map((key) => ({ key, seconds, length: after(start + length) - seconds, loudness: loudnessIn(note, key) }));
    });
    const accompaniment = band.map(({ key, start, length, loudness }): Strike => ({ key, seconds: after(start), length: after(start + length) - after(start), loudness }));
    const tones = piano.play([...strikes, ...accompaniment], beat.start);
    if (knocks.length === 0) return tones;
    const knocked = playKnocks(context, knocks.map((at) => tones.start + after(at)));
    return {
      start: tones.start,
      get end() {
        return Math.max(tones.end, knocked.end);
      },
      stop() {
        tones.stop();
        knocked.stop();
      },
    };
  }

  function onStatus(status: Status): void {
    // What we knew before a pause is no sign that anything is late after it.
    if (midi !== undefined && !isDrawn()) frame?.setHeardUntil(undefined);
    pauseButton.hidden = status.is !== "playing" && status.is !== "between";
    if (status.is === "playing") {
      card.hidden = true;
      tellHelp(status.part);
    }
    if (status.is === "paused") {
      if (isPianoGone()) showGone();
      else if (looksAtHelp) show(HELP_TEXTS.title, "", [[TEXTS.goOn, goOn]], help.card());
      else showPause();
      looksAtHelp = false;
    }
    if (status.is === "offer") {
      const { why, canPlay, trouble } = status.offer;
      const isUnsure = why === "not sure";
      show(TEXTS.offer, isUnsure && trouble !== undefined ? TROUBLE_TEXTS[trouble] : "", [
        ...(canPlay ? [[TEXTS.choices.game, () => frame?.answer("game")] as const] : []),
        [TEXTS.choices.again, () => frame?.answer("again")],
        // Perhaps it is another piano, or the child sits elsewhere.
        ...(isUnsure && sound?.listens === true ? [[isClapped ? TROUBLE_OFFER_TEXTS.helloHands : TROUBLE_OFFER_TEXTS.helloPiano, sayHello] as const] : []),
        [TEXTS.choices.break, () => frame?.answer("break")],
      ]);
    }
    // It goes on by itself as soon as it can.
    if (status.is === "late") show(TEXTS.late, TEXTS.lateHint, [[TEXTS.withKeys, playByKeys], [TEXTS.leave, () => leave(false)]], createWaitingSign().element);
    if (status.is === "done") {
      if (closes) return leave(true);
      show(TEXTS.done, "", [[TEXTS.back, () => leave(true)]]);
    }
    if (!isDrawing && isDrawn()) plan(0);
  }

  function tellHelp(part: Part): void {
    // These texts are about the microphone.
    const trouble = sound?.listens === true ? part.trouble : undefined;
    stage.sayBehind(part.do === "ready" ? (midi === undefined ? TEXTS.ready : TEXTS.readyByKey) : trouble !== undefined ? TROUBLE_TEXTS[trouble] : "");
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
    // The game went on to other notes, and those do not fit any more, as in "The fox's own song".
    if (stage.plan?.turn === true && !isTurned) return fit();
    // During a call, the browser holds the sound.
    if (sound?.context.state !== "running") return frame?.pause();
    const isOnlyHeard = frame?.status.is === "playing" && frame.status.part.do === "hear";
    if (isPianoGone() && !isOnlyHeard) return frame?.pause();
    plan(REST);
    clock.sample();
    if (midi !== undefined) {
      // NOTE: If the page itself has just hung, the last strikes still wait behind this picture. All before the last picture were told.
      const now = clock.now();
      frame?.setHeardUntil(Math.max(drawnAt, now - MOST_BEHIND));
      drawnAt = now;
    }
    frame?.update();
  }

  async function load(listens: boolean): Promise<void> {
    const sign = createWaitingSign("pictures");
    show(TEXTS.loading, "", [], sign.element);
    const mode: Mode = isClapped ? "clapping" : "piano";
    const names = [...new Set([...USUAL_MOVEMENTS, ...(kind.movements ?? [])])];
    const stored = listens && mayBeMidi && !isListened ? loadMidi(gameStorage()) : undefined;
    let opened: GameSound;
    let access: MIDIAccess | undefined;
    try {
      const [foxes, ready, allowed] = await Promise.all([
        Promise.all(names.map(async (name) => [name, await loadFox(name, (kind.large?.movements.includes(name) ? 2 : 1) * stage.foxPixels, coat)] as const)),
        openGameSound(listens && !isListened && stored === undefined ? mode : undefined, {
          onPlayed: hear,
          onUnclear(seconds) {
            screen.used();
            corner?.addUnclear(seconds);
            // Where claps are expected between keys, each sound which is no tone may be one: docs/JUDGE.md.
            if (isMixed) frame?.add({ what: "clap", seconds, certainty: CLAP_CERTAINTY, source: "microphone" });
            else frame?.addUnclear(seconds);
          },
          onLost: (from, to) => frame?.addLost(from, to),
          onHeardUntil: (seconds) => frame?.setHeardUntil(seconds),
          onTooSoft: () => rules.setTooSoft(),
          onStep(step) {
            screen.used();
            sign.tell(step);
          },
          onOnset: ({ range, seconds }) => {
            if (range === "keys") frame?.addOnset(seconds);
          },
          onFailure: (error) => fail(error, listens),
        }, child, stored !== undefined).then((one) => {
          // They come beside it, so they are told of only if they take longer.
          sign.tell("pictures");
          return one;
        }),
        stored && mayUseMidi(),
        loadThings(kind.things ?? [], stage.foxSize),
        loadThings(kind.large?.things ?? [], 2 * stage.foxSize),
      ]);
      stage.setFoxes(new Map(foxes));
      opened = ready;
      access = allowed;
    } catch (error) {
      if (!isClosed) fail(error instanceof Error ? error : new Error(String(error)), listens);
      return;
    }
    // What the fox still says on the screen before, the microphone would take for keys.
    await voiceIsOver();
    if (isClosed) return opened.close();
    sound = opened;
    if (opened.delay !== undefined) keeper.remindOfDevice(opened.delay);
    if (stored !== undefined) {
      const own = access && new MidiKeys(access, (timeStamp) => clock.secondsAt(timeStamp), {
        onPlayed(played) {
          if (isPlaying()) hear(played);
        },
        onChange: onMidiChange,
      }, stored.shift);
      midi = { name: stored.name, keys: own };
    }
    stage.isByMidi = midi !== undefined;
    stage.showKeys((opened.listens || midi !== undefined) && !needsKeys ? undefined : screenKeys);
    corner = new HeardCorner({ by: opened.listens ? "microphone" : midi !== undefined ? "keys" : isClapped ? "claps" : "keys", now: () => clock.now(), listens: listensNow });
    stage.heard.replaceChildren(corner.element);
    clock.follow(opened.context);
    if (choice.kind === "concert" && !opened.listens) {
      band = new Accompanist((notes, seconds, beat) => opened.piano.play(notes.map(({ key, length, loudness = 1 }) => ({ key, seconds: 0, length: length * beat, loudness: ALONG * loudness })), seconds));
      band.isOn = isBandOn(gameStorage());
    }
    frame = new Frame({
      rules, keeper,
      air: opened.air,
      games: [stage, help, game, corner, ...(watcher === undefined ? [] : [watcher])],
      now: () => clock.now(),
      sound: play,
      along: band && { band, soundsKeys: midi === undefined },
      voice: {
        get isBusy() {
          return speaker.isBusy;
        },
        speak: (until) => speaker.follow(stage.shownText, until),
        again: (until) => speaker.again(stage.shownText, until),
        stop: () => speaker.stop(),
      },
      written: song?.written,
      onStatus,
      onChange(change) {
        opened.keepDelay();
        onKept(change);
      },
    });
    // Until the first report, the microphone has told nothing.
    if (opened.listens) frame.setHeardUntil(-Infinity);
    if (!isTurned) offerStart();
  }

  function offerStart(): void {
    // NOTE: Most often the tap which opened the game has already allowed the sound.
    if (sound?.context.state === "running") return begin();
    show(TEXTS.begin, "", [[TEXTS.start, () => sound === undefined ? undefined : void startSound(sound.context).then(begin, () => {})]]);
  }

  function begin(): void {
    if (isClosed) return;
    card.hidden = true;
    frame?.start();
    // The child has gone elsewhere while it was loading.
    if (document.hidden) frame?.pause();
  }

  /** The phrase of the card is finished, as the child has only tapped on. */
  function endSound(): void {
    frame?.pause(false);
    speaker.leave();
    if (sound !== undefined) void voiceIsOver().then(sound.close);
    sound = undefined;
    midi?.keys?.stop();
    midi = undefined;
    isGoneShown = false;
    frame = undefined;
    band = undefined;
  }

  /** "Hello, piano!" or "Hello, hands!" once more, and then back to the same place. */
  function sayHello(): void {
    frame?.answer("again");
    const isAboutMidi = midi !== undefined;
    endSound();
    hello = openHello(parent, {
      what: isClapped && !isAboutMidi ? "hands" : "piano",
      coat,
      child,
      landscape,
      onClose(by) {
        hello = undefined;
        if (by !== undefined) {
          mayBeMidi = by === "piano";
          onWay?.(by);
        }
        // The screen behind it knows what can be played without a piano.
        if (by === "claps" && !isClapped && onWay !== undefined) return leave(false);
        // Only by clapping, nobody can play this one.
        void load(by === undefined || by === "piano" || (by === "claps" && isClapped));
      },
    });
  }

  /** The place is kept in `rules`, so the same goes on. */
  function playByKeys(): void {
    endSound();
    onWay?.("keys");
    void load(false);
  }

  function fail(error: Error, listened: boolean): void {
    console.error(error);
    endSound();
    const again = (listens: boolean) => () => void load(listens);
    show(fill(listened ? TEXTS.noMicrophone : TEXTS.failed, { reason: error.message }), "", [
      [TEXTS.tryAgain, again(listened)],
      ...(listened ? [[TEXTS.withKeys, playByKeys] as const] : []),
      [TEXTS.leave, () => leave(false)],
    ]);
  }

  /** `hushes`: the child leaves in the midst of it. Otherwise, the fox finishes its phrase over the next screen. */
  function close(hushes = true): void {
    if (isClosed) return;
    isClosed = true;
    clearTimeout(timer);
    cancelAnimationFrame(nextPicture);
    observer.disconnect();
    clearInterval(cardTimer);
    hello?.close();
    if (hushes) speaker.stop();
    else speaker.leave();
    ended.abort();
    endKeys();
    screen.stop();
    midi?.keys?.stop();
    if (frame === undefined) stage.end();
    else frame.stop(hushes);
    if (sound !== undefined) void voiceIsOver().then(sound.close);
  }
  const leave = (isDone: boolean) => {
    close(!isDone);
    onClose(isDone);
  };

  isTurned = stage.plan?.turn ?? false;
  void load(options.listens);
  return { element: stage.element, close };
}
