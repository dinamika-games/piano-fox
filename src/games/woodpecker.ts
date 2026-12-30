// "Woodpecker" (DESIGN.md, section 3): it knocks a rhythm on the tree, and the child claps it back. Each knock leaves a hole on a board, as far
// from the last one as it was in time. When the child has clapped it, the holes become notes. When all three boards are written, the
// woodpecker knocks one of them, and the child claps which one it was.
//
// So one hears a rhythm first, then sees how long it was, and then how it is written. Why so: docs/GAMES.md, "Woodpecker".

import { wantsLessMotion } from "../game/foxpictures.ts";
import type { Game, GameEvent, GameKind } from "../game/game.ts";
import type { AnyChange, Part } from "../game/rules.ts";
import type { Stage } from "../game/stage.ts";
import { createThing, placeThing, THINGS } from "../game/things.ts";
import type { Beat } from "../judge/beat.ts";
import type { Expected } from "../judge/passage.ts";
import type { Ending, NoteVerdict } from "../judge/try.ts";
import { extentOf } from "../music/layout.ts";
import { barsOf, type MusicLine } from "../music/notation.ts";
import type { Song } from "../music/song.ts";
import { Staff } from "../music/staff.ts";
import { SAYS } from "../texts.ts";
import { planTree, type Tree } from "./bark.ts";
import { sign, type TimeSign } from "./signs.ts";
import "../music/sheet.css";
import "./woodpecker.css";

/** After a mistake there are no words, or they would be five: the fox stumbles or the board swings, and "Listen!" comes at once with the next knocks. */
export const WOODPECKER_SAYS = { listen: SAYS.listen, turn: SAYS.turn, which: SAYS.which, won: SAYS.well };
const TEXTS = WOODPECKER_SAYS;

/** In distances of the lines below the line of the rhythm: where the answers to the claps are, and how large, as in *Hurdles*. */
const ANSWERS = 2.3;
const PAW = 1.1;
/** In distances of the lines: from the edge of a board to its first hole and from its last beat to the other edge. */
const EDGE = 2.5;
/** In seconds: the head goes back before it strikes. */
const LIFTS = 0.17;
const STRIKES = 0.05;
/** In degrees. */
const BACK = -15;
/** In seconds: to look at what came of it. The written notes are new, so they get longer. */
const READS = 2.2;
const READS_NOTES = 3;
/** In beats: before the first note, the words go. */
const WORDS_GO = -0.6;
/** In beats: so long before the first note, the light comes onto the board. */
const LIGHT_COMES = 1;

interface Board {
  element: HTMLElement;
  notes: HTMLElement;
  holes: HTMLElement;
  answers: HTMLElement;
  staff: Staff;
}
type Answer = { what: "right" | TimeSign; note?: Expected; beat: number };

/** `three`: from `threeRhythmsOf`. */
export function woodpecker(three: Song): GameKind {
  const lines = three.phrases.map((_, phrase): MusicLine => ({ phrase, from: 0, to: barsOf(three.written, phrase).length }));
  const wide = Math.max(...lines.map((line) => extentOf(three.written, line, { fingers: false, rhythm: "right" }).width));
  return {
    rules: "woodpecker",
    movements: ["listen"],
    things: ["paw-print"],
    // It is larger than its size beside the fox, as one has to see it knock.
    large: { movements: [], things: ["woodpecker"] },
    upright: true,
    foxHeight: (size) => planTree(size, wide).fox.height,
    make: (stage) => make(stage, three, lines, wide),
  };
}

function make(stage: Stage, three: Song, lines: readonly MusicLine[], wide: number): Game {
  const { fox, behind, before, element: screen } = stage;
  screen.classList.add("woodpecker");
  const cords = layer("woodpecker-cords");
  const trunk = layer("woodpecker-trunk");
  const flash = layer("woodpecker-flash");
  const bird = birdOf(stage);
  behind.append(cords, trunk, bird.element, flash);
  const boards = three.phrases.map((): Board => {
    const element = layer("woodpecker-board");
    const [notes, holes, answers] = [layer("woodpecker-notes sheet-rhythm"), layer("woodpecker-holes"), layer("woodpecker-answers")];
    element.append(notes, holes, answers);
    before.append(element);
    return { element, notes, holes, answers, staff: new Staff(notes, three.written) };
  });
  const light = layer("woodpecker-light");
  light.hidden = true;

  let plan: Tree = planTree(stage.size, wide);
  let size = "";
  let part: Part | undefined;
  let beat: Beat | undefined;
  /** When the woodpecker strikes, in seconds. */
  let knocks: readonly { at: number; note: Expected }[] = [];
  let shownKnocks = 0;
  let isAnswering = false;
  let answers: Answer[] = [];
  let hasWords = false;
  const foxPlace = { find: () => plan.fox };
  const say = (text: string) => {
    hasWords = text !== "";
    stage.say(text);
  };

  const phraseOf = (board: number) => three.phrases[board];
  /** A half of a rhythm counts from its own start. */
  const offsetOf = ({ passage: { notes } }: Part) => (notes[0]?.notes[0]?.start ?? 0) - (notes[0]?.start ?? 0);
  const isWritten = (board: number) => boards[board].element.classList.contains("woodpecker-written");

  /** Where this beat of a rhythm is on its board, in pixels from its left edge. */
  function acrossOf(board: number, at: number): number {
    const { lineDistance: d, boards: boxes } = plan;
    const phrase = phraseOf(board);
    if (!isWritten(board)) return EDGE * d + ((boxes[board].width - 2 * EDGE * d) * at) / phrase.length;
    const places = phrase.notes.map(({ start, places: [{ from }] }) => ({ start, x: boards[board].staff.music?.notes.get(from)?.x ?? 0 }));
    const i = Math.max(0, places.filter(({ start }) => start <= at + 1e-6).length - 1);
    const [here, next] = [places[i], places[i + 1] ?? { start: phrase.length, x: boxes[board].width - EDGE * d }];
    return here.x + ((next.x - here.x) * (at - here.start)) / (next.start - here.start);
  }

  function place(): void {
    const { width, height } = stage.size;
    if (width === 0 || size === `${width} ${height}`) return;
    size = `${width} ${height}`;
    plan = planTree(stage.size, wide);
    const { lineDistance: d, boards: boxes, bird: at, ground } = plan;
    screen.style.setProperty("--beat", `${plan.beat}px`);
    boards.forEach(({ element, notes, staff }, i) => {
      const { x, y, width: across, height: down } = boxes[i];
      Object.assign(element.style, { left: `${x}px`, top: `${y}px`, width: `${across}px`, height: `${down}px` });
      element.style.setProperty("--d", `${d}px`);
      element.style.setProperty("--line", `${plan.lines[i] - y}px`);
      let lineDistance = d;
      let music = staff.draw({ lines: [lines[i]], fingers: false, rhythm: "right", width: across, lineDistance });
      while (music.tooWide && lineDistance > 6) music = staff.draw({ lines: [lines[i]], fingers: false, rhythm: "right", width: across, lineDistance: (lineDistance *= 0.95) });
      notes.style.top = `${plan.lines[i] - y - music.staves[0].lines[0]}px`;
    });
    drawCords();
    bird.place(at, at.fox);
    // The painted trunk ends at the foot of the picture, so the tree goes on below and above it.
    const [thick, left] = [0.13 * at.fox, at.x - 0.02 * at.fox];
    Object.assign(trunk.style, { left: `${left}px`, top: `${at.y - 0.03 * at.fox}px`, width: `${thick}px`, height: `${ground - at.y + 0.03 * at.fox}px` });
    const spot = 0.3 * at.fox;
    Object.assign(flash.style, { left: `${at.x + 0.09 * at.fox - spot / 2}px`, top: `${at.y - 0.84 * at.fox - spot / 2}px`, width: `${spot}px`, height: `${spot}px` });
    if (part !== undefined) {
      for (let i = 0; i < shownKnocks; i++) drawHole(part, knocks[i].note);
      drawAnswers();
    }
  }

  /** From the top to the first board, and from each one to the next which is still there. */
  function drawCords(): void {
    const gone = part?.cards?.gone ?? [];
    const hanging = plan.boards.filter((_, i) => !gone.includes(i));
    cords.replaceChildren(...hanging.flatMap(({ x, y, width }, i) => {
      const { y: above, height } = hanging[i - 1] ?? { y: 0, height: 0 };
      return [0.12, 0.88].map((share) => {
        const cord = layer("woodpecker-cord");
        Object.assign(cord.style, { left: `${x + share * width}px`, top: `${above + height}px`, height: `${y - above - height}px` });
        return cord;
      });
    }));
  }

  function drawHole({ phrase, cards, glows }: Part, note: Expected, isNew = false): void {
    // Which of the written ones it was, the child finds out.
    if (cards !== undefined) return;
    const { holes } = boards[phrase];
    const start = note.notes[0].start;
    const known = holes.querySelector<HTMLElement>(`[data-start="${start}"]`);
    const hole = known ?? layer("woodpecker-hole");
    hole.dataset.start = String(start);
    hole.style.left = `${acrossOf(phrase, start)}px`;
    hole.classList.toggle("woodpecker-new", isNew);
    hole.classList.toggle("woodpecker-glows", glows === note);
    if (known === null) holes.append(hole);
  }

  function answerOf({ what, note, beat: at }: Answer, board: number): Element {
    const { lineDistance: d, lines: heights, boards: boxes } = plan;
    const point = { x: acrossOf(board, note?.notes[0]?.start ?? at), y: heights[board] - boxes[board].y + ANSWERS * d };
    return what === "right" ? createThing("paw-print", point, (PAW * d) / THINGS["paw-print"].size[1], "", stage.foxSize) : sign(what, point, d);
  }

  /** The board on which the answers are: in the second part, that which was clapped. */
  let answered = 0;
  const drawAnswers = () => boards.forEach((board, i) => board.answers.replaceChildren(...(i === answered ? answers.map((one) => answerOf(one, i)) : [])));

  /** Which board is what: written, listened to, still empty, or gone. */
  function showBoards({ phrase, cards, countAlong, passage }: Part): void {
    boards.forEach(({ element, staff, holes }, i) => {
      const { classList } = element;
      const isNow = cards === undefined && i === phrase;
      classList.toggle("woodpecker-written", cards !== undefined || i < phrase || (isNow && countAlong));
      classList.toggle("woodpecker-empty", cards === undefined && i > phrase);
      classList.toggle("woodpecker-now", isNow);
      classList.toggle("woodpecker-asked", cards !== undefined);
      classList.toggle("woodpecker-found", cards?.found.includes(i) === true);
      classList.toggle("woodpecker-gone", cards?.gone.includes(i) === true);
      classList.remove("woodpecker-chosen", "woodpecker-other");
      holes.replaceChildren();
      const played = new Set(passage.notes.flatMap(({ notes }) => notes));
      for (const note of phraseOf(i).notes) staff.mark(note, "woodpecker-rests", isNow && played.size > 0 && !played.has(note));
    });
  }

  function signOf(verdict: NoteVerdict, how: "right" | "mistake" | "unsure", offset: number): Answer | undefined {
    const { result, note, seconds, offset: late } = verdict;
    if (beat === undefined) return undefined;
    // NOTE: A clap which we only believe to have heard in a rest is not even shown.
    if (how === "unsure") return result === "too many" ? undefined : { what: "unsure", note, beat: offset };
    const at = offset + (note !== undefined && late !== undefined ? note.start + late / beat.length : beat.beatAt(seconds));
    if (result === "too many") return { what: result, beat: at };
    return { what: how === "right" ? "right" : (result as TimeSign), note, beat: at };
  }

  function onVerdict({ how, verdict }: GameEvent & { what: "verdict" }): void {
    if (part?.do !== "play") return;
    const answer = signOf(verdict, how, offsetOf(part));
    if (answer === undefined) return;
    answers.push(answer);
    const element = answerOf(answer, part.phrase);
    element.classList.add("woodpecker-new");
    boards[part.phrase].answers.append(element);
  }

  /** The child has clapped it back, or found it: the paw prints stand under its notes. */
  function showChosen(card: number, { verdicts }: Ending, name: "chosen" | "other"): void {
    answered = card;
    answers = verdicts.flatMap((verdict) => (verdict.result === "right" ? [{ what: "right" as const, note: verdict.note, beat: 0 }] : []));
    boards[card].element.classList.add("woodpecker-written", `woodpecker-${name}`);
    drawAnswers();
  }

  const isWon = (change: AnyChange) => change === "phrase won" || change === "all won";

  return {
    begin(next) {
      part = next;
      beat = undefined;
      knocks = [];
      shownKnocks = 0;
      isAnswering = false;
      answers = [];
      answered = next.phrase;
      place();
      showBoards(next);
      drawCords();
      drawAnswers();
      light.remove();
      fox.stand(foxPlace);
      fox.act("listen", true);
      say(next.do === "play" ? TEXTS.listen : "");
    },
    hear(event) {
      if (event.what === "sounds") {
        ({ beat } = event);
        knocks = event.passage.notes.map((note) => ({ at: event.beat.secondsAt(note.start), note }));
        say("");
      }
      if (event.what === "beat" && part?.do === "play") {
        ({ beat } = event);
        isAnswering = true;
        fox.rest();
        say(part.cards === undefined ? TEXTS.turn : TEXTS.which);
        if (part.cards === undefined) {
          light.hidden = true;
          boards[part.phrase].element.prepend(light);
        }
      }
      if (event.what === "verdict") onVerdict(event);
      if (event.what === "played") fox.jumpTo(foxPlace);
    },
    over(change, ending) {
      light.remove();
      isAnswering = false;
      // What the frame then asks or tells goes before.
      if (part === undefined || change === undefined || change === "stopped" || change === "ready" || change === "not heard") {
        say("");
        return 0;
      }
      const { chosen } = ending;
      if (isWon(change)) {
        showChosen(chosen ?? part.phrase, ending, "chosen");
        if (part.cards !== undefined) boards[chosen ?? part.phrase].element.classList.add("woodpecker-found");
        say(TEXTS.won);
        return Math.max(part.cards === undefined ? READS_NOTES : READS, fox.act("cheer") + 0.3);
      }
      if (chosen !== undefined) showChosen(chosen, ending, "other");
      const isStep = change === "less help" || change === "other half";
      if (part.cards === undefined && (change === "same again" || change === "more help" || change === "offer")) fox.act("stumble");
      say(isStep ? TEXTS.won : "");
      return READS;
    },
    placed: place,
    draw({ now, beat: at }) {
      if (hasWords && isAnswering && at !== undefined && at > WORDS_GO && at < 0) say("");
      for (; shownKnocks < knocks.length && now >= knocks[shownKnocks].at; shownKnocks++) {
        if (part !== undefined) drawHole(part, knocks[shownKnocks].note, true);
        flash.replaceChildren(layer("woodpecker-ring"));
      }
      bird.lift(knocks[shownKnocks]?.at, now);
      if (!light.isConnected || part === undefined || at === undefined) return;
      light.hidden = at < -LIGHT_COMES;
      // With less motion, it goes on from beat to beat.
      const shown = wantsLessMotion() ? Math.floor(at + 1e-6) : at;
      const from = offsetOf(part);
      const start = acrossOf(part.phrase, from + Math.max(0, shown));
      light.style.transform = `translateX(${Math.max(0, start + Math.min(0, shown) * 2 * plan.lineDistance).toFixed(1)}px)`;
    },
  };
}

/** The painted woodpecker, whose head can move: the picture twice, once without its head, and once only that. */
function birdOf(stage: Stage): { element: HTMLElement; place(at: { x: number; y: number }, fox: number): void; lift(next: number | undefined, now: number): void } {
  const element = layer("woodpecker-bird");
  const loadedFor = 2 * stage.foxSize;
  const [body, head] = ["body", "head"].map((name) => createThing("woodpecker", { x: 0, y: 0 }, loadedFor, `woodpecker-${name}`, loadedFor));
  element.append(body, head);
  let shown = "";
  return {
    element,
    place(at, fox) {
      for (const one of [body, head]) {
        placeThing(one, "woodpecker", at, fox);
        one.style.transformOrigin = "";
      }
    },
    lift(next, now) {
      const until = next === undefined ? Infinity : next - now;
      const share = until > LIFTS || wantsLessMotion() ? 0 : until > STRIKES ? (LIFTS - until) / (LIFTS - STRIKES) : Math.max(0, until / STRIKES);
      const transform = share === 0 ? "" : `rotate(${(BACK * share).toFixed(1)}deg)`;
      if (transform === shown) return;
      shown = transform;
      head.style.transform = transform;
    },
  };
}

function layer(name: string): HTMLDivElement {
  const element = document.createElement("div");
  element.className = name;
  return element;
}
