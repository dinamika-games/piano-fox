// "The run" without a browser: when the fox runs and jumps, and what one sees of a tone and of its time.

import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { FoxActor, type Found, type Point, type Where } from "../src/game/foxactor.ts";
import { readSprite, type Sprite } from "../src/game/sprite.ts";
import { planStage } from "../src/game/stageplan.ts";
import { answerOf, setsOutFor, type Trip, wayTo } from "../src/games/way.ts";
import { passageOf, passageOfKeys } from "../src/judge/passage.ts";
import type { NoteVerdict } from "../src/judge/try.ts";
import { planLayout, SMALLEST } from "../src/music/layout.ts";
import { rhythm, SONGS, TWO_HANDS } from "./game.ts";

const HEIGHT = 60;
const spb = 0.75;
const SPRITES = new Map<string, Sprite>(["stand", "breathe", "jump", "run", "stumble"].map((name) => [name, readSprite(JSON.parse(readFileSync(new URL(`../public/fox/${name}.json`, import.meta.url), "utf8")))]));
const { notes } = passageOfKeys(64, 62, 60);
/** `apart`: from note to note; the third one is on the next line. */
const places = (apart: number) => (where: Where): Point | undefined => ("find" in where ? where.find() : "across" in where ? undefined : where.index < 2 ? { x: 100 + apart * where.index, y: 200 + 8 * where.index } : { x: 100, y: 500 });
const at = (x: number, y: number): Found => ({ find: () => ({ x, y }) });

/** The fox stands on the first note, which was answered at 1. */
function follow(trip: Partial<Trip>, apart: number, still = false) {
  const pointOf = places(apart);
  const actor = new FoxActor(pointOf, (name) => SPRITES.get(name), () => HEIGHT);
  const { from, to, now, due, ...others } = { from: notes[0], to: notes[1], now: 1, due: 2.15, ...trip };
  actor.stand(from);
  const way = wayTo({ from, to, now, due, height: HEIGHT, secondsPerBeat: spb, pointOf, ...others });
  if (way === undefined) actor.jumpTo(to, now, { landing: due, secondsPerBeat: spb });
  else actor.follow(way, spb, now);
  return { way, look: (seconds: number) => actor.pictureAt(seconds, still)! };
}

describe("the way of the fox", () => {
  it.each([60, 110, 170, 400])("lands exactly when the note is due, %i pixels away", (apart) => {
    for (const due of [1.35, 1.5, 1.8, 2.15, 3.6]) {
      const { look } = follow({ due }, apart);
      const target = places(apart)(notes[1])!;
      expect(look(due - 0.03).x).toBeLessThan(target.x);
      expect(look(due)).toMatchObject(target);
      expect(look(due + 1)).toMatchObject(target);
    }
  });

  it("runs where there is something to run, and jumps otherwise", () => {
    expect(follow({}, 100).way).toBeUndefined();
    expect(follow({}, 300).way?.map(({ how }) => how)).toEqual(["run", "leap"]);
    // There is no time for it.
    expect(follow({ due: 1.4 }, 300).way).toBeUndefined();
    const { look } = follow({}, 300);
    const running = Array.from({ length: 100 }, (_, i) => look(1 + i * 0.0115));
    expect(new Set(running.map(({ sprite }) => sprite))).toContain("run");
    // On the level, and never back.
    for (const { sprite, y } of running) if (sprite === "run") expect(y).toBe(200);
    running.forEach(({ x }, i) => expect(x).toBeGreaterThanOrEqual(running[i - 1]?.x ?? 0));
  });

  it("goes out of its line, comes in on the next one, and is in time there", () => {
    const turn = { exit: at(1200, 208), entry: at(40, 430) };
    const { way, look } = follow({ from: notes[1], to: notes[2], turn }, 300);
    expect(way?.map(({ how }) => how)).toEqual(["run", "appear", "leap"]);
    // It never flies across the notes of both.
    for (let now = 1; now < 2.15; now += 0.01) {
      const { x, y } = look(now);
      expect(y < 215 || x <= 101).toBe(true);
    }
    expect(look(2.15)).toMatchObject({ x: 100, y: 500 });
    // With hardly any time, it is there at once.
    const quick = follow({ from: notes[1], to: notes[2], turn, due: 1.3 }, 300);
    expect(quick.way?.map(({ how }) => how)).toEqual(["appear", "leap"]);
    expect(quick.look(1.3)).toMatchObject({ x: 100, y: 500 });
  });

  it("first ends the flight on which it is", () => {
    const pointOf = places(300);
    const actor = new FoxActor(pointOf, (name) => SPRITES.get(name), () => HEIGHT);
    actor.stand(at(20, 200));
    actor.jumpTo(notes[0], 0, { landing: 1, secondsPerBeat: spb });
    let before = actor.pictureAt(0.8, false)!;
    actor.follow(wayTo({ from: notes[0], to: notes[1], now: 0.8, due: 2, height: HEIGHT, secondsPerBeat: spb, pointOf })!, spb, 0.8);
    for (let now = 0.81; now < 2.1; now += 0.01) {
      const next = actor.pictureAt(now, false)!;
      expect(Math.abs(next.x - before.x)).toBeLessThan(20);
      if (Math.abs(now - 1) < 0.005) {
        expect(next.x).toBeCloseTo(100);
        expect(next.y).toBeCloseTo(200);
      }
      before = next;
    }
    expect(actor.pictureAt(2, false)).toMatchObject(pointOf(notes[1])!);
  });

  it("only changes its place for those who asked for less motion", () => {
    const { look } = follow({}, 300, true);
    const seen = new Set(Array.from({ length: 300 }, (_, i) => look(1 + i * 0.01)).map(({ x, y, sprite }) => `${sprite === "run" || sprite === "jump"} ${x} ${y}`));
    expect([...seen]).toEqual(["false 100 200", "false 400 208"]);
  });

  it("does not wait for the answer where that comes too late", () => {
    const { notes } = rhythm(1, 0.5, 0.5, 2, 1);
    const names = (index: number, seconds: number) => setsOutFor(notes, notes[index], seconds).map(({ index }) => index);
    expect([0, 1, 2, 3].map((index) => names(index, 0.75))).toEqual([[0], [1, 2], [2, 3], [3]]);
    expect(names(1, 0.5)).toEqual([1, 2, 3]);
    // All of Hot Cross Buns has the time, also in the quickest tempo of the song.
    const song = SONGS["Hot Cross Buns"];
    const passage = passageOf(song, song.phrases);
    for (const note of passage.notes) expect(setsOutFor(passage.notes, note, 60 / song.phrases[0].tempo.slow)).toEqual([note]);
  });
});

describe("the answer", () => {
  const event = (how: "right" | "mistake" | "unsure", result: NoteVerdict["result"], time?: "in time" | "too early" | "too late" | "waited" | "unsure") => answerOf({ how, verdict: { result, note: notes[0], played: [], seconds: 1 }, time });

  it("tells the tone apart from the time", () => {
    expect(event("right", "right", "in time")).toEqual({ tone: "right", time: "in time" });
    expect(event("mistake", "wrong", "in time")).toEqual({ tone: "wrong", time: "in time" });
    expect(event("mistake", "wrong", "too late")).toEqual({ tone: "wrong", time: "too late" });
    expect(event("mistake", "too early", "too early")).toEqual({ tone: "right", time: "too early" });
    expect(event("right", "hesitated", "waited")).toEqual({ tone: "right", time: "waited" });
  });

  it("never looks like a mistake when we are not sure", () => {
    const results = ["wrong", "too early", "too late", "missing", "not sure"] as const;
    for (const result of results) {
      const { tone, time } = event("unsure", result, result === "too early" || result === "too late" ? "unsure" : undefined);
      expect(tone).not.toBe("wrong");
      expect([undefined, "unsure"]).toContain(time);
    }
    expect(event("mistake", "missing")).toEqual({ time: "missing" });
  });
});

describe("the notes of The run", () => {
  const room = { above: 0, below: 2.2 };
  const planOf = (song: (typeof SONGS)[string], width: number, height: number, phrase = 0) => {
    const plan = planStage(width, height, { song, phrases: song.phrases.map((_, i) => i), phrase, whole: false, fingers: true, room, upright: true });
    return { plan, layout: planLayout(song, { phrases: plan.shown, fingers: true, room, device: plan.device, width: plan.music.width, height: plan.music.height }) };
  };

  it("stand on two lines on a phone held upright, large enough, and all to be seen", () => {
    const song = SONGS["Hot Cross Buns"];
    song.phrases.forEach((_, phrase) => {
      const { plan, layout } = planOf(song, 361, 640, phrase);
      expect(plan).toMatchObject({ turn: false, shown: [phrase] });
      expect(layout.lines).toHaveLength(2);
      expect(layout.slots).toHaveLength(2);
      expect(layout.lineDistance).toBeGreaterThan(SMALLEST);
      expect(layout.fingers).toBe(true);
    });
  });

  it("still need the phone turned in all other games", () => {
    const song = SONGS["Hot Cross Buns"];
    expect(planStage(361, 640, { song, phrases: [0, 1], phrase: 0, whole: false, fingers: true }).turn).toBe(true);
  });

  it("have room below them for the signs of the time, but none is taken from two staffs", () => {
    const song = SONGS["Hot Cross Buns"];
    const heightOf = (one: typeof song, below: number) => {
      const { slotHeight, lineDistance } = planLayout(one, { phrases: [0], fingers: true, room: { above: 0, below }, device: "wide", width: 1200, height: 700 });
      return slotHeight / lineDistance;
    };
    expect(heightOf(song, 2.2) - heightOf(song, 0)).toBeCloseTo(2.2);
    expect(heightOf(TWO_HANDS, 2.2)).toBeCloseTo(heightOf(TWO_HANDS, 0));
  });
});
