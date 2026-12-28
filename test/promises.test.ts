// What the rules promise for any input (docs/REPETITION.md, "What holds for any input"), checked over the whole
// way from the events to what comes next: here for who makes a mistake on purpose, in `chance.test.ts` by chance,
// and in `events.test.ts` for how the events come. The single rules are checked in the tests of their modules.

import { describe, expect, it } from "vitest";
import type { Expected } from "../src/judge/passage.ts";
import { child, type Fault, FAULTS, ONE_HAND, type Random, RIGHT, triesToWin } from "./children.ts";
import { type Child, Game, GAMES, go, hasNoBeat, isClapped, isTry, LONG, play, SONGS, TWO_HANDS } from "./game.ts";
import { randomNumbers } from "./sounds.ts";

describe("a tone which was not played", () => {
  /** Always this at this note, wherever it comes; only when the game looks for the note after a mistake, the child finds it. */
  const always = (game: Game, target: Expected, fault: Fault, random: Random): Child => {
    const { step } = game;
    const from = step.part === "second half" ? game.phrases[step.phrase].length - step.passage!.length : 0;
    // A half has other numbers, but the notes of the song are the same.
    const isIt = (note: Expected) => (target.notes.length > 0 ? note.notes[0] === target.notes[0] : note.phrase === target.phrase && Math.abs(note.start + from - target.start) < 1e-6);
    return child((note, beat) => (isTry(game) && isIt(note) ? fault(note, beat, random) : undefined));
  };

  // The concert of the other songs is in `chance.test.ts`.
  it.each(GAMES.filter(([name]) => !name.startsWith("the concert") || name.endsWith("Buns")))("never moves on, wherever it is and whatever came instead; %s", (_, start) => {
    const random = randomNumbers(1);
    start().phrases.forEach(({ notes }, phrase) => {
      // As its first line.
      if (start().song === SONGS["Hot Cross Buns"] && start().kind === "song" && phrase % 2 === 1) return;
      for (const target of notes) {
        const faults: Record<string, Fault> = { ...FAULTS };
        if (target.keys !== "clap" && target.keys.length > 1) faults["one hand"] = ONE_HAND;
        // Without a beat, there is no too early and no too late.
        if (hasNoBeat(start())) for (const name of ["too early", "too late"]) delete faults[name];
        for (const [name, fault] of Object.entries(faults)) {
          const game = start();
          for (let i = 0; i < phrase; i++) game.rules.skip();
          let offers = 0;
          const most = fault === FAULTS["left out"] ? 2 : 1;
          for (let i = 0; i < (hasNoBeat(game) ? 3 : 40) && offers < most; i++) {
            if (game.step.do === "offer") offers++;
            go(game, always(game, target, fault, random), i);
          }
          const where = `${name} at note ${target.index} of phrase ${phrase}`;
          expect(game.won, where).not.toContain(phrase);
          // Nobody plays the same for ever without being asked how to go on. Without a beat, the try waits instead.
          if (!hasNoBeat(game)) expect(offers, where).toBe(most);
        }
      }
    });
  }, LONG);

  it.each(GAMES.filter(([, start]) => !hasNoBeat(start())))("has to be played clearly later, also if it was excused; %s", (_, start) => {
    const { notes } = start().phrases[0];
    const excused: Fault[] = [FAULTS["left out"], FAULTS["something unclear"], FAULTS["too soft to be sure"], ONE_HAND];
    for (const target of notes) {
      for (const fault of excused) {
        if (fault === ONE_HAND && target.keys.length === 1) continue;
        const game = start();
        const without = () => child((note) => (isTry(game) && note.phrase === 0 && note.index === target.index ? fault(note, 1, () => 0) : undefined));
        const before = JSON.stringify(game.won);
        go(game, without());
        while (!isTry(game)) go(game, RIGHT, 2);
        go(game, without());
        expect(JSON.stringify(game.won)).toBe(before);
        while (!isTry(game)) go(game, RIGHT, 2);
        // At most one of the two was a mistake, so there is no help yet. But one left out of several on the same key
        // cannot be told from a late one, and hesitating twice makes it slower.
        const { keys } = target;
        const isRepeated = [notes[target.index - 1], notes[target.index + 1]].some((one) => one !== undefined && keys !== "clap" && String(one.keys) === String(keys));
        expect(triesToWin(game)).toBeLessThanOrEqual(isRepeated ? 2 : 1);
      }
    }
  }, LONG);

  it.each(["clapping", "woodpecker"] as const)("is any clap which is left out, or one too many, each time another one; %s", (kind) => {
    const { notes, length } = new Game(kind).phrases[0];
    for (let first = 0; first < notes.length + 2 * length; first++) {
      const game = new Game(kind);
      for (let i = 0, k = first; i < 10; i++) {
        if (game.step.do !== "play") {
          go(game, RIGHT, i);
          continue;
        }
        // One flaw in each try: one of the claps is left out, or one more comes at a rest or in between.
        const { step } = game;
        const { notes: own, length: beats } = step.passage!;
        const places = Array.from({ length: 2 * beats - 1 }, (_, half) => half / 2).filter((beat) => own.every(({ start }) => start !== beat));
        const at = k++ % (own.length + places.length);
        const flawed: Child = {
          ...RIGHT,
          inTime: (of, beat) => [
            ...RIGHT.inTime(of, beat).filter((_, index) => index !== at),
            ...(at < own.length ? [] : [{ what: "clap" as const, seconds: beat.secondsAt(places[at - own.length]) }]),
          ],
        };
        go(game, flawed);
        expect(game.won).toEqual([]);
      }
      // The microphone may be the reason once or twice, but not each time.
      expect((game.state as { mistakes: number }).mistakes).toBeGreaterThan(0);
    }
  }, LONG);

  it.each(GAMES.filter(([, start]) => !hasNoBeat(start()) && !isClapped(start())))("is not made up for by another one: a clear key too many never wins, whenever it comes; %s", (_, start) => {
    const random = randomNumbers(5);
    for (let i = 0; i < 40; i++) {
      const game = start();
      play(game, {
        ...RIGHT,
        inTime: (step, beat) => {
          const last = step.passage.notes.filter(({ phrase }) => phrase === 0).at(-1)!;
          return [...RIGHT.inTime(step, beat), { what: 71, seconds: beat.secondsAt(random() * last.start) }];
        },
      });
      expect(game.won).toEqual([]);
    }
  }, LONG);
});

// These are no promises. They say what the rules do today, so that nobody is surprised, and whoever
// makes it better sees it here. Why they are accepted: docs/REPETITION.md, "When we are not sure"; the last one:
// DESIGN.md, section 9.
describe("known weak points, accepted for now", () => {
  /** In each try, another note is played so. */
  function goRound(game: Game, instead: Fault, order: readonly number[]): string[] {
    return order.map((at) => `${play(game, child((note, beat) => (note.index === at ? instead(note, beat, () => 0) : undefined))).change}`);
  }

  it("with two hands, whoever leaves out one of them at another chord each time wins", () => {
    // A chord with a key left out sounds like one of which we did not hear all.
    expect(goRound(new Game("song", TWO_HANDS), ONE_HAND, [0, 1])).toEqual(["not sure", "phrase won"]);
    // Always at the same chord, it does not work.
    const game = new Game("song", TWO_HANDS);
    goRound(game, ONE_HAND, [1, 1, 1]);
    expect(game.step).toMatchObject({ do: "offer", why: "not sure" });
    expect(game.won).toEqual([]);
  });

  it("a single tone left out, another one each time, wins if something else sounds just then", () => {
    const noise: Fault = () => [{ seconds: 0 }];
    expect(goRound(new Game("song"), noise, [0, 1])).toEqual(["not sure", "phrase won"]);
    // In silence, and with claps, it does not work.
    expect(goRound(new Game("song"), () => [], [0])).toEqual(["not heard"]);
    const claps = new Game("clapping");
    expect(goRound(claps, FAULTS["too soft to be sure"], [0, 1, 2])).toEqual(["not sure", "not sure", "not sure"]);
    expect(claps.won).toEqual([]);
  });

  it("another key together with the right one passes if it was not heard clearly", () => {
    const both: Fault = (note) => [{ seconds: 0, what: (note.keys as number[])[0] }, { seconds: 0, what: 71, certainty: 0.6 }];
    expect(goRound(new Game("song"), both, [1])).toEqual(["phrase won"]);
  });
});
