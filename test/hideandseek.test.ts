// "Hide and seek": which tones call, when an answer counts, when the call comes again, and where the burrows are.

import { describe, expect, it } from "vitest";
import { Frame, type Status } from "../src/game/frame.ts";
import type { Game, GameEvent } from "../src/game/game.ts";
import { type Part, rulesOf } from "../src/game/rules.ts";
import { type BurrowPlan, planBurrows } from "../src/games/burrows.ts";
import { randomNumbers } from "../src/games/seed.ts";
import type { Played, Source } from "../src/input/played.ts";
import { callPassage, DrawnCalls, stagesOf, tonesToCall } from "../src/judge/drawncalls.ts";
import { passageOfKeys } from "../src/judge/passage.ts";
import { Timekeeper } from "../src/judge/timekeeper.ts";
import { Air } from "../src/sound/air.ts";

const THREE = [60, 62, 64];
const FIVE = [60, 62, 64, 65, 67];
/** In seconds, at the 80 beats a minute of the game: one tone. */
const TONE = 0.75;

type Sounds = GameEvent & { what: "sounds" };

/** A made-up child, who only sees what a game is told: `plays` is asked at each turn, and gives what it strikes, and how long after the end of the last tone. */
function open({ tones = THREE, seed = 1, source = "computer keys" as Source, plays = (() => []) as (call: number, sounds: Sounds, count: number) => { key: number | "clap"; after: number }[], state = undefined as unknown } = {}) {
  const clock = { currentTime: 0, state: "running" as AudioContextState, outputLatency: 0 };
  const parts: Part[] = [];
  const events: { at: number; event: GameEvent }[] = [];
  const changes: unknown[] = [];
  const sounded: { keys: number[]; start: number; end: number }[] = [];
  const states: unknown[] = [];
  let spans: readonly { from: number; until: number }[] = [];
  let coming: Played[] = [];
  let status: Status["is"] = "waiting";
  let turns = 0;
  const air = new Air(clock, () => () => {}, { onDeaf: (all) => (spans = all), onTick() {}, onTicking() {} });
  const rules = rulesOf({ kind: "ear", drawn: { tones, random: randomNumbers(seed) }, tempo: 80 }, state);
  const strike = (key: Played["what"], seconds: number) => coming.push({ what: key, seconds, certainty: 1, source });
  const game: Game = {
    begin(part) {
      parts.push(part);
      coming = [];
    },
    hear(event) {
      events.push({ at: clock.currentTime, event });
      if (event.what !== "sounds") return;
      const last = event.passage.notes[event.passage.notes.length - 1];
      const end = event.beat.secondsAt(last.start + last.length);
      for (const { key, after } of plays((last.keys as number[])[0], event, turns++)) strike(key, end + after);
    },
    over(change) {
      changes.push(change);
      return 1;
    },
  };
  const frame = new Frame({
    rules, air,
    games: [game],
    keeper: new Timekeeper(),
    now: () => clock.currentTime,
    sound(passage, beat) {
      const one = { keys: passage.notes.flatMap(({ keys }) => keys as number[]), start: beat.start, end: Math.max(...passage.notes.map(({ start, length }) => beat.secondsAt(start + length))), stop: () => (one.end = Math.min(one.end, clock.currentTime)) };
      sounded.push(one);
      return one;
    },
    onStatus: ({ is }) => (status = is),
    onChange: () => states.push(structuredClone(rules.state)),
  });
  const run = (seconds: number, isOver = () => false) => {
    const until = clock.currentTime + seconds;
    while (clock.currentTime < until && !isOver()) {
      clock.currentTime += 1 / 60;
      const now = coming.filter(({ seconds }) => seconds <= clock.currentTime);
      coming = coming.filter((one) => !now.includes(one));
      // As `Evidence`: what was struck while the game sounded is not told.
      for (const played of now) if (source !== "microphone" || !spans.some(({ from, until }) => played.seconds >= from && played.seconds <= until)) frame.add(played);
      if (source === "microphone") frame.setHeardUntil(clock.currentTime - 0.3);
      frame.update();
    }
  };
  if (source === "microphone") frame.setHeardUntil(0);
  frame.start();
  return {
    frame, rules, clock, parts, events, changes, sounded, states, run, strike,
    get status() {
      return status;
    },
    calls: () => events.flatMap(({ event }) => (event.what === "sounds" ? [event] : [])),
    hows: () => events.flatMap(({ event }) => (event.what === "verdict" ? [event.how] : [])),
  };
}
const callIn = (part: Part) => (part.passage.notes[0].keys as number[])[0];
const right = (call: number) => [{ key: call, after: 0.5 }];

describe("which tones call", () => {
  it("takes the tones of the song, at most five, from low to high", () => {
    expect(tonesToCall([64, 62, 60, 64, 62, 60, 60])).toEqual(THREE);
    expect(tonesToCall([60, 60, 62, 62, 64, 64, 65, 65, 67, 67, 72])).toEqual(FIVE);
  });

  it("begins with the lowest and the highest one, and ends with all", () => {
    expect(stagesOf([60])).toEqual([[60]]);
    expect(stagesOf([60, 62])).toEqual([[60, 62]]);
    expect(stagesOf(THREE)).toEqual([[60, 64], THREE]);
    expect(stagesOf([60, 62, 64, 65])).toEqual([[60, 65], [60, 64, 65], [60, 62, 64, 65]]);
    expect(stagesOf(FIVE)).toEqual([[60, 67], [60, 64, 67], FIVE]);
  });

  it.each([1, 2, 3, 4, 5])("never calls one without a burrow, nor the same one again and again (seed %i)", (seed) => {
    const one = open({ tones: FIVE, seed, plays: right });
    one.run(600, () => one.status === "done");
    expect(one.status).toBe("done");
    for (const part of one.parts) expect(part.tones?.now).toContain(callIn(part));
    const stages = [2, 3, 5].map((count) => one.parts.filter(({ tones }) => tones?.now.length === count));
    expect(stages.map((parts) => parts.length)).toEqual([6, 8, 10]);
    for (const parts of stages) {
      const calls = parts.map(callIn);
      const most = parts[0].tones!.now.length === 2 ? 3 : 2;
      expect(calls.some((key, i) => i >= most && calls.slice(i - most, i).every((other) => other === key))).toBe(false);
    }
  });

  it("calls a missed tone more often", () => {
    const calls = new DrawnCalls({ tones: THREE, random: randomNumbers(5) }, { stage: 1, rounds: undefined, keys: [60], missed: [0, 3, 0] });
    let count = 0;
    for (let i = 0; i < 300; i++) {
      const [key] = calls.step.do === "ask" ? (calls.step.passage.notes[0].keys as number[]) : [];
      if (key === 62) count++;
      calls.hear({ what: "end", ending: { won: false, verdicts: [], mistakes: [], open: [], played: [], until: 0 } });
      if (calls.step.do === "offer") calls.goOn();
    }
    expect(count).toBeGreaterThan(120);
  });

  it("begins anew if what was kept is damaged", () => {
    for (const state of [null, 3, { stage: 7 }, { stage: 1, keys: [61], missed: ["a"], rounds: {} }, { stage: -1 }]) {
      const { step, tones, progress } = new DrawnCalls({ tones: THREE }, state);
      expect(step.do).toBe("ask");
      expect(tones.length).toBeGreaterThan(1);
      expect(progress.of).toBe(14);
    }
  });
});

describe("the call and the answer", () => {
  it("each burrow tells its tone when it is new, and then there is only the call", () => {
    const one = open({ plays: right });
    one.run(400, () => one.status === "done");
    const told = one.calls().map(({ passage }) => passage.notes.length);
    expect(told).toEqual([3, 1, 1, 1, 1, 1, 4, 1, 1, 1, 1, 1, 1, 1]);
    expect(one.calls()[0].passage.notes.map(({ keys }) => keys)).toEqual([[60], [64], [callIn(one.parts[0])]]);
    expect(one.changes.every((change) => change === "won" || change === "all won")).toBe(true);
    expect(one.parts.at(-1)?.progress).toEqual({ won: 13, of: 14 });
  });

  it.each(["computer keys", "screen", "midi"] as const)("%s: an answer during the call counts, but not one before it can be recognized", (source) => {
    const early = open({ source, plays: (key) => [{ key, after: -0.4 * TONE }] });
    early.run(60);
    expect(early.hows().length).toBeGreaterThan(8);
    expect(new Set(early.hows())).toEqual(new Set(["right"]));
    // While the burrows tell their tones, one may play along.
    const along = open({ source, plays: (_, { passage }) => (passage.notes.length > 1 ? [{ key: 60, after: -3.2 * TONE }, { key: 64, after: -2.2 * TONE }] : []) });
    along.run(6);
    expect(along.hows()).toEqual([]);
  });

  it("the microphone: the call is never the answer, an answer right after it counts, and one during it costs nothing", () => {
    // It hears the call itself, as loud as a piano, and its last tone still rings on.
    const itself = open({ source: "microphone", plays: (key) => [{ key, after: -0.7 * TONE }, { key, after: 0.02 }] });
    itself.run(6);
    expect(itself.hows()).toEqual([]);
    const after = open({ source: "microphone", plays: (key) => [{ key, after: 0.3 }] });
    after.run(60);
    expect(after.hows().length).toBeGreaterThan(6);
    expect(new Set(after.hows())).toEqual(new Set(["right"]));
    // It was lost, so the call comes again by itself, and the phrase is won all the same.
    const during = open({ source: "microphone", plays: (key, _, count) => [{ key, after: count === 0 ? -0.3 : 0.5 }] });
    during.run(20, () => during.changes.length > 0);
    expect(during.calls().map(({ why }) => why)).toEqual([undefined, "again"]);
    expect(during.changes).toEqual(["won"]);
  });

  it("the microphone: if something was struck during the call, it soon calls again, but only once", () => {
    const one = open({ source: "microphone" });
    one.run(6, () => one.calls().length > 0);
    // First its own tones, as late as the loudspeaker may be.
    const [{ beat, passage }] = one.calls();
    for (const { start } of passage.notes) one.frame.addOnset(beat.secondsAt(start) + 0.2);
    one.run(6);
    expect(one.calls()).toHaveLength(1);
    const during = open({ source: "microphone" });
    during.run(beat.secondsAt(3) + 0.4);
    during.frame.addOnset(beat.secondsAt(3) + 0.45);
    during.run(3.5);
    expect(during.calls().map(({ why }) => why)).toEqual([undefined, "again"]);
    const [, again] = during.calls();
    during.frame.addOnset(again.beat.start + 0.45);
    during.run(4);
    expect(during.calls()).toHaveLength(2);
    expect(during.hows()).toEqual([]);
  });

  it("calls again as often as one likes, by the space bar, too, and that is no mistake", () => {
    const one = open();
    one.run(6);
    const [first] = one.calls();
    for (let i = 0; i < 5; i++) {
      if (i % 2 === 0) one.frame.again();
      else one.strike("clap", one.clock.currentTime);
      one.run(1.5);
    }
    const again = one.calls().slice(1);
    expect(again).toHaveLength(5);
    for (const { why, passage } of again) {
      expect(why).toBe("again");
      expect(passage.notes.map(({ keys }) => keys)).toEqual([first.passage.notes.at(-1)?.keys]);
    }
    expect(one.hows()).toEqual([]);
    one.strike(callIn(one.parts[0]), one.clock.currentTime);
    one.run(0.5);
    expect(one.changes).toEqual(["won"]);
  });

  it("does not call twice at once, nor before its turn", () => {
    const one = open();
    one.run(1);
    one.frame.again();
    one.run(4);
    expect(one.calls()).toHaveLength(1);
    one.frame.again();
    one.run(0.3);
    one.frame.again();
    one.run(1.5);
    expect(one.calls()).toHaveLength(2);
  });

  it("calls again by itself if nobody answers, but not for ever", () => {
    const one = open();
    one.run(90);
    expect(one.calls().map(({ why }) => why)).toEqual([undefined, "again", "again", "again"]);
    expect(one.hows()).toEqual([]);
    expect(one.status).toBe("playing");
  });

  it("after a wrong tone, sounds it and then the call, and waits a moment for who corrects itself at once", () => {
    const wrongOf = (call: number) => (call === 60 ? 64 : 60);
    const one = open({ plays: (call, _, count) => (count === 0 ? [{ key: wrongOf(call), after: 0.5 }] : []) });
    one.run(8);
    const call = callIn(one.parts[0]);
    const [, compared] = one.calls();
    expect(compared.why).toBe("compare");
    expect(compared.passage.notes.map(({ keys }) => keys)).toEqual([[wrongOf(call)], [call]]);
    const quick = open({ source: "microphone", plays: (call, _, count) => (count === 0 ? [{ key: wrongOf(call), after: 0.5 }, { key: call, after: 1.2 }] : []) });
    quick.run(6);
    expect(quick.hows()).toEqual(["mistake", "right"]);
    expect(quick.changes).toEqual(["helped"]);
  });

  it("a call found with a mistake comes again later, with the other tones", () => {
    const one = open({ plays: (call, _, count) => (count === 0 ? [{ key: call === 60 ? 64 : 60, after: 0.5 }] : right(call)) });
    one.run(400, () => one.status === "done");
    expect(one.changes.filter((change) => change === "helped")).toHaveLength(1);
    expect(one.changes).toHaveLength(15);
    expect(one.status).toBe("done");
  });

  it("whoever cannot find it is shown the key, and then hears the burrows first", () => {
    const one = open({ plays: (call, { why }, count) => (count > 100 ? right(call) : [{ key: call === 60 ? 64 : 60, after: 0.5 + (why === undefined ? 0 : 0.2) }]) });
    one.run(60, () => one.events.some(({ event }) => event.what === "changed" && event.change === "show keys"));
    const shown = one.events.find(({ event }) => event.what === "changed")?.event as GameEvent & { what: "changed" };
    expect(shown.part.reveals).toBe(true);
    expect(one.hows()).toEqual(["mistake", "mistake", "mistake"]);
    // The next call does not show it any more.
    one.strike(callIn(one.parts[0]), one.clock.currentTime);
    one.run(3);
    expect(one.parts).toHaveLength(2);
    expect(one.parts[1].reveals).toBe(false);
  });

  it("not sure: nothing is counted, and the call comes again", () => {
    const one = open({ source: "microphone" });
    one.run(6);
    one.frame.addUnclear(one.clock.currentTime);
    one.run(4);
    expect(one.hows()).toEqual(["unsure"]);
    expect(one.calls().map(({ why }) => why)).toEqual([undefined, "again"]);
    one.strike(callIn(one.parts[0]), one.clock.currentTime);
    one.run(2);
    expect(one.changes).toEqual(["won"]);
  });

  it("whoever talks does not make it call on and on", () => {
    const one = open({ source: "microphone" });
    one.run(6);
    for (let i = 0; i < 40; i++) {
      one.frame.addUnclear(one.clock.currentTime);
      one.run(1.7);
    }
    expect(one.hows()).not.toContain("mistake");
    expect(one.calls().length).toBeLessThan(6);
  });

  it("all keys at once find nothing", () => {
    const one = open({ plays: () => [{ key: 60, after: 0.5 }, { key: 64, after: 0.5 }] });
    one.run(8);
    expect(one.hows()).not.toContain("right");
  });

  it("the keys of the computer sound, and the microphone does not", () => {
    const one = open({ plays: right });
    one.run(6, () => one.changes.length > 0);
    expect(one.sounded.at(-1)?.keys).toEqual([callIn(one.parts[0])]);
    expect(one.sounded).toHaveLength(2);
    const piano = open({ source: "microphone", plays: right });
    piano.run(6, () => piano.changes.length > 0);
    expect(piano.changes).toEqual(["won"]);
    expect(piano.sounded).toHaveLength(1);
  });

  it("after a pause, the burrows tell their tones again, and the same one calls", () => {
    const one = open({ plays: (call, _, count) => (count < 2 ? right(call) : []) });
    one.run(20);
    const call = callIn(one.parts.at(-1)!);
    one.frame.pause();
    const { length } = one.sounded;
    one.run(20);
    expect(one.sounded).toHaveLength(length);
    one.frame.resume();
    one.run(1);
    expect(callIn(one.parts.at(-1)!)).toBe(call);
    expect(one.calls().at(-1)?.passage.notes).toHaveLength(3);
    expect(one.hows()).toEqual(["right", "right"]);
  });

  it("goes on from what was kept", () => {
    const one = open({ plays: right });
    one.run(400, () => one.changes.length === 8);
    const again = open({ plays: right, state: one.states.at(-1), seed: 9 });
    expect(again.parts[0].progress?.won).toBe(8);
    expect(again.parts[0].tones?.now).toEqual(THREE);
    again.run(400, () => again.status === "done");
    expect(again.changes).toHaveLength(6);
  });

  it("several tones, as Echo valley will have them, can be heard again, too", () => {
    expect(callPassage([60, 64], 62)).toMatchObject({ length: 4, notes: [{ start: 0 }, { start: 1 }, { start: 3 }] });
    const rules = rulesOf({ kind: "ear", passages: [passageOfKeys(60, 64)], tempo: 80 });
    expect(rules.next).toMatchObject({ do: "find", soundsFirst: true });
  });
});

describe("where the burrows are", () => {
  const SIZES = { computer: [1256, 800], large: [1896, 1080], tablet: [1156, 820], "tablet, upright": [796, 1180], phone: [830, 385], "phone with bars": [786, 330], "phone, upright": [361, 760], "small phone, upright": [300, 560] };
  const cases = Object.entries(SIZES).flatMap(([name, [width, height]]) => [THREE, FIVE, [43, 45, 46, 48, 50], [60, 67]].map((tones) => ({ name, width, height, tones })));

  it.each(cases)("$name, $tones: each over its key, the higher the further right and up, and all on the screen", ({ width, height, tones }) => {
    const plan: BurrowPlan = planBurrows({ width, height }, tones);
    const { keys, piano, burrows, size, fox, row, button } = plan;
    const all = tones.map((key) => burrows.get(key)!);
    expect(all.every(({ x }) => x > keys.left && x < keys.left + keys.width)).toBe(true);
    all.slice(1).forEach(({ x, y }, i) => {
      expect(x).toBeGreaterThan(all[i].x);
      expect(y).toBeLessThan(all[i].y);
    });
    const half = 0.94 * size;
    expect(all[0].x - half).toBeGreaterThan(-6);
    expect(all.at(-1)!.x + half).toBeLessThan(width + 6);
    expect(all.at(-1)!.y - 0.95 * size).toBeGreaterThanOrEqual(row.top + row.height);
    expect(all[0].y).toBeLessThan(keys.top);
    // Below them is the whole piano, small.
    expect(piano.y).toBeGreaterThan(keys.top + keys.height);
    expect(piano.y + piano.height).toBeLessThanOrEqual(height);
    // The hole of no burrow is hidden by the next one in front, and the fox fits to it.
    all.slice(1).forEach(({ x, y }, i) => {
      const isBeside = x - 0.29 * size > all[i].x + 0.6 * size;
      expect(isBeside || y < all[i].y - 0.25 * size).toBe(true);
    });
    expect(fox).toBeGreaterThanOrEqual(40);
    expect(size / fox).toBeGreaterThan(0.75);
    expect(button.size).toBeGreaterThanOrEqual(56);
    expect(button.x + button.size / 2).toBeLessThanOrEqual(width + 6);
    expect(button.y + button.size / 2).toBeLessThanOrEqual(keys.top + 4);
  });

  it("does not break in a tiny window", () => {
    expect(planBurrows({ width: 120, height: 150 }, FIVE).burrows.size).toBe(5);
    expect(planBurrows({ width: 800, height: 400 }, [60]).burrows.size).toBe(1);
  });
});
