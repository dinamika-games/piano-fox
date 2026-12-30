// "Hide and seek": which tone calls, when an answer counts, when the call comes again, that everybody reaches the end, and where the burrows are.

import { describe, expect, it } from "vitest";
import { Frame, type Status } from "../src/game/frame.ts";
import type { Game, GameEvent } from "../src/game/game.ts";
import { type Part, rulesOf } from "../src/game/rules.ts";
import { placeOf, planBurrows } from "../src/games/burrows.ts";
import { randomNumbers } from "../src/games/seed.ts";
import type { Played, Source } from "../src/input/played.ts";
import { DrawnCalls, MOST_WRONG, OCTAVE } from "../src/judge/drawncalls.ts";
import { Timekeeper } from "../src/judge/timekeeper.ts";
import { Air } from "../src/sound/air.ts";

/** In seconds, at the 80 beats a minute of the game: one tone. */
const TONE = 0.525;
/** As in the game: until the next call, one sees who was found. */
const SEEN = 1.7;

type Sounds = GameEvent & { what: "sounds" };

/** A made-up child, who only sees what a game is told: `plays` is asked at each turn, and gives what it strikes, and how long after the end of the last tone. */
function open({ seed = 1, source = "computer keys" as Source, plays = (() => []) as (call: number, sounds: Sounds, count: number) => { key: number | "clap"; after: number }[], state = undefined as unknown } = {}) {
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
  const rules = rulesOf({ kind: "ear", drawn: { tones: OCTAVE, random: randomNumbers(seed) }, tempo: 80 }, state);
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
      return SEEN;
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
const wrongOf = (call: number) => (call === 60 ? 64 : 60);

describe("which tone calls", () => {
  it.each([1, 2, 3, 4, 5])("each of the eight, once, in an order drawn by lot (seed %i)", (seed) => {
    const one = open({ seed, plays: right });
    one.run(100, () => one.status === "done");
    expect(one.status).toBe("done");
    const calls = one.parts.map(callIn);
    expect([...calls].sort()).toEqual(OCTAVE);
    expect(calls).not.toEqual(OCTAVE);
    expect(one.parts.map(({ found }) => found)).toEqual(calls.map((_, i) => calls.slice(0, i).sort()));
    expect(one.changes).toEqual([...Array(7).fill("won"), "all won"]);
    expect(one.parts.at(-1)?.progress).toEqual({ won: 7, of: 8 });
  });

  it("begins anew if what was kept is damaged, or from the first version of the game", () => {
    const first = { stage: 1, rounds: { open: [3, 4, 5], helped: [0, 0, 0, 1, 0, 0, 0, 0], keys: Array(8).fill(false), offer: true }, keys: [60, 64], missed: [0, 1, 0] };
    for (const state of [null, 3, first, { open: [61] }, { open: [60, 60] }, { open: "60" }]) {
      const { passage, progress } = new DrawnCalls({ tones: OCTAVE }, state);
      expect(passage).toBeDefined();
      expect(progress).toEqual({ won: 0, of: 8 });
    }
  });

  it("goes on from what was kept", () => {
    const one = open({ plays: right });
    one.run(100, () => one.changes.length === 3);
    const again = open({ plays: right, state: one.states.at(-1), seed: 9 });
    expect(again.parts[0].progress).toEqual({ won: 3, of: 8 });
    again.run(100, () => again.status === "done");
    expect([...one.parts.slice(0, 3), ...again.parts].map(callIn).sort()).toEqual(OCTAVE);
  });
});

describe("the call and the answer", () => {
  it.each(["computer keys", "screen", "midi"] as const)("%s: an answer during the call counts", (source) => {
    const early = open({ source, plays: (key) => [{ key, after: -0.4 * TONE }] });
    early.run(60, () => early.status === "done");
    expect(early.hows()).toEqual(Array(8).fill("right"));
  });

  it("the microphone: the call is never the answer, an answer right after it counts, and one during it costs nothing", () => {
    // It hears the call itself, as loud as a piano, and its last tone still rings on.
    const itself = open({ source: "microphone", plays: (key) => [{ key, after: -0.7 * TONE }, { key, after: 0.02 }] });
    itself.run(6);
    expect(itself.hows()).toEqual([]);
    const after = open({ source: "microphone", plays: (key) => [{ key, after: 0.3 }] });
    after.run(60, () => after.status === "done");
    expect(after.hows()).toEqual(Array(8).fill("right"));
    // It was lost, so the call comes again by itself.
    const during = open({ source: "microphone", plays: (key, _, count) => [{ key, after: count === 0 ? -0.3 : 0.5 }] });
    during.run(20, () => during.changes.length > 0);
    expect(during.calls().map(({ why }) => why)).toEqual([undefined, "again"]);
    expect(during.changes).toEqual(["won"]);
  });

  it("the microphone: if something was struck during the call, it soon calls again, but only once", () => {
    const one = open({ source: "microphone" });
    one.run(6, () => one.calls().length > 0);
    // First its own tone, as late as the loudspeaker may be.
    const [{ beat }] = one.calls();
    one.frame.addOnset(beat.start + 0.2);
    one.run(6);
    expect(one.calls()).toHaveLength(1);
    const during = open({ source: "microphone" });
    during.run(beat.start + 0.4);
    during.frame.addOnset(beat.start + 0.45);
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
    one.run(3);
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
      expect(passage).toEqual(first.passage);
    }
    expect(one.hows()).toEqual([]);
    one.strike(callIn(one.parts[0]), one.clock.currentTime);
    one.run(0.5);
    expect(one.changes).toEqual(["won"]);
  });

  it("does not call twice at once, nor before its turn", () => {
    const one = open();
    one.run(0.5);
    one.frame.again();
    one.run(2.5);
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

  it.each([["another burrow", undefined], ["a black key", 61], ["too low", 48], ["too high", 74]])("after a wrong key (%s), the same tone sounds again, and nothing else", (_, key) => {
    const one = open({ plays: (call, __, count) => (count === 0 ? [{ key: key ?? wrongOf(call), after: 0.5 }] : count === 1 ? right(call) : []) });
    one.run(8, () => one.changes.length > 0);
    const [first, again] = one.calls();
    expect(one.calls()).toHaveLength(2);
    expect(again.passage).toEqual(first.passage);
    // Not so soon that the two sound like an interval.
    const [wrong] = one.events.flatMap(({ event }) => (event.what === "verdict" ? [event.verdict.seconds] : []));
    expect(again.beat.start - wrong).toBeGreaterThan(1.9);
    expect(one.hows()).toEqual(["mistake", "right"]);
    const [mistake] = one.events.flatMap(({ event }) => (event.what === "verdict" ? [event] : []));
    expect(mistake.distance?.heard).toBe(key ?? wrongOf(callIn(one.parts[0])));
    // It is found all the same, and does not come again.
    expect(one.changes).toEqual(["won"]);
  });

  it("the microphone hears who tries the next key at once, without waiting for the tone", () => {
    const quick = open({ source: "microphone", plays: (call, _, count) => (count === 0 ? [{ key: wrongOf(call), after: 0.5 }, { key: call, after: 1.2 }] : []) });
    quick.run(6);
    expect(quick.hows()).toEqual(["mistake", "right"]);
    expect(quick.changes).toEqual(["won"]);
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

  describe("the two Cs, at the microphone", () => {
    /** What comes of it if this is heard at one strike while this C is looked for. */
    function answerTo(call: number, heard: [key: number, certainty: number][]) {
      const one = open({ source: "microphone", state: { open: [call, 64] } });
      one.run(4);
      for (const [key, certainty] of heard) one.frame.add({ what: key, certainty, seconds: one.clock.currentTime, source: "microphone" });
      one.run(1);
      return one;
    }

    it("each is only its own burrow", () => {
      expect(answerTo(60, [[60, 0.98]]).hows()).toEqual(["right"]);
      expect(answerTo(72, [[72, 0.98]]).hows()).toEqual(["right"]);
      expect(answerTo(60, [[72, 0.98]]).hows()).toEqual(["mistake"]);
      expect(answerTo(72, [[60, 0.98]]).hows()).toEqual(["mistake"]);
    });

    it("the high one, heard as a partial of the lower one, is not the high one", () => {
      expect(answerTo(72, [[60, 0.97], [72, 0.99]]).hows()).toEqual(["mistake"]);
      expect(answerTo(60, [[60, 0.97], [72, 0.99]]).hows()).toEqual(["right"]);
      expect(answerTo(60, [[60, 0.3], [72, 0.99]]).hows()).toEqual(["right"]);
    });

    it("in doubt, it is no mistake, and the next key counts", () => {
      for (const [call, heard] of [[72, [[60, 0.6], [72, 0.9]]], [72, [[60, 0.7]]], [60, [[72, 0.7]]]] as [number, [number, number][]][]) {
        const one = answerTo(call, heard);
        expect(one.hows()).toEqual(["unsure"]);
        one.run(4);
        one.strike(call, one.clock.currentTime);
        one.run(1);
        expect(one.hows()).toEqual(["unsure", "right"]);
      }
    });
  });

  it("whoever talks does not make it call on and on, and finds nothing", () => {
    const one = open({ source: "microphone" });
    one.run(6);
    for (let i = 0; i < 40; i++) {
      one.frame.addUnclear(one.clock.currentTime);
      one.run(1.7);
    }
    expect(one.hows()).not.toContain("mistake");
    expect(one.changes).toEqual([]);
    expect(one.calls().length).toBeLessThan(6);
  });

  it("all keys at once find nothing", () => {
    const one = open({ plays: () => OCTAVE.map((key) => ({ key, after: 0.5 })) });
    one.run(5);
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

  it("after a pause, the same one calls", () => {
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
    expect(one.hows()).toEqual(["right", "right"]);
  });
});

describe("everybody reaches the end", () => {
  it("who always strikes the same key: after eight wrong ones, the animal comes out by itself", () => {
    for (const key of [60, 40, 61]) {
      const one = open({ plays: () => [{ key, after: 1 }] });
      one.run(300, () => one.status === "done");
      expect(one.status).toBe("done");
      const found = one.hows().filter((how) => how === "right").length;
      expect(one.hows().filter((how) => how === "mistake")).toHaveLength((8 - found) * MOST_WRONG);
      expect(one.clock.currentTime).toBeLessThan(260);
    }
  });

  /** In seconds. `thinks`: from the end of the tone to the key. */
  function secondsOf(source: Source, thinks: number, choose: (random: () => number, call: number, tried: readonly number[], found: readonly number[]) => number): number[] {
    return Array.from({ length: 100 }, (_, seed) => {
      const random = randomNumbers(1000 + seed);
      let tried: number[] = [];
      let last: number | undefined;
      let found: readonly number[] = [];
      const one = open({ seed, source, plays(call, { why }) {
        if (why === undefined && last !== undefined) found = [...found, last];
        if (why === undefined) tried = [];
        last = call;
        const key = choose(random, call, tried, found);
        tried.push(key);
        return [{ key, after: thinks }];
      } });
      one.run(600, () => one.status === "done");
      expect(one.status).toBe("done");
      return one.clock.currentTime;
    }).sort((a, b) => a - b);
  }

  it("in half a minute who knows, and in about three minutes at most who only guesses", () => {
    const pick = (random: () => number, keys: readonly number[]) => keys[Math.floor(random() * keys.length)];
    const children = {
      knows: secondsOf("microphone", 1, (_, call) => call),
      "guesses, and looks where the animals are missing": secondsOf("microphone", 1, (random, _, tried, found) => pick(random, OCTAVE.filter((key) => !tried.includes(key) && !found.includes(key)))),
      "guesses blindly": secondsOf("microphone", 1, (random) => pick(random, OCTAVE)),
    };
    const told = Object.entries(children).map(([name, all]) => `${name}: ${[0, 49, 94, 99].map((i) => all[i].toFixed(0)).join(", ")} s`);
    expect(children.knows.at(-1)).toBeLessThan(35);
    expect(children["guesses, and looks where the animals are missing"].at(-1), told.join("; ")).toBeLessThan(140);
    expect(children["guesses blindly"][49], told.join("; ")).toBeLessThan(185);
    // It takes about 20 s, and much longer on a busy computer.
  }, 300_000);
});

describe("where the burrows are", () => {
  const SIZES = { computer: [1256, 800], large: [1896, 1080], tablet: [1156, 820], "tablet, upright": [796, 1180], phone: [830, 385], "phone with bars": [786, 330], "phone, upright": [361, 760], "small phone, upright": [300, 560] };

  it.each(Object.entries(SIZES))("%s: eight in a row, each over its key, and nothing covers anything", (_, [width, height]) => {
    const plan = planBurrows({ width, height });
    const { keys, size, ground, step, fox, lane, rest, arrow, button } = plan;
    const all = OCTAVE.map((key) => placeOf(plan, key)!);
    all.forEach((x, i) => expect(x).toBeCloseTo(keys.left + (i + 0.5) * step));
    expect(keys.left).toBeGreaterThanOrEqual(0);
    expect(keys.left + keys.width).toBeLessThanOrEqual(width + 0.01);
    expect(keys.top + keys.height).toBeLessThanOrEqual(height);
    expect(step).toBeGreaterThan(width < 320 ? 37 : 44);
    // From the top: the button, a burrow, the fox before it, the keys.
    expect(ground - size).toBeGreaterThanOrEqual(50);
    expect(lane - fox).toBeGreaterThan(ground - 0.3 * fox);
    expect(lane).toBeLessThan(keys.top);
    expect(rest.y).toBeLessThan(keys.top);
    expect(fox).toBeGreaterThanOrEqual(40);
    // The waiting fox is not at a burrow.
    expect(rest.x < all[0] - 0.7 * step || rest.y > lane + 0.5 * fox).toBe(true);
    // The hole of no burrow lies behind the next mound.
    expect(0.29 * size).toBeLessThan(step - 0.94 * size + 0.35 * size);
    expect(button.x + button.size / 2).toBeLessThanOrEqual(width);
    expect(button.size).toBeGreaterThanOrEqual(56);
    // The arrow on the right is not under the button.
    expect(arrow.right + arrow.size / 2 <= button.x - button.size / 2 || arrow.y - arrow.size / 2 >= button.y + button.size / 2).toBe(true);
    expect(arrow.left).toBeLessThan(all[2]);
    expect(arrow.right).toBeGreaterThan(all[5]);
  });

  it("a black key lies between its two burrows, and what is not within the octave has no place", () => {
    const plan = planBurrows({ width: 1256, height: 800 });
    for (const [black, low, high] of [[61, 60, 62], [63, 62, 64], [66, 65, 67], [68, 67, 69], [70, 69, 71]]) expect(placeOf(plan, black)).toBeCloseTo((placeOf(plan, low)! + placeOf(plan, high)!) / 2);
    expect([21, 48, 59, 73, 108].map((key) => placeOf(plan, key))).toEqual(Array(5).fill(undefined));
  });

  it("does not break in a tiny window", () => {
    const { size, fox } = planBurrows({ width: 120, height: 150 });
    expect(Math.min(size, fox)).toBeGreaterThan(0);
  });
});
