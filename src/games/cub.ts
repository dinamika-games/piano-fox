// "Mother and cub" (DESIGN.md, section 3): both hands, in time. The cub is the fox of the child, and runs over the staff of the right hand; its
// mother runs over that of the left one. First they take turns, then they run side by side.
//
// Whose turn it is, one sees at once: only that one runs, and there is light on its staff. The other one waits, pale, and is called before it
// has to go on. When they run and what they do at a mistake is as in "The run". Why so: docs/GAMES.md, "Mother and cub".

import { FoxActor, type Found, type Where } from "../game/foxactor.ts";
import { wantsLessMotion } from "../game/foxpictures.ts";
import type { Game, GameEvent, GameKind } from "../game/game.ts";
import type { AnyChange, Part } from "../game/rules.ts";
import { shape } from "../game/shape.ts";
import type { Fox, Stage } from "../game/stage.ts";
import { createThing, placeThing, THINGS } from "../game/things.ts";
import type { Beat } from "../judge/beat.ts";
import type { Distance } from "../judge/distance.ts";
import type { Expected } from "../judge/passage.ts";
import type { Hand } from "../music/abc.ts";
import type { HeadPlace, LinePlace } from "../music/sheet.ts";
import { SAYS } from "../texts.ts";
import { heardNote } from "./heardnote.ts";
import { MOTHER, sizeOfMother, transformOf } from "./mother.ts";
import { sign, type TimeSign } from "./signs.ts";
import { flower, isBeside, laneOf, paw, ring } from "./therun.ts";
import { handsAt, HANDS, missedBy, ownOf, type Turn, turnsOf } from "./turns.ts";
import { type Answer, answerOf, setsOutFor, wayTo } from "./way.ts";
import "./cub.css";

export const CUB_SAYS = { begin: SAYS.turn, listen: SAYS.listen, again: SAYS.again, won: SAYS.well };

/** In distances of the lines: so large a paw print is; so far above and below its staff the light goes; and where they start, as in "The run". */
const PAW = 1.15;
const LIGHT = 1.1;
const START = 1.7;
/** In seconds, as in "The run": one sees them stumble before they go back, and there is time to read what was wrong. */
const STUMBLES = 1;
const READS = 2.8;
const RUNS_OUT = 0.6;
const COMES_IN = 0.6;
/** In beats: before the first note, the words go. */
const WORDS_GO = -1.2;
/** In seconds: how long one sees the mother and her cub at the end. */
const GLAD = 5.5;
/** At the end, as parts of the screen: how high the cub is, where both stand, and how wide the row of flowers is. */
const FRONT = { tall: 0.3, widest: 0.2, stands: 0.9, cub: 0.6, mother: 0.4, row: 0.8 } as const;

export const motherAndCub: GameKind = {
  rules: "song",
  movements: ["run", "wobble", "listen"],
  things: ["paw-print", "fox-mother"],
  large: { movements: ["breathe", "stand", "cheer"], things: ["fox-mother"] },
  upright: true,
  make: (stage) => cubGame(stage),
};

/** One of the two. */
interface Runner {
  readonly hand: Hand;
  readonly fox: Pick<Fox, "jumpTo" | "follow" | "runTo" | "act" | "stand">;
  /** How high it is, as a fox. */
  size(): number;
  /** Where it is, or is just going: a note of its own hand, or the start of the line of this note. */
  at: Where;
  line: Expected | undefined;
  /** The number of the last note to which it was sent; -1: it is at the start. */
  sent: number;
}

interface Told {
  note: Expected;
  answer: Answer;
  distance?: Distance;
  struck: readonly number[];
}

function cubGame(stage: Stage): Game {
  const { behind, before } = stage;
  stage.element.classList.add("cub-game");
  const [lights, flowers, answers, calls] = ["cub-lights", "cub-flowers", "cub-answers", "cub-calls"].map(layer);
  behind.append(lights, flowers);
  const light = { right: layer("cub-light"), left: layer("cub-light") };
  lights.append(light.right, light.left);

  let part: Part | undefined;
  let notes: readonly Expected[] = [];
  let turns: readonly Turn[] = [];
  /** What each hand has of each note. */
  let own: Record<Hand, ReadonlyMap<Expected, Expected>> = { right: new Map(), left: new Map() };
  let beat: Beat | undefined;
  let secondsPerBeat = 0.75;
  let told: Told[] = [];
  /** Without a beat, whose note is asked for. */
  let asked: Expected | undefined;
  let hasBegun = false;
  let hasWords = false;
  let isCounted = false;
  /** Those which play now, or are called; the others wait. */
  let active: readonly Hand[] = [];
  /** The phrase is over, and nobody waits any more. */
  let isDone = false;
  /** At the end, they stand before the child. */
  let isInFront = false;
  let later: { at: number; act: () => void }[] = [];
  const after = (seconds: number, act: () => void) => later.push({ at: stage.now + seconds, act });
  const say = (text: string) => {
    hasWords = text !== "";
    stage.say(text);
  };

  let motherSize = 0;
  const picture = createThing("fox-mother", { x: 0, y: 0 }, stage.foxSize, "cub-mother");
  const mother = new FoxActor((where) => stage.pointOf(where), (name) => MOTHER.get(name), () => motherSize);
  let shown = "";
  // Until it is known where she is.
  picture.hidden = true;
  before.append(picture, answers, calls);
  const runners: readonly Runner[] = [
    { hand: "right", fox: stage.fox, size: () => stage.foxSize, at: { across: 0 }, line: undefined, sent: -1 },
    {
      hand: "left",
      fox: {
        jumpTo: (where, due, then) => mother.jumpTo(where, stage.now, { landing: due, secondsPerBeat, then }),
        follow: (way, lands) => mother.follow(way, secondsPerBeat, lands ? stage.now : undefined),
        runTo: (where, from, until) => mother.runTo(where, from, until, secondsPerBeat),
        act: (movement, loop) => mother.act(movement, stage.now, { secondsPerBeat, loop }),
        stand: (where) => mother.stand(where),
      },
      size: () => motherSize,
      at: { across: 0 },
      line: undefined,
      sent: -1,
    },
  ];
  const runnersOf = (note: Expected) => runners.filter(({ hand }) => own[hand].has(note));

  /** The upper line of the staff of this hand. */
  const staffOf = (hand: Hand, line: LinePlace) => (hand === "left" ? (line.second ?? line.top) : line.top);
  /** On the clef of its own staff, on the line of this note. There it covers nothing. */
  const startOf = (hand: Hand, note: Expected | undefined): Found => ({
    find() {
      const line = note && stage.lineOf(note);
      if (line === undefined) return undefined;
      const x = line.left + START * line.lineDistance;
      return { x, y: hand === "left" ? staffOf(hand, line) : Math.max(line.clef, (stage.plan?.bar ?? 0) + 0.9 * stage.foxSize) };
    },
  });
  /** Out of the line on the right, as high as this place. */
  const outOf = (where: Where, x: (line: LinePlace | undefined) => number, line: Expected | undefined): Found => ({
    find() {
      const point = stage.pointOf(where);
      return point && { x: Math.max(point.x, x(line && stage.lineOf(line))), y: point.y };
    },
  });
  const goToStart = (runner: Runner, line: Expected | undefined) => Object.assign(runner, { at: startOf(runner.hand, line), line, sent: -1 });

  function comeIn(runner: Runner): void {
    const { now } = stage;
    const { at: start, fox } = runner;
    const outside: Found = {
      find() {
        const point = stage.pointOf(start);
        return point && { x: -runner.size(), y: point.y };
      },
    };
    fox.follow([
      { how: "appear", to: outside, from: now, until: now, still: start },
      { how: "run", to: start, from: now, until: now + COMES_IN, still: start },
    ]);
  }

  const areApart = (one: Expected | undefined, other: Expected) => {
    const [here, there] = [one && stage.lineOf(one), stage.lineOf(other)];
    return here !== undefined && there !== undefined && !isBeside(here, there);
  };

  /** Each whose note it is goes there. `isFirst`: whatever it was going to do before is forgotten. */
  function send(note: Expected, due: number, isFirst: boolean): void {
    for (const runner of runners) {
      const to = own[runner.hand].get(note);
      if (to === undefined) {
        // It comes along to the next line, and waits there.
        if (areApart(runner.line, note)) runner.fox.stand(goToStart(runner, note).at);
        continue;
      }
      if (note.index <= runner.sent) continue;
      const { at: from, line, fox } = runner;
      // Of quick notes, it goes on to the next one by itself.
      const goesOn = !isFirst && runner.sent === note.index - 1;
      const isOther = areApart(line, note);
      Object.assign(runner, { at: to, line: note, sent: note.index });
      if (goesOn) {
        fox.jumpTo(to, due, true);
        continue;
      }
      const way = wayTo({
        from, to, due, secondsPerBeat,
        turn: isOther ? { exit: outOf(from, () => stage.size.width + runner.size(), undefined), entry: startOf(runner.hand, note) } : undefined,
        now: stage.now,
        height: runner.size(),
        pointOf: (where) => stage.pointOf(where),
      });
      if (way === undefined) fox.jumpTo(to, due);
      else fox.follow(way, true);
    }
  }

  function goBack(): void {
    for (const runner of runners) runner.fox.jumpTo(goToStart(runner, notes[0]).at);
  }

  function onVerdict(event: GameEvent & { what: "verdict" }): void {
    const { note, how, distance, verdict } = event;
    if (note === undefined) return;
    const answer = answerOf(event);
    const struck = verdict.played.flatMap(({ what }) => (what === "clap" ? [] : [what]));
    // Without a beat, the same note may be tried several times.
    told = told.filter((one) => one.note !== note);
    told.push({ note, answer, distance, struck });
    draw(note);
    const hands = missedBy(note, struck, distance?.wanted);
    const missed = runners.filter(({ hand }) => hands.includes(hand));
    if (part?.do === "find") {
      if (how === "right") {
        for (const runner of runnersOf(note)) {
          const to = own[runner.hand].get(note) as Expected;
          Object.assign(runner, { at: to, line: note, sent: note.index });
          runner.fox.jumpTo(to);
        }
        say("");
      } else if (how === "mistake") {
        for (const { fox } of missed) fox.act("wobble");
        say("");
      } else say(CUB_SAYS.again);
      return;
    }
    if (how === "mistake") {
      // Only the one whose note it was stumbles, but both go back: they run together.
      for (const { fox } of missed) fox.act("stumble");
      after(STUMBLES, goBack);
    } else if (answer.tone === "unheard") for (const { fox } of missed) fox.act("listen", true);
  }

  /** `isNew`: what opens or appears just now. */
  function draw(isNew?: Expected): void {
    flowers.replaceChildren();
    answers.replaceChildren();
    for (const { note, answer: { tone, time }, distance, struck } of told) {
      const line = stage.lineOf(note);
      if (line === undefined) continue;
      const add = (to: HTMLElement, element: Element) => {
        element.classList.toggle("cub-new", note === isNew);
        to.append(element);
      };
      // Each key by itself, so that one sees which hand was right.
      const heads = note.notes.flatMap((one) => {
        const single = { ...note, notes: [one] };
        const head = stage.placeOf(single);
        return head === undefined ? [] : [{ ...head, single, key: one.key }];
      });
      if (heads.length === 0) continue;
      const d = line.lineDistance;
      for (const head of heads) {
        const { x, y, key, single } = head;
        if (tone === "right" || (heads.length > 1 && struck.includes(key))) add(flowers, flower(x, y, d));
        else if (tone === "unheard") add(flowers, ring(x, y, d));
        const heard = tone === "wrong" && distance?.wanted === key ? heardNote(single, head, distance) : undefined;
        if (heard !== undefined) add(answers, heard);
      }
      const point = { x: heads[heads.length - 1].x, y: laneOf(line, heads) };
      if (time === "waited") add(answers, paw(point.x, point.y, d));
      else if (time === "in time") add(answers, createThing("paw-print", point, (PAW * d) / THINGS["paw-print"].size[1]));
      else if (time !== undefined) add(answers, sign(time satisfies TimeSign, point, d));
    }
  }

  /** Where each hand reads now, or will begin: its next note, or its last one. */
  function readsAt(hand: Hand, at: number): Expected | undefined {
    const all = [...own[hand].values()];
    return all.find(({ start, length }) => start + length > at + 1e-6) ?? all.at(-1);
  }

  /** Whoever is on the way to its next note already is not waiting any more, also if it is called only later. */
  function playing(at: number): Hand[] {
    const hands = handsAt(turns, at);
    return HANDS.filter((hand) => hands.includes(hand) || runners.some((runner) => runner.hand === hand && (notes[runner.sent]?.start ?? -Infinity) > at));
  }

  /** The light goes to whoever plays. `isCalled`: with three strokes over the note at which it begins, so that one finds it before it is due. */
  function showTurns(at: number, isCalled: boolean): void {
    const hands = isInFront ? HANDS : asked !== undefined ? HANDS.filter((hand) => own[hand].has(asked as Expected)) : playing(at);
    for (const hand of HANDS) {
      const note = asked ?? readsAt(hand, at);
      const line = note && stage.lineOf(note);
      const isOn = hands.includes(hand) && line !== undefined && !isInFront;
      light[hand].classList.toggle("cub-lit", isOn);
      if (!isOn) continue;
      const d = line.lineDistance;
      const [left, top] = [line.left, staffOf(hand, line) - LIGHT * d];
      Object.assign(light[hand].style, { left: `${left}px`, top: `${top}px`, width: `${line.right - left}px`, height: `${(4 + 2 * LIGHT) * d}px` });
    }
    if (hands.length === active.length && hands.every((hand) => active.includes(hand))) return;
    const called = hands.filter((hand) => !active.includes(hand));
    active = hands;
    stage.element.classList.toggle("cub-waits", !hands.includes("right"));
    picture.classList.toggle("cub-pale", !hands.includes("left"));
    if (!isCalled) return;
    for (const hand of called) {
      // The pictures of the cub have no hop on the spot.
      runners.find((runner) => runner.hand === hand && hand === "left")?.fox.act("called");
      const first = readsAt(hand, at);
      const head = first && stage.placeOf(first);
      if (head !== undefined) calls.replaceChildren(strokes(head));
    }
  }

  function measure(): void {
    if (isInFront) return;
    const lefts = notes.flatMap((note) => own.left.get(note) ?? []);
    const stands = lefts.flatMap((note) => stage.pointOf(note) ?? []);
    const heads = notes.flatMap((note) => note.notes.flatMap((one) => stage.placeOf({ ...note, notes: [one] }) ?? []));
    motherSize = sizeOfMother(stage.foxSize, stands, heads);
    placeThing(picture, "fox-mother", { x: 0, y: 0 }, motherSize);
  }

  function comeToTheFront(): void {
    isInFront = true;
    const size = () => Math.min(FRONT.tall * stage.size.height, FRONT.widest * stage.size.width);
    const placeOf = (across: number): Found => ({ find: () => ({ x: across * stage.size.width, y: groundOf(stage) }) });
    stage.growFox(size());
    motherSize = size();
    picture.replaceWith(large);
    large.hidden = true;
    shown = "";
    placeThing(large, "fox-mother", { x: 0, y: 0 }, motherSize);
    flowers.replaceChildren();
    answers.replaceChildren();
    calls.replaceChildren();
    for (const { hand, fox } of runners) {
      fox.stand(placeOf(hand === "right" ? FRONT.cub : FRONT.mother));
      fox.act("cheer", true);
    }
    before.prepend(garland);
    fillGarland();
    showTurns(0, false);
  }
  /** The same picture, sharp enough for the end. */
  const large = createThing("fox-mother", { x: 0, y: 0 }, stage.foxSize, "cub-mother", 2 * stage.foxSize);
  const garland = layer("cub-garland");
  /** One flower for each phrase, on both sides of them and between. */
  function fillGarland(): void {
    const { width, height } = stage.size;
    const count = (part?.phrase ?? 0) + 1;
    // A flower is about 2.5 of these wide, and they must not lie on each other.
    const d = Math.min(0.036 * Math.min(width, 1.6 * height), (FRONT.row * width) / Math.max(1, count - 1) / 2.7);
    garland.replaceChildren(
      ...Array.from({ length: count }, (_, i) => {
        const across = count === 1 ? 0 : (2 * i) / (count - 1) - 1;
        const one = flower((0.5 + (across * FRONT.row) / 2) * width, (0.34 + 0.16 * across ** 2) * height, d);
        one.classList.add("cub-new");
        one.style.animationDelay = `${0.12 * i}s`;
        return one;
      }),
    );
  }

  const textOf = (change: AnyChange): string => {
    if (["phrase won", "all won", "less help", "other half", "to the phrase"].includes(change)) return CUB_SAYS.won;
    return ["hesitated", "getting to know", "not sure", "not heard"].includes(change) ? CUB_SAYS.again : "";
  };

  return {
    begin(next) {
      if (isInFront) {
        isInFront = false;
        large.replaceWith(picture);
        shown = "";
        garland.remove();
      }
      part = next;
      ({ notes } = next.passage);
      own = { right: ownNotes(notes, "right"), left: ownNotes(notes, "left") };
      turns = turnsOf(next.passage);
      secondsPerBeat = 60 / (next.tempo ?? 80);
      beat = undefined;
      told = [];
      later = [];
      asked = undefined;
      isDone = false;
      isCounted = false;
      calls.replaceChildren();
      measure();
      draw();
      for (const runner of runners) {
        const before = runner.sent < 0 && hasBegun ? stage.pointOf(runner.at) : undefined;
        const there = stage.pointOf(goToStart(runner, notes[0]).at);
        // After a mistake, it has jumped back already.
        if (before !== undefined && before.x === there?.x && before.y === there.y) continue;
        runner.fox.stand(runner.at);
        comeIn(runner);
      }
      if (next.do === "find") asked = notes[0];
      showTurns(-Infinity, false);
      if (next.do === "find") say(CUB_SAYS.begin);
      else if (next.soundsFirst) say(CUB_SAYS.listen);
      else say(hasBegun ? "" : CUB_SAYS.begin);
      hasBegun = true;
    },
    hear(event) {
      if (event.what === "sounds") {
        ({ beat } = event);
        const { notes: all } = event.passage;
        // It shows how it goes. There is time for all of it, so each jump follows the one before.
        all.forEach((note, i) => after(Math.max(0, event.beat.secondsAt(i === 0 ? note.start - 1 : all[i - 1].start) - stage.now), () => send(notes[note.index] ?? note, event.beat.secondsAt(note.start), true)));
      }
      if (event.what === "beat") {
        ({ beat } = event);
        isCounted = true;
        if (event.countIn > 0 && part?.soundsFirst === true) {
          later = [];
          goBack();
          say(CUB_SAYS.begin);
        }
      }
      if (event.what === "ask") {
        const { note, due } = event;
        // Without the beat, the note is free to be read, and they come when it was played.
        if (due === undefined || beat === undefined) asked = note;
        else setsOutFor(notes, note, secondsPerBeat).forEach((one, i) => send(one, due + (one.start - note.start) * secondsPerBeat, i === 0));
      }
      if (event.what === "wait") {
        for (const runner of runnersOf(event.note)) {
          const to = own[runner.hand].get(event.note) as Expected;
          // It had set out for a quick note already.
          if (runner.sent > event.note.index) runner.fox.jumpTo(to);
          else runner.fox.act("wobble", true);
          Object.assign(runner, { at: to, line: event.note, sent: event.note.index });
        }
      }
      if (event.what === "verdict") onVerdict(event);
    },
    over(change) {
      if (change === undefined || change === "stopped") {
        say("");
        return 0;
      }
      if (change === "same again" || change === "more help" || change === "offer") {
        say(CUB_SAYS.again);
        return READS;
      }
      say(textOf(change));
      if (change === "to the phrase") return 1.2;
      if (change === "not sure" || change === "not heard") return READS;
      const last = notes.at(-1);
      if (last === undefined) return READS;
      // Both run out of the line, side by side, and there they cheer.
      const { now } = stage;
      active = HANDS;
      stage.element.classList.remove("cub-waits");
      picture.classList.remove("cub-pale");
      calls.replaceChildren();
      isDone = true;
      for (const runner of runners) {
        const { at, fox } = runner;
        fox.runTo(outOf(at, (line) => (line?.right ?? stage.size.width) - 0.75 * runner.size(), last), now, now + RUNS_OUT);
        // The next time it comes in anew.
        runner.sent = Infinity;
      }
      if (change === "hesitated" || change === "getting to know") return READS;
      after(RUNS_OUT + 0.05, () => {
        if (change !== "all won") for (const { fox } of runners) fox.act("cheer");
        else comeToTheFront();
      });
      return change === "all won" ? GLAD : READS;
    },
    placed() {
      if (isInFront) {
        motherSize = stage.foxSize;
        placeThing(large, "fox-mother", { x: 0, y: 0 }, motherSize);
        return fillGarland();
      }
      measure();
      calls.replaceChildren();
      const now = notes.find((note) => stage.lineOf(note) !== undefined);
      // Whoever stood on a line which is not to be seen any more waits at the start of that which is.
      for (const runner of runners) if (now !== undefined && runner.line !== undefined && stage.pointOf(runner.at) === undefined) runner.fox.stand(goToStart(runner, now).at);
      draw();
    },
    draw({ now, beat: at }) {
      const due = later.filter((one) => one.at <= now);
      later = later.filter((one) => one.at > now);
      for (const { act } of due) act();
      if (hasWords && isCounted && at !== undefined && at > WORDS_GO) say("");
      const reached = at ?? (beat !== undefined && now >= beat.start ? beat.beatAt(now) : undefined);
      if (isDone) {
        // The light stays where it was.
      } else if (reached !== undefined && part?.do === "play") showTurns(reached, true);
      else if (asked !== undefined) showTurns(0, false);
      const pose = mother.pictureAt(now, wantsLessMotion());
      const element = isInFront ? large : picture;
      const moved = pose === undefined ? "" : transformOf(pose, motherSize);
      if (moved === shown) return;
      shown = moved;
      element.hidden = pose === undefined;
      element.style.transform = moved;
    },
  };
}

/** Where they stand at the end: above the keys to tap, if there are some. */
function groundOf({ size, helpPlan, helpRange }: Stage): number {
  const keys = helpRange?.tapped === true ? helpPlan.keys : undefined;
  return Math.min(FRONT.stands * size.height, keys === undefined ? Infinity : keys.y - 4);
}

const ownNotes = (notes: readonly Expected[], hand: Hand) => new Map(notes.flatMap((note) => {
  const own = ownOf(note, hand);
  return own === undefined ? [] : [[note, own] as const];
}));

/** Here begins whoever is called. */
function strokes({ x, y, lineDistance: d }: HeadPlace): SVGSVGElement {
  const size = 2.4 * d;
  const svg = shape("svg", { class: "cub-call", viewBox: "-10 -10 20 20", width: size, height: size });
  Object.assign(svg.style, { left: `${x - size / 2}px`, top: `${y - 0.7 * d - size}px` });
  svg.append(shape("path", { d: "M-7.5 0L-4 6M0 -3.5V4M7.5 0L4 6" }));
  return svg;
}

function layer(name: string): HTMLDivElement {
  const element = document.createElement("div");
  element.className = name;
  return element;
}
