// The page for the parents, without its screens: what is kept for it, what it tells, and whether what an adult sets really holds in the games. In Chrome:
// tools/game/parents.mjs.

import { describe, expect, it } from "vitest";
import { readBackup, writeBackup } from "../src/backup/backupfile.ts";
import type { GameEvent } from "../src/game/game.ts";
import { rulesOf } from "../src/game/rules.ts";
import type { DeviceStorage } from "../src/hearing/pianostore.ts";
import type { Source } from "../src/input/played.ts";
import type { Beat } from "../src/judge/beat.ts";
import { Judge } from "../src/judge/judge.ts";
import { Timekeeper } from "../src/judge/timekeeper.ts";
import { WAYS } from "../src/judge/timing.ts";
import { gameOf, gamesIn } from "../src/level/games.ts";
import { keepingOf } from "../src/level/keeping.ts";
import type { Song } from "../src/music/song.ts";
import { LEVELS, loadSong } from "../src/music/songs.ts";
import { hardPhrases, mixedNotes, openGames, playedLately, quickNotes, wonLevels } from "../src/parents/overview.ts";
import { levelToSkip, skipPart } from "../src/parents/skip.ts";
import { mergeDays, type PlayedDay, readDays, withSeconds } from "../src/progress/days.ts";
import { nextLevel } from "../src/progress/levels.ts";
import { mergeChild } from "../src/progress/merge.ts";
import { isRead, mergeNotes, noted, type NoteRecord, type Reading, readNotes, withReading } from "../src/progress/notes.ts";
import { nameOfLevel, PLACES, ProgressStore, type Session } from "../src/progress/store.ts";
import { type GameName, isOpen, type StopName, STOPS } from "../src/progress/sublevels.ts";

const ALL = new Map<string, Song>(await Promise.all(LEVELS.map(async ({ world, level }) => [nameOfLevel(world, level), await loadSong(world, level)] as const)));
const NAMES = [...ALL.keys()];
const TODAY = "2027-01-20";
const NOW = new Date(2027, 0, 20, 12).getTime();
const day = (age: number) => new Date(Date.UTC(2027, 0, 20 - age)).toISOString().slice(0, 10);
function shelf(): DeviceStorage & { all: Map<string, string> } {
  const all = new Map<string, string>();
  return { all, getItem: (key) => all.get(key) ?? null, setItem: (key, value) => void all.set(key, value), removeItem: (key) => void all.delete(key) };
}
const storeFor = (isByAdult = false, storage = shelf()) => new ProgressStore(storage, () => NOW, isByAdult);

describe("what is kept for the parents", () => {
  const DAYS: PlayedDay[] = [{ day: day(3), seconds: 700 }, { day: day(0), seconds: 90 }];
  const NOTES: NoteRecord[] = [{ key: 60, day: day(1), first: [60, 62, 60], seconds: [1.2, 0.8] }, { key: 62, day: day(0), first: [62], seconds: [] }];

  it("adds the time of a day, and keeps the last fourteen", () => {
    let days: PlayedDay[] = [];
    for (let age = 20; age >= 0; age--) days = withSeconds(withSeconds(days, 60.4, day(age)), 30, day(age));
    expect(days).toHaveLength(14);
    expect(days.at(-1)).toEqual({ day: TODAY, seconds: 90 });
    expect(withSeconds([{ day: day(-3), seconds: 5 }], 0, TODAY)).toEqual([]);
  });

  it("keeps the last eight times of a note", () => {
    let notes: NoteRecord[] = [];
    for (let i = 0; i < 10; i++) notes = withReading(notes, { key: 64, first: i < 3 ? 65 : 64, ...(i < 3 ? {} : { seconds: 1.234 }) }, TODAY);
    expect(notes).toEqual([{ key: 64, day: TODAY, first: [65, 64, 64, 64, 64, 64, 64, 64], seconds: Array(7).fill(1.2) }]);
  });

  it("is read as it was stored, and nonsense is left out", () => {
    expect(readDays(JSON.parse(JSON.stringify(DAYS)))).toEqual(DAYS);
    expect(readNotes(JSON.parse(JSON.stringify(NOTES)))).toEqual(NOTES);
    for (const bad of [undefined, 5, "x", [null], [{ day: "today", seconds: 5 }], [{ key: 60, day: TODAY, first: ["60"], seconds: [] }], [{ day: TODAY, seconds: -1, key: 1e9, first: [], }]]) {
      expect(readDays(bad)).toEqual([]);
      expect(readNotes(bad)).toEqual([]);
    }
  });

  it("merges in either order to the same, and the same twice changes nothing", () => {
    let seed = 1;
    const random = (most: number) => (seed = (seed * 48271) % 2147483647) % most;
    const someDays = () => mergeDays(Array.from({ length: random(18) }, () => ({ day: day(random(25)), seconds: 1 + random(900) })), []);
    const someNotes = () => mergeNotes(Array.from({ length: random(8) }, () => ({ key: 60 + random(5), day: day(random(3)), first: Array.from({ length: random(8) }, () => 60 + random(5)), seconds: [random(5)] })), []);
    for (let i = 0; i < 500; i++) {
      const [a, b, c] = [someDays(), someDays(), someDays()];
      expect(mergeDays(a, b)).toEqual(mergeDays(b, a));
      expect(mergeDays(mergeDays(a, b), b)).toEqual(mergeDays(a, b));
      expect(mergeDays(mergeDays(a, b), c)).toEqual(mergeDays(a, mergeDays(b, c)));
      const [d, e, f] = [someNotes(), someNotes(), someNotes()];
      expect(mergeNotes(d, e)).toEqual(mergeNotes(e, d));
      expect(mergeNotes(mergeNotes(d, e), e)).toEqual(mergeNotes(d, e));
      expect(mergeNotes(mergeNotes(d, e), f)).toEqual(mergeNotes(d, mergeNotes(e, f)));
    }
  });

  it("goes through the store and the backup, and what was stored before stays readable", () => {
    const own = shelf();
    own.setItem("piano-fox", JSON.stringify({ app: "piano-fox", version: 1, last: "c0", sessions: [{ id: "c0", created: 1, updated: 2, played: 2, levels: { "1-01": { stars: { notes: day(9) }, done: {}, begun: {} } } }] }));
    const store = storeFor(false, own);
    store.addPlayed(0.2);
    expect(store.session.days).toBeUndefined();
    store.addPlayed(61);
    store.addReadings([{ key: 60, first: 62 }, { key: 60, first: 60, seconds: 1 }]);
    expect(store.level("1-01").stars.notes).toBe(day(9));
    const again = storeFor(false, own);
    expect(again.wasDamaged).toBe(false);
    expect(again.session.days).toEqual([{ day: TODAY, seconds: 61 }]);
    expect(again.session.notes).toEqual([{ key: 60, day: TODAY, first: [62, 60], seconds: [1] }]);
    const backup = readBackup(writeBackup(store.children, NOW), NOW);
    if (typeof backup === "string") throw new Error(backup);
    expect(backup.isWhole).toBe(true);
    expect([backup.children[0].days, backup.children[0].notes]).toEqual([again.session.days, again.session.notes]);
    const other: Session = { ...backup.children[0], days: DAYS, notes: NOTES };
    const merged = mergeChild(backup.children[0], other);
    expect(merged.days).toEqual([{ day: day(3), seconds: 700 }, { day: TODAY, seconds: 90 }]);
    expect(merged.notes?.map(({ key, day: on }) => [key, on])).toEqual([[60, TODAY], [62, TODAY]]);
  });
});

describe("which notes were read", () => {
  type Told = [asked: number, struck: number | undefined, seconds: number, how?: "unsure"];
  function listen(told: Told[], showKeys = false): Reading[] {
    const all: Reading[] = [];
    const game = noted({ rules: "reading", make: () => ({}) }, (readings) => all.push(...readings)).make({} as never);
    game.begin?.({ showKeys } as never);
    for (const [asked, struck, seconds, unsure] of told) {
      const result = unsure ? "not sure" : struck === asked ? "right" : "wrong";
      const how = unsure ?? (result === "right" ? "right" : "mistake");
      game.hear?.({ what: "verdict", how, note: { keys: [asked] }, verdict: { result, seconds, played: struck === undefined ? [] : [{ what: struck }] } } as never as GameEvent);
    }
    expect(all).toEqual([]);
    game.over?.(undefined, {} as never);
    return all;
  }

  it("tells the first key for each note, and the time only if it was right at once", () => {
    expect(listen([[60, 60, 5], [62, 62, 6], [64, 65, 7], [64, 62, 8], [64, 64, 9], [60, 60, 10.5]])).toEqual([
      { key: 60, first: 60 }, { key: 62, first: 62, seconds: 1 }, { key: 64, first: 65 }, { key: 60, first: 60, seconds: 1.5 },
    ]);
  });

  it("leaves out the same note again, and what nobody knows", () => {
    expect(listen([[60, 60, 5], [60, 60, 5.5], [62, undefined, 6, "unsure"], [62, 62, 7], [64, 64, 8]])).toEqual([{ key: 60, first: 60 }, { key: 64, first: 64 }]);
    expect(listen([[60, 60, 5], [62, 62, 6]], true)).toEqual([]);
  });

  it("listens where notes are read, and not where they are under the snow", () => {
    const readIn = (level: string) => PLACES.filter(({ game }) => gamesIn(PLACES.find((one) => one.game === game)!.name, ALL.get(level)!, "piano").includes(game) && isRead(gameOf(game, ALL.get(level)!).rules)).map(({ game }) => game);
    expect(readIn("1-01")).toEqual(["stones"]);
    expect(readIn("4-02")).not.toContain("snowedtracks");
  });
});

describe("what the page tells", () => {
  const note = (key: number, first: number[], seconds: number[] = []): NoteRecord => ({ key, day: TODAY, first, seconds });

  it("tells nothing of who has not played", () => {
    const child: Pick<Session, "levels" | "days" | "notes"> = { levels: {} };
    expect([playedLately(child, TODAY), wonLevels(child, "piano", NAMES), quickNotes(child), mixedNotes(child), hardPhrases(child), openGames(child)]).toEqual([{ days: 0, minutes: 0 }, [], [], [], [], []]);
  });

  it("counts seven days with today", () => {
    const days = [{ day: day(7), seconds: 6000 }, { day: day(6), seconds: 600 }, { day: day(0), seconds: 1980 }, { day: day(-1), seconds: 6000 }];
    expect(playedLately({ days }, TODAY)).toEqual({ days: 2, minutes: 45 });
    expect(playedLately({ days: [{ day: day(0), seconds: 200 }] }, TODAY)).toEqual({ days: 1, minutes: 3 });
  });

  it("calls a note quick only if it is known well enough", () => {
    const notes = [
      note(60, [60, 60, 60, 60, 60], [1, 1.5, 1, 9]), note(62, [62, 62, 62, 62], [1, 1, 1, 1]),
      note(64, [64, 64, 64, 64, 64], [3, 4, 2, 3]), note(65, [65, 64, 65, 64, 65], [1, 1, 1, 1]),
    ];
    expect(quickNotes({ notes })).toEqual([60]);
  });

  it("finds pairs whichever way round, and takes no octave and no slip", () => {
    const notes = [note(60, [60, 62, 72, 72]), note(64, [65, 64]), note(65, [64, 65, 64]), note(67, [67, 69])];
    expect(mixedNotes({ notes })).toEqual([[64, 65]]);
  });

  it("finds the shaky phrases, the latest first", () => {
    const phrases = (...all: [number, number, number, number][]) => ({ stars: {}, done: {}, begun: {}, phrases: all.map(([phrase, age, mistakes, steady]) => ({ phrase, day: day(age), mistakes, steady })) });
    expect(hardPhrases({ levels: { "1-01": phrases([0, 3, 2, 0], [1, 1, 1, 1]), "1-02": phrases([2, 1, 5, 0], [3, 1, 3, 0]) } })).toEqual([
      { level: "1-02", phrase: 2 }, { level: "1-02", phrase: 3 }, { level: "1-01", phrase: 0 },
    ]);
  });
});

describe("leaving something out", () => {
  /** Each game in the first level where it can be chosen, and in the last one. */
  const everywhere = STOPS.flatMap(({ name, games }) => name === "listen" || name === "extra" ? [] : games.flatMap((game) => {
    const own = NAMES.filter((level) => gamesIn(name, ALL.get(level)!, "piano").includes(game));
    return [...new Set([own.at(0), own.at(-1)])].flatMap((level) => (level === undefined ? [] : [[game, level, name] as [GameName, string, StopName]]));
  }));

  it.each(everywhere)("%s in %s: part by part to its end, and without a star", (game, level, stop) => {
    const own = shelf();
    const store = storeFor(true, own);
    store.change((session) => void (session.played = 5));
    const song = ALL.get(level)!;
    let count = 0;
    for (let before = 0; !skipPart(store, { level, stop, game }, song, () => TODAY); count++) {
      // As the page finds it, and as the game goes on with it.
      const [open] = openGames(storeFor(true, own).session);
      expect(open).toMatchObject({ level, stop, game });
      expect(open.won).toBeGreaterThan(before);
      before = open.won;
      const { kept } = keepingOf(storeFor(false, own), level, stop, game, () => TODAY);
      const rules = rulesOf(gameOf(game, song).rules, kept.rules);
      expect(rules.next.do).not.toBe("done");
      expect(JSON.stringify(rules.state)).toBe(JSON.stringify(kept.rules));
      expect(count).toBeLessThan(80);
    }
    const reached = store.level(level);
    expect(reached.done[stop]).toBe(TODAY);
    expect(reached.stars).toEqual({});
    expect(reached.begun).toEqual({});
    // An adult is no child who plays.
    expect(store.session.played).toBe(5);
    expect(storeFor(false, own).wasDamaged).toBe(false);
  });

  it("opens what comes after, and calls the phrases hard", () => {
    const store = storeFor(true);
    store.keep();
    const song = ALL.get("1-02")!;
    while (!skipPart(store, { level: "1-02", stop: "phrases", game: "run" }, song, () => TODAY));
    expect(isOpen({ stars: {}, done: { listen: TODAY, ear: TODAY, eye: TODAY, beat: TODAY, ...store.level("1-02").done } }, "concert", "piano")).toBe(true);
    expect(hardPhrases(store.session).length).toBeGreaterThan(1);
  });

  it("goes on after a level, never back, and not past the last one", () => {
    const store = storeFor(true);
    store.keep();
    const next = () => nextLevel(store.session, "piano", TODAY, NAMES);
    for (let i = 0; i < NAMES.length - 1; i++) {
      const skipped = levelToSkip(store, "piano", TODAY, NAMES);
      expect(skipped).toEqual({ level: NAMES[i], after: NAMES[i + 1] });
      store.openUpTo(skipped!.after);
      expect(next()).toBe(NAMES[i + 1]);
    }
    expect(levelToSkip(store, "piano", TODAY, NAMES)).toEqual({ level: NAMES.at(-1) });
    expect(wonLevels(store.session, "piano", NAMES)).toEqual([]);
  });
});

describe("a more patient rhythm", () => {
  /** Plays the first try of a game, each strike so many beats early; returns whether anything was a mistake. */
  function isMistaken(game: GameName, stop: StopName, level: string, early: number, wider: number | undefined): boolean {
    const own = shelf();
    const store = storeFor(true, own);
    // Its delay is known, and is 0; else "too early" is no mistake yet.
    const strikes = Object.fromEntries(WAYS.map((way) => [way, Array.from({ length: 24 }, () => ({ late: 0, beat: 0.75 }))]));
    store.change((session) => void (session.time = { share: 0.25, strikes }));
    if (wider !== undefined) store.setWider(wider);
    // As the page of the level gives it to the game.
    const { kept } = keepingOf(storeFor(false, own), level, stop, game, () => TODAY);
    const keeper = new Timekeeper(kept.time);
    expect(keeper.state.wider).toBe(wider ?? 1);
    const rules = rulesOf(gameOf(game, ALL.get(level)!).rules);
    const { next } = rules;
    if (next.do !== "play") throw new Error(next.do);
    let beat: Beat | undefined;
    let isWrong = false;
    let isOver = false;
    const judge = new Judge((news) => {
      if (news.what === "beat") beat ??= news.beat;
      if (news.what === "verdict" && news.verdict.result !== "right" && !rules.isExcused(news.verdict)) isWrong = true;
      if (news.what === "end") isOver = true;
      rules.hear(news);
    });
    judge.begin(rules.newTry(keeper.rule())!, 0);
    const source: Source = "midi";
    let sent = 0;
    for (let now = 0; !isOver && now < 60; now += 0.02) {
      judge.setTime(now);
      while (beat !== undefined && sent < next.passage.notes.length) {
        const { keys, start } = next.passage.notes[sent];
        const seconds = beat.secondsAt(start - early);
        if (seconds > now) break;
        for (const what of keys === "clap" ? (["clap"] as const) : keys) judge.add({ what, seconds, certainty: 1, source });
        sent++;
      }
    }
    expect(isOver).toBe(true);
    return isWrong;
  }

  it.each([["run", "phrases", "1-02"], ["cub", "phrases", "3-05"], ["concert", "concert", "1-02"], ["hurdles", "beat", "1-02"]] as [GameName, StopName, string][])("holds in %s", (game, stop, level) => {
    expect(isMistaken(game, stop, level, 0.2, undefined)).toBe(false);
    expect(isMistaken(game, stop, level, 0.33, undefined)).toBe(true);
    expect(isMistaken(game, stop, level, 0.33, 1.5)).toBe(false);
    expect(isMistaken(game, stop, level, 0.42, 1.5)).toBe(true);
    expect(isMistaken(game, stop, level, 0.42, 2)).toBe(false);
  });

  it("holds also where the game is patient by itself", () => {
    expect(isMistaken("hurdles", "beat", "1-01", 0.33, undefined)).toBe(false);
    expect(isMistaken("hurdles", "beat", "1-01", 0.42, undefined)).toBe(true);
    expect(isMistaken("hurdles", "beat", "1-01", 0.42, 2)).toBe(false);
  });

  it("stays when the child goes on playing", () => {
    const store = storeFor(true);
    store.setWider(1.5);
    const { kept, keep } = keepingOf(store, "1-01", "phrases", "run", () => TODAY);
    keep({ rules: {}, time: new Timekeeper(kept.time).state });
    expect(store.session.time?.wider).toBe(1.5);
  });
});
