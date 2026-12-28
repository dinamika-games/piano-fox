// Children who play by chance, only silence, any keys, or all right: what the rules promise has to hold for
// all of them, see `promises.test.ts`. Whether something was really played is told by `game.ts`, not by the rules.

import { describe, expect, it } from "vitest";
import type { Expected } from "../src/judge/passage.ts";
import { DELAY_AT_START, Timekeeper } from "../src/judge/timekeeper.ts";
import type { TimeRule } from "../src/judge/timing.ts";
import { byChance, child, type Fault, FAULTS, pick, type Random, triesToWin } from "./children.ts";
import { type Child, clapsHeard, Game, GAMES, go, hasNoBeat, isClapped, isTry, LONG, play, playedInOrder, playedInTime, type Sound } from "./game.ts";
import { randomNumbers } from "./sounds.ts";

describe("whoever plays by chance", () => {
  /** Names a note of a phrase, in the whole of it as in the concert. */
  const nameOf = (game: Game, phrase: number, note: Expected) => `${note.notes.length > 0 ? game.phrases.findIndex(({ notes }) => notes.some((one) => one.notes[0] === note.notes[0])) : phrase}: ${note.notes[0]?.start ?? note.start}`;

  it.each(GAMES)("wins only what was played, keeps it, and gets through once all is right; %s", (_, start) => {
    let wins = 0;
    let failed = 0;
    for (let seed = 1; seed <= (hasNoBeat(start()) ? 40 : 10); seed++) {
      const random = randomNumbers(seed);
      const keeper = new Timekeeper();
      let time: TimeRule = keeper.rule();
      const one = byChance(random, () => time);
      let game = start();
      let from = 0;
      // What was played in the last tries, since the music stopped or something was a mistake.
      let clear = new Set<string>();
      for (let i = 0; i < 30 && game.step.do !== "done"; i++) {
        const { step, won: before } = game;
        if (step.do === "offer") {
          game.answer(i);
          expect(game.won).toEqual(before);
          continue;
        }
        time = keeper.rule();
        const { sounds, beat, isOver, now, ending, change } = play(game, one, { from, time });
        from = now;
        keeper.learn(ending);

        // Nothing is ever lost again.
        const { won } = game;
        expect(won).toEqual(expect.arrayContaining(before));
        const fresh = won.filter((phrase) => !before.includes(phrase));
        wins += fresh.length;
        if (change !== undefined && fresh.length === 0) failed++;

        // Without a beat, there is no other way on than to play each note.
        if (isOver && (step.do === "ask" || step.do === "notes" || step.do === "game")) {
          expect(playedInOrder(step.passage!.notes, sounds).count).toBe(step.passage!.notes.length);
        }
        if (ending.won && beat !== undefined) expect(playedInTime(step.passage!.notes, sounds, beat, time, true).size).toBe(step.passage!.notes.length);
        if (step.do === "ask" && fresh.length > 0) {
          expect(step.showKeys).toBe(false);
          expect(playedInOrder(step.passage!.notes, sounds)).toEqual({ count: step.passage!.notes.length, wrong: 0 });
        } else if (step.do !== "play") {
          expect(fresh).toEqual([]);
        } else {
          const names = (phrase: number) => game.phrases[phrase].notes.map((note) => nameOf(game, phrase, note));
          // If nothing was clear before, all was played at once, and then each strike counts only once.
          const played = beat === undefined ? [] : [...playedInTime(step.passage!.notes, sounds, beat, time, clear.size === 0)];
          const now = new Set(played.map((note) => nameOf(game, step.phrase, note)));
          const all = new Set([...clear, ...now]);
          for (const phrase of fresh) {
            expect(step.wins).toBe(true);
            for (const name of names(phrase)) expect(all, `seed ${seed}`).toContain(name);
          }
          if (fresh.length > 0 && isClapped(game)) {
            // At once, and nothing too many.
            for (const name of names(step.phrase)) expect(now).toContain(name);
            expect(clapsHeard(step.passage!, sounds, beat!, time)).toBe(step.passage!.notes.length);
          }
          clear = change === "not sure" || change === "phrase won" ? all : new Set();
        }
        // Each step may be the last before dinner.
        const again = game.again();
        expect(again.step).toEqual(game.step);
        expect(again.state).toEqual(game.state);
        game = again;
      }
      while (game.step.do !== "done") expect(triesToWin(game)).toBeLessThanOrEqual(7);
    }
    // Otherwise, it would show nothing.
    expect(wins).toBeGreaterThan(5);
    expect(failed).toBeGreaterThan(5);
  }, LONG);

  /** In each try, something is wrong at one or two notes of the first phrase in it. */
  const neverRight = (random: Random): Child => ({
    ...child(),
    inTime: (step, beat) => {
      const notes = step.passage.notes.filter(({ phrase }) => phrase === 0);
      const bad = new Set([pick(random, notes), pick(random, notes)]);
      const faults: Fault[] = Object.values(FAULTS);
      return child((note, length) => (bad.has(note) ? pick(random, faults)(note, length, random) : undefined)).inTime(step, beat);
    },
  });

  it.each(GAMES.filter(([, start]) => !hasNoBeat(start())))("is asked soon how to go on if no try is right; %s", (_, start) => {
    for (let seed = 1; seed <= 8; seed++) {
      const game = start();
      const one = neverRight(randomNumbers(seed));
      let tries = 0;
      let { phrase } = game.step;
      // NOTE: If only something else sounded at another tone each time, the phrase may be won.
      for (let i = 0; i < 50 && game.step.do !== "done"; i++) {
        if (game.step.do === "offer" || game.step.phrase !== phrase) tries = 0;
        if (isTry(game)) tries++;
        ({ phrase } = game.step);
        // Of three tries, one is a mistake or the third unclear one, or it was hesitated; the first offer comes after six such.
        expect(tries).toBeLessThanOrEqual(18);
        go(game, one, i);
      }
    }
  }, LONG);
});

describe("whoever does not play", () => {
  const nobody = child(() => []);
  /** Somebody talks: many sounds, some of which look a little like keys or claps. */
  const talking = (random: Random): Child => {
    const sounds = (from: number, to: number) => {
      const all: Sound[] = [];
      for (let at = from; at < to; at += 0.1 + 0.4 * random()) {
        all.push({ seconds: at, ...pick<Partial<Sound>>(random, [{}, {}, { what: 55 + Math.floor(20 * random()), certainty: 0.19 * random() }, { what: "clap", certainty: 0.49 * random() }]) });
      }
      return all;
    };
    return { inTime: ({ passage }, beat) => sounds(beat.secondsAt(-4), beat.secondsAt(passage.length + 4)), asked: () => sounds(0, 3) };
  };

  it.each(GAMES)("never wins, neither in silence nor while somebody talks; %s", (_, start) => {
    for (const one of [nobody, talking(randomNumbers(2))]) {
      const game = start();
      let counted = 0;
      for (let i = 0; i < 12; i++) {
        if (isTry(game)) counted++;
        go(game, one, i);
        expect(game.won).toEqual([]);
      }
      if (one !== nobody) continue;
      // The game does not count in for nobody: it waits for a note or a clap, without a mistake.
      if (!hasNoBeat(game)) expect(counted).toBe(1);
      expect(game.state).toMatchObject(hasNoBeat(game) ? { helped: [0, 0, 0] } : { mistakes: 0 });
    }
  }, LONG);
});

describe("whoever only presses keys or claps on", () => {
  /** The same all the time, whatever is asked; to be made anew for each step. */
  const steadily = (every: number, what: (i: number) => Sound["what"][]) => (): Child => {
    const sounds = (from: number, to: number) => Array.from({ length: Math.floor((to - from) / every) }, (_, i) => what(i).map((one): Sound => ({ seconds: from + i * every, what: one }))).flat();
    let isAsked = false;
    return { inTime: ({ passage }, beat) => sounds(beat.secondsAt(-2), beat.secondsAt(passage.length + 2)), asked: () => (isAsked ? [] : ((isAsked = true), sounds(0.1, 6))) };
  };

  // The concert differs only in where it goes on.
  it.each(GAMES.filter(([name]) => !name.startsWith("the concert")))("never wins; %s", (_, start) => {
    const random = randomNumbers(3);
    const all = Array.from({ length: 39 }, (_, i) => 43 + i);
    const children: Record<string, () => Child> = {
      "any key": steadily(0.4, () => [pick(random, all)]),
      "any key, quickly": steadily(0.13, () => [pick(random, all)]),
      "one key after the other": steadily(0.2, (i) => [all[i % all.length]]),
      "all keys at once": steadily(0.5, () => all),
      "claps, quickly": steadily(0.15, () => ["clap"]),
    };
    for (const [name, one] of Object.entries(children)) {
      const game = start();
      for (let i = 0; i < 9; i++) {
        go(game, one(), i);
        expect(game.won, name).toEqual([]);
      }
    }
  }, LONG);
});

describe("whoever plays all right", () => {
  it.each(GAMES)("wins each phrase at once, on each device; %s", (_, start) => {
    const random = randomNumbers(4);
    // The microphone, and how late its answers are; and what needs none.
    for (const delay of [0, 0.3, 1.5]) {
      for (const source of ["microphone", "computer keys", "screen"] as const) {
        const keeper = new Timekeeper();
        const game = start();
        const late = DELAY_AT_START[source === "microphone" ? (isClapped(game) ? "claps" : "piano") : source];
        // Up to 0.06 s too early or too late: more, and two quick notes would come together.
        const one = child(
          (_, __, right) => {
            const seconds = 0.12 * (random() - 0.5);
            return right.map((sound) => ({ ...sound, seconds }));
          },
          { late, source },
        );
        const steps: (string | undefined)[] = [];
        while (game.step.do !== "done" && steps.length < 9) {
          const { change, ending } = play(game, hasNoBeat(game) ? child() : one, { time: keeper.rule(), way: { delay } });
          keeper.learn(ending);
          steps.push(change);
        }
        expect(steps).toEqual(game.kind === "concert" ? ["all won"] : [...game.phrases.slice(1).map(() => (hasNoBeat(game) ? "won" : "phrase won")), "all won"]);
      }
    }
  }, LONG);
});
