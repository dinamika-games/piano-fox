// "The run" (DESIGN.md, section 3): a phrase of the song on the piano, in time. The fox runs over the staff, and jumps from
// note to note.
//
// It lands on a note when this is due, and goes on when it was answered. What came of a tone is shown twice, as two different
// things: on the staff whether it was the right key, and on a line below it whether it came in time. Why so: docs/GAMES.md.

import type { Found, Where } from "../game/foxactor.ts";
import type { Game, GameEvent, GameKind } from "../game/game.ts";
import type { AnyChange, Part } from "../game/rules.ts";
import { shape } from "../game/shape.ts";
import type { Stage } from "../game/stage.ts";
import { createThing, THINGS } from "../game/things.ts";
import type { Beat } from "../judge/beat.ts";
import type { Distance } from "../judge/distance.ts";
import type { Expected } from "../judge/passage.ts";
import type { LinePlace } from "../music/sheet.ts";
import { RUN_TEXTS } from "../texts.ts";
import { heardNote, meantOf } from "./heardnote.ts";
import { sign, type TimeSign } from "./signs.ts";
import { type Answer, answerOf, setsOutFor, wayTo } from "./way.ts";
import "./therun.css";

/** In distances of the lines: the room below the notes for the signs of the time, and how large they are. */
const ROOM = 2.2;
const ABOVE_END = 0.65;
/** The same with two staffs: so far above the lower one. */
const BETWEEN = 1.6;
const PAW = 1.15;
const FLOWER = 2.7;
/** In distances of the lines from the left end of the staff: the fox starts on the top of the clef, and so covers nothing. */
const START = 1.7;
/** In seconds: how long one sees the fox stumble before it jumps back, and how long there is to read what was wrong. */
const STUMBLES = 1;
const READS = 2.8;
/** In seconds: the way out after the last note. */
const RUNS_OUT = 0.6;
const COMES_IN = 0.6;
/** In beats: before the first note, the words go, as then there is something else to read. */
const WORDS_GO = -1.2;

export const theRun: GameKind = {
  rules: "song",
  movements: ["run", "wobble", "listen"],
  things: ["paw-print"],
  room: { above: 0, below: ROOM },
  upright: true,
  make: (stage) => runOver(stage, RUN_TEXTS),
};

/** What the fox says. `hear`: when the game plays all of it, for each time. */
export type RunTexts = { readonly [Name in keyof typeof RUN_TEXTS]: string } & {
  readonly hear?: readonly string[];
  readonly heard?: string;
};

/** Also for "Listen" and the concert. `keeps`: the flowers of the finished phrases stay after a mistake. */
export function runOver(stage: Stage, TEXTS: RunTexts, keeps = false): Game {
  const { fox, behind, before } = stage;
  const flowers = layer("run-flowers");
  const answers = layer("run-answers");
  behind.append(flowers);
  before.append(answers);

  let part: Part | undefined;
  let notes: readonly Expected[] = [];
  let beat: Beat | undefined;
  /** What was told so far in this try. */
  let told: { note: Expected; answer: Answer; distance?: Distance }[] = [];
  /** Of the phrases which were finished before. */
  let kept: { note: Expected; answer: Answer; distance?: Distance }[] = [];
  /** The last note to which the fox was sent; -1: it is at the start. */
  let sent = -1;
  let hasBegun = false;
  let hasWords = false;
  /** The child is counted in; before that, the fox may have played it first. */
  let isCounted = false;
  let later: { at: number; act: () => void }[] = [];
  const after = (seconds: number, act: () => void) => later.push({ at: stage.now + seconds, act });
  const say = (text: string) => {
    hasWords = text !== "";
    stage.say(text);
  };

  /** On the line of this note, at its left end. */
  const startOf = (note: Expected | undefined): Found => ({
    find() {
      const line = note && stage.lineOf(note);
      // Not on the buttons, if there is so little room.
      return line && { x: line.left + START * line.lineDistance, y: Math.max(line.clef, (stage.plan?.bar ?? 0) + 0.9 * stage.foxSize) };
    },
  });
  /** On the line of this note, at its right end; as high as the note, so that the fox runs there on the level. */
  const endOf = (note: Expected): Found => ({
    find() {
      const [line, point] = [stage.lineOf(note), stage.pointOf(note)];
      return line && point && { x: Math.max(point.x, line.right - 0.7 * stage.foxSize), y: point.y };
    },
  });
  const outOf = (note: Expected): Found => ({
    find() {
      const point = stage.pointOf(note);
      return point && { x: stage.size.width + stage.foxSize, y: point.y };
    },
  });
  let start: Where = startOf(undefined);
  /** From the left edge of the screen to the start. */
  function comeIn(): void {
    const { now } = stage;
    const outside: Found = {
      find() {
        const point = stage.pointOf(start);
        return point && { x: -stage.foxSize, y: point.y };
      },
    };
    fox.follow([
      { how: "appear", to: outside, from: now, until: now, still: start },
      { how: "run", to: start, from: now, until: now + COMES_IN, still: start },
    ]);
  }

  /** `isFirst`: whatever it was going to do before is forgotten. */
  function send(note: Expected, due: number, secondsPerBeat: number, isFirst: boolean): void {
    const last = notes[note.index - 1];
    const from = sent < 0 ? start : notes[sent];
    sent = note.index;
    if (!isFirst) return void fox.jumpTo(note, due, true);
    // Lines next to each other are one way.
    const [here, there] = [last && stage.lineOf(last), stage.lineOf(note)];
    const isOther = here !== undefined && there !== undefined && !isBeside(here, there);
    const way = wayTo({
      from, to: note, due, secondsPerBeat,
      turn: isOther ? { exit: outOf(last), entry: startOf(note) } : undefined,
      now: stage.now,
      height: stage.foxSize,
      pointOf: (where) => stage.pointOf(where),
    });
    if (way === undefined) fox.jumpTo(note, due);
    else fox.follow(way, true);
  }

  function onAsk({ note, due }: GameEvent & { what: "ask" }): void {
    // Without the beat, the note is free to be read, and the fox comes when it was played.
    if (due === undefined || beat === undefined) return;
    const { length } = beat;
    setsOutFor(notes, note, length).filter(({ index }) => index > sent).forEach((one, i) => send(one, due + (one.start - note.start) * length, length, i === 0 && one === note));
  }

  function onVerdict(event: GameEvent & { what: "verdict" }): void {
    const { note, how, distance } = event;
    if (note === undefined) return;
    const answer = answerOf(event);
    // Without a beat, the same note may be tried several times.
    told = told.filter((one) => one.note !== note);
    told.push({ note, answer, distance });
    draw(note);
    if (part?.do === "find") {
      if (how === "right") {
        sent = note.index;
        fox.jumpTo(note);
        say("");
      } else if (how === "mistake") {
        // The note beside it tells which one was heard.
        fox.act("wobble");
        say("");
      } else say(TEXTS.again);
      return;
    }
    if (how === "mistake") {
      fox.act("stumble");
      after(STUMBLES, goBack);
    } else if (answer.tone === "unheard") {
      // It pricks its ears: it was the fox who did not hear.
      fox.act("listen", true);
    }
  }

  function goBack(): void {
    sent = -1;
    fox.jumpTo(start);
  }

  /** `isNew`: what opens or appears just now. */
  function draw(isNew?: Expected): void {
    flowers.replaceChildren();
    answers.replaceChildren();
    for (const { note, answer, distance } of [...kept, ...told]) {
      const [head, line] = [stage.placeOf(note), stage.lineOf(note)];
      if (head === undefined || line === undefined) continue;
      const { x, y, lineDistance: d } = head;
      const add = (to: HTMLElement, element: Element) => {
        element.classList.toggle("run-new", note === isNew);
        to.append(element);
      };
      const { tone, time } = answer;
      if (tone === "right") for (const { x, y } of headsOf(note, head)) add(flowers, flower(x, y, d));
      if (tone === "unheard") add(flowers, ring(x, y, d));
      if (tone === "wrong") {
        const meant = distance && meantOf(note, distance);
        const place = meant && stage.placeOf(meant);
        const heard = place && heardNote(meant, place, distance);
        if (heard !== undefined) add(answers, heard);
      }
      const point = { x, y: aboveKeys(stage, laneOf(line, headsOf(note, head)), d) };
      if (time === "in time" || time === "waited") {
        add(answers, time === "waited" ? paw(point.x, point.y, d) : createThing("paw-print", point, (PAW * d) / THINGS["paw-print"].size[1]));
      } else if (time !== undefined) add(answers, sign(time satisfies TimeSign, point, d));
    }
  }

  /** The heads of all which is struck together. */
  function headsOf(note: Expected, head: { x: number; y: number }): { x: number; y: number }[] {
    if (note.notes.length < 2) return [head];
    return note.notes.flatMap((one) => stage.placeOf({ ...note, notes: [one] }) ?? []);
  }

  const textOf = (change: AnyChange): string => {
    const texts: Partial<Record<AnyChange, string>> = {
      "phrase won": TEXTS.won,
      "all won": TEXTS.allWon,
      "less help": TEXTS.won,
      "other half": TEXTS.won,
      "to the phrase": TEXTS.won,
      heard: TEXTS.heard,
      hesitated: TEXTS.again,
      "getting to know": TEXTS.again,
      "not sure": TEXTS.again,
      "not heard": TEXTS.again,
    };
    return texts[change] ?? "";
  };

  return {
    begin(next) {
      const { phrase = 0 } = part ?? {};
      // They have opened already, and stay until all is played once more.
      if (keeps) kept = next.do === "hear" ? [] : [...kept, ...told.filter(({ note, answer }) => phrase + note.phrase < next.phrase && answer.tone === "right")];
      part = next;
      ({ notes } = next.passage);
      beat = undefined;
      told = [];
      later = [];
      isCounted = false;
      draw();
      const other = startOf(notes[0]);
      const [here, there] = [stage.pointOf(start), other.find()];
      const isThere = hasBegun && sent < 0 && here !== undefined && here.x === there?.x && here.y === there.y;
      sent = -1;
      // After a mistake, it has jumped back already.
      if (!isThere) {
        start = other;
        fox.stand(start);
        comeIn();
      }
      if (next.do === "find") say(TEXTS.now);
      else if (next.do === "hear") say(TEXTS.hear?.[next.progress?.won ?? 0] ?? "");
      else if (next.soundsFirst) say(TEXTS.listen);
      else say(hasBegun ? "" : TEXTS.begin);
      hasBegun = true;
    },
    hear(event) {
      if (event.what === "sounds") {
        ({ beat } = event);
        // It shows how it goes. There is time for all of it, so each jump follows the one before.
        event.passage.notes.forEach((note, i) => after(Math.max(0, event.beat.secondsAt(i === 0 ? note.start - 1 : event.passage.notes[i - 1].start) - stage.now), () => send(note, event.beat.secondsAt(note.start), event.beat.length, true)));
        if (part?.do === "hear") {
          after(Math.max(0, event.beat.secondsAt(WORDS_GO) - stage.now), () => say(""));
          for (const note of event.passage.notes) after(event.beat.secondsAt(note.start) - stage.now, () => {
            told.push({ note, answer: { tone: "right" } });
            draw(note);
          });
        }
      }
      if (event.what === "beat") {
        ({ beat } = event);
        isCounted = true;
        if (event.countIn > 0 && part?.soundsFirst === true) {
          later = [];
          goBack();
          say(TEXTS.now);
        }
      }
      if (event.what === "ask") onAsk(event);
      if (event.what === "wait") {
        if (sent > event.note.index) {
          // It had set out for a quick note already.
          sent = event.note.index;
          fox.jumpTo(event.note);
        } else fox.act("wobble", true);
      }
      if (event.what === "verdict") onVerdict(event);
    },
    over(change) {
      // What the frame then asks or tells goes before.
      if (change === undefined || change === "stopped") {
        say("");
        return 0;
      }
      if (change === "same again" || change === "more help" || change === "offer") {
        say(TEXTS.again);
        return READS;
      }
      say(textOf(change));
      // One sees what was wrong, and nothing is said of it: another one comes.
      if (change === "let go") return READS;
      if (change === "to the phrase") return 1.2;
      if (change === "not sure" || change === "not heard") return READS;
      const last = notes.at(-1);
      if (last === undefined) return READS;
      // Out of the line, and there it cheers.
      const { now } = stage;
      fox.runTo(endOf(last), now, now + RUNS_OUT);
      if (change === "hesitated" || change === "getting to know") return READS;
      after(RUNS_OUT + 0.05, () => fox.act("cheer"));
      return READS;
    },
    placed: () => draw(),
    draw({ now, beat: at }) {
      const due = later.filter((one) => one.at <= now);
      later = later.filter((one) => one.at > now);
      for (const { act } of due) act();
      if (hasWords && isCounted && at !== undefined && at > WORDS_GO) say("");
    },
  };
}

/** Whether these are one line, or stand side by side. Then their heights may still differ by a part of a pixel. */
export const isBeside = (one: Pick<LinePlace, "top" | "lineDistance">, other: Pick<LinePlace, "top">): boolean => Math.abs(one.top - other.top) < one.lineDistance;

/** How high the signs of the time are: below one staff, or between two; there they must not lie on what was struck. */
export function laneOf({ end, second, lineDistance: d }: LinePlace, heads: readonly { y: number }[]): number {
  if (second === undefined) return end - ABOVE_END * d;
  const isFree = (y: number) => heads.every((head) => Math.abs(head.y - y) > 1.15 * d);
  const usual = second - BETWEEN * d;
  return [0, -1, 1, -2].map((lines) => usual + lines * d).find(isFree) ?? usual;
}

/** With little room, as on a phone, the keys to be tapped lie over the end of the line: then what stands there is higher. */
export function aboveKeys({ size, helpPlan: { keys }, helpRange }: Pick<Stage, "size" | "helpPlan" | "helpRange">, y: number, d: number): number {
  return keys === undefined || helpRange?.tapped !== true ? y : Math.min(y, size.height - keys.height - 1.15 * d);
}

/** Behind a head whose tone was right, and so pale that the head and the lines are as easy to read as before. */
export function flower(x: number, y: number, d: number): SVGSVGElement {
  const size = FLOWER * d;
  const svg = shape("svg", { class: "run-flower", viewBox: "-1.5 -1.5 3 3", width: size, height: size });
  Object.assign(svg.style, { left: `${x - size / 2}px`, top: `${y - size / 2}px` });
  for (let i = 0; i < 5; i++) svg.append(shape("ellipse", { cx: 0, cy: -0.85, rx: 0.48, ry: 0.6, transform: `rotate(${72 * i})` }));
  return svg;
}

/** Only the outline of a paw print: the beat waited here. */
export function paw(x: number, y: number, d: number): SVGSVGElement {
  const size = PAW * 1.15 * d;
  const svg = shape("svg", { class: "run-waited", viewBox: "-1.1 -1.1 2.2 2.2", width: size, height: size });
  Object.assign(svg.style, { left: `${x - size / 2}px`, top: `${y - size / 2}px` });
  svg.append(shape("path", { d: "M0 -0.1C0.45 -0.1 0.75 0.35 0.65 0.65C0.55 0.95 0.25 0.8 0 0.8C-0.25 0.8 -0.55 0.95 -0.65 0.65C-0.75 0.35 -0.45 -0.1 0 -0.1Z" }));
  for (const [cx, cy, turn] of [[-0.78, -0.12, -25], [-0.3, -0.62, -8], [0.3, -0.62, 8], [0.78, -0.12, 25]]) svg.append(shape("ellipse", { cx, cy, rx: 0.19, ry: 0.28, transform: `rotate(${turn} ${cx} ${cy})` }));
  return svg;
}

/** The friendly dots, as we were not sure. */
export function ring(x: number, y: number, d: number): HTMLDivElement {
  const element = layer("game-unclear");
  Object.assign(element.style, { left: `${x - 1.25 * d}px`, top: `${y - 1.25 * d}px`, width: `${2.5 * d}px`, height: `${2.5 * d}px` });
  return element;
}

function layer(name: string): HTMLDivElement {
  const element = document.createElement("div");
  element.className = name;
  return element;
}
