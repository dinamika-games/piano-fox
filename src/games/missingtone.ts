// "Fox detective, case 2: the missing tone" (DESIGN.md, section 3): a thief has stolen one tone of the song. There is a hole in the staff, and where
// the tone should sound, it only knocks. The child knows the tune, hears within itself what belongs there, and looks for it on the keys. Then the note
// is back. Which tone is stolen: `missingtones.ts`; what all cases have in common: `detective.ts`; when a thief is caught: `../judge/cases.ts`.

import type { Found } from "../game/foxactor.ts";
import type { Game, GameKind } from "../game/game.ts";
import type { Part } from "../game/rules.ts";
import type { Stage } from "../game/stage.ts";
import type { Distance } from "../judge/distance.ts";
import type { Expected } from "../judge/passage.ts";
import type { Song } from "../music/song.ts";
import { SAYS } from "../texts.ts";
import { CASE_ROOM, Detective, layer, type Place, WITNESSES } from "./detective.ts";
import { heardNote } from "./heardnote.ts";
import "./missingtone.css";

export const MISSING_TONE_SAYS = { listen: SAYS.listen, again: SAYS.again, found: SAYS.found, all: SAYS.all };

/** In distances of the lines from the left end of the staff: the fox waits on the top of the clef, and so covers nothing. */
const START = 1.7;
/** In distances of the lines: the hole is so wide, and reaches so far above and below its staff. It never tells where in it the note was. */
const WIDE = 2.7;
const BEYOND = 1.4;
/** The staff itself, in distances of its lines. */
const STAFF = 4;
/** `heardNote` draws so far beside the place which it is given; here it has to be in the hole. */
const HEARD_BESIDE = 2.1;
/** The thief comes out beside the note. */
const BESIDE = 3.4;
/** In seconds. */
const READS = 1.6;
const CHEERS = 1.6;
const GOES = 2.2;

export const missingToneIn = (song: Song): GameKind => ({
  rules: "ear",
  movements: ["run", "wobble", "listen", "detective"],
  things: WITNESSES,
  room: CASE_ROOM,
  upright: true,
  make: (stage) => make(stage, song),
});

function make(stage: Stage, song: Song): Game {
  const { fox, behind, before } = stage;
  const hole = layer("tone-hole");
  const question = layer("tone-question");
  question.textContent = "?";
  behind.append(hole);
  before.append(question);
  const detective = new Detective(stage, (note) => (note.index === stolen?.index && !isOver && part?.clues !== 2 ? middleOfHole() : stage.placeOf(note)));
  let part: Part | undefined;
  /** Only the stolen note, without what is struck with it. Its `index` is that in the passage. */
  let stolen: Expected | undefined;
  let hasBegun = false;
  let isOver = false;
  /** The wrong key which was tried last. */
  let tried: Distance | undefined;
  let shown: Element[] = [];

  const start: Found = {
    find() {
      const line = part?.passage.notes.flatMap((note) => stage.lineOf(note) ?? []).at(0);
      return line && { x: line.left + START * line.lineDistance, y: Math.max(line.clef, (stage.plan?.bar ?? 0) + 0.9 * stage.foxSize) };
    },
  };

  /** NOTE: Always the middle of the staff: whatever goes there must not tell how high the note was. */
  function middleOfHole(): (Place & { d: number }) | undefined {
    const [place, line] = [stolen && stage.placeOf(stolen), stolen && stage.lineOf(stolen)];
    if (stolen === undefined || place === undefined || line === undefined) return undefined;
    const top = stolen.notes[0].hand === "left" ? (line.second ?? line.top) : line.top;
    return { x: place.x, y: top + (STAFF / 2) * line.lineDistance, d: line.lineDistance };
  }

  /** The note itself is away until the end. With the last clue, one sees the outline of its head, and so where it was. */
  function hide(): void {
    if (stolen === undefined) return;
    stage.mark(stolen, "tone-stolen", !isOver);
    stage.mark(stolen, "tone-outline", !isOver && part?.clues === 2);
    stage.mark(stolen, "tone-back", isOver);
  }

  function show(): void {
    hide();
    for (const one of shown) one.remove();
    shown = [];
    const middle = middleOfHole();
    const place = stolen && stage.placeOf(stolen);
    const isOpen = !isOver && middle !== undefined;
    hole.hidden = !isOpen;
    question.hidden = !isOpen || tried !== undefined || part?.clues === 2;
    if (stolen === undefined || middle === undefined || place === undefined) return;
    const { x, y, d } = middle;
    const height = (STAFF + 2 * BEYOND) * d;
    Object.assign(hole.style, { left: `${x - (WIDE / 2) * d}px`, top: `${y - height / 2}px`, width: `${WIDE * d}px`, height: `${height}px` });
    Object.assign(question.style, { left: `${x}px`, top: `${y}px`, fontSize: `${3.4 * d}px` });
    if (isOver || part?.clues === 2) {
      const ring = layer("game-glow");
      Object.assign(ring.style, { left: `${x - 1.25 * d}px`, top: `${place.y - 1.25 * d}px`, width: `${2.5 * d}px`, height: `${2.5 * d}px` });
      behind.append(ring);
      shown.push(ring);
    }
    if (isOver || tried === undefined) return;
    const picture = heardNote(stolen, { ...place, x: x - HEARD_BESIDE * d }, tried);
    if (picture === undefined) return;
    // The way to the right one is a help. Before that, the ear has to tell it.
    if ((part?.clues ?? 0) === 0) picture.querySelector(".heard-arrow")?.remove();
    before.append(picture);
    shown.push(picture);
  }

  /** The fox waits, and the glass is over the hole: here is something to be found. */
  function goBack(): void {
    if (stolen !== undefined) detective.lookAt(stolen);
    const there = fox.jumpTo(start);
    detective.after(Math.max(0, there - stage.now) + 0.1, () => fox.act("detective", true));
  }

  /** As it knocks, so that also who does not hear it sees when. */
  function shake(): void {
    hole.classList.remove("tone-knocks");
    // NOTE: Asked for its size, the browser begins the movement anew.
    hole.getBoundingClientRect();
    hole.classList.add("tone-knocks");
  }

  return {
    begin(next) {
      if (stolen !== undefined) for (const name of ["tone-stolen", "tone-outline", "tone-back"]) stage.mark(stolen, name, false);
      part = next;
      const [asked] = next.answer?.notes ?? [];
      const strike = next.passage.notes.find(({ notes }) => asked !== undefined && notes.includes(asked.notes[0]));
      stolen = strike && { ...asked, index: strike.index };
      isOver = false;
      tried = undefined;
      hole.classList.remove("tone-knocks");
      detective.begin(next.passage.notes, song, next.progress);
      fox.stand(start);
      fox.act("detective", true);
      show();
      stage.say(hasBegun ? "" : MISSING_TONE_SAYS.listen);
      hasBegun = true;
    },
    hear(event) {
      if (event.what === "changed") {
        ({ part } = event);
        show();
        // Then the page tells what may help us to hear better.
        if (part.trouble !== undefined) stage.say("");
      }
      if (event.what === "sounds") {
        const { beat, passage } = event;
        const { notes } = part!.passage;
        stage.say("");
        tried = undefined;
        show();
        // Where the note is missing, the fox has nothing to stand on: it leaps over the hole.
        fox.jumpAlong({ ...passage, notes: notes.filter(({ index }) => index !== stolen?.index) }, beat);
        detective.testify(notes, beat, passage.length, { then: goBack });
        const at = stolen && notes[stolen.index];
        if (at !== undefined) detective.after(beat.secondsAt(at.start) - stage.now, shake);
      }
      // Where there is room for one line only, that with the hole.
      if (event.what === "ask" && stolen !== undefined) stage.turnTo(stolen);
      if (event.what !== "verdict" || event.how === "right") return;
      detective.hush();
      if (stolen !== undefined) detective.lookAt(stolen);
      if (event.how === "unsure") {
        // NOTE: The fox only pricks its ears. Nothing may look as if the child had done something wrong.
        fox.act("listen", true);
        return;
      }
      stage.say(MISSING_TONE_SAYS.again);
      tried = event.distance;
      show();
      fox.act("wobble");
      detective.after(READS, goBack);
    },
    over(change) {
      if (change === undefined || change === "stopped" || stolen === undefined) {
        stage.say("");
        return 0;
      }
      const note = stolen;
      const isCaught = change === "won" || change === "all won";
      detective.hush();
      // From now on, the glass may show where it is.
      isOver = true;
      detective.lookAt(note);
      const there = Math.max(0, fox.jumpTo(note) - stage.now);
      stage.say(!isCaught ? "" : change === "all won" ? MISSING_TONE_SAYS.all : MISSING_TONE_SAYS.found);
      show();
      detective.after(there, () => {
        const place = stage.placeOf(note);
        if (place !== undefined) detective.showThief({ x: place.x + BESIDE * place.lineDistance, y: place.y }, place.lineDistance, isCaught);
        if (isCaught) fox.act("cheer");
      });
      return there + GOES + (change === "all won" ? CHEERS : 0.4);
    },
    placed() {
      detective.place();
      show();
    },
    draw: ({ now }) => detective.draw(now),
    end: () => detective.end(),
  };
}
