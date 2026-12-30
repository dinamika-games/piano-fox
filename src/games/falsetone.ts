// "Fox detective, case 1: the false tone" (DESIGN.md, section 3): the staff shows how the song should be, but in what the witness plays, one tone is
// false. The child finds out which one, and plays what should be there. Which tone is false: `falsetones.ts`; what all cases have in common:
// `detective.ts`; when a thief is caught: `../judge/cases.ts`.

import type { Found } from "../game/foxactor.ts";
import type { Game, GameKind } from "../game/game.ts";
import type { Part } from "../game/rules.ts";
import type { Stage } from "../game/stage.ts";
import { type Distance, distanceOf } from "../judge/distance.ts";
import type { Expected, Passage } from "../judge/passage.ts";
import type { Song } from "../music/song.ts";
import { SAYS } from "../texts.ts";
import { CASE_ROOM, Detective, type Place, WITNESSES } from "./detective.ts";
import { heardNote } from "./heardnote.ts";

export const FALSE_TONE_SAYS = { listen: SAYS.listen, again: SAYS.again, found: SAYS.found, all: SAYS.all };

/** In distances of the lines from the left end of the staff: the fox waits on the top of the clef, and so covers nothing. */
const START = 1.7;
/** In distances of the lines: the thief stands so far beside the right note, just after what `heardNote` shows of it. */
const BESIDE = 4.7;
/** In seconds. */
const READS = 1.6;
const CHEERS = 1.6;
const GOES = 2.2;

export const falseToneIn = (song: Song): GameKind => ({
  rules: "ear",
  movements: ["run", "wobble", "listen", "detective"],
  things: WITNESSES,
  room: CASE_ROOM,
  upright: true,
  make: (stage) => make(stage, song),
});

/** The one note which sounds as another one. */
interface FalseNote {
  /** Only this note, without what is struck with it. */
  note: Expected;
  distance: Distance;
}

function make(stage: Stage, song: Song): Game {
  const { fox, behind, before } = stage;
  const detective = new Detective(stage);
  let part: Part | undefined;
  let notes: readonly Expected[] = [];
  let culprit: FalseNote | undefined;
  let hasBegun = false;
  let isOver = false;
  let shown: Element[] = [];

  const start: Found = {
    find() {
      const line = notes.flatMap((note) => stage.lineOf(note) ?? []).at(0);
      return line && { x: line.left + START * line.lineDistance, y: Math.max(line.clef, (stage.plan?.bar ?? 0) + 0.9 * stage.foxSize) };
    },
  };

  function falseNoteIn(sounds: Passage): FalseNote | undefined {
    for (const [i, one] of notes.entries()) {
      const heard = sounds.notes[i].keys as readonly number[];
      const wrong = heard.find((key) => !one.notes.some((note) => note.key === key));
      const right = one.notes.find(({ key }) => !heard.includes(key));
      if (wrong === undefined || right === undefined) continue;
      const note = { ...one, keys: [right.key], notes: [right] };
      const distance = distanceOf({ result: "wrong", note, played: [{ what: wrong, seconds: 0, certainty: 1, source: "screen" }], seconds: 0 }, song.written);
      return distance && { note, distance };
    }
    return undefined;
  }

  /** Where the false tone would stand, were it written. */
  function falsePlace(): (Place & { d: number }) | undefined {
    const place = culprit && stage.placeOf(culprit.note);
    if (culprit === undefined || place === undefined) return undefined;
    return { x: place.x, y: place.y + (culprit.distance.steps * place.lineDistance) / 2, d: place.lineDistance };
  }

  /** At which heights this sounds. */
  const heightsOf = (note: Expected): Place[] =>
    note.notes.flatMap((one) => (one === culprit?.note.notes[0] ? falsePlace() : stage.placeOf({ ...note, notes: [one] })) ?? []);

  /** With the last clue, a ring tells where the thief is; at the end, one sees what it sounded instead. */
  function show(): void {
    for (const one of shown) one.remove();
    shown = [];
    const place = culprit && stage.placeOf(culprit.note);
    if (culprit === undefined || place === undefined || !(isOver || part?.clues === 2)) return;
    const { x, y, lineDistance: d } = place;
    const ring = document.createElement("div");
    ring.className = "game-glow";
    Object.assign(ring.style, { left: `${x - 1.25 * d}px`, top: `${y - 1.25 * d}px`, width: `${2.5 * d}px`, height: `${2.5 * d}px` });
    behind.append(ring);
    shown.push(ring);
    const picture = isOver ? heardNote(culprit.note, place, culprit.distance) : undefined;
    if (picture === undefined) return;
    before.append(picture);
    shown.push(picture);
  }

  /** The fox waits, and looks over the notes from there. */
  function goBack(): void {
    // Here the notes are to be read, and the line of the thief must be there.
    if (part?.clues === 2 && culprit !== undefined) detective.lookAt(culprit.note);
    const there = fox.jumpTo(start);
    detective.after(Math.max(0, there - stage.now) + 0.1, () => fox.act("detective", true));
  }

  return {
    begin(next) {
      part = next;
      ({ notes } = next.passage);
      culprit = next.sounds && falseNoteIn(next.sounds);
      isOver = false;
      detective.begin(notes, song, next.progress);
      fox.stand(start);
      fox.act("detective", true);
      show();
      stage.say(hasBegun ? "" : FALSE_TONE_SAYS.listen);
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
        stage.say("");
        fox.jumpAlong(part!.passage, beat);
        detective.testify(notes, beat, passage.length, { heights: (part?.clues ?? 0) > 0 ? heightsOf : undefined, then: goBack });
      }
      if (event.what !== "verdict") return;
      detective.hush();
      if (event.how === "unsure") {
        // NOTE: The fox only pricks its ears. Nothing may look as if the child had done something wrong.
        fox.act("listen", true);
      } else if (event.how === "mistake") suspect(event.distance?.heard);
    },
    over(change) {
      if (change === undefined || change === "stopped" || culprit === undefined) {
        stage.say("");
        return 0;
      }
      isOver = true;
      const isCaught = change === "won" || change === "all won";
      const { note } = culprit;
      detective.lookAt(note);
      const there = Math.max(0, fox.jumpTo(note) - stage.now);
      stage.say(!isCaught ? "" : change === "all won" ? FALSE_TONE_SAYS.all : FALSE_TONE_SAYS.found);
      detective.after(there, () => {
        show();
        const place = falsePlace();
        if (place !== undefined) detective.showThief({ x: place.x + BESIDE * place.d, y: place.y }, place.d, isCaught);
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

  /** The fox goes to the notes with this key, and shakes its head: they are as they should be. */
  function suspect(key: number | undefined): void {
    stage.say(FALSE_TONE_SAYS.again);
    const same = notes.filter((note) => note.notes.some((one) => one.key === key));
    if (same.length === 0) {
      fox.act("wobble");
      detective.after(READS, () => fox.act("detective", true));
      return;
    }
    const one = same.find((note) => stage.placeOf(note) !== undefined) ?? same[0];
    detective.lookAt(one);
    const there = Math.max(0, fox.jumpTo(one) - stage.now);
    detective.after(there, () => {
      fox.act("detective", true);
      detective.clear(same);
    });
  }
}
