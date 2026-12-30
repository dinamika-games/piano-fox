// The morning round: what is kept of each phrase, which phrases come back, what the rules do with one which is still hard, and what stays afterwards. And how
// long a child has played, for the yawn of the fox. In Chrome: tools/game/morning.mjs.

import { describe, expect, it } from "vitest";
import type { Game, GameEvent } from "../src/game/game.ts";
import { type AnyChange, rulesOf } from "../src/game/rules.ts";
import type { DeviceStorage } from "../src/hearing/pianostore.ts";
import type { Beat } from "../src/judge/beat.ts";
import { Judge } from "../src/judge/judge.ts";
import { PLAIN_TIME } from "../src/judge/timing.ts";
import { gameOf, songPlayedIn } from "../src/level/games.ts";
import { keepingOf } from "../src/level/keeping.ts";
import type { Song } from "../src/music/song.ts";
import { LEVELS, loadSong } from "../src/music/songs.ts";
import { chooseRound, isMorning, keepRound, levelsForRound, mayHaveRound, pieceOf } from "../src/progress/morning.ts";
import { type PhraseRecord, RESTS, withFinished, withPlayed } from "../src/progress/phrases.ts";
import { LONG_ENOUGH, PAUSED, PlayTime, Sitting } from "../src/progress/sitting.ts";
import { type LevelProgress, nameOfLevel, PROGRESS_STORAGE_KEY, ProgressStore } from "../src/progress/store.ts";

const ALL = new Map<string, Song>(await Promise.all(LEVELS.map(async ({ world, level }) => [nameOfLevel(world, level), await loadSong(world, level)] as const)));
const day = (count: number) => new Date(Date.UTC(2027, 0, 1 + count)).toISOString().slice(0, 10);
const record = (phrase: number, age: number, steady = 1, mistakes = 0): PhraseRecord => ({ phrase, day: day(-age), mistakes, steady });
const TODAY = day(0);
const won = (age: number, phrases?: PhraseRecord[]): LevelProgress => ({ stars: { notes: day(-age) }, done: { phrases: day(-age) }, begun: {}, ...(phrases === undefined ? {} : { phrases }) });
const choose = (levels: Record<string, LevelProgress>, next?: string, today = TODAY) => {
  const names = levelsForRound({ levels }, next, today);
  return chooseRound({ levels }, new Map(names.map((name) => [name, ALL.get(name)!])), today).map(({ level, phrase }) => `${level}/${phrase}`);
};
function shelf(): DeviceStorage & { all: Map<string, string> } {
  const all = new Map<string, string>();
  return { all, getItem: (key) => all.get(key) ?? null, setItem: (key, value) => void all.set(key, value), removeItem: (key) => void all.delete(key) };
}

it("is morning until noon, by the clock of the device", () => {
  expect([[6, 0], [11, 59], [12, 0], [20, 30]].map(([hour, minute]) => isMorning(new Date(2027, 0, 1, hour, minute)))).toEqual([true, true, false, false]);
});

describe("what is kept of a phrase", () => {
  const after = (...plays: [on: number, mistakes: number, isLetGo?: boolean][]) => {
    let records: PhraseRecord[] = [];
    for (const [on, mistakes, isLetGo] of plays) records = withPlayed(records, 4, { mistakes, isLetGo }, day(on));
    return records[0];
  };

  it("gets steadier from day to day, and shaky at once", () => {
    expect(after([0, 0]).steady).toBe(1);
    expect(after([0, 0], [2, 0], [6, 0]).steady).toBe(3);
    expect(after([0, 0], [2, 0], [6, 1]).steady).toBe(2);
    expect(after([0, 0], [2, 0], [6, 2])).toEqual({ phrase: 4, day: day(6), mistakes: 2, steady: 0 });
    expect(after([0, 0], [2, 0, true]).steady).toBe(0);
    expect(after(...Array.from({ length: 20 }, (_, i): [number, number] => [i, 0])).steady).toBe(RESTS.length - 1);
  });

  it("gets no steadier on the same day, only shakier", () => {
    expect(after([0, 0], [0, 0], [0, 0]).steady).toBe(1);
    expect(after([0, 3], [0, 0])).toEqual({ phrase: 4, day: day(0), mistakes: 3, steady: 0 });
    expect(after([0, 0], [0, 3])).toEqual({ phrase: 4, day: day(0), mistakes: 3, steady: 0 });
  });

  it("takes what was finished since the last time, also if a phrase comes with each hand first", () => {
    const phrases = [{ written: 0 }, { written: 0 }, { written: 0 }, { written: 1 }];
    const state = (...mistakes: number[]) => ({ finished: mistakes.map((one) => ({ mistakes: one })) });
    const first = withFinished([], phrases, 0, state(0, 3, 0), day(0));
    expect(first).toEqual([{ phrase: 0, day: day(0), mistakes: 3, steady: 0 }]);
    // The day after, only the new one counts.
    expect(withFinished(first, phrases, 3, state(0, 3, 0, 0), day(1))).toEqual([...first, { phrase: 1, day: day(1), mistakes: 0, steady: 1 }]);
    expect(withFinished(first, phrases, 3, { something: "else" }, day(1))).toEqual(first);
  });

  it("is kept while the run is played, and the days before stay", () => {
    const store = new ProgressStore(shelf());
    const { rules } = gameOf("run", ALL.get("1-01")!);
    let today = day(0);
    const open = () => keepingOf(store, "1-01", "phrases", "run", () => today, songPlayedIn(rules));
    const finished = (...mistakes: number[]) => ({ rules: { finished: mistakes.map((one) => ({ mistakes: one })) } });
    const keeping = open();
    keeping.keep(finished());
    expect(store.level("1-01").phrases).toBeUndefined();
    keeping.keep(finished(2));
    today = day(1);
    open().keep(finished(2, 0));
    open().keep(finished(2, 0));
    expect(store.level("1-01").phrases).toEqual([{ phrase: 0, day: day(0), mistakes: 2, steady: 0 }, { phrase: 1, day: day(1), mistakes: 0, steady: 1 }]);
    // Clapping tells nothing about the keys.
    expect(songPlayedIn(gameOf("hurdles", ALL.get("1-01")!).rules)).toBeUndefined();
    expect(songPlayedIn(gameOf("mill", ALL.get("4-05")!).rules)).toBeUndefined();
  });
});

describe("which phrases come back", () => {
  it("are none for a new child, in the first level, and right after a level", () => {
    expect(choose({})).toEqual([]);
    expect(choose({ "1-01": { stars: {}, done: { listen: day(-9) }, begun: {} } }, "1-01")).toEqual([]);
    expect(choose({ "1-01": won(9) }, "1-01")).toEqual([]);
    expect(choose({ "1-01": won(0) }, "1-02")).toEqual([]);
    expect(choose({ "1-01": won(1) }, "1-02")).toEqual([]);
  });

  it("are not three times the same tones", () => {
    // Its phrases 0, 1 and 3 are the same.
    expect(choose({ "1-01": won(5) }, "1-02")).toEqual(["1-01/0", "1-01/2"]);
  });

  it("come by how long ago and how shaky they were, and rather from different songs", () => {
    const levels = {
      "1-01": won(20, [record(0, 2), record(1, 2), record(2, 2), record(3, 2)]),
      "1-02": won(15, [record(0, 1, 3), record(1, 1, 3), record(2, 1, 3), record(3, 1, 3)]),
      "1-03": won(10, [record(0, 1), record(1, 3, 0, 4), record(2, 3, 1), record(3, 1)]),
      "1-04": won(9, [record(0, 9, 1), record(1, 9, 5)]),
    };
    // 1-02 still rests. Of 1-03, the shaky one.
    expect(choose(levels, "1-05").slice(0, 3)).toEqual(["1-01/0", "1-03/1", "1-04/0"]);
  });

  it("come from what was won before anything was written down, also with nothing else", () => {
    const round = choose(Object.fromEntries(["1-01", "1-02", "1-03", "1-04", "1-05"].map((name, i) => [name, won(30 - i)])), "1-06");
    expect(round).toEqual(["1-01/0", "1-02/0", "1-03/0"]);
  });

  it("does not wait for ever for a day of a wrong clock", () => {
    expect(choose({ "1-01": won(5, [record(0, -400), record(1, -400), record(2, -400), record(3, -400)]) }, "1-02")).toEqual(["1-01/0", "1-01/2"]);
  });

  it("are offered once a day, and only to who has just sat down", () => {
    expect(mayHaveRound({}, TODAY, true)).toBe(true);
    expect(mayHaveRound({}, TODAY, false)).toBe(false);
    expect(mayHaveRound({ morning: TODAY }, TODAY, true)).toBe(false);
    expect(mayHaveRound({ morning: day(-1) }, TODAY, true)).toBe(true);
    // The clock was wrong when it was played.
    expect(mayHaveRound({ morning: day(9) }, TODAY, true)).toBe(true);
  });

  it("all come round within a year, the shaky ones more often", () => {
    const own = shelf();
    const store = new ProgressStore(own, () => 1);
    const names = [...ALL.keys()].slice(0, 20);
    store.change((session) => {
      for (const name of names) session.levels[name] = won(1);
    });
    const count = new Map<string, number>();
    for (let i = 1; i <= 365; i++) {
      const levels = levelsForRound(store.session, undefined, day(i));
      const songs = new Map(levels.map((name) => [name, ALL.get(name)!]));
      const round = chooseRound(store.session, songs, day(i));
      expect(round.length).toBeLessThanOrEqual(3);
      const keep = keepRound(store, round, songs, () => day(i));
      for (const { level, phrase } of round) count.set(`${level}/${phrase}`, (count.get(`${level}/${phrase}`) ?? 0) + 1);
      keep({ rules: { finished: round.map(({ level }) => (level === "1-05" ? { mistakes: 2, skipped: true } : { mistakes: 0 })) } });
    }
    for (const name of names) expect([...count.keys()].some((one) => one.startsWith(name)), name).toBe(true);
    const most = (name: string) => Math.max(...[...count].flatMap(([one, times]) => (one.startsWith(name) ? [times] : [])));
    expect(most("1-05")).toBeGreaterThan(2 * most("1-06"));
  });

  it("are short in every song", () => {
    for (const [name, song] of ALL) {
      for (const { length, tempo } of song.phrases) expect((60 * length) / tempo.slow, name).toBeLessThan(25);
    }
  });
});

/** Plays with a child which strikes the right key, or, if it `fails`, the one beside it wherever there is a beat. */
function playRound(pieces: readonly Song[], fails: (piece: number, tryOfIt: number) => boolean) {
  const rules = rulesOf({ kind: "morning", pieces });
  const changes: AnyChange[] = [];
  let tries = 0;
  let piece = 0;
  for (let turn = 0; rules.next.do !== "done"; turn++) {
    if (turn > 60 || rules.next.do === "offer") throw new Error("It does not end");
    const { next } = rules;
    const at = next.progress!.won;
    if (at !== piece) [piece, tries] = [at, 0];
    const isWrong = next.do === "play" && fails(piece, tries++);
    let isOver = false;
    let beat: Beat | undefined;
    let time = 100 * turn;
    const asked: { keys: readonly number[] | "clap"; due: number }[] = [];
    const judge = new Judge((news) => {
      if (news.what === "beat") beat = news.beat;
      if (news.what === "ask") asked.push({ keys: news.note.keys, due: beat?.secondsAt(news.note.start) ?? time + 0.5 });
      const change = rules.hear(news);
      if (change !== undefined) changes.push(change);
      if (news.what === "end") isOver = true;
    });
    judge.begin(rules.newTry(PLAIN_TIME)!, time);
    while (!isOver) {
      time += 0.02;
      if (time > 100 * turn + 90) throw new Error("The try does not end");
      for (const { keys } of asked.splice(0, asked[0] !== undefined && asked[0].due <= time ? 1 : 0)) {
        for (const key of keys as readonly number[]) judge.add({ what: isWrong ? key + 1 : key, seconds: time, certainty: 1, source: "computer keys" });
      }
      judge.setTime(time, undefined);
    }
  }
  return { changes, state: rules.state as { finished: object[] } };
}

describe("the rules of the round", () => {
  const pieces = [pieceOf(ALL.get("1-01")!, 0), pieceOf(ALL.get("2-01")!, 1), pieceOf(ALL.get("4-01")!, 0)];

  it("win each phrase at the first try, if it is right", () => {
    const { changes, state } = playRound(pieces, () => false);
    expect(changes).toEqual(["phrase won", "phrase won", "all won"]);
    expect(state).toEqual({ finished: [{ mistakes: 0 }, { mistakes: 0 }, { mistakes: 0 }] });
  });

  it("give a second try after looking for the note", () => {
    const { changes, state } = playRound(pieces.slice(0, 2), (piece, tried) => piece === 0 && tried === 0);
    expect(changes).toEqual(["same again", "to the phrase", "phrase won", "all won"]);
    expect(state).toEqual({ finished: [{ mistakes: 1 }, { mistakes: 0 }] });
  });

  it("let a phrase go which would need help, and never hold anybody up", () => {
    const { changes, state } = playRound(pieces, (piece) => piece !== 1);
    expect(changes).toEqual(["same again", "to the phrase", "let go", "phrase won", "same again", "to the phrase", "let go"]);
    expect(state).toEqual({ finished: [{ mistakes: 2, skipped: true }, { mistakes: 0 }, { mistakes: 2, skipped: true }] });
  });
});

describe("what stays of a round", () => {
  const levels = { "1-01": won(5), "1-02": { ...won(4), stars: { notes: day(-4), beat: day(-3) }, begun: { concert: { game: "concert" as const, on: day(-3), state: {} } } } };
  const songs = new Map(["1-01", "1-02"].map((name) => [name, ALL.get(name)!]));
  const ROUND = [{ level: "1-01", phrase: 0 }, { level: "1-02", phrase: 1 }];

  it("is only how the phrases went: no star comes or goes, and nothing which was begun", () => {
    const store = new ProgressStore(shelf());
    store.change((session) => void (session.levels = structuredClone(levels)));
    const keep = keepRound(store, ROUND, songs, () => TODAY);
    keep({ rules: { finished: [] }, time: { wider: 2 } });
    keep({ rules: { finished: [{ mistakes: 0 }] } });
    keep({ rules: { finished: [{ mistakes: 0 }, { mistakes: 2, skipped: true }] }, time: { wider: 2 } });
    for (const [name, before] of Object.entries(levels)) {
      const { phrases: _phrases, ...rest } = store.level(name);
      expect(rest).toEqual(before);
    }
    expect(store.session.time).toEqual({ wider: 2 });
    // Phrases 1 and 3 of "Hot Cross Buns" have the tones of phrase 0; phrase 2 waits since the day when it was won.
    expect(store.level("1-01").phrases).toEqual([record(0, 0, 2), record(1, 0, 2), record(2, 5), record(3, 0, 2)]);
    expect(store.level("1-02").phrases).toEqual([record(0, 4), record(1, 0, 0, 2), record(2, 4), record(3, 0, 0, 2)]);
  });

  it("brings back what was let go soon, and what was right later", () => {
    const store = new ProgressStore(shelf());
    store.change((session) => void (session.levels = { "1-02": structuredClone(levels["1-02"]) }));
    const own = new Map([["1-02", ALL.get("1-02")!]]);
    keepRound(store, [{ level: "1-02", phrase: 0 }, { level: "1-02", phrase: 1 }], own, () => TODAY)({ rules: { finished: [{ mistakes: 0 }, { mistakes: 2, skipped: true }] } });
    const dueIn = (days: number) => chooseRound(store.session, own, day(days)).map(({ phrase }) => phrase);
    expect(levelsForRound(store.session, undefined, day(0))).toEqual([]);
    expect(levelsForRound(store.session, undefined, day(1))).toEqual(["1-02"]);
    expect(dueIn(1)).toEqual([]);
    expect(dueIn(4)).toEqual([0, 1]);
  });

  it("is read by the store again, and a page of before loses nothing else", () => {
    const own = shelf();
    const store = new ProgressStore(own, () => 5);
    store.change((session) => {
      session.levels = structuredClone(levels);
      session.morning = TODAY;
    });
    keepRound(store, ROUND, songs, () => TODAY)({ rules: { finished: [{ mistakes: 0 }] } });
    const again = new ProgressStore(own, () => 6);
    expect(again.session).toEqual(store.session);
    expect(again.wasDamaged).toBe(false);
    expect(JSON.parse(own.all.get(PROGRESS_STORAGE_KEY)!).version).toBe(1);
  });
});

describe("how long a child has played", () => {
  it("counts a game, but no pause, no hidden page, and nobody at the piano", () => {
    const time = new PlayTime();
    const play = (from: number, until: number) => {
      for (let now = from; now <= until; now += 0.04) time.at(now);
    };
    time.alive(30);
    play(0, 20);
    expect(time.seconds).toBeCloseTo(20, 0);
    // Paused or hidden: no picture was drawn.
    time.alive(130);
    play(100, 110);
    expect(time.seconds).toBeCloseTo(30, 0);
    // Nobody plays from 130 on.
    play(110, 500);
    expect(time.seconds).toBeCloseTo(50, 0);
  });

  it("is kept for each child and one sitting, and begins anew after a break or a yawn", () => {
    const own = shelf();
    let now = 1_000_000_000;
    const sitting = new Sitting(own, () => now);
    expect(sitting.isFresh("a")).toBe(true);
    sitting.add("a", LONG_ENOUGH - 1);
    sitting.add("b", 5);
    expect([sitting.isLong("a"), sitting.isFresh("a"), sitting.playedBy("b")]).toEqual([false, false, 5]);
    sitting.add("a", 1);
    // Also after loading the page again.
    expect(new Sitting(own, () => now).isLong("a")).toBe(true);
    sitting.told("a");
    expect([sitting.isLong("a"), sitting.isFresh("a")]).toEqual([false, false]);
    sitting.add("a", 60);
    now += PAUSED;
    expect([sitting.isFresh("a"), sitting.playedBy("a")]).toEqual([true, 0]);
    sitting.add("b", 1);
    expect(own.all.get("piano-fox-sitting")).not.toContain('"a"');
    sitting.forget("b");
    expect(own.all.get("piano-fox-sitting")).not.toContain('"b"');
    own.setItem("piano-fox-sitting", '{"version":1,"children":{"b":{"seconds":"x","at":[]},"c":5}}');
    expect(sitting.isFresh("b")).toBe(true);
  });

  it("goes by what happens in the game", () => {
    const own = shelf();
    const sitting = new Sitting(own, () => 1000);
    let now = 0;
    const seen: string[] = [];
    const game: Game = { hear: () => void seen.push("hear"), over: () => 3, end: () => void seen.push("end") };
    const timed = sitting.timed({ rules: "song", make: () => game } as never, "a").make({ get now() { return now; } } as never);
    const play = (seconds: number) => {
      for (const until = now + seconds; now < until; now += 0.04) timed.draw?.({ now, isWaiting: false, secondsPerBeat: 1 });
    };
    timed.begin?.({} as never);
    play(100);
    // A long song is heard.
    timed.hear?.({ what: "sounds", passage: { length: 60 }, beat: { secondsAt: (beat: number) => 100 + beat } } as never as GameEvent);
    play(100);
    expect(timed.over?.("heard", {} as never)).toBe(3);
    expect(sitting.playedBy("a")).toBeCloseTo(90, -1);
    timed.end?.();
    expect(seen).toEqual(["hear", "end"]);
  });
});
