// "Fox detective, case 4: the swapped bars" (DESIGN.md, section 3): three witnesses play three bars of the tune, but two of them have changed the
// order of the bars. The child compares what it hears with the staff, taps the one who tells the truth, and plays the bars. Which bars are swapped:
// `swaps.ts`; what all cases have in common: `detective.ts`; when a thief is caught: `../judge/lineups.ts`.

import type { Found } from "../game/foxactor.ts";
import type { Game, GameKind } from "../game/game.ts";
import type { Part } from "../game/rules.ts";
import type { Stage } from "../game/stage.ts";
import { distanceOf } from "../judge/distance.ts";
import { firstOther } from "../judge/lineups.ts";
import type { Expected, Passage } from "../judge/passage.ts";
import type { Song } from "../music/song.ts";
import { fill, OWN_TEXTS, SAYS } from "../texts.ts";
import { Detective, drawWitness, layer, type Place, THIEF_BOX, THIEF_PICTURE, WITNESSES } from "./detective.ts";
import { heardNote } from "./heardnote.ts";
import "./swappedbars.css";

export const SWAPPED_BARS_SAYS = { listen: SAYS.listen, tap: SAYS.tap, turn: SAYS.turn, found: SAYS.found };
const TEXTS = SWAPPED_BARS_SAYS;

/** As in case 1: from the left end of the staff, the fox waits on the clef. */
const START = 1.7;
/** In CSS pixels: a witness in the bar at the top, and on the meadow, where no keys are. */
const BUTTON = 44;
const LARGEST = 120;
const GAP = 6;
/** On the meadow, they stand so far apart, in their own width. */
const APART = 1.35;
/** In distances of the lines: a tone which sounds after the last written note stands so far behind it, for each beat. */
const AFTER_LAST = 3;
/** In seconds. */
const FOUND_OUT = 2.6;
const GOES = 2.4;

/** `tune`: from `tuneOf`, as only the right hand is on the staff. */
export const swappedBarsIn = (tune: Song): GameKind => ({
  rules: "ear",
  movements: ["run", "wobble", "listen", "detective"],
  things: WITNESSES,
  upright: true,
  keepsGround: true,
  make: (stage) => make(stage, tune),
});

function make(stage: Stage, tune: Song): Game {
  const { fox, before } = stage;
  const detective = new Detective(stage, undefined, false);
  const line = layer("swaps-witnesses");
  const buttons = WITNESSES.map((_, i) => {
    const button = document.createElement("button");
    button.className = "case-witness swaps-witness";
    button.setAttribute("aria-label", fill(OWN_TEXTS.older, { number: i + 1 }));
    button.addEventListener("click", () => stage.choose(i));
    line.append(button);
    return button;
  });
  before.append(line);
  let part: Part | undefined;
  let notes: readonly Expected[] = [];
  /** The note to be played now. */
  let asked: Expected | undefined;
  /** It plays now. */
  let isSounding = false;
  let solved: number | undefined;
  let hasBegun = false;
  let shown: Element | undefined;

  const start: Found = {
    find() {
      const first = notes.flatMap((note) => stage.lineOf(note) ?? []).at(0);
      return first && { x: first.left + START * first.lineDistance, y: Math.max(first.clef, (stage.plan?.bar ?? 0) + 0.9 * stage.foxSize) };
    },
  };

  /** While nobody has to strike a key, they have the meadow for themselves; else they go up into the bar. */
  function placeWitnesses(): void {
    const { width, height } = stage.size;
    const ground = stage.plan?.ground ?? 0;
    const needsKeys = part?.do === "find" && (part.showKeys || stage.helpRange?.tapped === true);
    const large = Math.min(LARGEST, 0.94 * ground, width / (3 * APART));
    const isOnMeadow = !needsKeys && large >= BUTTON;
    const size = isOnMeadow ? large : BUTTON;
    const step = isOnMeadow ? APART * size : size + GAP;
    const left = isOnMeadow ? (width - 2 * step - size) / 2 : detective.seatsFrom - 3 * step;
    for (const [i, button] of buttons.entries()) {
      Object.assign(button.style, { left: `${left + i * step}px`, top: `${isOnMeadow ? height - size - 2 : 2}px`, width: `${size}px`, height: `${size}px` });
      drawWitness(button, WITNESSES[i], size, stage.foxSize);
      button.insertAdjacentHTML("beforeend", SIGNS);
    }
    stage.element.style.setProperty("--case-right", `${width - (isOnMeadow ? detective.seatsFrom : left) + 6}px`);
    stage.element.style.setProperty("--swaps-high", `${isOnMeadow ? size : 0}px`);
    showWitnesses();
  }

  function showWitnesses(): void {
    const { left = [], ready = [], now } = part?.witnesses ?? {};
    for (const [i, button] of buttons.entries()) {
      const isGone = !left.includes(i);
      button.disabled = isGone || !ready.includes(i) || solved !== undefined;
      button.classList.toggle("swaps-gone", isGone);
      button.classList.toggle("swaps-waits", !isGone && !ready.includes(i));
      button.classList.toggle("swaps-asks", part?.do === "choose");
      button.classList.toggle("swaps-front", part?.do === "find" && now === i);
      button.classList.toggle("swaps-speaks", isSounding && now === i);
      button.classList.toggle("swaps-true", solved === i);
    }
  }

  /** The middle of this witness. */
  function middleOf(i: number): Place {
    const { offsetLeft: x, offsetTop: y, offsetWidth: size } = buttons[i];
    return { x: x + size / 2, y: y + size / 2 };
  }

  /** The written note which should sound at this beat, or is still held then. */
  const writtenAt = (beat: number): Expected => notes.filter(({ start }) => start <= beat + 1e-6).at(-1) ?? notes[0];

  /** As the note would stand there if it was written: as far to the right as it sounds late, and as high as it sounds. */
  function placeOfSound({ start: beat, keys }: Expected): (Place & { d: number }) | undefined {
    const note = writtenAt(beat);
    const place = stage.placeOf(note);
    if (place === undefined) return undefined;
    const { x, y, lineDistance: d } = place;
    const next = notes.at(note.index + 1);
    const [to, line, nextLine] = [next && stage.placeOf(next), stage.lineOf(note), next && stage.lineOf(next)];
    const isBeside = next !== undefined && to !== undefined && line?.top === nextLine?.top;
    const after = beat - note.start;
    return { x: x + (isBeside ? ((to.x - x) * after) / (next.start - note.start) : AFTER_LAST * d * after), y: y + ((stepsFrom(note, keys)?.steps ?? 0) * d) / 2, d };
  }

  /** How far this sounds from what is written; `undefined`: it is the same key. */
  const stepsFrom = (note: Expected, keys: Expected["keys"]) =>
    distanceOf({ result: "wrong", note, played: keys === "clap" ? [] : keys.map((what) => ({ what, seconds: 0, certainty: 1, source: "screen" })), seconds: 0 }, tune.written);

  function goBack(): void {
    fox.jumpTo(start);
  }

  function lookAtAsked(): void {
    if (asked !== undefined) detective.lookAt(asked);
  }

  function testify(sounds: Passage, beat: Parameters<Detective["testify"]>[1]): void {
    const { length } = sounds;
    const then = () => {
      isSounding = false;
      showWitnesses();
      if (part?.clues === 2 && part.do === "hear") goBack();
      lookAtAsked();
    };
    if (part?.clues === 2) {
      // The fox leaps to what really sounds: only with the true witness, it goes straight on.
      fox.jumpAlong(sounds, beat);
      return detective.testify(sounds.notes, beat, length, { then });
    }
    if (part?.clues !== 1) return detective.testify(notes, beat, length, { then });
    // The glass stays where one reads now, and there a ring tells how high it sounds.
    const written = sounds.notes.map((note) => ({ ...writtenAt(note.start), start: note.start, index: note.index }));
    detective.testify(written, beat, length, { heights: ({ index }) => [placeOfSound(sounds.notes[index]) ?? []].flat(), then });
  }

  return {
    begin(next) {
      part = next;
      ({ notes } = next.passage);
      asked = undefined;
      isSounding = false;
      solved = undefined;
      shown?.remove();
      detective.begin(notes, tune, next.progress);
      placeWitnesses();
      fox.stand(start);
      fox.act(next.do === "choose" ? "detective" : "listen", true);
      stage.say(next.do === "choose" ? TEXTS.tap : hasBegun ? "" : TEXTS.listen);
      hasBegun = true;
    },
    hear(event) {
      if (event.what === "changed") {
        const { showKeys } = part ?? {};
        ({ part } = event);
        if (part.showKeys !== showKeys) placeWitnesses();
        // Then the page tells what may help us to hear better.
        if (part.trouble !== undefined) stage.say("");
      }
      if (event.what === "sounds") {
        stage.say("");
        isSounding = true;
        showWitnesses();
        testify(event.passage, event.beat);
      }
      if (event.what === "ask") {
        if (asked === undefined) stage.say(TEXTS.turn);
        asked = event.note;
        detective.hush();
        isSounding = false;
        showWitnesses();
        lookAtAsked();
        fox.jumpTo(event.note);
      }
      // Whoever plays before a witness was chosen: these are to be tapped first.
      if (event.what === "played") {
        line.classList.remove("swaps-calls");
        // NOTE: Asked for its size, the browser begins the movement anew.
        line.getBoundingClientRect();
        line.classList.add("swaps-calls");
      }
      if (event.what !== "verdict") return;
      stage.say("");
      // Only what was wrong. After "not sure", nothing may look as if the child had done something wrong.
      if (event.how === "unsure") fox.act("listen", true);
      if (event.how === "mistake") fox.act("wobble");
    },
    over(change) {
      const { witnesses } = part ?? {};
      if (witnesses?.now === undefined || (change !== "more help" && change !== "won" && change !== "all won" && change !== "helped")) {
        if (change !== "heard") stage.say("");
        return 0;
      }
      const { now, versions, truth, left } = witnesses;
      detective.hush();
      isSounding = false;
      stage.say("");
      if (change === "more help") {
        // Here it has played something else, and now one sees its mask.
        const at = firstOther(part!.passage, versions[now]);
        const [note, sound] = [notes[at], versions[now].notes[at]];
        detective.lookAt(note);
        detective.clear([]);
        const place = stage.placeOf(note);
        const distance = Math.abs(note.start - sound.start) < 1e-6 ? stepsFrom(note, sound.keys) : undefined;
        shown = place && distance && heardNote(note, place, distance);
        if (shown !== undefined) before.append(shown);
        part = { ...part!, witnesses: { ...witnesses, left: left.filter((i) => i !== now) } };
        showWitnesses();
        fox.act("wobble");
        return FOUND_OUT;
      }
      const isCaught = change !== "helped";
      solved = truth;
      const liar = [0, 1, 2].find((i) => i !== truth)!;
      // The two others were thieves.
      part = { ...part!, witnesses: { ...witnesses, left: [truth] } };
      showWitnesses();
      if (isCaught) stage.say(TEXTS.found);
      detective.showThief(middleOf(liar), stage.placeOf(notes[notes.length - 1])?.lineDistance ?? 10, isCaught);
      fox.act("cheer");
      return GOES + (change === "all won" ? 0.8 : 0);
    },
    placed() {
      detective.place();
      placeWitnesses();
    },
    draw: ({ now }) => detective.draw(now),
    end: () => detective.end(),
  };
}

/** At a witness: a finger, as it is to be tapped; the mask of a thief; and a tick, as it has told the truth. */
const SIGNS =
  '<svg class="swaps-finger" viewBox="0 0 32 32" aria-hidden="true"><circle cx="16" cy="16" r="15"/><path d="M13.500 26L9.500 20.500C8 18.500 10 17 11.500 18.300L13.300 20V9.500C13.300 7 16.700 7 16.700 9.500V15L21.500 16C23.500 16.500 24 17.700 23.800 19.500L22.800 26Z"/></svg>' +
  `<svg class="swaps-mask" viewBox="${THIEF_BOX}" aria-hidden="true">${THIEF_PICTURE}</svg>` +
  '<svg class="swaps-tick" viewBox="0 0 32 32" aria-hidden="true"><circle cx="16" cy="16" r="15"/><path d="M8.500 17L14 22.500L23.500 10"/></svg>';
