// "Sleeping bear" (DESIGN.md, section 3): the fox sneaks through a cave. With each clap it hops one note further, and over each rest sleeps a bear:
// there, the fox stands still. Who claps in a rest wakes the bear, and it grunts and turns over.
//
// A rest is as much as a note here: it has its own place on the way, tells by a "z" for each beat how long it lasts, and is answered. A moon opens
// below it if all was quiet. What is a clap in a rest, and what only a late one for the note before it: `cave.ts`. Why so: docs/GAMES.md.

import type { Game, GameEvent, GameKind } from "../game/game.ts";
import { wantsLessMotion } from "../game/foxpictures.ts";
import type { Leg } from "../game/foxactor.ts";
import type { Part } from "../game/rules.ts";
import { shape } from "../game/shape.ts";
import type { Stage } from "../game/stage.ts";
import { createThing, THINGS } from "../game/things.ts";
import type { Beat } from "../judge/beat.ts";
import type { Passage } from "../judge/passage.ts";
import type { NoteVerdict } from "../judge/try.ts";
import type { HeadPlace } from "../music/sheet.ts";
import { SAYS } from "../texts.ts";
import { type Bear, beatOfClap, type Cave, caveOf, FOX, hopsOf, type Signs, type Silence, silenceAt, silencesOf } from "./cave.ts";
import { placeAt, TRACK } from "./course.ts";
import { sign } from "./signs.ts";
import "./bear.css";

/** Nothing is said while the child claps, so also nothing in the rests: there, the bear tells it, and the fox hushes only after the try. */
export const BEAR_SAYS = {
  begin: SAYS.clap,
  beginByKey: SAYS.play,
  /** The first mistake of a try. "Too late" has only its sign, or they would be five: here one learns to wait. */
  mistakes: { "too early": SAYS.early, "too late": "", missing: "", "too many": "", woken: SAYS.hush },
  won: SAYS.well,
};

/** In distances of the lines below the middle of the head: where the answers are, and how large. */
const ANSWERS = 2.4;
const PAW = 1.1;
const MOON = 1.5;
/** A clap where nothing is, a little lower, so that it covers neither the answers beside it nor the end of a rest. */
const EXTRA = 3.1;
/** From the lower end of a rest, which may be long, to the middle of its answer. */
const BELOW_REST = 0.85;
/** The same: how high the roof of the cave is above its ground, and how far that reaches up and down: beams are close below it. */
const ROOF = 4.1;
const FLOOR = { up: 0.45, down: 0.25 };
/** In seconds: to read what was wrong. */
const READS = 2.6;
/** In beats: before the first note, the words go. */
const WORDS_GO = -1.2;
/** In seconds: if the fox has less time than this until its next hop, one would not see that it stumbles. */
const SHORTEST_STUMBLE = 0.3;
/** In beats: later, nobody would know any more why it stumbles. */
const FORGETS = 1.5;

type Mistake = Exclude<keyof typeof BEAR_SAYS.mistakes, "woken">;
interface Told {
  what: "right" | "unsure" | Mistake;
  /** At a note, or at a beat where there is none. */
  index?: number;
  beat?: number;
}
/** Of a rest. "open": nothing is known yet. "unsure": perhaps there was a clap. */
type Peace = "open" | "kept" | "unsure" | "woken";

export const sleepingBear: GameKind = {
  rules: "clapping",
  movements: ["listen", "wobble"],
  things: ["bear-asleep", "bear-grunt", "paw-print"],
  track: { ...TRACK, fox: FOX },
  make,
};

function make(stage: Stage): Game {
  const { fox, behind, before } = stage;
  const caves = layer("bear-caves");
  const bears = layer("bear-bears");
  const answers = layer("bear-answers");
  behind.append(caves, bears);
  before.append(answers);

  let part: Part | undefined;
  let passage: Passage | undefined;
  let silences: Silence[] = [];
  let peace: Peace[] = [];
  /** So many beats of each rest are over: a "z" for each. */
  let slept: number[] = [];
  /** Also of those whose line was exchanged for a later one since. */
  let heads: (HeadPlace | undefined)[] = [];
  /** Which notes are to be seen now. */
  let seen: boolean[] = [];
  let size = "";
  let cave: Cave | undefined;
  /** What stands on the screen for each of `cave.bears`. */
  let drawn: { bear: Bear; element: HTMLElement; answer: HTMLElement }[] = [];
  let beat: Beat | undefined;
  let way: Leg[] = [];
  let told: Told[] = [];
  let firstMistake: keyof typeof BEAR_SAYS.mistakes | undefined;
  /** In seconds: a clap is heard so much later than it should be, as the judge has it. */
  let delay = 0;
  /** What the fox still wants to show, and when it has to go on with its way. */
  let startled: { how: "stumble" | "wobble"; since: number } | undefined;
  let goesOn: number | undefined;
  /** The rest in which was clapped when a mistake counted last, in beats of the phrase: there it glows, and not at the note after it. */
  let missed: number | undefined;
  /** The same in beats of the passage. */
  let glows: number | undefined;
  let hasBegun = false;
  let hasWords = false;
  const say = (text: string) => {
    hasWords = text !== "";
    stage.say(text);
  };
  const begin = () => (stage.isByMidi ? BEAR_SAYS.beginByKey : BEAR_SAYS.begin);

  /** All comes to its place, also in the midst of a try. */
  function place(): void {
    if (passage === undefined) return;
    const { width, height } = stage.size;
    if (size !== `${width} ${height}`) heads = [];
    size = `${width} ${height}`;
    const { notes } = passage;
    const present = notes.map((note) => (note.notes.length === 0 ? undefined : stage.placeOf(note)));
    seen = present.map((one) => one !== undefined);
    heads = present.map((one, i) => one ?? heads[i]);
    cave = caveOf(silences, heads, silences.flatMap(signsOf), width);
    drawCaves();
    drawBears();
    answers.replaceChildren();
    for (const one of told) drawAnswer(one, false);
    goAlong();
  }

  /** Only those which are shown now. */
  function signsOf({ after, before: next }: Silence, silence: number): Signs[] {
    const { notes } = passage!;
    const left = after === undefined ? [] : stage.restsBeside(notes[after]).after;
    const right = next === undefined ? [] : stage.restsBeside(notes[next]).before;
    // Within a line, both tell of the same ones.
    if (left.length > 0 && right.length > 0 && left[0].x === right[0].x && left[0].y === right[0].y) return [{ silence, places: left, isAfter: true, isBefore: true }];
    return [{ silence, places: left, isAfter: true, isBefore: false }, { silence, places: right, isAfter: false, isBefore: true }].filter(({ places }) => places.length > 0);
  }

  /** The fox goes on along its way, wherever that is by now. */
  function goAlong(): void {
    startled = goesOn = undefined;
    if (passage === undefined || beat === undefined) return;
    way = hopsOf(passage, beat, () => cave, wantsLessMotion());
    fox.follow(way);
  }

  /** Some notes of this line are shown now. NOTE: Another one may have come to its place. */
  const isShown = (row: number) => cave?.spots.some((spot, i) => spot.row === row && seen[i]) === true;

  function drawCaves(): void {
    caves.replaceChildren();
    if (cave === undefined) return;
    const { lineDistance: d, rows } = cave;
    const wide = stage.size.width + 2 * stage.edge.x;
    rows.forEach(({ y }, row) => {
      if (!isShown(row)) return;
      const svg = shape("svg", { class: "bear-cave", width: wide, height: (ROOF + FLOOR.down) * d, viewBox: `0 0 ${wide / d} ${ROOF + FLOOR.down}`, preserveAspectRatio: "none" });
      Object.assign(svg.style, { left: `${-stage.edge.x}px`, top: `${y - ROOF * d}px` });
      svg.append(shape("path", { class: "bear-hall", d: roofOf(wide / d) }), shape("rect", { class: "bear-floor", x: 0, y: ROOF - FLOOR.up, width: wide / d, height: FLOOR.up + FLOOR.down }));
      caves.append(svg);
    });
  }

  function drawBears(): void {
    bears.replaceChildren();
    drawn = [];
    for (const bear of cave?.bears ?? []) {
      const [element, answer] = [layer("bear-bear"), layer("bear-rest")];
      bears.append(element, answer);
      drawn.push({ bear, element, answer });
      drawBear(bear, element, answer, false);
    }
  }

  function drawBear({ signs: { silence }, x, y, height, sign: at, bottom }: Bear, element: HTMLElement, answer: HTMLElement, isNew: boolean): void {
    const d = cave!.lineDistance;
    const state = peace[silence];
    const isAwake = state === "woken";
    // It looks at the fox, which comes from the left.
    const thing = createThing(isAwake ? "bear-grunt" : "bear-asleep", { x, y }, height, isAwake ? "bear-grunts" : "bear-sleeps");
    if (isNew) thing.classList.add("bear-new");
    element.replaceChildren(thing);
    if (state === "open") for (let i = 0; i < slept[silence]; i++) element.append(breathOf(i, x, y, height));

    const { from, until } = silences[silence];
    const point = { x: at.x, y: at.y + Math.max(ANSWERS * d, bottom + BELOW_REST * d) };
    const isMissed = glows !== undefined && glows >= from - 1e-6 && glows < until - 1e-6;
    const own = state === "unsure" ? sign("unsure", point, d) : isAwake ? sign("too many", point, d) : moonAt(point, d, state === "kept");
    if (isNew) own.classList.add("bear-new");
    answer.replaceChildren(own);
    if (isMissed) {
      const glow = layer("game-glow bear-glow");
      const wide = 3.2 * d;
      Object.assign(glow.style, { left: `${at.x - wide / 2}px`, top: `${at.y - wide / 2}px`, width: `${wide}px`, height: `${wide}px` });
      answer.prepend(glow);
    }
  }

  /** Over the head of the bear, which lies on the left. */
  function breathOf(i: number, x: number, y: number, height: number): SVGSVGElement {
    const [wide, high] = THINGS["bear-asleep"].size;
    const large = (0.26 + 0.05 * i) * height;
    const svg = shape("svg", { class: "bear-breath", viewBox: "0 0 10 10", width: large, height: large });
    Object.assign(svg.style, { left: `${x + (-0.42 + 0.13 * i) * wide * height}px`, top: `${y - (0.9 + 0.1 * i) * high * height - large / 2}px` });
    svg.append(shape("path", { d: "M1.500 1.500H8.500L1.500 8.500H8.500" }));
    return svg;
  }

  function setPeace(silence: number, state: Peace): void {
    if (peace[silence] !== "open") return;
    peace[silence] = state;
    for (const { bear, element, answer } of drawn) if (bear.signs.silence === silence) drawBear(bear, element, answer, true);
  }

  function drawAnswer({ what, index, beat: at }: Told, isNew: boolean): void {
    if (passage === undefined) return;
    const { notes } = passage;
    const head = at === undefined ? heads[index ?? 0] : placeAt(passage, heads, at, stage.size.width);
    // At a line which is gone, there is nothing to tell any more.
    if (head === undefined || !seen[index ?? Math.max(0, notes.filter(({ start }) => start <= at!).length - 1)]) return;
    const { x, y, lineDistance: d } = head;
    const point = { x, y: y + (at === undefined ? ANSWERS : EXTRA) * d };
    const answer = what === "right" ? createThing("paw-print", point, (PAW * d) / THINGS["paw-print"].size[1]) : sign(what, point, d);
    if (isNew) answer.classList.add("bear-new");
    answers.append(answer);
  }

  function tell(one: Told): void {
    told.push(one);
    drawAnswer(one, true);
  }

  function onVerdict({ how, verdict }: GameEvent & { what: "verdict" }): void {
    // Whatever was clapped to go on again.
    if (passage === undefined || beat === undefined) return;
    const { result, note, offset, strike } = verdict;
    if (strike !== undefined && offset !== undefined) delay = strike.late - offset;
    if (result !== "too many") {
      // All claps are told in their order, so what is before this note is over.
      silences.forEach(({ before: next }, k) => {
        if (note !== undefined && next !== undefined && next <= note.index) setPeace(k, "kept");
      });
      if (how !== "mistake") return tell({ what: how, index: note?.index });
    }
    const at = beatOfClap(verdict, beat, delay);
    const silence = result === "too many" ? silenceAt(silences, passage, at) : undefined;
    if (how !== "mistake") {
      if (silence !== undefined) setPeace(silence, "unsure");
      return;
    }
    const what = result as Mistake;
    firstMistake ??= silence === undefined ? what : "woken";
    startled = { how: silence === undefined ? "stumble" : "wobble", since: stage.now };
    if (silence !== undefined) return setPeace(silence, "woken");
    tell(result === "too many" ? { what, beat: at } : { what, index: note?.index });
  }

  /** The fox wobbles or stumbles where it stands, as long as there is time until its next hop. */
  function startle(now: number): void {
    if (goesOn !== undefined && now >= goesOn) goAlong();
    if (startled === undefined || beat === undefined) return;
    if (now > startled.since + FORGETS * beat.length) return void (startled = undefined);
    const isFlying = way.some(({ how, from, until }) => how === "leap" && from <= now && now < until);
    const next = way.find(({ from }) => from > now)?.from ?? Infinity;
    if (isFlying || next - now < SHORTEST_STUMBLE) return;
    goesOn = Math.min(next, now + fox.act(startled.how));
    startled = undefined;
  }

  /** Which rest the first flaw of the try was in, in beats of the phrase: the rules count that one (`rhythm.ts`), and let the note after it glow. */
  function flawIn(verdicts: readonly NoteVerdict[]): number | undefined {
    const flaw = verdicts.find(({ result }) => result !== "right" && result !== "not sure");
    if (passage === undefined || beat === undefined || flaw?.result !== "too many") return undefined;
    const silence = silenceAt(silences, passage, beatOfClap(flaw, beat, delay));
    return silence === undefined ? undefined : silences[silence].from + startOf(passage);
  }

  return {
    begin(next) {
      part = next;
      ({ passage } = next);
      silences = silencesOf(passage);
      peace = silences.map(() => "open");
      slept = silences.map(() => 0);
      if (next.glows === undefined) missed = undefined;
      glows = missed === undefined ? undefined : missed - startOf(passage);
      stage.element.classList.toggle("bear-rest-glows", glows !== undefined);
      [heads, told, way] = [[], [], []];
      beat = undefined;
      delay = 0;
      firstMistake = startled = goesOn = undefined;
      place();
      fox.stand(cave === undefined ? { across: 0.3 } : { find: () => cave?.rows.at(0) });
      if (next.do === "ready") fox.act("listen", true);
      const isNew = next.countAlong || !hasBegun;
      say(next.do !== "play" || next.soundsFirst || !isNew ? "" : begin());
      hasBegun ||= next.do === "play";
    },
    hear(event) {
      if (event.what === "sounds") {
        // It shows how it goes.
        ({ beat } = event);
        goAlong();
      }
      if (event.what === "beat" && part?.do === "play") {
        ({ beat } = event);
        slept = silences.map(() => 0);
        fox.stand({ find: () => cave?.rows.at(0) });
        place();
        if (part.soundsFirst) say(begin());
      }
      if (event.what === "verdict") onVerdict(event);
    },
    over(change, { verdicts }) {
      // What the frame then asks or tells goes before.
      if (change === undefined || change === "stopped" || change === "ready" || change === "not heard") {
        say("");
        return 0;
      }
      // The last rest is over as well.
      silences.forEach((_, k) => setPeace(k, "kept"));
      const isWon = change === "phrase won" || change === "all won";
      const isMistake = change === "same again" || change === "more help" || change === "offer";
      if (isMistake) missed = flawIn(verdicts);
      const isStep = isWon || change === "less help" || change === "other half";
      say(isStep ? BEAR_SAYS.won : isMistake && firstMistake !== undefined ? BEAR_SAYS.mistakes[firstMistake] : "");
      return isWon ? Math.max(READS, fox.act("cheer") + 0.3) : READS;
    },
    placed: place,
    draw({ now, beat: at }) {
      if (hasWords && at !== undefined && at > WORDS_GO && at < 0) say("");
      startle(now);
      if (beat === undefined) return;
      const present = beat.beatAt(now);
      silences.forEach(({ from, until }, k) => {
        const beats = Math.max(0, Math.ceil(Math.min(present, until) - from - 1e-6));
        if (peace[k] !== "open" || beats <= slept[k]) return;
        for (const { bear, element } of drawn) {
          if (bear.signs.silence !== k) continue;
          for (let i = slept[k]; i < beats; i++) element.append(breathOf(i, bear.x, bear.y, bear.height));
        }
        slept[k] = beats;
      });
    },
    end() {
      stage.element.classList.remove("bear-rest-glows");
    },
  };
}

/** In beats of the phrase: where the passage begins. It may be only its second half. */
function startOf({ notes }: Passage): number {
  const [first] = notes;
  return first === undefined || first.notes.length === 0 ? 0 : first.notes[0].start - first.start;
}

/** Empty until it was quiet; so it differs by its shape, and not only by its colour. */
function moonAt({ x, y }: { x: number; y: number }, d: number, isKept: boolean): SVGSVGElement {
  const large = MOON * d;
  const svg = shape("svg", { class: isKept ? "bear-moon bear-moon-kept" : "bear-moon", viewBox: "0 0 24 24", width: large, height: large });
  Object.assign(svg.style, { left: `${x - large / 2}px`, top: `${y - large / 2}px` });
  svg.append(shape("path", { d: "M14 2.500A9.800 9.800 0 1 0 21.500 16 8.400 8.400 0 0 1 14 2.500Z" }));
  return svg;
}

/** The hall of the cave, in distances of the lines: always the same stones hang from its roof. Its sides are beyond the screen. */
function roofOf(wide: number): string {
  const STONES = [0.55, 0.95, 0.35, 0.8, 0.45, 1.1, 0.6];
  const STEP = 3.4;
  let d = `M-1 ${ROOF}V0.250H0`;
  for (let i = 0; i * STEP < wide + 1; i++) {
    const [from, deep] = [i * STEP, STONES[i % STONES.length]];
    d += `Q${(from + 0.32 * STEP).toFixed(2)} 0.050 ${(from + 0.5 * STEP).toFixed(2)} ${deep}Q${(from + 0.68 * STEP).toFixed(2)} 0.050 ${(from + STEP).toFixed(2)} 0.250`;
  }
  return `${d}V${ROOF}Z`;
}

function layer(name: string): HTMLDivElement {
  const element = document.createElement("div");
  element.className = name;
  return element;
}
