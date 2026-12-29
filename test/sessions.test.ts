// Several children on one device: whose progress is whose, what happens to that of the first version, and what is written about them.

import { describe, expect, it } from "vitest";
import { PAINTED } from "../src/game/coat.ts";
import type { DeviceStorage } from "../src/hearing/pianostore.ts";
import { nameOfLevel, PROGRESS_STORAGE_KEY, ProgressStore, readName, readProgress } from "../src/progress/store.ts";
import { WHO_TEXTS } from "../src/texts.ts";
import { drawSum, isSolved, lastPlayed, whoIs } from "../src/who/words.ts";

const LEVEL = nameOfLevel(1, 1);
const DAY = "2026-12-29";

function storage(start: Record<string, string> = {}): DeviceStorage & { all: Map<string, string> } {
  const all = new Map(Object.entries(start));
  return { all, getItem: (key) => all.get(key) ?? null, setItem: (key, value) => void all.set(key, value), removeItem: (key) => void all.delete(key) };
}

/** As the version of 2026-12-29 (commit 0fec5aa) wrote it, in the midst of the third sublevel. */
const FIRST_VERSION = {
  app: "piano-fox", version: 1, last: "mjr2k1x0",
  sessions: [{
    id: "mjr2k1x0", created: 1767000000000, updated: 1767000900000,
    time: { wider: 1.5 },
    levels: { [LEVEL]: { stars: { notes: DAY }, done: { listen: DAY, ear: DAY }, begun: { eye: { game: "stones", on: DAY, state: { rules: { some: [1, 2] }, progress: { won: 2, of: 5 } } } } } },
  }],
};

describe("what was stored before there were several children", () => {
  it("belongs to the first child, with nothing lost", () => {
    const own = storage({ [PROGRESS_STORAGE_KEY]: JSON.stringify(FIRST_VERSION) });
    const store = new ProgressStore(own, () => 1767100000000);
    const [before] = FIRST_VERSION.sessions;
    expect(store.children).toEqual([{ ...before, played: before.updated }]);
    expect(store.session.id).toBe(before.id);
    store.add({ coat: { fur: "silver", scarf: "red" } });
    expect(store.level(LEVEL)).toEqual({ stars: {}, done: {}, begun: {} });
    store.play(before.id);
    expect(store.level(LEVEL)).toEqual(before.levels[LEVEL]);
    expect(store.session.time).toEqual(before.time);
    expect(own.all.size).toBe(1);
  });
});

describe("several children", () => {
  const twoOf = (own: DeviceStorage) => {
    const store = new ProgressStore(own, () => 1000);
    store.keep();
    const one = store.session.id;
    store.add({ name: " Ana  Marija ", coat: { fur: "night", scarf: "pink" } });
    return { store, one, other: store.session.id };
  };

  it("have a progress of their own, also after the page was opened anew", () => {
    const own = storage();
    const { store, one, other } = twoOf(own);
    expect(one).not.toBe(other);
    store.changeLevel(LEVEL, ({ done }, session) => {
      done.listen = DAY;
      session.time = { wider: 2 };
    });
    store.play(one);
    store.changeLevel(LEVEL, (level) => void (level.stars = { notes: DAY }));
    const later = new ProgressStore(own, () => 2000);
    expect(later.session.id).toBe(one);
    expect(later.children.map(({ id, name, coat, time, levels }) => ({ id, name, coat, time, level: levels[LEVEL] }))).toEqual([
      { id: one, name: undefined, coat: undefined, time: undefined, level: { stars: { notes: DAY }, done: {}, begun: {} } },
      { id: other, name: "Ana Marija", coat: { fur: "night", scarf: "pink" }, time: { wider: 2 }, level: { stars: {}, done: { listen: DAY }, begun: {} } },
    ]);
  });

  it("do not get mixed up in two tabs", () => {
    const own = storage();
    const { store, one, other } = twoOf(own);
    const tab = new ProgressStore(own);
    tab.play(one);
    store.changeLevel(LEVEL, ({ done }) => void (done.listen = DAY));
    tab.changeLevel(LEVEL, ({ done }) => void (done.ear = DAY));
    const doneBy = (id: string) => store.children.find((child) => child.id === id)?.levels[LEVEL].done;
    expect([doneBy(one), doneBy(other)]).toEqual([{ ear: DAY }, { listen: DAY }]);
  });

  it("change their name and colours without having played, and lose nothing", () => {
    const { store, other } = twoOf(storage());
    store.changeLevel(LEVEL, ({ done }) => void (done.listen = DAY));
    const { played, levels } = store.session;
    store.dress(other, { name: "", coat: PAINTED });
    expect(store.session).toMatchObject({ played, levels, coat: PAINTED });
    expect(store.session).not.toHaveProperty("name");
  });

  it("can be deleted, and what another tab still plays for them does not come back, nor go to another child", () => {
    const own = storage();
    const { store, one, other } = twoOf(own);
    const tab = new ProgressStore(own);
    tab.play(other);
    store.remove(other);
    expect(tab.isGone).toBe(true);
    tab.changeLevel(LEVEL, ({ done }) => void (done.listen = DAY));
    expect(store.children.map(({ id, levels }) => [id, levels])).toEqual([[one, {}]]);
    store.play(one);
    store.remove(one);
    expect(store.children).toEqual([]);
    expect(store.isGone).toBe(false);
    store.changeLevel(LEVEL, ({ done }) => void (done.ear = DAY));
    expect(store.children.map(({ levels }) => levels[LEVEL].done)).toEqual([{ ear: DAY }]);
  });

  it("are the same one before and after the first thing is kept", () => {
    const store = new ProgressStore(storage());
    const { id } = store.session;
    store.changeLevel(LEVEL, ({ done }) => void (done.listen = DAY));
    expect(store.session.id).toBe(id);
  });

  it("are read with care", () => {
    const read = readProgress({ app: "piano-fox", version: 1, last: "a", sessions: [{ id: "a", name: 5, coat: "red", levels: {} }, { id: "b", name: "\u0000 \n", coat: { fur: "plaid", scarf: "pink" }, played: "x" }] });
    expect(read?.sessions).toEqual([{ id: "a", created: 0, updated: 0, levels: {} }, { id: "b", created: 0, updated: 0, coat: { fur: "orange", scarf: "pink" }, levels: {} }]);
    expect(readName("🦊".repeat(30))).toBe("🦊".repeat(20));
  });
});

describe("what is written about a child", () => {
  it("is its name, or its fox", () => {
    expect(whoIs({ name: "Ivo", coat: PAINTED })).toBe("Ivo");
    expect(whoIs({ coat: { fur: "silver", scarf: "red" } })).toBe("The silver fox with the red scarf");
    expect(whoIs({})).toBe("The orange fox with the blue scarf");
  });

  it("tells by the calendar when it played last", () => {
    const at = (day: number, hour: number) => new Date(2026, 9, day, hour).getTime();
    const { never, today, yesterday } = WHO_TEXTS.played;
    expect(lastPlayed(undefined, at(20, 9))).toBe(never);
    expect(lastPlayed(at(20, 1), at(20, 23))).toBe(today);
    expect(lastPlayed(at(19, 23), at(20, 1))).toBe(yesterday);
    // Over the change of the clocks, where there is one.
    expect(lastPlayed(at(23, 23), at(27, 0))).toBe("4 days ago");
    expect(lastPlayed(at(21, 9), at(20, 9))).toBe(today);
  });

  it("lets nobody delete who cannot solve the sum", () => {
    expect([drawSum(() => 0), drawSum(() => 0.999)]).toEqual([{ one: 6, other: 6 }, { one: 9, other: 9 }]);
    const sum = { one: 7, other: 8 };
    expect(isSolved(sum, " 56 ")).toBe(true);
    for (const wrong of ["", " ", "55", "78", "5 6", "56.0", "0x38"]) expect(isSolved(sum, wrong), wrong).toBe(false);
  });
});
