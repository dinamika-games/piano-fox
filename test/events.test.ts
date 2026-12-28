// How the events come must not matter: late, doubled, out of order, in the midst of a pause, or exactly on
// the border between two notes. A part of what is promised, see `promises.test.ts`.

import { describe, expect, it } from "vitest";
import { PLAIN_TIME } from "../src/judge/timing.ts";
import { byChance, type Random, replay, RIGHT } from "./children.ts";
import { Game, GAMES, go, LONG, ONE_KEY, play, rhythm, type Sound, type Way, type Went } from "./game.ts";
import { randomNumbers } from "./sounds.ts";

describe("the same events", () => {
  const shuffled = (random: Random, sounds: readonly Sound[]): Sound[] =>
    sounds
      .map((sound) => ({ sound, at: random() }))
      .sort((a, b) => a.at - b.at)
      .map(({ sound }) => sound);

  /** What a child sees and hears of a try. */
  const told = ({ news, change }: Went) => ({
    change,
    news: news.map((one) => {
      if (one.what === "verdict") {
        const { result, note, seconds, offset, doubt } = one.verdict;
        return [result, note?.index, seconds, offset, doubt];
      }
      return [one.what, one.what === "ask" || one.what === "wait" ? one.note.index : one.what === "beat" ? one.beat.start : one.what === "end" ? one.ending.won : undefined];
    }),
  });

  it.each(GAMES)("lead to the same, whether they come late, twice, out of order, or in leaps; %s", (_, start) => {
    let count = 0;
    for (let seed = 1; seed <= 6; seed++) {
      const random = randomNumbers(seed);
      const one = byChance(random, () => PLAIN_TIME);
      let game = start();
      for (let i = 0; i < 10 && game.step.do !== "done"; i++) {
        if (game.step.do === "offer") {
          game.answer(i);
          continue;
        }
        const before = game.again();
        const sounds = play(before.again(), one).sounds;
        const ways: Way[] = [
          { tick: 0.033, delay: 0.3 },
          { delay: 1.4 },
          { tick: 7, delay: 0 },
          { mixed: (all) => shuffled(random, all) },
          { mixed: (all) => shuffled(random, [...all, ...all]) },
        ];
        const plain = play(game, replay(sounds));
        if (plain.now >= 40) break;
        count++;
        for (const way of ways) {
          const other = before.again();
          expect(told(play(other, replay(sounds), { way })), `seed ${seed}, ${JSON.stringify(way)}`).toEqual(told(plain));
          expect(other.state).toEqual(game.state);
        }
        game = game.again();
      }
    }
    expect(count).toBeGreaterThan(10);
  }, LONG);

  it("of a pause are no mistake, and lose no place; whenever it comes", () => {
    for (const [name, start] of GAMES) {
      const random = randomNumbers(6);
      for (let i = 0; i < 20; i++) {
        const game = start();
        const { mistakes } = game.state as { mistakes?: number };
        const { change, ending } = play(game, RIGHT, { most: 0.5 + 12 * random() });
        if (ending.won) continue;
        // In the concert, what was finished before the pause is.
        expect(change, name).toBe("stopped");
        if (game.kind !== "concert") expect(game.again().step).toEqual(start().step);
        expect((game.state as { mistakes?: number }).mistakes).toBe(mistakes);
        for (let k = 0; k < 9 && game.step.do !== "done"; k++) go(game, RIGHT);
        expect(game.step.do).toBe("done");
      }
    }
  }, LONG);
});

describe("strikes on the border between two notes", () => {
  it("count for one of them only: three strikes never win four notes, whenever they come", () => {
    // On the borders between two notes, and of what is still in time, all in beats: a quarter, and half-way.
    const moments = [-0.5, -0.25, 0, 0.25, 0.5, 0.75, 1, 1.25, 1.5, 1.75, 2, 2.25, 2.5, 2.75, 3, 3.25, 3.5];
    let tries = 0;
    for (const kind of ["song", "clapping"] as const) {
      const start = () => (kind === "song" ? new Game("song", ONE_KEY) : new Game("clapping", undefined, undefined, [{ passage: rhythm(1, 1, 1, 1), tempo: 80 }]));
      for (const a of moments) {
        for (const b of moments) {
          for (const c of moments) {
            if (a >= b || b >= c) continue;
            const game = start();
            play(game, { ...RIGHT, inTime: (_, beat) => [a, b, c].map((at) => ({ what: kind === "song" ? 60 : "clap", seconds: beat.secondsAt(at) })) }, { way: { tick: 1 } });
            expect(game.won, `${kind} ${a} ${b} ${c}`).toEqual([]);
            tries++;
          }
        }
      }
    }
    expect(tries).toBe(1360);
  }, LONG);
});
