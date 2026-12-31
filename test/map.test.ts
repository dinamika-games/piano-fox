import { describe, expect, it } from "vitest";
import { needsWorldNote, putWorldNoteAway } from "../src/keep/worldnote.ts";
import { planMap } from "../src/map/mapplan.ts";
import { WORLDS } from "../src/map/worlds.ts";
import { type Child, isLevelOpen, isPassed, isWorldOpen, isWorldWon, nextLevel } from "../src/progress/levels.ts";
import { mergeChild } from "../src/progress/merge.ts";
import { type LevelProgress, nameOfLevel, placeOf, PROGRESS_STORAGE_KEY, ProgressStore, readProgress, type Session } from "../src/progress/store.ts";
import type { StopName } from "../src/progress/sublevels.ts";
import { upgraded, VERSION } from "../src/progress/versions.ts";

const DAY = "2026-12-29";
const TODAY = "2026-12-30";
const ALL = Array.from({ length: 50 }, (_, i) => nameOfLevel(Math.floor(i / 10) + 1, (i % 10) + 1));
const level = (done: readonly StopName[]): LevelProgress => ({ done: Object.fromEntries(done.map((name) => [name, DAY])), begun: {} });
const WON = level(["listen", "ear", "eye", "beat", "phrases", "concert"]);
const child = (levels: Record<string, LevelProgress>, opened?: string): Child => ({ levels, ...(opened === undefined ? {} : { opened }) });
const upTo = (last: string) => Object.fromEntries(ALL.filter((name) => name <= last).map((name) => [name, WON]));
const next = (one: Child, way: "piano" | "claps" | "keys" = "piano") => nextLevel(one, way, ALL);
const open = (one: Child, name: string, way: "piano" | "claps" | "keys" = "piano") => isLevelOpen(one, name, way, ALL);

describe("which level is open", () => {
  it("is only the first one at the beginning", () => {
    expect(ALL.filter((name) => open(child({}), name))).toEqual(["1-01"]);
    expect(next(child({}))).toBe("1-01");
  });

  it("opens the next one when the run is won, and not before", () => {
    expect(open(child({ "1-01": level(["listen", "ear", "eye", "beat"]) }), "1-02")).toBe(false);
    const one = child({ "1-01": level(["listen", "ear", "eye", "beat", "phrases"]) });
    expect(open(one, "1-02")).toBe(true);
    expect(open(one, "1-03")).toBe(false);
  });

  it("lets the child try the concert first, but does not wait until it is won", () => {
    const passed = level(["listen", "ear", "eye", "beat", "phrases"]);
    expect(next(child({ "1-01": passed }))).toBe("1-01");
    expect(next(child({ "1-01": { ...passed, begun: { concert: { game: "concert", on: DAY, state: {} } } } }))).toBe("1-02");
  });

  it("goes on without a piano", () => {
    const claps = child({ "1-01": level(["listen", "beat"]) });
    expect(next(claps, "claps")).toBe("1-02");
    expect(open(claps, "1-02", "piano")).toBe(false);
    expect(isPassed(level(["listen"]), "claps")).toBe(false);
    expect(next(child({ "1-01": level(["listen", "ear", "eye", "beat", "phrases", "concert"]) }), "keys")).toBe("1-02");
    // What was begun with claps stays open at the piano.
    expect(open(child({ "1-02": level(["listen"]) }), "1-02", "piano")).toBe(true);
  });

  it("steps over a missing song, and from world to world", () => {
    const some = ALL.filter((name) => name !== "4-07");
    expect(isLevelOpen(child(upTo("4-06")), "4-08", "piano", some)).toBe(true);
    expect(isLevelOpen(child(upTo("4-06")), "4-07", "piano", some)).toBe(false);
    expect(open(child(upTo("4-06")), "4-07")).toBe(true);
    expect(open(child(upTo("4-06")), "4-08")).toBe(false);
    expect(isWorldOpen(child(upTo("1-09")), 2, "piano", ALL)).toBe(false);
    expect(isWorldOpen(child(upTo("1-10")), 2, "piano", ALL)).toBe(true);
    expect(next(child(upTo("1-10")))).toBe("2-01");
    expect(isWorldWon(child(upTo("1-10")), 1, "piano", ALL)).toBe(true);
  });

  it("never leaves anybody stuck, however they play", () => {
    for (const way of ["piano", "claps", "keys"] as const) {
      const levels: Record<string, LevelProgress> = {};
      const done = way === "claps" ? level(["listen", "beat"]) : level(["listen", "ear", "eye", "beat", "phrases", "concert"]);
      for (const name of ALL) {
        expect(next(child(levels), way)).toBe(name);
        levels[name] = done;
      }
      expect(next(child(levels), way)).toBeUndefined();
    }
  });

  it("follows an adult, who can open more", () => {
    const one = child({}, "2-05");
    expect(open(one, "2-05")).toBe(true);
    expect(open(one, "1-07")).toBe(true);
    expect(open(one, "2-06")).toBe(false);
    expect(next(one)).toBe("2-05");
    expect(next(child({ "5-10": WON }, "5-10"))).toBe("1-01");
  });
});

describe("the stored children", () => {
  const session = (more: object) => ({ id: "a", created: 1, updated: 2, levels: {}, ...more });
  const storage = (text?: string) => {
    const kept = new Map(text === undefined ? [] : [[PROGRESS_STORAGE_KEY, text]]);
    const protectedKeys: string[] = [];
    return { kept, protectedKeys, getItem: (key: string) => kept.get(key) ?? null, setItem: (key: string, value: string) => void (protectedKeys.includes(key) || kept.set(key, value)), removeItem: (key: string) => void kept.delete(key), protect: (key: string) => void protectedKeys.push(key) };
  };

  it("keep what an adult has opened, and drop nonsense", () => {
    const read = (opened: unknown) => readProgress({ app: "piano-fox", version: 1, sessions: [session({ opened })] })?.sessions[0]?.opened;
    expect(read("2-05")).toBe("2-05");
    expect(read("all")).toBeUndefined();
    const store = new ProgressStore(storage() as never);
    store.openUpTo("3-01");
    expect(store.session.opened).toBe("3-01");
    store.openUpTo(undefined);
    expect(store.session.opened).toBeUndefined();
  });

  it("keep a place for each game of a sublevel, the first one as before", () => {
    expect(placeOf("ear", "burrows")).toBe("ear");
    expect(placeOf("ear", "echo")).toBe("echo");
    const begun = { ear: { game: "burrows", on: DAY, state: {} }, echo: { game: "echo", on: DAY, state: {} }, beat: { game: "burrows", on: DAY, state: {} } };
    const read = readProgress({ app: "piano-fox", version: 1, sessions: [session({ levels: { "2-05": { stars: {}, done: {}, begun } } })] });
    expect(Object.keys(read!.sessions[0].levels["2-05"].begun).sort()).toEqual(["ear", "echo"]);
  });

  it("merge to the later level which was opened", () => {
    const [one, other] = [session({ opened: "1-05" }), session({ opened: "2-01" })] as unknown as Session[];
    expect(mergeChild(one, other).opened).toBe("2-01");
  });

  it("of the first version lose their stars and paces, and keep what these told", () => {
    const levels = {
      "1-01": { stars: { notes: DAY, beat: TODAY, heart: TODAY }, done: { listen: DAY }, begun: {}, paces: [{ day: DAY, on: "midi", seconds: 2 }] },
      "1-02": { stars: { notes: TODAY }, done: { phrases: DAY }, begun: {} },
      "1-03": { stars: {}, done: {}, begun: {} },
    };
    const kept = storage(JSON.stringify({ app: "piano-fox", version: 1, last: "a", sessions: [session({ levels })] }));
    const store = new ProgressStore(kept as never);
    expect(store.wasDamaged).toBe(false);
    expect(store.session.levels).toEqual({ "1-01": { done: { listen: DAY, phrases: DAY, concert: TODAY }, begun: {} }, "1-02": { done: { phrases: DAY }, begun: {} }, "1-03": { done: {}, begun: {} } });
    expect(upgraded([{ levels: { "1-01": 5, "1-02": { stars: "x" } } }, { levels: null }], 1)).toEqual([{ levels: { "1-01": 5, "1-02": {} } }, { levels: null }]);
  });

  it("of an older version go through each step, and of a later one are not touched", () => {
    const steps = { 1: (one: Record<string, unknown>) => ({ ...one, a: 1 }), 2: (one: Record<string, unknown>) => ({ ...one, b: Number(one.a) + 1 }) };
    expect(upgraded([{}, "nonsense"], 1, steps, 3)).toEqual([{ a: 1, b: 2 }, "nonsense"]);
    expect(upgraded([{ a: 5 }], 2, steps, 3)).toEqual([{ a: 5, b: 6 }]);
    expect(upgraded([], VERSION + 1)).toBe("newer");
    for (const version of [0, 1.5, "1", undefined]) expect(upgraded([], version)).toBeUndefined();
    const text = JSON.stringify({ app: "piano-fox", version: VERSION + 1, sessions: [] });
    const later = storage(text);
    const store = new ProgressStore(later as never);
    store.changeLevel("1-01", ({ done }) => void (done.listen = TODAY));
    expect(store.isOutdated).toBe(true);
    expect(later.protectedKeys).toEqual([PROGRESS_STORAGE_KEY]);
    expect(later.kept.get(PROGRESS_STORAGE_KEY)).toBe(text);
  });

  it("remind an adult once of each world which is won", () => {
    const kept = storage() as never;
    const children = [{ levels: upTo("1-10") }] as unknown as Session[];
    expect(needsWorldNote(kept, [{ levels: upTo("1-09") }] as unknown as Session[], ALL)).toBe(false);
    expect(needsWorldNote(kept, children, ALL)).toBe(true);
    putWorldNoteAway(kept, children, ALL);
    expect(needsWorldNote(kept, children, ALL)).toBe(false);
    expect(needsWorldNote(kept, [{ levels: upTo("2-10") }] as unknown as Session[], ALL)).toBe(true);
  });
});

describe("where the levels stand on the map", () => {
  const SIZES = [[1256, 690], [1156, 710], [796, 1050], [830, 250], [720, 215], [361, 560], [361, 440], [320, 380], [700, 700]] as const;
  it.each(SIZES)("on %i by %i pixels, nothing covers anything, and all can be tapped", (width, height) => {
    for (const next of [undefined, 0, 1, 4, 5, 9]) {
      const { stops, fox } = planMap(width, height, 10, next);
      expect(stops.length).toBe(10);
      for (const [i, { x, y, radius }] of stops.entries()) {
        expect(radius).toBeGreaterThan(24);
        expect(x - radius).toBeGreaterThanOrEqual(-0.5);
        expect(x + radius).toBeLessThanOrEqual(width + 0.5);
        expect(y - radius - (i === next ? 0.97 * fox : 0)).toBeGreaterThanOrEqual(-0.5);
        expect(y + radius).toBeLessThanOrEqual(height + 0.5);
        for (const other of stops.slice(i + 1)) expect(Math.hypot(x - other.x, y - other.y)).toBeGreaterThan(radius + other.radius);
      }
    }
  });

  it("has a look for each of the five worlds", () => {
    expect(WORLDS.map(({ number }) => number)).toEqual([1, 2, 3, 4, 5]);
  });
});
