// The backup: merging the children of two devices with very many made-up pairs, the way through a file, and files which are damaged, foreign or
// made to do harm. In Chrome, with real files: tools/game/backup.mjs.

import { describe, expect, it } from "vitest";
import { LARGEST_FILE, nameOfBackup, readBackup, writeBackup } from "../src/backup/backupfile.ts";
import { reachedBy, rowsOf } from "../src/backup/words.ts";
import { FURS, isSameCoat, PAINTED, SCARVES } from "../src/game/coat.ts";
import { rulesOf } from "../src/game/rules.ts";
import { type DeviceStorage, gameStorage } from "../src/hearing/pianostore.ts";
import { Timekeeper } from "../src/judge/timekeeper.ts";
import { gameOf } from "../src/level/games.ts";
import { loadSong } from "../src/music/songs.ts";
import { mergeChild, mergeChildren, portable } from "../src/progress/merge.ts";
import { type LevelProgress, nameOfLevel, PROGRESS_STORAGE_KEY, ProgressStore, type Session } from "../src/progress/store.ts";
import { SUBLEVELS } from "../src/progress/sublevels.ts";
import { BACKUP_TEXTS } from "../src/texts.ts";

const LEVEL = nameOfLevel(1, 1);
const NOW = new Date(2026, 11, 29, 18).getTime();
const DAY = "2026-12-29";
const SONG = await loadSong(1, 1);
const TEXTS = BACKUP_TEXTS.look;

/** Always the same numbers from the same seed (mulberry32). */
function randomFrom(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let mixed = Math.imul(state ^ (state >>> 15), 1 | state);
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed;
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
  };
}

/** Few values, so that the two sides are often the same, or nearly. */
function madeUp(random: () => number) {
  const pick = <T,>(all: readonly T[]): T => all[Math.floor(random() * all.length)];
  const maybe = <T extends object>(share: number, what: () => T): T | object => (random() < share ? what() : {});
  const day = () => `2026-12-${pick(["01", "02", "03", "04"])}`;
  const time = () => 1000 + Math.floor(5 * random());
  const level = (): LevelProgress => ({
    stars: { ...maybe(0.4, () => ({ notes: day() })), ...maybe(0.3, () => ({ beat: day() })), ...maybe(0.2, () => ({ heart: day() })) },
    done: Object.fromEntries(SUBLEVELS.flatMap(({ name }) => (random() < 0.4 ? [[name, day()]] : []))),
    begun: Object.fromEntries(SUBLEVELS.flatMap(({ name, games: [game] }) => (random() < 0.4
      ? [[name, { game, on: day(), ...maybe(name === "concert" ? 0.4 : 0, () => ({ isWon: true })), state: { rules: { tried: pick([1, 2]) }, ...maybe(0.9, () => ({ progress: { won: pick([0, 1, 2, 3]), of: 4 } })) } }]]
      : []))),
  });
  // Now and then a child which has only been looked at.
  const child = (id: string): Session => random() < 0.1 ? { id, created: 1000, updated: 1000, levels: {} } : ({
    id, created: 1000 + Number(id.slice(1)) % 3, updated: 5 + time(),
    ...maybe(0.8, () => ({ played: time() })), ...maybe(0.6, () => ({ name: pick(["Ana", "Ivo", "Mia"]) })), ...maybe(0.3, () => ({ dressed: time() })),
    ...maybe(0.7, () => ({ coat: { fur: pick(["orange", "night"] as const), scarf: pick(["blue", "pink"] as const) } })),
    ...maybe(0.5, () => ({ time: { share: pick([0.2, 0.25]), wider: pick([1, 1.5]) } })),
    levels: Object.fromEntries(["1-01", "1-02"].filter(() => random() < 0.7).map((name) => [name, level()])),
  });
  return () => ["c0", "c1", "c2", "c3", "c4"].filter(() => random() < 0.5).map(child);
}

const wonIn = (level: LevelProgress | undefined, name: string) => {
  const one = level?.begun[name as "ear"];
  return one === undefined || one.isWon === true ? 0 : (one.state.progress?.won ?? 0);
};

/** What `after` has less than `before`. */
function lossesOf(before: Session, after: Session | undefined): string[] {
  if (after === undefined) return ["the child"];
  const losses: string[] = [];
  if ((after.played ?? 0) < (before.played ?? 0) || after.updated < before.updated || after.created > before.created) losses.push("a time");
  for (const [name, level] of Object.entries(before.levels)) {
    const now = after.levels[name];
    for (const what of ["stars", "done"] as const) {
      for (const [one, day] of Object.entries(level[what])) if (!((now?.[what] as Record<string, string>)?.[one] <= day)) losses.push(`${what} ${one}`);
    }
    for (const { name: one } of SUBLEVELS) {
      const isWonSince = level.done[one] === undefined && now?.done[one] !== undefined;
      if (!isWonSince && wonIn(now, one) < wonIn(level, one)) losses.push(`phrases of ${one}`);
    }
  }
  return losses;
}

/** After a change of the merging, try more: `BACKUP_PAIRS=5000 npx vitest run test/backup.test.ts`. */
const PAIRS = Number(process.env.BACKUP_PAIRS ?? 1000);

describe(`merging, with ${PAIRS} made-up pairs of devices`, () => {
  const pairs = Array.from({ length: PAIRS }, (_, seed) => {
    const make = madeUp(randomFrom(seed));
    return [make(), make()] as const;
  });

  it("gives the same in either order", () => {
    for (const [a, b] of pairs) expect(mergeChildren(a, b)).toEqual(mergeChildren(b, a));
  }, 60_000);

  it("never has less than either side", () => {
    for (const [seed, [a, b]] of pairs.entries()) {
      const both = mergeChildren(a, b);
      for (const child of [...a, ...b]) {
        if (child.updated > child.created) expect(lossesOf(child, both.find(({ id }) => id === child.id)), `seed ${seed}, ${child.id}`).toEqual([]);
      }
      expect(new Set(both.map(({ id }) => id)).size).toBe(both.length);
    }
  }, 60_000);

  it("invents nothing: whatever is there comes from one of the sides", () => {
    for (const [a, b] of pairs) {
      for (const { id, levels } of mergeChildren(a, b)) {
        const sides = [...a, ...b].filter((one) => one.id === id);
        for (const [name, { stars, done, begun }] of Object.entries(levels)) {
          const from = sides.flatMap((one) => one.levels[name] ?? []);
          for (const [star, day] of Object.entries(stars)) expect(from.map((one) => one.stars[star as "beat"])).toContain(day);
          for (const [one, day] of Object.entries(done)) expect(from.map((side) => side.done[one as "ear"])).toContain(day);
          for (const [one, what] of Object.entries(begun)) expect(from.map((side) => side.begun[one as "ear"])).toContainEqual(what);
        }
      }
    }
  }, 60_000);

  it("changes nothing the second time, and nothing with the same children", () => {
    for (const [a, b] of pairs) {
      const both = mergeChildren(a, b);
      expect(mergeChildren(both, b)).toEqual(both);
      expect(mergeChildren(a, both)).toEqual(both);
      expect(mergeChildren(both, both)).toEqual(both);
    }
  }, 60_000);

  it("gives the same child from three devices in any order", () => {
    for (let seed = 0; seed < PAIRS; seed++) {
      const make = madeUp(randomFrom(seed));
      const [a, b, c] = [make, make, make].map((one) => one()[0]).map((one) => one && { ...one, id: "c0", created: 5 });
      if (!a || !b || !c) continue;
      const looksAt = ({ time: _time, ...rest }: Session) => rest;
      expect(looksAt(mergeChild(mergeChild(a, b), c)), `seed ${seed}`).toEqual(looksAt(mergeChild(a, mergeChild(b, c))));
    }
  }, 60_000);

  it("gives no two children of two devices the same fox", () => {
    for (const [a, b] of pairs) {
      const both = mergeChildren(a, b);
      for (const [i, one] of both.entries()) {
        for (const other of both.slice(0, i)) {
          // Both had it on one device already.
          const isOld = [a, b].some((side) => [one, other].every(({ id }) => side.some((child) => child.id === id && isSameCoat(child.coat ?? PAINTED, one.coat ?? PAINTED))));
          if (!isOld) expect(isSameCoat(one.coat ?? PAINTED, other.coat ?? PAINTED)).toBe(false);
        }
      }
    }
  }, 60_000);
});

const child = (id: string, more: Partial<Session> = {}): Session => ({ id, created: 1, updated: 2, played: 2, levels: { [LEVEL]: { stars: {}, done: { listen: DAY }, begun: {} } }, ...more });
const eye = (won: number, on = DAY): LevelProgress["begun"] => ({ eye: { game: "stones", on, state: { rules: { at: won }, progress: { won, of: 5 } } } });
const levelOf = (level: Partial<LevelProgress>): Session["levels"] => ({ [LEVEL]: { stars: {}, done: {}, begun: {}, ...level } });

describe("the same child on both devices", () => {
  const merged = (one: Partial<Session>, other: Partial<Session>) => mergeChildren([child("a", one)], [child("a", other)])[0];

  it("goes on where it was further, not where it played last", () => {
    expect(merged({ levels: levelOf({ begun: eye(4, "2026-12-01") }) }, { updated: 9, levels: levelOf({ begun: eye(2) }) }).levels[LEVEL].begun.eye?.state.progress?.won).toBe(4);
  });

  it("does not go back to a game which it has won on the other device, but goes on when it plays that once more", () => {
    const won = { levels: levelOf({ done: { eye: DAY } }) };
    expect(merged(won, { levels: levelOf({ begun: eye(4) }) }).levels[LEVEL]).toEqual({ stars: {}, done: { eye: DAY }, begun: {} });
    expect(merged(won, { levels: levelOf({ done: { eye: DAY }, begun: eye(1) }) }).levels[LEVEL].begun).toEqual(eye(1));
  });

  it("takes the later name and colours, though it has played on the other device since", () => {
    const coat = { fur: "night", scarf: "pink" } as const;
    expect(merged({ name: "Ana", coat, dressed: 5, updated: 5 }, { name: "Anna", updated: 9 })).toMatchObject({ name: "Ana", coat, updated: 9 });
    expect(merged({ dressed: 5 }, { name: "Anna", updated: 9 })).not.toHaveProperty("name");
    // Before that was noted, the one which was changed last.
    expect(merged({ name: "Ana" }, { name: "Anna", updated: 9 }).name).toBe("Anna");
  });
});

/** As a browser stores it, with `room` in characters. */
function shelf(room = Infinity): DeviceStorage & { all: Map<string, string>; room: number } {
  const all = new Map<string, string>();
  return {
    all, room,
    getItem: (key) => all.get(key) ?? null,
    setItem(key, value) {
      if (value.length > this.room) throw new Error("full");
      all.set(key, value);
    },
    removeItem: (key) => void all.delete(key),
    get length() {
      return all.size;
    },
    key: (i) => [...all.keys()][i] ?? null,
  };
}
const storeOf = (children: readonly Session[], storage: DeviceStorage = shelf()) => {
  if (children.length > 0) storage.setItem(PROGRESS_STORAGE_KEY, JSON.stringify({ app: "piano-fox", version: 1, last: children[0].id, sessions: children }));
  return new ProgressStore(storage, () => NOW);
};
const read = (text: string) => {
  const backup = readBackup(text, NOW);
  if (typeof backup === "string") throw new Error(backup);
  return backup;
};
const twoChildren = [
  child("a", { name: "Ana", coat: { fur: "night", scarf: "pink" }, dressed: 4, levels: levelOf({ stars: { notes: DAY }, done: { listen: DAY, ear: DAY }, begun: eye(3) }), time: { share: 0.2, wider: 1.5, strikes: { piano: [{ late: 0.1, beat: 0.5 }] }, device: { microphone: 0.2, output: 0.1 } } }),
  child("b", { name: "Đorđe 🦊 <b>" }),
];

describe("from one device to another", () => {
  it("brings all of the child, and nothing of the device", () => {
    const text = writeBackup(storeOf(twoChildren).children, NOW);
    expect(text).not.toMatch(/strikes|device"|microphone/);
    const { children, saved, isWhole } = read(text);
    expect([children, saved, isWhole]).toEqual([twoChildren.map(portable), NOW, true]);
    const other = storeOf([]);
    // An adult only looked at who is playing, and that has made a child.
    other.keep();
    expect(other.restore(children, "add")).toBe(true);
    expect(other.children).toEqual(twoChildren.map(portable));
    expect([other.isGone, other.session.id]).toEqual([false, "a"]);
    // And back, where the device still knows its own.
    const first = storeOf(twoChildren);
    expect(rowsOf(first.children, read(writeBackup(other.children, NOW)).children).some(({ isNew }) => isNew)).toBe(false);
    first.restore(children, "add");
    expect(first.children).toEqual(twoChildren);
    first.restore(children, "replace");
    expect(first.children).toEqual(twoChildren);
  });

  it("is the same with 500 made-up devices, through real text", () => {
    for (let seed = 0; seed < 500; seed++) {
      const make = madeUp(randomFrom(seed));
      const [a, b] = [make(), make()].map((side) => side.filter(({ played }) => played !== undefined));
      if (a.length === 0) continue;
      const there = read(writeBackup(a, NOW));
      expect([there.children, there.isWhole], `seed ${seed}`).toEqual([a.sort((one, other) => one.created - other.created || (one.id < other.id ? -1 : 1)), true]);
      const store = storeOf(b);
      store.restore(there.children, "add");
      const both = mergeChildren(b, a);
      expect(store.children).toEqual(both);
      store.restore(there.children, "add");
      expect(store.children).toEqual(both);
    }
  }, 60_000);

  it("replaces all only then, and forgets who is not in the file", () => {
    const storage = shelf();
    const store = storeOf([child("c", { name: "Eva" }), ...twoChildren], gameStorage(storage));
    storage.setItem(`${PROGRESS_STORAGE_KEY}-unreadable-1`, '"Eva" "c"');
    store.play("c");
    store.restore([child("a", { name: "Ana", levels: {} })], "replace");
    expect(store.children.map(({ id, levels }) => [id, levels])).toEqual([["a", {}]]);
    // What we know of her on this device stays, as it is the same child.
    expect(store.children[0].time).toEqual({ strikes: twoChildren[0].time!.strikes, device: twoChildren[0].time!.device });
    expect([store.isGone, store.session.id]).toEqual([false, "a"]);
    expect(JSON.stringify([...storage.all])).not.toContain("Eva");
  });

  it("changes nothing if there is no room for it", () => {
    const device = shelf();
    storeOf(twoChildren, device);
    const before = device.all.get(PROGRESS_STORAGE_KEY)!;
    device.room = before.length + 50;
    const store = new ProgressStore(gameStorage(device));
    const many = Array.from({ length: 20 }, (_, i) => child(`n${i}`, { name: `N${i}` }));
    for (const how of ["add", "replace"] as const) {
      expect(store.restore(many, how)).toBe(false);
      expect(device.all.get(PROGRESS_STORAGE_KEY)).toBe(before);
      expect(store.children.map(({ id }) => id)).toEqual(["a", "b"]);
    }
  });

  it("has the day in its name, and no child", () => {
    expect(nameOfBackup(new Date(2026, 11, 3, 23, 50))).toBe("piano-fox-2026-12-03.json");
  });
});

describe("what is told before anything changes", () => {
  const notesOf = (mine: Session[], theirs: Session[]) => rowsOf(mine, theirs).map(({ after, isNew, notes }) => [after.id, isNew, notes[0]]);

  it("is what happens to each child", () => {
    const other = child("b", { coat: { fur: "gold", scarf: "red" } });
    const further = child("a", { levels: levelOf({ done: { listen: DAY, ear: DAY } }) });
    expect(notesOf([child("a")], [child("a")])).toEqual([["a", false, TEXTS.same]]);
    expect(notesOf([child("a")], [further])).toEqual([["a", true, TEXTS.merged]]);
    expect(notesOf([further], [child("a")])).toEqual([["a", false, TEXTS.merged]]);
    expect(notesOf([child("a")], [other])).toEqual([["a", false, TEXTS.onlyHere], ["b", true, TEXTS.onlyThere]]);
    expect(notesOf([], [other])).toEqual([["b", true, TEXTS.added]]);
  });

  it("tells of two children with the same name or the same fox", () => {
    const rows = rowsOf([child("a", { name: "Ana" })], [child("b", { name: "Ana", created: 5 })]);
    expect(rows.map(({ after }) => [after.name, after.coat])).toEqual([["Ana", undefined], ["Ana", expect.anything()]]);
    expect(rows[0].notes).toEqual([TEXTS.onlyHere, "Another child is called Ana, too. Both stay."]);
    expect(rows[1].notes).toHaveLength(3);
    // The one of this device came later, so it changes.
    const [, mine] = rowsOf([child("b", { created: 5 })], [child("a")]);
    expect([mine.isNew, mine.notes.length, mine.notes[0]]).toEqual([true, 1, expect.stringContaining("the same fox")]);
  });

  it("says how far a child is", () => {
    expect(reachedBy(child("a", { played: NOW, levels: levelOf({ stars: { notes: DAY, beat: DAY }, done: { listen: DAY }, begun: eye(3) }) }), NOW)).toBe("Stars: 2 · Games won: 1 · More phrases won: 3 · Played: today");
    expect(reachedBy(child("a", { played: undefined, levels: {} }), NOW)).toBe("Nothing won yet");
  });
});

describe("a file which is not what it should be", () => {
  const good = writeBackup(twoChildren, NOW);
  const data = () => JSON.parse(good);
  const problemOf = (what: unknown) => readBackup(typeof what === "string" ? what : JSON.stringify(what), NOW);

  it("is told apart", () => {
    for (const foreign of ["%PDF-1.7", "[]", "5", "null", "{}", { app: "learn-by-boxing", version: 1, sessions: [] }, { app: "piano-fox", version: 1, last: "", sessions: [] }]) expect(problemOf(foreign), JSON.stringify(foreign)).toBe("foreign");
    expect(problemOf({ ...data(), version: 2 })).toBe("newer");
    // Whatever a later version has made of it.
    expect(problemOf({ app: "piano-fox", file: "backup", version: 7, children: {} })).toBe("newer");
    for (const damaged of ["", good.slice(0, 700), good.slice(0, -1), { ...data(), version: "1" }, { ...data(), sessions: {} }, { ...data(), sessions: [5, { id: 5 }] }]) expect(problemOf(damaged)).toBe("damaged");
    expect(problemOf({ ...data(), sessions: [] })).toBe("empty");
    expect(problemOf(" ".repeat(LARGEST_FILE + 1))).toBe("huge");
    expect(problemOf(`\uFEFF${good}`)).toMatchObject({ isWhole: true });
  });

  it("is damaged wherever it ends too early", () => {
    for (let length = 25; length < good.length; length += 7) expect(problemOf(good.slice(0, length)), String(length)).toBe("damaged");
  });

  it("breaks nothing if it is nested very deeply", () => {
    const deep = `${"[".repeat(100_000)}${"]".repeat(100_000)}`;
    const rules = JSON.stringify({ ...data(), sessions: [child("a", { levels: levelOf({ begun: eye(1) }) })] }).replace('{"at":1}', `{"at":${deep}}`);
    expect(["damaged", "foreign"]).toContain(problemOf(deep));
    expect(() => problemOf(rules)).not.toThrow();
  });

  it("gives only the good parts, and says so", () => {
    const some = data();
    some.sessions[0].levels[LEVEL].done.ear = "2026-02-31";
    some.sessions[0].levels["<img src=x>"] = { stars: { notes: DAY }, done: {}, begun: {} };
    some.sessions[0].levels[LEVEL].begun.eye.state.progress = { won: 1e9, of: 5 };
    some.sessions[0].levels[LEVEL].begun.beat = { game: "hurdles", on: DAY, state: { rules: { much: "x".repeat(30_000) } } };
    some.sessions.push({ ...some.sessions[1], id: '"><script>' });
    const { children, isWhole } = read(JSON.stringify(some));
    expect(isWhole).toBe(false);
    expect(children.map(({ id }) => id)).toEqual(["a", "b"]);
    expect(children[0].levels).toEqual(levelOf({ stars: { notes: DAY }, done: { listen: DAY }, begun: { eye: { game: "stones", on: DAY, state: { rules: { at: 3 } } } } }));
  });

  it("cannot be later than now, and brings nobody out of the rules", () => {
    const { children: [ana] } = read(JSON.stringify({ ...data(), sessions: [child("a", { updated: 9e14, played: 9e14, dressed: 9e14, time: { share: 7, wider: 1e9 } })] }));
    expect([ana.updated, ana.played, ana.dressed, ana.time]).toEqual([NOW, NOW, NOW, { share: 0.25, wider: 3 }]);
  });

  it("puts a child together which is in it twice", () => {
    const { children } = read(JSON.stringify({ ...data(), sessions: [child("a", { levels: levelOf({ done: { ear: DAY } }) }), child("a", { levels: levelOf({ done: { eye: DAY } }) })] }));
    expect(children.map(({ levels }) => levels[LEVEL].done)).toEqual([{ ear: DAY, eye: DAY }]);
  });

  it("leaves a device which works, whatever single value in it is exchanged", () => {
    const NONSENSE: unknown[] = [null, true, -1, 0.5, 1e300, "", "x", "__proto__", "constructor", [], {}, [null], [[]], [-1, 1e9, "a"], { won: 1 }, { length: 5 }];
    // A state of each game as it really is, with something won.
    const begun = Object.fromEntries(SUBLEVELS.map(({ name, games: [game] }) => {
      const rules = rulesOf(gameOf(game, SONG).rules);
      rules.skip();
      return [name, { game, on: DAY, state: { rules: rules.state, watched: { helped: [0], byFinger: [1] }, progress: { won: 1, of: 4 } } }];
    }));
    const base = JSON.stringify({ ...data(), sessions: [child("a", { name: "Ana", coat: { fur: "night", scarf: "pink" }, dressed: 3, time: { share: 0.2, wider: 1 }, levels: levelOf({ stars: { notes: DAY }, done: { listen: DAY }, begun: begun as LevelProgress["begun"] }) }), child("b")] });
    const places: (string | number)[][] = [];
    const walk = (value: unknown, path: (string | number)[]) => {
      if (path.length > 0) places.push(path);
      if (typeof value === "object" && value !== null) for (const [key, one] of Object.entries(value)) walk(one, [...path, key]);
    };
    walk(JSON.parse(base), []);
    let count = 0;
    for (const path of places) {
      for (const nonsense of NONSENSE) {
        const damaged = JSON.parse(base);
        const parent = path.slice(0, -1).reduce((one, key) => one[key], damaged);
        parent[path.at(-1)!] = nonsense;
        const backup = readBackup(JSON.stringify(damaged), NOW);
        if (typeof backup === "string") continue;
        count++;
        const where = `${path.join(".")} = ${JSON.stringify(nonsense)}`;
        const store = storeOf([child("a")]);
        expect(store.restore(backup.children, "add"), where).toBe(true);
        for (const { id, coat = PAINTED, time, levels } of store.children) {
          store.play(id);
          expect([coat.fur in FURS, coat.scarf in SCARVES], where).toEqual([true, true]);
          for (const { name, games: [game] } of SUBLEVELS) {
            const { state } = levels[LEVEL]?.begun[name] ?? {};
            // The others are as they were.
            if (state === undefined || (path.includes("begun") && !path.includes(name) && path.at(-1) !== "begun")) continue;
            if (!path.includes("begun") && path.at(-1) !== "time" && !path.includes("time")) continue;
            const rules = rulesOf(gameOf(game, SONG).rules, state.rules);
            expect(() => rules.newTry(new Timekeeper(time).rule()), where).not.toThrow();
          }
        }
        expect(store.wasDamaged, where).toBe(false);
      }
    }
    expect(count).toBeGreaterThan(1000);
  }, 60_000);
});
