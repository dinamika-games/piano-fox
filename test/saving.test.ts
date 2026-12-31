// Tries to lose what a child has won: an old page beside a newer one, a storage which is full, forbidden or damaged, and a browser which
// ended before it had written. That each game goes on at the same place, with the same help, is watched in `robot.ts`. In Chrome: tools/game/saving.mjs.

import { describe, expect, it } from "vitest";
import { rulesOf } from "../src/game/rules.ts";
import { type DeviceStorage, gameStorage } from "../src/hearing/pianostore.ts";
import { Judge } from "../src/judge/judge.ts";
import { Repetition, STUCK } from "../src/judge/repetition.ts";
import { PLAIN_TIME } from "../src/judge/timing.ts";
import { gameOf } from "../src/level/games.ts";
import { keepingOf } from "../src/level/keeping.ts";
import { loadSong } from "../src/music/songs.ts";
import { type Copy, type Mirror, mirrored, recover, STAMP_STORAGE_KEY } from "../src/progress/mirror.ts";
import { nameOfLevel, PROGRESS_STORAGE_KEY, ProgressStore } from "../src/progress/store.ts";
import { SUBLEVELS } from "../src/progress/sublevels.ts";

const LEVEL = nameOfLevel(1, 1);
const TODAY = "2026-12-29";
const SONG = await loadSong(1, 1);

/** `room`: in characters; what is more is refused, as by a browser. */
function shelf(start: Record<string, string> = {}, room = Infinity): DeviceStorage & { all: Map<string, string>; room: number } {
  const all = new Map(Object.entries(start));
  return {
    all, room,
    getItem: (key) => all.get(key) ?? null,
    setItem(key, value) {
      const others = [...all].reduce((sum, [name, text]) => sum + (name === key ? 0 : name.length + text.length), 0);
      if (others + key.length + value.length > this.room) throw new Error("full");
      all.set(key, value);
    },
    removeItem: (key) => void all.delete(key),
    get length() {
      return all.size;
    },
    key: (i) => [...all.keys()][i] ?? null,
  };
}
/** What a module keeps as long as the page is open, for a page of its own. */
async function newPage() {
  const { vi } = await import("vitest");
  vi.resetModules();
  return (await import("../src/hearing/pianostore.ts")).gameStorage as typeof gameStorage;
}
const at = (won: number) => ({ rules: { finished: Array.from({ length: won }, () => ({ mistakes: 0 })) }, progress: { won, of: 4 } });

describe("an old page beside a newer one", () => {
  for (const { name, games: [game] } of SUBLEVELS) {
    it(`does not take back what was won in ${name}`, () => {
      const storage = shelf();
      const open = () => keepingOf(new ProgressStore(storage), LEVEL, name, game, () => TODAY);
      const won = () => new ProgressStore(storage).level(LEVEL).begun[name]?.state.progress?.won;
      const old = open();
      old.keep(at(1));
      const newer = open();
      expect(newer.kept.progress?.won).toBe(1);
      newer.keep(at(2));
      newer.keep(at(3));
      old.keep(at(2));
      expect(won()).toBe(3);
      // It catches up, and gets further.
      old.keep(at(3));
      old.keep(at(4));
      expect(won()).toBe(4);
      newer.onReached();
      const after = JSON.stringify(new ProgressStore(storage).level(LEVEL));
      old.keep(at(3));
      expect(JSON.stringify(new ProgressStore(storage).level(LEVEL))).toBe(after);
    });
  }

  it("begins anew though the damaged state before it had more", () => {
    const storage = shelf();
    keepingOf(new ProgressStore(storage), LEVEL, "eye", "stones", () => TODAY).keep(at(4));
    keepingOf(new ProgressStore(storage), LEVEL, "eye", "stones", () => TODAY).keep(at(0));
    expect(new ProgressStore(storage).level(LEVEL).begun.eye?.state.progress?.won).toBe(0);
  });
});

describe("the storage", () => {
  const damaged = (sessions: unknown) => JSON.stringify({ app: "piano-fox", version: 1, last: "a", sessions });
  const whole = { id: "a", created: 1, updated: 2, played: 2, levels: { [LEVEL]: { done: { listen: TODAY }, begun: {} } } };

  it("puts a copy aside if only a part is damaged, once, and goes on with the rest", () => {
    for (const sessions of [
      [whole, { ...whole, id: 5 }],
      [{ ...whole, levels: { [LEVEL]: { ...whole.levels[LEVEL], begun: { eye: "?" } } } }],
      [{ ...whole, levels: { [LEVEL]: { ...whole.levels[LEVEL], done: { listen: TODAY, ear: 12 } } } }],
    ]) {
      const text = damaged(sessions);
      const storage = shelf({ [PROGRESS_STORAGE_KEY]: text });
      const store = new ProgressStore(storage, () => 7);
      expect(store.level(LEVEL).done).toEqual({ listen: TODAY });
      expect(store.wasDamaged).toBe(true);
      store.changeLevel(LEVEL, ({ done }) => void (done.ear = TODAY));
      expect(storage.all.get(`${PROGRESS_STORAGE_KEY}-unreadable-7`)).toBe(text);
      const later = new ProgressStore(storage, () => 8);
      expect(later.level(LEVEL).done).toEqual({ listen: TODAY, ear: TODAY });
      expect(later.wasDamaged).toBe(false);
      expect(storage.all.size).toBe(2);
    }
  });

  it("forgets a deleted child also in what was put aside, and keeps the others there", async () => {
    const page = await newPage();
    const [ana, ivo] = [{ ...whole, name: "Ana" }, { ...whole, id: "b", name: "Ivo" }];
    // A damaged one of the same name, one which we cannot take apart, one without her, and one of a later version.
    const aside = {
      1: damaged([ana, { ...ivo, played: "?" }, { ...ana, id: 5 }]), 2: '{ "name": "Ana", "id":', 3: damaged([ivo, 7]),
      4: JSON.stringify({ app: "piano-fox", version: 9, last: "a", sessions: [ana] }), 5: damaged([{ ...ana, id: "c" }, ana]),
    };
    const device = shelf({ [PROGRESS_STORAGE_KEY]: damaged([ana, ivo]), other: '"Ana"', ...Object.fromEntries(Object.entries(aside).map(([at, text]) => [`${PROGRESS_STORAGE_KEY}-unreadable-${at}`, text])) });
    new ProgressStore(page(device)).remove("a");
    const left = (at: number) => device.all.get(`${PROGRESS_STORAGE_KEY}-unreadable-${at}`);
    expect(JSON.parse(left(1)!).sessions).toEqual([{ ...ivo, played: "?" }]);
    expect([left(2), left(4)]).toEqual([undefined, undefined]);
    expect(JSON.parse(left(3)!)).toEqual({ ...JSON.parse(aside[3]), last: "" });
    // Another child of the same name stays.
    expect(JSON.parse(left(5)!).sessions).toEqual([{ ...ana, id: "c" }]);
    expect(device.all.get("other")).toBe('"Ana"');
    expect(new ProgressStore(device).children.map(({ name }) => name)).toEqual(["Ivo"]);
  });

  it("wipes out nothing damaged if there is no room to put it aside, and the game goes on", async () => {
    const page = await newPage();
    for (const text of ["{ damaged".padEnd(500, "."), damaged([whole, { ...whole, id: 5 }])]) {
      const device = shelf({ [PROGRESS_STORAGE_KEY]: text }, text.length + 60);
      const storage = (await newPage())(device);
      const store = new ProgressStore(storage);
      store.changeLevel(LEVEL, ({ done }) => void (done.ear = TODAY));
      expect(new ProgressStore(storage).level(LEVEL).done.ear).toBe(TODAY);
      expect(storage.isKept).toBe(false);
      expect([...device.all]).toEqual([[PROGRESS_STORAGE_KEY, text]]);
    }
    expect(page(shelf()).isKept).toBe(true);
  });

  it("tells that nothing is kept when it is forbidden, or is full, until there is room again", async () => {
    const page = await newPage();
    expect(page(undefined as never as DeviceStorage).isKept).toBe(false);
    expect(page(shelf({}, 0)).isKept).toBe(false);
    const device = shelf({}, 300);
    const storage = page(device);
    expect(storage.isKept).toBe(true);
    const store = new ProgressStore(storage);
    store.changeLevel(LEVEL, ({ done }) => void (done.listen = TODAY));
    const before = device.all.get(PROGRESS_STORAGE_KEY);
    store.changeLevel(LEVEL, ({ begun }) => void (begun.ear = { game: "burrows", on: TODAY, state: { rules: "x".repeat(400) } }));
    expect(storage.isKept).toBe(false);
    // Something small which can still be stored changes nothing.
    storage.setItem("other", "1");
    expect(storage.isKept).toBe(false);
    expect(store.level(LEVEL).begun.ear).toBeDefined();
    expect(device.all.get(PROGRESS_STORAGE_KEY)).toBe(before);
    device.room = 5000;
    store.changeLevel(LEVEL, ({ done }) => void (done.ear = TODAY));
    expect(storage.isKept).toBe(true);
    expect(new ProgressStore(device).level(LEVEL)).toMatchObject({ done: { listen: TODAY, ear: TODAY }, begun: { ear: { game: "burrows" } } });
  });
});

describe("the copy", () => {
  function copyOf(): Mirror & { copy?: Copy } {
    return {
      isKept: true,
      async read() {
        return this.copy;
      },
      write(copy) {
        if (this.copy === undefined || this.copy.at < copy.at) this.copy = copy;
      },
    };
  }
  const doneIn = (storage: DeviceStorage) => Object.keys(new ProgressStore(storage).level(LEVEL).done);

  it("brings back what the browser had not written yet when it was ended", async () => {
    const page = await newPage();
    const [device, mirror] = [shelf(), copyOf()];
    // The clock of the device may stand still, or be set back.
    const store = new ProgressStore(mirrored(page(device), mirror, () => 1000));
    store.changeLevel(LEVEL, ({ done }) => void (done.listen = TODAY));
    const written = new Map(device.all);
    store.changeLevel(LEVEL, ({ done }) => void (done.ear = TODAY));
    const lost = shelf(Object.fromEntries(written));
    expect(doneIn(lost)).toEqual(["listen"]);
    await recover(page(lost), mirror);
    expect(doneIn(lost)).toEqual(["listen", "ear"]);
    expect(lost.all.get(STAMP_STORAGE_KEY)).toBe("1001");
    // All was lost, or never written.
    const empty = shelf();
    await recover(page(empty), mirror);
    expect(doneIn(empty)).toEqual(["listen", "ear"]);
  });

  it("never takes the place of something newer, nor if it is damaged itself", async () => {
    const page = await newPage();
    const [device, mirror] = [shelf(), copyOf()];
    new ProgressStore(mirrored(page(device), mirror)).changeLevel(LEVEL, ({ done }) => void (done.listen = TODAY));
    // An older version of the page, which knows no copy, has played on.
    new ProgressStore(device).changeLevel(LEVEL, ({ done }) => void (done.ear = TODAY));
    await recover(page(device), mirror);
    expect(doneIn(device)).toEqual(["listen", "ear"]);
    mirror.copy = { text: "{", at: Infinity };
    await recover(page(device), mirror);
    expect(doneIn(device)).toEqual(["listen", "ear"]);
  });

  it("puts aside first what is damaged in its place", async () => {
    const page = await newPage();
    const mirror = copyOf();
    new ProgressStore(mirrored(page(shelf()), mirror)).changeLevel(LEVEL, ({ done }) => void (done.listen = TODAY));
    const device = shelf({ [PROGRESS_STORAGE_KEY]: "{" });
    await recover(page(device), mirror);
    expect(doneIn(device)).toEqual(["listen"]);
    expect([...device.all.keys()].some((key) => key.startsWith(`${PROGRESS_STORAGE_KEY}-unreadable-`))).toBe(true);
  });

  it("does not bring back a child which was deleted, whatever is lost", async () => {
    const page = await newPage();
    const mirror = copyOf();
    // Something of her was put aside, and that has no copy.
    const device = shelf({ [`${PROGRESS_STORAGE_KEY}-unreadable-1`]: '{ "name": "Ana"' });
    const store = new ProgressStore(mirrored(page(device), mirror));
    store.add({ name: "Ana" });
    store.changeLevel(LEVEL, ({ done }) => void (done.listen = TODAY));
    store.add({ name: "Ivo" });
    const before = Object.fromEntries(device.all);
    store.remove(store.children[0].id);
    expect(mirror.copy?.text).not.toContain("Ana");
    // Killed before the browser had written; only `localStorage` was cleared; opened as usual.
    for (const start of [before, {}, Object.fromEntries(device.all)]) {
      const later = shelf(start);
      await recover(page(later), mirror);
      expect(new ProgressStore(later).children.map(({ name }) => name)).toEqual(["Ivo"]);
      expect(JSON.stringify([...later.all])).not.toContain("Ana");
    }
    // The last one, too.
    store.remove(store.children[0].id);
    const empty = shelf();
    await recover(page(empty), mirror);
    expect(new ProgressStore(empty).children).toEqual([]);
  });

  it("keeps all by itself where the other one is full", async () => {
    const page = await newPage();
    const [device, mirror] = [shelf({}, 0), copyOf()];
    const storage = mirrored(page(device), mirror);
    new ProgressStore(storage).changeLevel(LEVEL, ({ done }) => void (done.listen = TODAY));
    expect([storage.isKept, storage.isSafe]).toEqual([false, true]);
    const later = (await newPage())(device);
    await recover(later, mirror);
    expect(doneIn(later)).toEqual(["listen"]);
  });
});

describe("the help", () => {
  it("still shows the keys to who looked for a note in vain, after a pause and when opened anew", () => {
    const choice = gameOf("run", SONG).rules;
    const keys = SONG.phrases[0].notes.map(({ key }) => key);
    const state = { finished: [], mistakes: 1, stage: "as written", at: "notes", missed: 0 };
    const one = new Repetition(SONG, { state });
    const judge = new Judge((news) => void one.hear(news));
    judge.begin(one.newTry(PLAIN_TIME)!, 0);
    for (let i = 1; i <= STUCK; i++) judge.add({ what: keys[0] + 1, seconds: i, certainty: 0.99, source: "microphone" });
    judge.setTime(9);
    expect(one.step).toMatchObject({ do: "notes", showKeys: true });
    judge.stop();
    expect(one.step).toMatchObject({ do: "notes", showKeys: true });
    const again = rulesOf(choice, JSON.parse(JSON.stringify(one.state)));
    expect(again.next).toMatchObject({ do: "find", showKeys: true });
  });
});
