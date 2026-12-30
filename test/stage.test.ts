// The fox of the games and the shares of the screen, without a browser.

import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { FoxActor, type Point, type Where } from "../src/game/foxactor.ts";
import { readSprite, secondsOf, type Sprite } from "../src/game/sprite.ts";
import { LEAST_TAPPED, LOWEST_TAPPED, planHelp } from "../src/game/helpplan.ts";
import { foxHeightFor, onHead, planStage, type StagePlan } from "../src/game/stageplan.ts";
import { Beat } from "../src/judge/beat.ts";
import { passageOfKeys } from "../src/judge/passage.ts";
import { SMALLEST, planLayout } from "../src/music/layout.ts";
import type { SeenNote } from "../src/music/sheet.ts";
import { liftOf } from "../src/music/staff.ts";
import { LEVELS, loadSong } from "../src/music/songs.ts";
import { SONGS, TWO_HANDS } from "./game.ts";

const NAMES = ["stand", "breathe", "jump", "run", "stumble", "cheer", "listen"];
const SPRITES = new Map<string, Sprite>(NAMES.map((name) => [name, readSprite(JSON.parse(readFileSync(new URL(`../public/fox/${name}.json`, import.meta.url), "utf8")))]));
const { notes } = passageOfKeys(60, 62, 64, 65);
const HEIGHT = 60;
/** 100 pixels from note to note, and each 10 higher. */
const pointOf = (where: Where): Point => ("find" in where ? where.find()! : "across" in where ? { x: 1000 * where.across, y: 300 } : { x: 100 * (where.index + 1), y: 200 - 10 * where.index });
const fox = (at: (where: Where) => Point | undefined = pointOf) => new FoxActor(at, (name) => SPRITES.get(name), () => HEIGHT);
const spb = 0.75;

describe("the fox", () => {
  it("is not there before somebody says where", () => {
    expect(fox().pictureAt(1, false)).toBeUndefined();
  });

  it("lands on the note when it is due, on its paws, and looks ahead", () => {
    const actor = fox();
    actor.stand(notes[0]);
    actor.jumpTo(notes[1], 1, { landing: 2, secondsPerBeat: spb });
    expect(actor.pictureAt(1.2, false)).toMatchObject(pointOf(notes[0]));
    const flying = actor.pictureAt(1.75, false)!;
    expect(flying.sprite).toBe("jump");
    expect(flying.x).toBeGreaterThan(100);
    expect(flying.x).toBeLessThan(200);
    // Above the straight way. Most of the height is in the pictures themselves.
    expect(flying.y).toBeLessThan(200 - (flying.x - 100) / 10);
    expect(actor.pictureAt(2, false)).toMatchObject({ ...pointOf(notes[1]), mirrored: false });
    expect(actor.pictureAt(3, false)).toMatchObject({ ...pointOf(notes[1]), sprite: "breathe" });
  });

  it("listens as long as the game plays, and then gets up", () => {
    const actor = fox();
    actor.stand(notes[0]);
    actor.act("listen", 1, { secondsPerBeat: spb, loop: true });
    const { frames, moments } = SPRITES.get("listen")!;
    // It sits, whenever we look, and never gets up in between.
    for (let now = 2; now < 40; now += 0.37) {
      const { sprite, frame } = actor.pictureAt(now, false)!;
      expect(sprite).toBe("listen");
      expect(frame).toBeGreaterThanOrEqual(moments!.held);
      expect(frame).toBeLessThan(moments!.leaves);
    }
    const seconds = actor.rest(40);
    expect(seconds).toBeGreaterThan(0.2);
    expect(actor.pictureAt(40 + seconds - 0.01, false)).toMatchObject({ sprite: "listen", frame: frames.length - 1 });
    expect(actor.pictureAt(40 + seconds + 0.01, false)!.sprite).toBe("breathe");
    expect(actor.rest(50)).toBe(0);
  });

  it("still flies if the answer of the microphone came late", () => {
    const actor = fox();
    actor.stand(notes[0]);
    actor.jumpTo(notes[1], 1, { landing: 0.9, secondsPerBeat: spb });
    expect(actor.pictureAt(1.15, false)!.sprite).toBe("jump");
    expect(actor.pictureAt(1.3, false)).toMatchObject(pointOf(notes[1]));
  });

  it("never leaps from one picture to the next, whatever it is told in the midst of a jump", () => {
    const actor = fox();
    actor.stand(notes[0]);
    let last = actor.pictureAt(0, false)!;
    const orders: [number, () => void][] = [
      [0.5, () => actor.jumpTo(notes[1], 0.5, { landing: 1.2, secondsPerBeat: spb })],
      [1, () => actor.jumpTo(notes[2], 1, { landing: 1.6, secondsPerBeat: spb })],
      [1.9, () => actor.jumpTo(notes[3], 1.9, { secondsPerBeat: spb })],
      [2.2, () => actor.act("stumble", 2.2, { secondsPerBeat: spb })],
      [3, () => actor.jumpTo(notes[0], 3, { secondsPerBeat: spb })],
    ];
    for (let i = 1; i < 600; i++) {
      const now = i / 100;
      while (orders.length > 0 && orders[0][0] <= now) orders.shift()![1]();
      const picture = actor.pictureAt(now, false)!;
      expect(Math.hypot(picture.x - last.x, picture.y - last.y), `at ${now} s`).toBeLessThan(25);
      last = picture;
    }
    expect(last).toMatchObject(pointOf(notes[0]));
  });

  it("jumps along with what the game plays, each at its beat", () => {
    const actor = fox();
    const passage = passageOfKeys(60, 62, 64, 65);
    const beat = new Beat(1, 80);
    actor.jumpAlong(passage, beat, 0);
    for (const note of passage.notes) expect(actor.pictureAt(beat.secondsAt(note.start) + 0.001, false)).toMatchObject(pointOf(note));
  });

  it("the same note of another try is no reason to jump", () => {
    const actor = fox();
    const song = { ...notes[0], notes: SONGS["Hot Cross Buns"].phrases[0].notes.slice(0, 1) };
    actor.stand(song);
    actor.jumpTo({ ...song }, 1, { secondsPerBeat: spb });
    expect(actor.pictureAt(1.3, false)!.sprite).toBe("breathe");
  });

  it("stays where it was while its line is not shown", () => {
    let isShown = true;
    const actor = fox((where) => (isShown ? pointOf(where) : undefined));
    actor.stand(notes[2]);
    actor.pictureAt(0, false);
    isShown = false;
    expect(actor.pictureAt(1, false)).toMatchObject(pointOf(notes[2]));
  });

  it("does something funny once, and tells how long", () => {
    const actor = fox();
    actor.stand(notes[0]);
    const seconds = actor.act("cheer", 1, { secondsPerBeat: spb });
    expect(seconds).toBeCloseTo(secondsOf(SPRITES.get("cheer")!, spb), 5);
    expect(actor.pictureAt(1.1, false)!.sprite).toBe("cheer");
    expect(actor.pictureAt(1.1 + seconds, false)!.sprite).toBe("breathe");
    expect(actor.act("dig", 9, { secondsPerBeat: spb })).toBe(0);
  });

  it("runs, and arrives in time", () => {
    const actor = fox();
    actor.stand({ across: 0.1 });
    actor.runTo({ across: 0.9 }, 1, 3, spb);
    expect(actor.pictureAt(2, false)).toMatchObject({ x: 500, y: 300, sprite: "run", mirrored: false });
    expect(actor.pictureAt(3.1, false)).toMatchObject({ x: 900, sprite: "breathe" });
    actor.runTo({ across: 0.1 }, 4, 5, spb);
    expect(actor.pictureAt(4.5, false)!.mirrored).toBe(true);
  });

  it("only changes its place for those who asked for less motion", () => {
    const actor = fox();
    actor.stand(notes[0]);
    actor.jumpTo(notes[1], 1, { landing: 2, secondsPerBeat: spb });
    for (const now of [1.1, 1.5, 1.9, 1.99]) expect(actor.pictureAt(now, true)).toMatchObject({ ...pointOf(notes[0]), frame: 0 });
    for (const now of [2, 2.1, 4]) expect(actor.pictureAt(now, true)).toMatchObject({ ...pointOf(notes[1]), frame: 0 });
  });
});

const DEVICES = { computer: [1280, 800], tablet: [1180, 820], "tablet upright": [820, 1180], phone: [854, 385], "phone with bars": [810, 330] } as const;

describe("the shares of the screen", () => {
  it.each(Object.entries(DEVICES))("%s: the meadow takes nothing which the notes need", async (_, [width, height]) => {
    for (const song of [await loadSong(1, 1), SONGS["in 6/8"], TWO_HANDS]) {
      const all = song.phrases.map((_, i) => i);
      for (const whole of [false, true]) {
        const plan = planStage(width, height, { song, phrases: all, phrase: 0, whole, fingers: true });
        expect(plan.turn).toBe(false);
        expect(plan.bar + plan.music.height + plan.ground).toBe(height);
        expect(plan.ground).toBeGreaterThanOrEqual(plan.help);
        const layout = planLayout(song, { phrases: plan.shown, fingers: true, device: plan.device, ...plan.music });
        expect(layout.lineDistance).toBeGreaterThanOrEqual(SMALLEST);
        expect(layout.tooLarge).toBe(false);
      }
    }
  });

  it("an upright phone has to be turned for notes, but not for games without them", () => {
    const [song] = Object.values(SONGS);
    expect(planStage(385, 760, { song, phrases: [0], phrase: 0, whole: false, fingers: true }).turn).toBe(true);
    expect(planStage(385, 760, { phrases: [], phrase: 0, whole: false, fingers: true })).toMatchObject({ turn: false, shown: [] });
  });

  it("the keys to be tapped cover no note and no finger of two staffs, and the notes stay about as large", async () => {
    const songs = (await Promise.all(LEVELS.map(({ world, level }) => loadSong(world, level)))).filter(({ written }) => written.hands.length > 1);
    for (const [name, width, height, most] of [["phone", 830, 385, 2], ["phone with bars", 786, 330, 3]] as const) {
      let [smaller, all] = [0, 0];
      for (const song of songs) {
        song.phrases.forEach((_, phrase) => {
          const options = { song, phrases: song.phrases.map((_, i) => i), phrase, whole: false, fingers: true };
          const [before, plan] = [planStage(width, height, options), planStage(width, height, { ...options, least: LEAST_TAPPED })];
          const layoutOf = ({ shown, device, tight, music }: StagePlan) => planLayout(song, { phrases: shown, fingers: true, device, tight, ...music });
          const [old, layout] = [layoutOf(before), layoutOf(plan)];
          const { keys } = planHelp({ width, height, ground: plan.ground, keys: { whites: 20, tapped: true }, piano: false, hands: false });
          const where = `${name}, ${song.file}, phrase ${phrase}`;
          expect(plan.turn, where).toBe(false);
          expect(keys!.height, where).toBeGreaterThanOrEqual(LOWEST_TAPPED);
          // The only one which does not fit is as small as it may get.
          if (!layout.tooLarge) expect(plan.bar + layout.slots.at(-1)!.y + layout.slotHeight, where).toBeLessThanOrEqual(keys!.y + 0.01);
          else expect([name, song.written.world], where).toEqual(["phone with bars", 5]);
          expect(old.lineDistance - layout.lineDistance, where).toBeLessThanOrEqual(most);
          if (song.written.world < 5) expect(layout.lineDistance, where).toBeGreaterThanOrEqual(name === "phone" ? SMALLEST : 10);
          all++;
          if (layout.lineDistance < old.lineDistance) smaller++;
        });
      }
      expect(smaller / all, name).toBeLessThan(0.35);
    }
  });

  it("the fox gets smaller rather than cover a finger or the next note", () => {
    const note = (x: number, y: number, fingerY = y - 90): SeenNote => ({ x, y, width: 24, height: 18, lineDistance: 20, hand: "right", fingers: [{ x: x - 11, y: fingerY, width: 22, height: 30 }] });
    const far = foxHeightFor([note(100, 100), note(300, 90)]);
    expect(far).toBeCloseTo(64, 5);
    // The note after it is near, and higher.
    const near = foxHeightFor([note(100, 100), note(140, 60)]);
    expect(near).toBeLessThan(far);
    expect(near).toBeGreaterThanOrEqual(44);
    const low = foxHeightFor([note(100, 100, 35), note(300, 90)]);
    expect(low).toBeLessThan(far);
    expect(onHead(note(100, 100)).y - low).toBeGreaterThanOrEqual(100 - 8 - 64);
  });
});

describe("the fingers above the notes", () => {
  const note = (y: number, finger: number) => ({ y, height: 10, fingers: [{ x: 0, y: finger, width: 6, height: 14 }] });

  it("go higher over a high note, so that the smallest fox stands below them", () => {
    // From the head at 95 up, 23 pixels are free afterwards.
    expect(liftOf([note(100, 70), note(140, 70)], 10, 0)).toBeCloseTo(84 - (95 - 23), 5);
    // Over low notes, there is room already.
    expect(liftOf([note(140, 70)], 10, 0)).toBe(0);
    expect(liftOf([], 10, 0)).toBe(0);
  });

  it("take only what is free", () => {
    expect(liftOf([note(100, 70)], 10, 65)).toBeCloseTo(5, 5);
    expect(liftOf([note(100, 70)], 10, 80)).toBe(0);
  });
});
