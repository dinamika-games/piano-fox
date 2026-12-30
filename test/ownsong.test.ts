// "The fox's own song" without a browser, over the frame as on the page: what a child may do in it, in songs of all worlds, and what is kept.

import { describe, expect, it } from "vitest";
import { Frame, type Status } from "../src/game/frame.ts";
import type { GameEvent } from "../src/game/game.ts";
import { keeperOf } from "../src/game/keeping.ts";
import { type OwnChoice, ownSongRules, type OwnStep } from "../src/game/ownsong.ts";
import { rulesOf } from "../src/game/rules.ts";
import type { Played, Source } from "../src/input/played.ts";
import { Timekeeper } from "../src/judge/timekeeper.ts";
import { gameOf, gamesIn } from "../src/level/games.ts";
import { keepingOf } from "../src/level/keeping.ts";
import type { Song } from "../src/music/song.ts";
import { LEVELS, loadSong } from "../src/music/songs.ts";
import { MOST_SONGS, type SongShelf } from "../src/progress/ownsongs.ts";
import { nameOfLevel, ProgressStore } from "../src/progress/store.ts";
import { Air } from "../src/sound/air.ts";
import { randomNumbers } from "./sounds.ts";

const DAY = "2026-12-30";
const SONG = await loadSong(1, 8);

type Tone = { after: number; what: Played["what"]; certainty?: number };
/** `after`: in seconds from when the turn began. */
const tones = (...keys: number[]): Tone[] => keys.map((what, i) => ({ after: 1 + 0.7 * i, what }));

function memory() {
  const all = new Map<string, string>();
  return { getItem: (key: string) => all.get(key) ?? null, setItem: (key: string, value: string) => void all.set(key, value), removeItem: (key: string) => void all.delete(key) };
}

interface Child {
  /** At each of its turns. */
  answers: (turn: number) => Tone[];
  /** Whenever there are pictures to choose from. */
  chooses: (time: number, songs: number) => "new" | "leave" | number;
  source?: Source;
}

function open(song: Song, { answers, chooses, source = "midi" }: Child, { store = new ProgressStore(memory()), seed = 1 } = {}) {
  const clock = { currentTime: 0, state: "running" as AudioContextState, outputLatency: 0 };
  const level = nameOfLevel(song.written.world, song.written.level);
  const keeping = keepingOf(store, level, "extra", "ownsong", () => DAY);
  const own = ownSongRules(song, randomNumbers(seed));
  own.open(keeping.songs);
  const rules = rulesOf({ kind: "free", own, tones: [60] }, keeping.kept.rules);
  const time = new Timekeeper(keeping.kept.time);
  const steps: OwnStep[] = [];
  const events: GameEvent[] = [];
  const statuses: Status["is"][] = [];
  const sounded: { keys: number[]; at: number }[] = [];
  let coming: Played[] = [];
  let [turns, choices] = [0, 0];
  let chooseAt = Infinity;
  const frame: Frame = new Frame({
    rules, keeper: time,
    air: new Air(clock, () => () => {}, { onDeaf() {}, onTick() {}, onTicking() {} }),
    now: () => clock.currentTime,
    games: [{
      begin() {
        steps.push(own.step);
        coming = own.step === "answer" ? answers(turns++).map(({ after, what, certainty = 1 }) => ({ what, certainty, source, seconds: clock.currentTime + after })) : [];
        chooseAt = own.step === "choose" ? clock.currentTime + 1 : Infinity;
      },
      hear: (event) => void events.push(event),
    }],
    sound({ notes, length }, beat) {
      const one = { start: beat.start, end: beat.secondsAt(length), stop: () => void (one.end = clock.currentTime) };
      sounded.push({ keys: notes.flatMap(({ keys }) => (keys === "clap" ? [] : keys)), at: beat.start });
      return one;
    },
    onStatus: ({ is }) => void statuses.push(is),
    onChange: keeperOf({ rules, time }, keeping),
  });
  return {
    own, frame, store, steps, events, statuses, sounded, clock, level,
    get songs() {
      return store.session.songs ?? [];
    },
    run(seconds: number, isOver = () => frame.status.is === "done") {
      if (frame.status.is === "waiting") frame.start();
      const until = clock.currentTime + seconds;
      while (clock.currentTime < until && !isOver()) {
        clock.currentTime += 1 / 30;
        const now = coming.filter(({ seconds }) => seconds <= clock.currentTime);
        coming = coming.filter((one) => !now.includes(one));
        for (const played of now) frame.add(played);
        if (clock.currentTime >= chooseAt) {
          chooseAt = Infinity;
          const choice = chooses(choices++, own.songs.length);
          own.choose(typeof choice === "number" ? own.songs[choice] : choice satisfies OwnChoice);
        }
        frame.update();
      }
      return this;
    },
  };
}
const leaves = () => "leave" as const;

describe("the fox's own song", () => {
  it("asks, listens, plays both, and lets the child choose", () => {
    const game = open(SONG, { answers: () => tones(60, 64, 67, 72), chooses: leaves }).run(120);
    expect(game.frame.status.is).toBe("done");
    expect(game.steps).toEqual(["ask", "answer", "back", "choose"]);
    const [song] = game.songs;
    expect(song.answer.map(({ key, start }) => [key, start])).toEqual([[60, 0], [64, 1], [67, 2], [72, 3]]);
    expect(game.sounded.map(({ keys }) => keys)).toEqual([song.question.map(({ key }) => key), [...song.question, ...song.answer].map(({ key }) => key)]);
    expect(game.store.level("1-08")).toMatchObject({ done: { extra: DAY }, begun: {} });
    // Nothing was judged.
    expect(game.events.some(({ what }) => what === "verdict" || what === "wait")).toBe(false);
  });

  it("is offered beside the way from level 1-08 on, and can be played with every song, on whatever keys", async () => {
    for (const { world, level } of LEVELS) {
      const song = await loadSong(world, level);
      const isThere = nameOfLevel(world, level) >= "1-08";
      expect(gamesIn("extra", song, "piano").includes("ownsong"), `${world}-${level}`).toBe(isThere);
      if (!isThere) continue;
      expect(gamesIn("extra", song, "claps")).not.toContain("ownsong");
      expect(gameOf("ownsong", song).rules).toMatchObject({ kind: "free" });
      const random = randomNumbers(100 * world + level);
      // On all keys, single ones and chords, with pauses, and sounds which are none.
      const answers = () => {
        let after = 0.5;
        return Array.from({ length: 1 + Math.floor(12 * random()) }, (): Tone => {
          after += random() < 0.2 ? 0.01 : 0.2 + 1.5 * random();
          return { after, what: random() < 0.1 ? "clap" : 40 + Math.floor(42 * random()), certainty: random() < 0.8 ? 1 : random() };
        });
      };
      const game = open(song, { answers, chooses: (time) => (["new", 0, "leave"] as const)[time], source: "microphone" }, { seed: level }).run(400);
      expect(game.frame.status.is, `${world}-${level}`).toBe("done");
      for (const one of game.songs) expect(one.level).toBe(nameOfLevel(world, level));
      expect(game.steps.filter((step) => step === "back").length).toBe(3);
      expect(game.songs.length).toBe(2);
    }
  }, 120_000);

  it("asks twice more if nothing comes, then only waits, and nothing is lost by it", () => {
    const game = open(SONG, { answers: (turn) => (turn < 3 ? [] : tones(60)), chooses: leaves }).run(200);
    expect(game.steps).toEqual(["ask", "answer", "ask", "answer", "ask", "answer"]);
    expect(new Set(game.sounded.map(({ keys }) => keys.join())).size).toBe(1);
    expect(game.songs).toEqual([]);
    game.frame.add({ what: 62, seconds: game.clock.currentTime, certainty: 1, source: "midi" });
    game.run(60);
    expect([game.frame.status.is, game.songs.length]).toEqual(["done", 1]);
  });

  it("takes noise for nothing", () => {
    const noise = Array.from({ length: 30 }, (_, i): Tone => ({ after: 0.3 * i, what: i % 3 === 0 ? "clap" : 60 + (i % 7), certainty: 0.45 }));
    const game = open(SONG, { answers: (turn) => (turn === 0 ? noise : tones(64, 62)), chooses: leaves, source: "microphone" }).run(200);
    expect(game.steps.slice(0, 4)).toEqual(["ask", "answer", "ask", "answer"]);
    expect(game.songs.map(({ answer }) => answer.map(({ key }) => key))).toEqual([[64, 62]]);
  });

  it("is over soon when the two bars are full, however much is played", () => {
    const game = open(SONG, { answers: () => Array.from({ length: 100 }, (_, i) => ({ after: 0.5 + 0.2 * i, what: 60 + (i % 12) })), chooses: leaves }).run(200);
    expect(game.songs[0].answer.map(({ key }) => key)).toEqual([60, 61, 62, 63, 64, 65, 66, 67]);
    expect(game.steps).toEqual(["ask", "answer", "back", "choose"]);
  });

  it("waits for who is still looking for the next key, and ends at once for who says that it is done", () => {
    const slow = open(SONG, { answers: () => [0, 2.4, 4.8, 8.5].map((after, i) => ({ after, what: 60 + i })), chooses: leaves }).run(200);
    expect(slow.songs[0].answer.length).toBe(4);
    const quick = open(SONG, { answers: () => tones(60, 62), chooses: leaves });
    quick.run(60, () => quick.events.filter(({ what }) => what === "played").length === 2);
    const { currentTime } = quick.clock;
    quick.own.finish();
    quick.run(10, () => quick.own.step === "back" && quick.frame.status.is === "playing");
    expect(quick.clock.currentTime - currentTime).toBeLessThan(1);
    expect(quick.songs[0].answer.length).toBe(2);
  });

  it("begins the same turn once more after a pause, in each step", () => {
    const game = open(SONG, { answers: () => tones(60, 62, 64), chooses: leaves });
    for (const step of ["ask", "answer", "back", "choose"] as const) {
      game.run(60, () => game.own.step === step && game.frame.status.is === "playing");
      game.run(0.8, () => false);
      game.frame.pause();
      const { length } = game.songs;
      game.run(20);
      expect([game.own.step, game.frame.status.is, game.songs.length]).toEqual([step, "paused", length]);
      game.frame.resume();
    }
    game.run(60);
    expect([game.frame.status.is, game.songs.length]).toEqual(["done", 1]);
  });

  it("sounds what is struck on the screen, also several keys together, and not what is played on a piano", () => {
    const answers = () => [{ after: 1, what: 60 }, { after: 1.02, what: 64 }];
    const heard = (source: Source) => open(SONG, { answers, chooses: leaves, source }).run(120).sounded.filter(({ keys }) => keys.length === 1).map(({ keys }) => keys[0]);
    expect(heard("screen")).toEqual([60, 64]);
    expect(heard("computer keys")).toEqual([60, 64]);
    expect(heard("midi")).toEqual([]);
    expect(heard("microphone")).toEqual([]);
  });

  it("offers the kept songs first the next time, and plays them again", () => {
    const store = new ProgressStore(memory());
    open(SONG, { answers: () => tones(60, 62), chooses: leaves }, { store }).run(120);
    const again = open(SONG, { answers: () => tones(67), chooses: (time) => (["new", 1, "leave"] as const)[time] }, { store, seed: 2 }).run(200);
    expect(again.steps).toEqual(["choose", "ask", "answer", "back", "choose", "back", "choose"]);
    const [first, second] = again.songs;
    expect(again.sounded.at(-1)!.keys).toEqual([...first.question, ...first.answer].map(({ key }) => key));
    expect(second.answer.map(({ key }) => key)).toEqual([67]);
    // It was only heard, so it is no new one.
    expect(again.songs.length).toBe(2);
  });

  it("keeps the newest ones, and the song at once when it is played", () => {
    let now = 1000;
    const store = new ProgressStore(memory(), () => now++);
    const game = open(SONG, { answers: (turn) => tones(60 + (turn % 20), 62), chooses: (time) => (time < MOST_SONGS + 2 ? "new" : "leave") }, { store }).run(2000);
    expect(game.frame.status.is).toBe("done");
    expect(game.songs.map(({ answer }) => answer[0].key)).toEqual(Array.from({ length: MOST_SONGS }, (_, i) => 63 + i));
    const closed = open(SONG, { answers: () => tones(60, 62), chooses: leaves });
    closed.run(60, () => closed.own.step === "back");
    closed.frame.stop();
    expect(closed.songs.length).toBe(1);
    expect(closed.store.level("1-08").done.extra).toBe(DAY);
  });

  it("works where nothing is kept, as on the page of the games, and an adult can skip each step", () => {
    const own = ownSongRules(SONG, randomNumbers(1));
    own.open(undefined as SongShelf | undefined);
    expect(own.next.do).toBe("hear");
    own.skip();
    expect(own.step).toBe("choose");
    own.skip();
    expect(own.next.do).toBe("done");
  });
});
