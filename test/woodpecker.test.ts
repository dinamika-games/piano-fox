// "Woodpecker": the three rhythms of each song, which one was clapped, and the robot which plays the whole game. docs/GAMES.md, "Woodpecker".

import { describe, expect, it } from "vitest";
import { type Next, type Rules, rulesOf } from "../src/game/rules.ts";
import { planTree } from "../src/games/bark.ts";
import { rhythmsOf, threeRhythmsOf } from "../src/games/threerhythms.ts";
import type { Played } from "../src/input/played.ts";
import type { Rhythm } from "../src/judge/rhythm.ts";
import { Timekeeper } from "../src/judge/timekeeper.ts";
import type { NoteVerdict } from "../src/judge/try.ts";
import { cardOf, WhichOne } from "../src/judge/whichone.ts";
import { rhythmOf } from "../src/music/parts.ts";
import { LEVELS, loadSong } from "../src/music/songs.ts";
import { SUBLEVELS } from "../src/progress/sublevels.ts";
import { knockSamples } from "../src/sound/knock.ts";
import { playLevel, type Report, type Robot } from "./robot.ts";
import { BY_KEYS, BY_MIDI, GIVES_UP, HARDLY_HEARD, LEAVES_OUT, NONSENSE, PERFECT, TOO_SLOW, UNSTEADY, WRONG_KEYS } from "./robots.ts";

const all = await Promise.all(LEVELS.map(async ({ world, level, file }) => ({ file, song: await loadSong(world, level) })));
const cardsOf = (file: string) => rhythmsOf(threeRhythmsOf(rhythmOf(all.find((one) => one.file.includes(file))!.song)));
const EASY = cardsOf("1-02");
const startsOf = ({ passage: { notes } }: Rhythm) => notes.map(({ start }) => start);

interface Claps {
  /** Moments in beats after the first note is due; `undefined`: silence. */
  at: (card: number) => readonly number[] | undefined;
  source?: Played["source"];
}

/** One try of the rules: it hears the knocks, and claps in the count of the answer. */
function clap(rules: Pick<Rules, "newTry" | "hear">, card: number, { at, source = "computer keys" }: Claps) {
  let change: ReturnType<Rules["hear"]>;
  let isOver = false;
  let claps: Played[] | undefined;
  let heard = 0;
  const one = rules.newTry(new Timekeeper().rule())!;
  one.start(0, (news) => {
    if (news.what === "beat") claps ??= (at(card) ?? []).map((beat) => ({ what: "clap", seconds: news.beat.secondsAt(beat), certainty: 1, source }));
    if (news.what === "played") heard++;
    const told = rules.hear(news);
    if (news.what === "end") [change, isOver] = [told, true];
  });
  for (let now = 0; now < 120 && !isOver; now += 0.05) {
    one.setQuiet?.(0);
    for (const played of claps?.filter(({ seconds }) => seconds <= now) ?? []) one.add(played);
    claps = claps?.filter(({ seconds }) => seconds > now);
    one.advance(now);
  }
  return { change, isOver, heard };
}

describe("three rhythms", () => {
  it.each(all.map(({ file, song }) => [file, song] as const))("of %s differ, and each can be clapped", (_, song) => {
    const cards = rhythmsOf(threeRhythmsOf(rhythmOf(song)));
    expect(cards).toHaveLength(3);
    for (const { passage, tempo } of cards) {
      const { notes, length } = passage;
      expect(notes[0].start).toBe(0);
      expect(notes.length).toBeGreaterThanOrEqual(3);
      expect(notes.length).toBeLessThanOrEqual(9);
      expect(length).toBeLessThanOrEqual(8);
      for (const [i, { start }] of notes.entries()) if (i > 0) expect(((start - notes[i - 1].start) * 60) / tempo).toBeGreaterThan(0.29);
    }
    // Whoever claps one of them exactly, is told that it was this one, whichever was knocked.
    for (const right of cards.keys()) {
      for (const clapped of cards.keys()) {
        const which = new WhichOne(cards, { order: [right, ...[0, 1, 2].filter((i) => i !== right)], found: 0, misses: 0, gone: [], at: "play", unsure: 0 });
        const { change } = clap(which, right, { at: () => startsOf(cards[clapped]) });
        expect([right, clapped, change]).toEqual([right, clapped, clapped === right ? "phrase won" : "same again"]);
      }
    }
  });
});

describe("which one it was", () => {
  const verdicts = (flaws: number) => Array.from({ length: 6 }, (_, i) => ({ result: i < flaws ? "missing" : "right" }) as NoteVerdict);
  const flaws = (...counts: number[]) => new Map(counts.map((count, i) => [i, verdicts(count)]));

  it("is the card with the fewest flaws, and another than the right one only if it fits much better", () => {
    expect(cardOf(flaws(0, 3, 4), 0)).toBe(0);
    expect(cardOf(flaws(1, 2, 4), 0)).toBe(0);
    expect(cardOf(flaws(2, 0, 4), 0)).toBe(1);
    expect(cardOf(flaws(1, 0, 4), 0)).toBeUndefined();
    expect(cardOf(flaws(1, 1, 4), 0)).toBeUndefined();
    expect(cardOf(flaws(2, 3, 4), 0)).toBeUndefined();
  });

  /** Won already are the three which were clapped back. */
  const opened = (rhythms = EASY, state?: object): Rules => {
    const rules = rulesOf({ kind: "woodpecker", rhythms, random: () => 0 }, state);
    if (state === undefined) for (let i = 0; i < 3; i++) rules.skip();
    return rules;
  };
  const cardsIn = (next: Next) => (next.do === "play" || next.do === "ready" ? next.cards : undefined);
  const phraseIn = (next: Next) => ("phrase" in next ? next.phrase : -1);

  it("comes only after all three were clapped back", () => {
    const rules = rulesOf({ kind: "woodpecker", rhythms: EASY });
    for (let i = 0; i < 3; i++) {
      expect(cardsIn(rules.next)).toBeUndefined();
      expect(clap(rules, i, { at: () => startsOf(EASY[i]) }).change).toBe("phrase won");
    }
    expect(cardsIn(rules.next)).toEqual({ found: [], gone: [] });
  });

  it("after a wrong card, the same is knocked again; one goes after two, the other after four, and then a break is offered", () => {
    const rules = opened();
    const card = phraseIn(rules.next);
    const wrong = { at: () => startsOf(EASY[(card + 1) % 3]) };
    const seen: unknown[] = [];
    for (let i = 0; i < 6; i++) {
      const { change } = clap(rules, card, wrong);
      const { next } = rules;
      expect(phraseIn(next)).toBe(card);
      seen.push([change, cardsIn(next)?.gone.length]);
    }
    expect(seen).toEqual([["same again", 0], ["more help", 1], ["same again", 1], ["more help", 2], ["same again", 2], ["offer", undefined]]);
    rules.answer("again");
    const { next } = rules;
    expect(next.do === "play" && next.tempo).toBeCloseTo(0.8 * EASY[card].tempo);
    expect(clap(rules, card, { at: () => startsOf(EASY[card]) }).change).toBe("phrase won");
    expect(cardsIn(rules.next)).toEqual({ found: [card], gone: [] });
  });

  it("with one card left, as many claps are enough, but not many more or fewer", () => {
    for (const [share, change] of [[1.2, "phrase won"], [0, "not sure"]] as const) {
      const rules = opened();
      const card = phraseIn(rules.next);
      for (let i = 0; i < 4; i++) clap(rules, card, { at: () => startsOf(EASY[(card + 1) % 3]) });
      const claps = share === 0 ? [0] : startsOf(EASY[card]).map((start) => share * start);
      expect(clap(rules, card, { at: () => claps, source: "microphone" }).change).toBe(change);
    }
  });

  it("claps of the microphone which fit no card are not called wrong, and silence is only asked about", () => {
    const rules = opened();
    const card = phraseIn(rules.next);
    expect(clap(rules, card, { at: () => [0.5, 2.5, 5.5], source: "microphone" }).change).toBe("not sure");
    expect(clap(rules, card, { at: () => undefined }).change).toBe("not heard");
    expect(rules.next.do).toBe("ready");
  });

  it("each clap is answered at once, but not whether it was right", () => {
    const rules = opened();
    const card = phraseIn(rules.next);
    expect(clap(rules, card, { at: () => startsOf(EASY[card]) }).heard).toBe(startsOf(EASY[card]).length);
  });

  it("goes on at the same place, also with the same cards gone, and anew if what was kept is damaged", () => {
    const rules = opened();
    const card = phraseIn(rules.next);
    for (let i = 0; i < 2; i++) clap(rules, card, { at: () => startsOf(EASY[(card + 1) % 3]) });
    const kept = JSON.parse(JSON.stringify(rules.state)) as { which: object };
    expect(opened(EASY, kept).next).toEqual(rules.next);
    for (const which of [undefined, null, 7, { order: [0, 0, 1] }, { ...kept.which, order: [0, 1] }, { ...kept.which, found: "x", gone: [9, card], at: "?" }]) {
      const { next } = opened(EASY, { ...kept, which });
      expect(next.do).toBe("play");
      expect(cardsIn(next)?.gone).not.toContain(phraseIn(next));
    }
    for (const damaged of [7, null, "x", []]) expect(rulesOf({ kind: "woodpecker", rhythms: EASY }, damaged).next.do).toBe("play");
  });
});

describe("the screen", () => {
  const SIZES = { computer: [1280, 800], tablet: [1180, 820], "tablet upright": [820, 1180], phone: [801, 361], "low phone": [760, 309], "phone upright": [361, 700], "small phone": [568, 320] } as const;

  it.each(Object.entries(SIZES))("%s: boards, tree and fox have their places", (_, [width, height]) => {
    for (const wide of [24, 32, 40]) {
      const { boards, bird, fox, ground, lineDistance, beat } = planTree({ width, height }, wide);
      expect(lineDistance).toBeGreaterThanOrEqual(9);
      const last = boards[2];
      expect(last.y + last.height).toBeLessThanOrEqual(height);
      for (const { x, width: across } of boards) expect([x >= 0, x + across <= width]).toEqual([true, true]);
      // The bird is beside the boards or below them, and below the beat.
      const [left, top] = [bird.x - 0.37 * bird.fox, bird.y - 0.95 * bird.fox];
      expect(left >= last.x + last.width || top >= last.y + last.height).toBe(true);
      expect(top).toBeGreaterThanOrEqual(beat);
      expect(bird.x + 0.37 * bird.fox).toBeLessThanOrEqual(width + 0.5);
      expect(bird.y).toBeLessThanOrEqual(ground);
      expect(fox.y - fox.height > last.y + last.height || fox.x - 0.55 * fox.height >= last.x + last.width).toBe(true);
    }
  });
});

describe("the robot", () => {
  // All of them, as the other games: ROBOT_ALL=1.
  const SOME = process.env.ROBOT_ALL === undefined ? ["1-02", "2-06", "4-08", "5-10"] : ["/"];
  const songs = all.filter(({ file }) => SOME.some((name) => `/${file}`.includes(name)));
  /** Who leaves in the midst comes back until it is won; the others are at its end at once. */
  const play = (robot: Robot, song: (typeof all)[number]["song"], seed = 1): Report =>
    playLevel(robot, seed, { song, games: { beat: "woodpecker" }, ...(robot.leaves === undefined ? { only: "beat", won: ["listen", "ear", "eye"], minutes: 240 } : { won: SUBLEVELS.map(({ name }) => name).filter((name) => name !== "beat"), sitsAtMost: 60, days: 1 }) });

  it.each(songs.map(({ file, song }) => [file, song] as const))("%s without mistakes: each comes once, and nothing is called wrong or unclear", (_, song) => {
    for (const robot of [PERFECT, BY_KEYS, BY_MIDI, UNSTEADY]) {
      const report = play(robot, song);
      expect(report.problems).toEqual([]);
      expect(report.done).toContain("beat");
      expect(report.sittings.reduce((sum, { mistakes, unsure, offers }) => sum + mistakes + unsure + offers, 0)).toBe(0);
    }
  }, 120_000);

  it.each(songs.flatMap(({ file, song }) => [WRONG_KEYS, LEAVES_OUT, TOO_SLOW, GIVES_UP, HARDLY_HEARD].map((robot) => [file, robot.name, song, robot] as const)))("%s as a child which %s: it reaches the end", (_, __, song, robot) => {
    for (const seed of process.env.ROBOT_ALL === undefined ? [1] : [1, 2]) {
      const report = play(robot, song, seed);
      expect(report.problems).toEqual([]);
      expect(report.done).toContain("beat");
    }
  }, 120_000);

  it.each(NONSENSE.map((robot) => [robot.name, robot] as const))("nobody wins who %s", (_, robot) => {
    const report = playLevel(robot, 1, { song: songs[0].song, only: "beat", games: { beat: "woodpecker" }, won: ["ear", "eye"], minutes: 10, days: 1 });
    expect(report.problems).toEqual([]);
    expect(report.done).not.toContain("beat");
  }, 120_000);
});

describe("the knock", () => {
  it("is loud at once, never too loud, and over before the next one", () => {
    const samples = knockSamples(48_000);
    const peak = (from: number, to: number) => samples.slice(from * 48, to * 48).reduce((most, one) => Math.max(most, Math.abs(one)), 0);
    expect(peak(0, 10)).toBeGreaterThan(0.5);
    expect(peak(0, 120)).toBeLessThanOrEqual(1);
    expect(peak(110, 120)).toBeLessThan(0.01);
  });
});
