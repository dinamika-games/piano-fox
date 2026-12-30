// "Fox detective, case 5: the unknown song" (DESIGN.md, section 3): only the notes are there. The child plays them, hears them once as a whole, and then
// finds the picture which belongs to the song: a tap plays the song of a picture, and the tick takes it. Which songs: `unknowntunes.ts`; their pictures:
// `tunepictures.ts`; what all cases have in common: `detective.ts`; when a song is found: `../judge/unknownsongs.ts`.

import type { Found } from "../game/foxactor.ts";
import { wantsLessMotion } from "../game/foxpictures.ts";
import type { Game, GameKind } from "../game/game.ts";
import type { Part } from "../game/rules.ts";
import { shape } from "../game/shape.ts";
import type { Stage } from "../game/stage.ts";
import { createThing } from "../game/things.ts";
import type { Beat } from "../judge/beat.ts";
import { distanceOf } from "../judge/distance.ts";
import type { Expected, Passage } from "../judge/passage.ts";
import { fill, HIDE_TEXTS, OWN_TEXTS, SAYS } from "../texts.ts";
import { BADGE, Detective, layer, type Place, THIEF_BOX, THIEF_PICTURE, WITNESSES } from "./detective.ts";
import { drawingOf, isTunePicture, TUNE_PICTURES, UNKNOWN } from "./tunepictures.ts";
import { PICTURES } from "./unknowntunes.ts";
import "./unknownsong.css";

export const UNKNOWN_SONG_SAYS = { turn: SAYS.turn, tap: SAYS.tap, found: SAYS.found, all: SAYS.all };
const TEXTS = UNKNOWN_SONG_SAYS;

/** As in case 1: from the left end of the staff, the fox waits on the clef. */
const START = 1.7;
/** In CSS pixels: the unknown picture in the bar at the top; and those to choose from, on the meadow, where no keys are then. */
const BUTTON = 44;
const LARGEST = 150;
const GAP = 6;
/** They stand so far apart, in their own width, and the tick takes the place of a fourth one. */
const APART = 1.22;
const LARGEST_TICK = 76;
/** In seconds. */
const WRONG = 2;
const GOES = 2.4;
/** At the very end: when all come together, when the thieves take off their masks, and how long one sees it. */
const TOGETHER = 2.3;
const UNMASKED = 1.1;
const GLAD = 5.4;

export const unknownSong: GameKind = {
  rules: "ear",
  movements: ["wobble", "listen", "detective"],
  things: WITNESSES,
  large: { movements: ["cheer"], things: WITNESSES },
  // NOTE: Not `upright`: a few songs begin with an upbeat and do not fit there, and nobody shall have to turn the phone in the midst of the game.
  keepsGround: true,
  make,
};

function make(stage: Stage): Game {
  const { fox, before } = stage;
  const detective = new Detective(stage, undefined, false);
  const line = layer("tunes-cards");
  /** The picture which the song has lost. A tap plays the song once more, but never before the child has played it. */
  const lost = document.createElement("button");
  lost.className = "case-witness tunes-card tunes-lost";
  lost.setAttribute("aria-label", HIDE_TEXTS.again);
  lost.addEventListener("click", () => tap());
  // NOTE: Their names only count them, as a name of what is to be seen would tell a screen reader the song.
  const cards = Array.from({ length: PICTURES }, (_, i) => {
    const card = document.createElement("button");
    card.className = "case-witness tunes-card tunes-choice";
    card.setAttribute("aria-label", fill(OWN_TEXTS.older, { number: i + 1 }));
    card.addEventListener("click", () => tap(i));
    return card;
  });
  const take = document.createElement("button");
  take.className = "case-witness tunes-take";
  take.setAttribute("aria-label", TEXTS.found);
  take.innerHTML = TICK;
  take.addEventListener("click", () => {
    const now = part?.witnesses?.now;
    if (now !== undefined) tap(now, true);
  });
  line.append(lost, ...cards, take);
  before.append(line);
  let part: Part | undefined;
  let notes: readonly Expected[] = [];
  /** The note to be played now. */
  let asked: Expected | undefined;
  let isSounding = false;
  let isSolved = false;
  /** One sees what came of the answer, and nothing can be tapped. */
  let isAnswered = false;
  /** The short break after a song. What is tapped then comes right after it, as a child often taps just when the song ends. */
  let isBreak = false;
  let tapped: (() => void) | undefined;
  /** What was said for this song already. */
  let hasAsked = false;
  let hasTold = false;
  let feast: HTMLElement | undefined;

  function tap(picture?: number, takes?: boolean): void {
    const choose = () => stage.choose(picture, takes);
    if (isBreak) tapped = choose;
    else choose();
  }

  const start: Found = {
    find() {
      const first = notes.flatMap((note) => stage.lineOf(note) ?? []).at(0);
      return first && { x: first.left + START * first.lineDistance, y: Math.max(first.clef, (stage.plan?.bar ?? 0) + 0.9 * stage.foxSize) };
    },
  };

  function place(): void {
    const { width, height } = stage.size;
    const ground = stage.plan?.ground ?? 0;
    const size = Math.max(BUTTON, Math.min(LARGEST, 0.94 * ground, width / (APART * (PICTURES + 1))));
    const step = APART * size;
    const left = (width - PICTURES * step - size) / 2;
    const top = height - size - 3;
    const put = (element: HTMLElement, x: number, y: number, size: number) => Object.assign(element.style, { left: `${x}px`, top: `${y}px`, width: `${size}px`, height: `${size}px` });
    for (const [i, card] of cards.entries()) put(card, left + i * step, top, size);
    const tick = Math.min(LARGEST_TICK, size);
    put(take, left + PICTURES * step + (size - tick) / 2, top + (size - tick) / 2, tick);
    const atTop = detective.seatsFrom - BUTTON - GAP;
    put(lost, atTop, 2, BUTTON);
    stage.element.style.setProperty("--case-right", `${width - atTop + 6}px`);
    show();
  }

  function draw(): void {
    const { names = [] } = part?.pictures ?? {};
    for (const [i, card] of cards.entries()) card.innerHTML = `${pictureOf(names[i])}${BADGE}${MASK}${TICK}`;
    lost.innerHTML = `${drawingOf(UNKNOWN)}${BADGE}`;
  }

  function show(): void {
    const { left = [], now, truth } = part?.witnesses ?? {};
    // NOTE: Before the child has played, nobody shall guess by the pictures.
    line.classList.toggle("tunes-hidden", part?.witnesses === undefined);
    lost.disabled = part?.witnesses === undefined || isAnswered;
    lost.classList.toggle("tunes-speaks", isSounding && now === undefined);
    for (const [i, card] of cards.entries()) {
      const isGone = !left.includes(i);
      card.disabled = isGone || isAnswered;
      card.classList.toggle("tunes-gone", isGone);
      card.classList.toggle("tunes-front", now === i);
      card.classList.toggle("tunes-speaks", isSounding && now === i);
      card.classList.toggle("tunes-asks", part?.do === "choose" && now === undefined && !isGone && !isAnswered);
      card.classList.toggle("tunes-true", isSolved && truth === i);
    }
    take.disabled = now === undefined || isAnswered;
    take.classList.toggle("tunes-calls", !take.disabled && !isSounding);
  }

  /** The middle of this picture. */
  function middleOf(i: number): Place {
    const { offsetLeft: x, offsetTop: y, offsetWidth: size } = cards[i];
    return { x: x + size / 2, y: y + size / 2 };
  }

  /** Where the tone would stand if it was written there: between the notes as it sounds between them, and as high as it sounds. */
  function placeOfSound({ start: beat, keys }: Expected): Place | undefined {
    const note = notes.filter(({ start }) => start <= beat + 1e-6).at(-1) ?? notes[0];
    const place = stage.placeOf(note);
    if (place === undefined || keys === "clap") return undefined;
    const next = notes.at(note.index + 1);
    const [to, line, nextLine] = [next && stage.placeOf(next), stage.lineOf(note), next && stage.lineOf(next)];
    const isBeside = next !== undefined && to !== undefined && line?.top === nextLine?.top;
    const { x, y, lineDistance: d } = place;
    const right = isBeside ? to.x : Math.min(line?.right ?? x, stage.size.width) - d;
    const until = (isBeside ? next.start : (part?.passage.length ?? 0)) - note.start;
    const played = keys.map((what) => ({ what, seconds: 0, certainty: 1, source: "screen" as const }));
    const steps = distanceOf({ result: "wrong", note, played, seconds: 0 }, part?.song?.written)?.steps ?? 0;
    return { x: x + ((right - x) * Math.max(0, beat - note.start)) / Math.max(until, 1e-6), y: y + (steps * d) / 2 };
  }

  function sounds(passage: Passage, beat: Beat): void {
    isSounding = true;
    show();
    const then = () => {
      isSounding = false;
      show();
    };
    // What the child has played: the fox dances over it.
    if (part?.witnesses?.now === undefined) {
      fox.jumpAlong(passage, beat);
      return detective.testify(passage.notes, beat, passage.length, { then });
    }
    // NOTE: The songs are not equally long, and the glass stays with the notes.
    if (part.clues !== 1) return detective.testify(notes, beat, passage.length, { then });
    const { length } = part.passage;
    const heard = passage.notes.filter((note) => note.start < length - 1e-6);
    const written = heard.map((note, index) => ({ ...(notes.filter(({ start }) => start <= note.start + 1e-6).at(-1) ?? notes[0]), start: note.start, index }));
    detective.testify(written, beat, passage.length, { heights: ({ index }) => [placeOfSound(heard[index]) ?? []].flat(), then });
  }

  /** All songs have their pictures again. The thieves take off their masks: they are only tones, and wanted to be in a song, too. */
  function celebrate(names: readonly string[]): void {
    const { width, height } = stage.size;
    const size = Math.min(0.3 * height, 0.24 * width);
    const y = height - Math.max(6, 0.35 * (stage.plan?.ground ?? 0));
    stage.element.classList.add("tunes-over");
    stage.growFox(size);
    fox.stand({ find: () => ({ x: 0.5 * stage.size.width, y: stage.size.height - Math.max(6, 0.35 * (stage.plan?.ground ?? 0)) }) });
    fox.act("cheer", !wantsLessMotion());
    const all = (feast = layer("tunes-feast"));
    const card = Math.min(0.25 * width, 0.27 * height, 170);
    const top = (stage.plan?.bar ?? 0) + 0.04 * height;
    const xOf = (i: number) => width * (0.5 + (i - (names.length - 1) / 2) * 0.29);
    const string = shape("svg", { class: "tunes-string", width, height });
    string.append(shape("path", { d: `M0 ${top}Q${width / 2} ${top + 0.09 * height} ${width} ${top}` }));
    all.append(string);
    for (const [i, name] of names.entries()) {
      const element = layer("tunes-card tunes-hangs");
      element.innerHTML = pictureOf(name);
      const x = xOf(i);
      // On the string.
      const sinks = 0.18 * height * (x / width) * (1 - x / width);
      Object.assign(element.style, { left: `${x - card / 2}px`, top: `${top + sinks - 4}px`, width: `${card}px`, height: `${card}px` });
      all.append(element);
    }
    // The animals outside, and beside the fox the three tones.
    for (const [i, name] of WITNESSES.entries()) all.append(createThing(name, { x: [0.07, 0.2, 0.93][i] * width, y }, size, "tunes-friend", size));
    const tone = 0.42 * size;
    for (const [i, x] of [0.33, 0.67, 0.8].entries()) {
      const svg = shape("svg", { class: "tunes-tone", viewBox: THIEF_BOX, width: tone, height: tone });
      const mask = THIEF_PICTURE.match(/<path class="thief-mask"[^>]*>/)?.[0] ?? "";
      svg.innerHTML = `${THIEF_PICTURE.replace(mask, "")}<g class="tunes-mask">${mask}</g>`;
      Object.assign(svg.style, { left: `${x * width - tone / 2}px`, top: `${y - tone}px`, animationDelay: `${UNMASKED + 0.6 + 0.15 * i}s` });
      svg.style.setProperty("--unmasked", `${UNMASKED + 0.2 * i}s`);
      all.append(svg);
    }
    before.append(all);
    stage.say(TEXTS.all);
  }

  function tidy(): void {
    feast?.remove();
    feast = undefined;
    stage.element.classList.remove("tunes-over");
  }

  return {
    begin(next) {
      part = next;
      ({ notes } = next.passage);
      asked = undefined;
      isSounding = false;
      isSolved = isAnswered = isBreak = false;
      if (next.do === "find") hasAsked = hasTold = false;
      tidy();
      if (next.song !== undefined) detective.begin(notes, next.song, next.progress);
      draw();
      place();
      fox.stand(start);
      if (next.do !== "find") fox.act(next.do === "choose" ? "detective" : "listen", true);
      stage.say(next.do === "choose" && next.witnesses?.now === undefined && !hasTold ? TEXTS.tap : "");
      if (next.do === "choose") hasTold = true;
    },
    hear(event) {
      if (event.what === "changed") {
        ({ part } = event);
        // Then the page tells what may help us to hear better.
        if (part.trouble !== undefined) stage.say("");
      }
      if (event.what === "sounds") {
        stage.say("");
        sounds(event.passage, event.beat);
      }
      if (event.what === "ask") {
        if (!hasAsked) stage.say(TEXTS.turn);
        hasAsked = true;
        asked = event.note;
        detective.lookAt(asked);
        fox.jumpTo(asked);
      }
      // Whoever plays on: now the pictures are to be tapped.
      if (event.what === "played") {
        line.classList.remove("tunes-shakes");
        // NOTE: Asked for its size, the browser begins the movement anew.
        line.getBoundingClientRect();
        line.classList.add("tunes-shakes");
      }
      if (event.what !== "verdict") return;
      stage.say("");
      // Only what was wrong. After "not sure", nothing may look as if the child had done something wrong.
      if (event.how === "unsure") fox.act("listen", true);
      if (event.how === "mistake") fox.act("wobble");
    },
    over(change) {
      const { witnesses, pictures } = part ?? {};
      isSounding = false;
      isBreak = true;
      tapped = undefined;
      if (part?.do !== "choose" || witnesses?.now === undefined || pictures === undefined || (change !== "more help" && change !== "won" && change !== "all won" && change !== "helped")) {
        show();
        return change === "heard" && part?.do === "find" ? 0.6 : 0;
      }
      const { now, truth, left } = witnesses;
      isAnswered = true;
      stage.say("");
      detective.hush();
      if (change === "more help") {
        // It was no picture of this song: a thief has put it there.
        part = { ...part, witnesses: { ...witnesses, now: undefined, left: left.filter((i) => i !== now) } };
        show();
        detective.clear([]);
        fox.act("wobble");
        return WRONG;
      }
      const isCaught = change !== "helped";
      isSolved = true;
      part = { ...part, witnesses: { ...witnesses, left: [truth] } };
      show();
      lost.innerHTML = pictureOf(pictures.names[truth]);
      if (isCaught) stage.say(TEXTS.found);
      detective.showThief(middleOf([0, 1, 2].find((i) => i !== truth)!), stage.placeOf(notes[notes.length - 1])?.lineDistance ?? 10, isCaught);
      fox.act("cheer");
      if (change !== "all won") return GOES;
      detective.after(TOGETHER, () => celebrate([...pictures.found, pictures.names[truth]]));
      return TOGETHER + GLAD;
    },
    placed() {
      detective.place();
      place();
    },
    draw({ now }) {
      detective.draw(now);
      if (isBreak || tapped === undefined) return;
      const choose = tapped;
      tapped = undefined;
      choose();
    },
    end() {
      tidy();
      detective.end();
    },
  };
}

const pictureOf = (name: string | undefined) => (name !== undefined && isTunePicture(name) ? drawingOf(TUNE_PICTURES[name]) : "");

const MASK = `<svg class="tunes-sign-mask" viewBox="${THIEF_BOX}" aria-hidden="true">${THIEF_PICTURE}</svg>`;
const TICK = '<svg class="tunes-tick" viewBox="0 0 32 32" aria-hidden="true"><path d="M7.500 17L13.500 23L24.500 9.500"/></svg>';
