// "Hurdles" without a browser: which hurdle stands where, and that the fox leaves the ground exactly on the beat.

import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { FoxActor } from "../src/game/foxactor.ts";
import { readSprite, type Sprite } from "../src/game/sprite.ts";
import { planStage } from "../src/game/stageplan.ts";
import { type Course, courseOf, flightOf, legsOf, obstacleOf, placeAt, TRACK } from "../src/games/course.ts";
import { Beat } from "../src/judge/beat.ts";
import { type Passage, passageOf } from "../src/judge/passage.ts";
import { COMFORTABLE, planLayout } from "../src/music/layout.ts";
import type { HeadPlace } from "../src/music/sheet.ts";
import { rhythm, SONGS } from "./game.ts";

const D = 20;
const HEIGHT = TRACK.fox * D;
const SPRITES = new Map<string, Sprite>(["stand", "breathe", "jump", "run", "stumble"].map((name) => [name, readSprite(JSON.parse(readFileSync(new URL(`../public/fox/${name}.json`, import.meta.url), "utf8")))]));

/** As abcjs spaces them: by the root of the length. `breaks`: before these notes, a new line begins. */
function headsOf({ notes }: Passage, breaks: readonly number[] = []): HeadPlace[] {
  let [x, y] = [150, 200];
  return notes.map((note, i) => {
    if (breaks.includes(i)) [x, y] = [150, y + 230];
    const place = { x, y, width: 24, height: 18, lineDistance: D };
    x += 4 * D * Math.sqrt((notes[i + 1]?.start ?? note.start + note.length) - note.start);
    return place;
  });
}
const RHYTHMS: Record<string, Passage> = {
  "half notes and quarters": rhythm(2, 2, 2, -2, 1, 1, 1, 1),
  "a whole note": rhythm(1, 1, 2, 4),
  eighths: rhythm(1, 0.5, 0.5, 2, 0.5, 0.5, 1),
  dotted: rhythm(1.5, 0.5, 3, -1),
  rests: rhythm(1, -1, 1, -1, -2, 1, 1),
  "in 6/8": passageOf(SONGS["in 6/8"], [SONGS["in 6/8"].phrases[0]], "claps"),
};

describe("the course", () => {
  it("has a hurdle for each note, by its length", () => {
    expect([0.25, 0.5, 1, 1.5, 2, 3, 4].map((length) => obstacleOf({ length }))).toEqual(["small", "small", "hurdle", "hurdle", "brook", "brook", "brook"]);
  });

  it("the longer the note, the longer the leap, and there is always time to run", () => {
    const flights = [0.25, 0.5, 1, 2, 3].map((length) => flightOf({ start: 0, length }, { start: length }));
    expect(flights).toEqual([...flights].sort((a, b) => a - b));
    for (const [i, length] of [0.25, 0.5, 1, 2, 3].entries()) expect(flights[i]).toBeLessThan(0.86 * length);
  });

  it.each(Object.entries(RHYTHMS))("%s: each hurdle stands over its own note, and none is in the way of another", (_, passage) => {
    const heads = headsOf(passage);
    const { spots, rows, fox } = courseOf(passage, heads, 1200)!;
    expect(fox).toBe(HEIGHT);
    expect(rows).toHaveLength(1);
    spots.forEach(({ obstacle, takeOff, landing, middle }, i) => {
      // The stem goes 3.5 distances up.
      expect(middle.y).toBeLessThan(heads[i].y - 3.5 * D);
      expect(takeOff.x).toBeLessThan(middle.x);
      expect(landing.x).toBeGreaterThan(middle.x);
      if (obstacle !== "brook") expect(middle.x).toBe(heads[i].x);
      // The brook begins at its note.
      else expect(Math.abs(takeOff.x - heads[i].x)).toBeLessThan(0.5 * HEIGHT);
      if (i > 0) expect(takeOff.x).toBeGreaterThan(spots[i - 1].landing.x);
    });
  });

  it.each(Object.entries(RHYTHMS).flatMap(([name, passage]) => [60, 80, 120].map((tempo) => [name, tempo, passage] as const)))("%s at %i: the fox leaves the ground when the note is due, and is never in the air at a rest", (_, tempo, passage) => {
    const beat = new Beat(5, tempo);
    const course = courseOf(passage, headsOf(passage), 1200)!;
    const actor = follower(course, passage, beat);
    let last = actor.pictureAt(0, false)!;
    const spb = 60 / tempo;
    for (let now = 0.01; now < beat.secondsAt(passage.length); now += 0.01) {
      const picture = actor.pictureAt(now, false)!;
      expect(picture.x).toBeGreaterThanOrEqual(last.x - 0.01);
      expect(Math.abs(picture.x - last.x), `at ${now}`).toBeLessThan(0.12 * HEIGHT);
      last = picture;
      // By rounding, either may be right.
      if (passage.notes.some((note, i) => [0, flightOf(note, passage.notes[i + 1])].some((edge) => Math.abs(now - beat.secondsAt(note.start + edge)) < 1e-6))) continue;
      const isFlying = passage.notes.some((note, i) => {
        const since = (now - beat.secondsAt(note.start)) / spb;
        return since > 0 && since < flightOf(note, passage.notes[i + 1]);
      });
      expect(picture.sprite === "jump", `at ${now}`).toBe(isFlying);
    }
  });

  it("goes on in the next line, from outside of the screen", () => {
    const passage = RHYTHMS["half notes and quarters"];
    const course = courseOf(passage, headsOf(passage, [3]), 500)!;
    expect(course.rows).toHaveLength(2);
    const beat = new Beat(5, 80);
    const actor = follower(course, passage, beat);
    const [upper, lower] = course.rows.map(({ start }) => start.y);
    let leftAt = 0;
    for (let now = 0; now < beat.secondsAt(8); now += 0.02) {
      const { x, y } = actor.pictureAt(now, false)!;
      if (leftAt === 0 && y > lower - 2 * HEIGHT) {
        leftAt = now;
        expect(x).toBeLessThan(0);
      }
      if (leftAt === 0) expect(y).toBeLessThanOrEqual(upper + 1);
    }
    expect(leftAt).toBeGreaterThan(beat.secondsAt(6));
    expect(leftAt).toBeLessThan(beat.secondsAt(7.5));
  });

  it("with less motion, the fox stands at each note from its time on, and nowhere else", () => {
    const passage = RHYTHMS.eighths;
    const beat = new Beat(5, 80);
    const course = courseOf(passage, headsOf(passage), 1200)!;
    const actor = follower(course, passage, beat);
    for (let now = 0; now < beat.secondsAt(passage.length) - 0.01; now += 0.01) {
      const at = passage.notes.filter(({ start }) => beat.secondsAt(start) <= now).length - 1;
      const { x, frame } = actor.pictureAt(now, true)!;
      expect(x, `at ${now}`).toBe(at < 0 ? course.rows[0].start.x : course.spots[at].takeOff.x);
      expect(frame).toBe(0);
    }
  });

  it("slides after a mistake, but the next leap still comes on the beat", () => {
    const passage = RHYTHMS["half notes and quarters"];
    const beat = new Beat(5, 80);
    const actor = follower(courseOf(passage, headsOf(passage), 1200)!, passage, beat);
    const now = beat.secondsAt(4.5);
    // It is still over the brook: first it lands.
    expect(actor.pictureAt(now, false)!.sprite).toBe("jump");
    actor.trip(now, now + 5);
    expect(actor.pictureAt(beat.secondsAt(5.5), false)!.sprite).toBe("jump");
    expect(actor.pictureAt(beat.secondsAt(6), false)!.sprite).toBe("stumble");
    expect(actor.pictureAt(beat.secondsAt(8.01), false)!.sprite).toBe("jump");
    expect(actor.pictureAt(beat.secondsAt(8.8), false)!.sprite).toBe("run");
  });

  it("tells where a clap in a rest was", () => {
    const passage = rhythm(1, -1, 1);
    const heads = headsOf(passage);
    expect(placeAt(passage, heads, 1, 1200)!.x).toBeCloseTo((heads[0].x + heads[1].x) / 2);
    expect(placeAt(passage, heads, 9, 500)!.x).toBeLessThan(500);
  });

  it("goes as far as the notes are to be seen, and on when the next line has come", () => {
    const passage = RHYTHMS["half notes and quarters"];
    const heads = headsOf(passage, [3]);
    const first = courseOf(passage, heads.map((head, i) => (i < 3 ? head : undefined)), 500)!;
    expect(first.spots).toHaveLength(3);
    expect(first.spots).toEqual(courseOf(passage, heads, 500)!.spots.slice(0, 3));
    const beat = new Beat(0, 60);
    expect(legsOf(passage, beat, () => first).at(-1)).toMatchObject({ how: "run", until: 8 });
    expect(courseOf(passage, heads.map(() => undefined), 500)).toBeUndefined();
    expect(legsOf(passage, new Beat(0, 80), () => undefined)).toEqual([]);
  });
});

describe("the screen", () => {
  it.each([["computer", 1280, 800], ["phone", 854, 385], ["phone with bars", 810, 330], ["upright phone", 361, 760], ["upright phone with bars", 361, 640]] as const)("%s: the notes stay large with the way of the fox above them", (name, width, height) => {
    const song = SONGS["Hot Cross Buns"];
    const options = { rhythm: "right", room: TRACK, fingers: false } as const;
    const plan = planStage(width, height, { song, phrases: [0, 1, 2, 3], phrase: 2, whole: false, ...options });
    expect(plan.turn).toBe(false);
    const layout = planLayout(song, { phrases: plan.shown, device: plan.device, ...plan.music, ...options });
    expect(layout.tooLarge).toBe(false);
    expect(layout.above).toBeGreaterThanOrEqual(TRACK.above * layout.lineDistance - 1e-6);
    expect(layout.lineDistance, name).toBeGreaterThanOrEqual(COMFORTABLE);
  });
});

function follower(course: Course, passage: Passage, beat: Beat): FoxActor {
  const actor = new FoxActor((where) => ("find" in where ? where.find() : undefined), (name) => SPRITES.get(name), () => HEIGHT);
  actor.stand({ find: () => course.rows[0].start });
  actor.follow(legsOf(passage, beat, () => course), beat.length);
  return actor;
}
