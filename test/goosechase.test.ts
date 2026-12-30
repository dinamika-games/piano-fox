// "Goose chase": which notes it asks for, how the pace is measured and kept, how the two geese run, and that whoever plays comes to the end.
// The robot plays all songs with more children with ROBOT_ALL=1, as in `robotsongs.test.ts`.

import { describe, expect, it } from "vitest";
import { readBackup, writeBackup } from "../src/backup/backupfile.ts";
import { rulesOf } from "../src/game/rules.ts";
import { KNOWN, mixedTonesOf, runsOf, SAME } from "../src/games/chase.ts";
import { randomNumbers } from "../src/games/seed.ts";
import type { Source } from "../src/input/played.ts";
import { lineOf } from "../src/judge/distance.ts";
import { DrawnNotes, NOTES } from "../src/judge/drawnnotes.ts";
import { median, PaceBook, type PaceShelf, Times } from "../src/judge/pace.ts";
import type { NoteVerdict } from "../src/judge/try.ts";
import { gamesIn } from "../src/level/games.ts";
import { keepingOf } from "../src/level/keeping.ts";
import { LEVELS, loadSong } from "../src/music/songs.ts";
import { mergeChildren } from "../src/progress/merge.ts";
import { earlierPace, mergePaces, type Pace, readPaces, withPace } from "../src/progress/paces.ts";
import { ProgressStore, type Session } from "../src/progress/store.ts";
import { playLevel, type Robot } from "./robot.ts";
import { BY_KEYS, BY_MIDI, ERRS_BY_MIDI, GIVES_UP, HARDLY_HEARD, HESITATES, NONSENSE, PERFECT, WRONG_KEYS } from "./robots.ts";

const all = await Promise.all(LEVELS.map(({ world, level }) => loadSong(world, level)));
const isFrom = (world: number, level: number) => ({ written }: (typeof all)[number]) => 10 * written.world + written.level >= 10 * world + level;
const songs = all.filter(isFrom(3, 7));
const SAILOR = songs[0];

const verdict = (result: NoteVerdict["result"], seconds: number, source: Source = "microphone"): NoteVerdict => ({ result, note: undefined, played: [{ what: 60, seconds, certainty: 1, source }], seconds });

/** Plays the present phrase from this moment on. `takes`: how long each note takes; `misses`: at which one another key comes first. */
function chase(drawn: DrawnNotes, from: number, takes: (key: number, index: number) => number = () => 1, misses: (index: number) => boolean = () => false): number {
  const { step } = drawn;
  if (step.do !== "ask") throw new Error(step.do);
  const { notes } = step.passage;
  let seconds = from;
  for (const note of notes) {
    seconds += takes((note.keys as readonly number[])[0], note.index);
    if (misses(note.index)) drawn.hear({ what: "verdict", verdict: { ...verdict("wrong", seconds - 0.1), note } });
    drawn.hear({ what: "verdict", verdict: { ...verdict("right", seconds), note } });
  }
  drawn.hear({ what: "end", ending: { open: [], won: !notes.some(({ index }) => misses(index)) } as never });
  return seconds;
}

describe("the notes of the chase", () => {
  it("has only known notes besides those of the song", () => {
    for (const hand of ["right", "left"] as const) {
      const before = new Set(all.filter((song) => !isFrom(3, 8)(song)).flatMap(({ phrases }) => phrases.flatMap(({ notes }) => notes.filter((note) => note.hand === hand).map(({ key }) => key))));
      const added = mixedTonesOf(SAILOR, new PaceBook()).hands!.find((one) => one.hand === hand)!.tones;
      expect(added.filter((key) => !before.has(key))).toEqual([]);
      expect(added.length).toBeGreaterThanOrEqual(KNOWN[hand][1] - KNOWN[hand][0] + 1);
    }
  });

  it.each(songs.map((song) => [song.file, song] as const))("%s: both hands in turns, all tones of the song, each phrase within the reach of the hand", (_, song) => {
    const options = mixedTonesOf(song, new PaceBook());
    for (const { hand, tones } of options.hands!) {
      const own = song.phrases.flatMap(({ notes }) => notes.filter((note) => note.hand === hand).map(({ key }) => key));
      expect(own.every((key) => tones.includes(key))).toBe(true);
      expect(tones.length).toBeGreaterThanOrEqual(8);
    }
    const drawn = new DrawnNotes({ ...options, random: randomNumbers(3) });
    for (let won = 0; won < options.phrases!; won++) {
      const [{ notes }] = drawn.song.phrases;
      expect(notes).toHaveLength(NOTES);
      expect(drawn.song.written.hands.map(({ hand }) => hand)).toEqual([options.hands![won % 2].hand]);
      const keys = notes.map(({ key }) => key);
      expect(Math.max(...keys) - Math.min(...keys)).toBeLessThanOrEqual(12);
      expect(new Set(keys.map((key) => lineOf(key))).size).toBeGreaterThanOrEqual(4);
      chase(drawn, 0);
    }
    expect(drawn.step.do).toBe("done");
  });

  it("brings notes which take long more often", () => {
    const share = (takes: (key: number) => number) => {
      let [slow, count] = [0, 0];
      for (let seed = 0; seed < 60; seed++) {
        const drawn = new DrawnNotes({ ...mixedTonesOf(SAILOR, new PaceBook()), random: randomNumbers(seed) });
        while (drawn.step.do === "ask") {
          const keys = drawn.song.phrases[0].notes.map(({ key }) => key);
          count += keys.length;
          slow += keys.filter((key) => key === 71 || key === 52).length;
          chase(drawn, 0, takes);
        }
      }
      return slow / count;
    };
    expect(share((key) => (key === 71 || key === 52 ? 4 : 1))).toBeGreaterThan(1.15 * share(() => 1));
  });

  it("forgets nothing on the way, and begins anew if what was kept is damaged", () => {
    const options = mixedTonesOf(SAILOR, new PaceBook());
    const drawn = new DrawnNotes({ ...options, random: randomNumbers(6) });
    chase(drawn, 0);
    const kept = JSON.parse(JSON.stringify(drawn.state));
    expect(kept.times.times).toHaveLength(NOTES - 1);
    expect(new DrawnNotes(options, kept).state).toEqual(drawn.state);
    for (const state of [5, { ...kept, times: { on: 3, times: ["a"] } }, { ...kept, times: 7 }, { ...kept, missed: [1] }]) expect(rulesOf({ kind: "reading", drawn: options }, state).next.do).toBe("find");
    // Other reading games keep what they kept before.
    expect(new DrawnNotes({ tones: [60, 62, 64] }).state).not.toHaveProperty("times");
  });
});

describe("the pace", () => {
  const measure = (...strikes: NoteVerdict[]) => {
    const times = new Times();
    for (const one of strikes) times.hear(one);
    times.end(true);
    return times.state.times;
  };

  it("goes from strike to strike, so it does not matter how late the microphone is", () => {
    const strikes = [1, 3, 4.5, 6];
    expect(measure(...strikes.map((at) => verdict("right", at)))).toEqual([2, 1.5, 1.5]);
    expect(measure(...strikes.map((at) => verdict("right", at + 0.4)))).toEqual([2, 1.5, 1.5]);
  });

  it("does not count what was not clearly heard, but the time which a wrong key took", () => {
    expect(measure(verdict("right", 1), verdict("not sure", 2), verdict("right", 9), verdict("right", 10))).toEqual([1]);
    expect(measure(verdict("right", 1), verdict("wrong", 2), verdict("right", 4))).toEqual([3]);
  });

  it("does not count a try which was broken off, nor a note whose key was shown", () => {
    const times = new Times();
    for (const at of [1, 2, 3]) times.hear(verdict("right", at));
    times.end(false);
    // A break of ten minutes.
    for (const at of [603, 605]) times.hear(verdict("right", at));
    times.skip();
    times.hear(verdict("right", 606));
    times.end(true);
    expect(times.state.times).toEqual([2]);
    expect(times.pace).toBeUndefined();
  });

  it("begins anew if one plays on something else, and never compares the two", () => {
    const times = new Times({ on: "microphone", times: Array(30).fill(3) });
    times.hear(verdict("right", 1, "screen"));
    times.hear(verdict("right", 2, "computer keys"));
    times.end(true);
    expect(times.state).toEqual({ on: "keys", times: [1] });
  });

  it("is told when all is won, before it is compared the next time", () => {
    const added: number[] = [];
    const shelf: PaceShelf = { earlier: () => 3, add: (_, seconds) => void added.push(seconds) };
    const book = new PaceBook();
    book.open(shelf);
    const drawn = new DrawnNotes({ ...mixedTonesOf(SAILOR, book), random: randomNumbers(2) });
    let at = 0;
    while (drawn.step.do === "ask") {
      expect(added).toEqual([]);
      at = chase(drawn, at + 30, (_, index) => (index === 4 ? 9 : 2));
    }
    expect(book.compared).toEqual({ today: 2, earlier: 3 });
    expect(added).toEqual([2]);
  });

  it("is mostly the same for a child which reads equally well on both days", () => {
    const random = randomNumbers(1);
    const normal = () => Math.sqrt(-2 * Math.log(1 - random())) * Math.cos(2 * Math.PI * random());
    // Some notes take twice as long as others.
    const day = () => median(Array.from({ length: 42 }, () => 2 * Math.exp(0.4 * normal())));
    const games = 2000;
    let same = 0;
    for (let i = 0; i < games; i++) {
      const { today, earlier } = runsOf({ today: day(), earlier: day() });
      if (today === earlier) same++;
    }
    expect(same / games).toBeGreaterThan(0.85);
  });
});

describe("the geese at the end", () => {
  it("shows the faster one first, and hides nothing", () => {
    expect(runsOf({ today: 2 }).earlier).toBeUndefined();
    expect(runsOf(undefined).earlier).toBeUndefined();
    const faster = runsOf({ today: 2, earlier: 3 });
    expect(faster.earlier! / faster.today).toBeCloseTo(1.5);
    const slower = runsOf({ today: 3, earlier: 2 });
    expect(slower.today / slower.earlier!).toBeCloseTo(1.5);
    const same = runsOf({ today: 2 * (1 + 0.9 * SAME), earlier: 2 });
    expect(same.today).toBe(same.earlier);
    // Nobody waits for long, however slow it was.
    expect(runsOf({ today: 60, earlier: 1 }).today).toBeLessThan(3.5);
  });
});

describe("the pace of other days", () => {
  const pace = (day: string, seconds: number, on: Pace["on"] = "microphone"): Pace => ({ day: `2026-12-${day}`, on, seconds });

  it("keeps the first chase of each day, and only the last two days", () => {
    let paces: Pace[] = [];
    for (const one of [pace("01", 5), pace("02", 4), pace("02", 2), pace("03", 3)]) paces = withPace(paces, one);
    expect(paces).toEqual([pace("02", 4), pace("03", 3)]);
    // A clock which was wrong once does not block it.
    expect(withPace([pace("30", 1), pace("31", 1)], pace("04", 2))).toEqual([pace("04", 2)]);
  });

  it("compares with an earlier day, the same way to play, and rather the same level", () => {
    const levels = { "3-07": { paces: [pace("01", 5), pace("04", 1)] }, "3-08": { paces: [pace("03", 3), pace("03", 2, "keys")] }, "4-01": { paces: [pace("03", 9)] } };
    const at = (level: string, on: Pace["on"], day: string) => earlierPace(levels, level, on, `2026-12-${day}`);
    expect(at("3-07", "microphone", "04")).toBe(5);
    expect(at("3-09", "microphone", "04")).toBe(3);
    expect(at("3-09", "keys", "04")).toBe(2);
    expect(at("3-09", "midi", "04")).toBeUndefined();
    expect(at("4-02", "microphone", "03")).toBeUndefined();
    expect(at("5-01", "microphone", "09")).toBeUndefined();
  });

  it("merges two devices in any order", () => {
    const sets = [[pace("01", 5), pace("02", 2)], [pace("02", 3), pace("03", 1, "keys")], [pace("04", 4)], []];
    for (const a of sets) for (const b of sets) {
      expect(mergePaces(a, b)).toEqual(mergePaces(b, a));
      expect(mergePaces(mergePaces(a, b), b)).toEqual(mergePaces(a, b));
      for (const c of sets) expect(mergePaces(mergePaces(a, b), c)).toEqual(mergePaces(a, mergePaces(b, c)));
    }
    expect(mergePaces(sets[0], sets[1])).toContainEqual(pace("02", 3));
  });

  it("comes through the storage and the backup, and nonsense does not", () => {
    const kept = new Map<string, string>();
    const storage = { getItem: (name: string) => kept.get(name) ?? null, setItem: (name: string, value: string) => void kept.set(name, value), removeItem: (name: string) => void kept.delete(name) };
    const store = new ProgressStore(storage, () => Date.UTC(2026, 11, 5));
    let today = "2026-12-04";
    const shelf = keepingOf(store, "3-07", "eye", "goosechase", () => today).paces;
    expect(shelf.earlier("midi")).toBeUndefined();
    shelf.add("midi", 2.5);
    expect(shelf.earlier("midi")).toBeUndefined();
    today = "2026-12-05";
    expect(keepingOf(new ProgressStore(storage), "3-07", "eye", "goosechase", () => today).paces.earlier("midi")).toBe(2.5);
    const backup = readBackup(writeBackup(store.children, Date.UTC(2026, 11, 5)), Date.UTC(2026, 11, 6));
    if (typeof backup === "string") throw new Error(backup);
    expect(backup.isWhole).toBe(true);
    expect(backup.children[0].levels["3-07"].paces).toEqual([pace("04", 2.5, "midi")]);
    const other: Session = { ...backup.children[0], levels: { "3-07": { stars: {}, done: {}, begun: {}, paces: [pace("05", 2, "midi")] } } };
    expect(mergeChildren(backup.children, [other])[0].levels["3-07"].paces).toHaveLength(2);
    expect(readPaces([1, null, { day: "x", on: "midi", seconds: 1 }, pace("01", -1), pace("01", NaN), { ...pace("01", 1), on: "drum" }, pace("02", 1)])).toEqual([pace("02", 1)]);
    expect(readPaces("no")).toEqual([]);
  });
});

describe("the robot in the chase", () => {
  const isAll = process.env.ROBOT_ALL !== undefined;
  const SOME = ["3-07", "3-09", "4-02", "4-08", "5-02", "5-06"];
  const played = songs.filter(({ file }) => isAll || SOME.some((name) => file.includes(`/${name}`)));
  const play = (robot: Robot, song: (typeof songs)[number], minutes = 60) => playLevel(robot, 1, { song, only: "eye", won: ["listen", "ear"], games: { eye: "goosechase" }, minutes });

  it("finds it in its first level", () => {
    expect(gamesIn("eye", SAILOR, "piano")[0]).toBe("goosechase");
    expect(gamesIn("eye", all[0], "piano")).not.toContain("goosechase");
  });

  it.each(played.map((song) => [song.file, song] as const))("%s: comes to the end without a mistake, on each kind of keys", (_, song) => {
    for (const robot of [PERFECT, BY_KEYS, BY_MIDI, HESITATES]) {
      const { problems, done, sittings, help } = play(robot, song);
      expect(problems, robot.name).toEqual([]);
      expect(done).toContain("eye");
      expect(sittings.reduce((sum, { mistakes }) => sum + mistakes, 0)).toBe(0);
      expect(help.keys).toBe(0);
    }
  });

  it.each(played.map((song) => [song.file, song] as const))("%s: comes to the end with mistakes, and with unheard tones", (_, song) => {
    for (const robot of [WRONG_KEYS, ERRS_BY_MIDI, HARDLY_HEARD]) {
      const { problems, done } = play(robot, song, 120);
      expect(problems, robot.name).toEqual([]);
      expect(done, robot.name).toContain("eye");
    }
  });

  it("gives up and comes back at the same place, also with its times", () => {
    const { problems, done } = playLevel(GIVES_UP, 1, { song: SAILOR, won: ["listen", "ear"], games: { eye: "goosechase" }, minutes: 600 });
    expect(problems).toEqual([]);
    expect(done).toContain("eye");
  });

  it("is not won by nonsense", () => {
    for (const robot of NONSENSE) expect(play(robot, SAILOR, 10).done, robot.name).not.toContain("eye");
  });
});
