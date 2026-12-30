import { describe, expect, it } from "vitest";
import { rulesOf } from "../src/game/rules.ts";
import { Follower } from "../src/games/following.ts";
import type { Expected } from "../src/judge/passage.ts";
import { passageOf } from "../src/judge/passage.ts";
import { bandOf } from "../src/music/band.ts";
import { songOf } from "../src/music/ownsong.ts";
import { LEVELS, loadSong } from "../src/music/songs.ts";
import { CLUE_PICTURES } from "../src/notebook/cluepictures.ts";
import { CLUES, cluesIn, countIn, isFound, isSongWon } from "../src/notebook/notebook.ts";
import type { Child } from "../src/progress/levels.ts";
import { mergeChild } from "../src/progress/merge.ts";
import { hasHeart, mergeSongs, MOST_HEARTS, MOST_SONGS, type OwnSong } from "../src/progress/ownsongs.ts";
import { PLAN } from "../src/progress/plan.ts";
import { type LevelProgress, nameOfLevel, ProgressStore, readProgress, type Session } from "../src/progress/store.ts";
import type { StopName } from "../src/progress/sublevels.ts";

const DAY = "2026-12-29";
const ALL = LEVELS.map(({ world, level }) => nameOfLevel(world, level));
const level = (...done: StopName[]): LevelProgress => ({ stars: {}, done: Object.fromEntries(done.map((name) => [name, DAY])), begun: {} });
const WON = level("listen", "ear", "eye", "beat", "phrases", "concert");
const upTo = (last: string): Child => ({ levels: Object.fromEntries(ALL.filter((name) => name <= last).map((name) => [name, WON])) });
const found = (child: Child) => CLUES.filter((clue) => isFound(child, clue)).map(({ name }) => name);
const won = (child: Child) => ALL.filter((name) => isSongWon(child, name));

describe("what is in the notebook", () => {
  it("is nothing for a new child, and all when all is won", () => {
    expect([found({ levels: {} }), won({ levels: {} }), countIn({ levels: {} }, ALL)]).toEqual([[], [], 0]);
    const all = upTo("5-10");
    expect(found(all)).toEqual(CLUES.map(({ name }) => name));
    expect(won(all)).toEqual(ALL);
    expect(countIn(all, ALL)).toBe(ALL.length + CLUES.length);
  });

  it("has two clues for each world, each from the case or adventure which is new there, in the order of the levels", () => {
    for (const world of [1, 2, 3, 4, 5]) expect(cluesIn(world).length).toBe(2);
    for (const { level: at, game } of CLUES) expect(PLAN[game].from).toBe(at);
    expect(CLUES.map(({ level: at }) => at)).toEqual(CLUES.map(({ level: at }) => at).sort());
    expect(Object.keys(CLUE_PICTURES).sort()).toEqual(CLUES.map(({ name }) => name).sort());
  });

  it("follows from what was won, also in the midst of world 2", () => {
    expect(found(upTo("2-05"))).toEqual(["feather", "gone"]);
    expect(found({ levels: { "1-05": level("listen", "ear") } })).toEqual(["feather"]);
  });

  it("tells the end of an adventure only to who has seen it", () => {
    for (const clue of CLUES.filter(({ level: at }) => at.endsWith("-10"))) {
      expect(isFound({ levels: { [clue.level]: { ...level("listen", "ear", "eye", "beat", "phrases"), stars: { notes: DAY } } } }, clue)).toBe(false);
      expect(isFound({ levels: { [clue.level]: WON } }, clue)).toBe(true);
    }
  });

  it("gives who only claps the songs, and the clues of the cases", () => {
    const claps: Child = { levels: Object.fromEntries(ALL.map((name) => [name, level("listen", "beat")])) };
    expect(won(claps)).toEqual(ALL);
    expect(found(claps)).toEqual(CLUES.filter(({ level: at }) => !at.endsWith("-10")).map(({ name }) => name));
  });
});

const own = (made: number, heart?: OwnSong["heart"]): OwnSong => ({ made, level: "1-08", sharps: 0, beatsPerBar: 4, tempo: 80, question: [{ key: 60, start: 0, length: 4 }], answer: [{ key: 40 + (made % 42), start: made % 8, length: 1 }], ...(heart === undefined ? {} : { heart }) });
const LOVED = { on: true, changed: 100 };
const madeOf = (songs: readonly OwnSong[]) => songs.map(({ made }) => made);

function storeWith(songs: readonly OwnSong[]) {
  const kept = new Map<string, string>();
  let now = 1000;
  const storage = { getItem: (key: string) => kept.get(key) ?? null, setItem: (key: string, value: string) => void kept.set(key, value), removeItem: (key: string) => void kept.delete(key) };
  const store = new ProgressStore(storage, () => ++now);
  store.change((session) => void (session.songs = [...songs]));
  return { store, kept };
}

describe("the heart of an own song", () => {
  const twelve = Array.from({ length: MOST_SONGS }, (_, i) => own(i + 1));

  it("keeps it from making room", () => {
    const { store } = storeWith(twelve);
    expect(store.setHeart(store.session.songs![0], true)).toBe(true);
    const { made: _made, ...next } = own(20);
    store.addSong(next);
    const songs = store.session.songs!;
    expect(songs.length).toBe(MOST_SONGS);
    expect(madeOf(songs).slice(0, 2)).toEqual([1, 3]);
  });

  it("can be given to all but one, so that the next song has a place, and be taken away", () => {
    const { store } = storeWith(twelve);
    const gave = twelve.map((song) => store.setHeart(song, true));
    expect(gave).toEqual([...Array<boolean>(MOST_HEARTS).fill(true), false]);
    for (const key of [20, 21]) {
      const { made: _made, ...next } = own(key);
      store.addSong(next);
      expect(store.session.songs!.filter(hasHeart).map(({ made }) => made)).toEqual(madeOf(twelve.slice(0, -1)));
      expect(store.session.songs!.at(-1)!.answer).toEqual(next.answer);
      expect(store.session.songs!.length).toBe(MOST_SONGS);
    }
    expect(store.setHeart(twelve[0], false)).toBe(true);
    expect(store.session.songs!.filter(hasHeart).length).toBe(MOST_HEARTS - 1);
  });

  it("does not count as playing, and stays when the same song is made again", () => {
    const { store, kept } = storeWith([own(1)]);
    const { played } = store.session;
    store.setHeart(own(1), true);
    expect(store.session.played).toBe(played);
    const { made: _made, ...same } = own(1);
    store.addSong(same);
    expect(store.session.songs!.map(hasHeart)).toEqual([true]);
    expect(readProgress(JSON.parse(kept.get("piano-fox")!))!.sessions[0].songs).toEqual(store.session.songs);
  });

  it("merges between two devices: what was changed later counts, and no heart is lost", () => {
    const session = (songs: OwnSong[]): Session => ({ id: "a", created: 1, updated: 2, levels: {}, songs });
    const both = (a: OwnSong[], b: OwnSong[]) => {
      const songs = mergeChild(session(a), session(b)).songs!;
      expect(mergeChild(session(b), session(a)).songs).toEqual(songs);
      expect(mergeSongs(songs, a)).toEqual(songs);
      return songs;
    };
    expect(both([own(1, LOVED)], [own(1)])).toEqual([own(1, LOVED)]);
    expect(both([own(1, LOVED)], [own(1, { on: false, changed: 101 })])).toEqual([own(1, { on: false, changed: 101 })]);
    expect(both([own(1, LOVED)], [own(1, { on: false, changed: 100 })])).toEqual([own(1, LOVED)]);
    const [mine, theirs] = [Array.from({ length: 11 }, (_, i) => own(i + 1, LOVED)), Array.from({ length: 11 }, (_, i) => own(i + 21, LOVED))];
    expect(madeOf(both([...mine, own(12)], [...theirs, own(32)]))).toEqual([...madeOf(mine), ...madeOf(theirs), 32]);
  });
});

describe("the hearts on three devices", () => {
  it("are never lost, in whatever order they meet, and which side is which makes no difference", () => {
    let state = 7;
    const random = () => (state = (state * 48271) % 2147483647) / 2147483647;
    const some = () => Array.from({ length: Math.floor(15 * random()) }, () => own(1 + Math.floor(30 * random()), random() < 0.6 ? { on: random() < 0.6, changed: Math.floor(9 * random()) } : undefined));
    for (let i = 0; i < 2000; i++) {
      const [a, b, c] = [some(), some(), some()].map((songs) => mergeSongs(songs, []));
      expect(mergeSongs(a, b)).toEqual(mergeSongs(b, a));
      const latest = new Map<number, NonNullable<OwnSong["heart"]>>();
      for (const { made, heart } of [...a, ...b, ...c]) {
        const known = latest.get(made);
        if (heart !== undefined && (known === undefined || heart.changed > known.changed || (heart.changed === known.changed && heart.on))) latest.set(made, heart);
      }
      const loved = [...latest].filter(([, { on }]) => on).map(([made]) => made);
      for (const all of [mergeSongs(mergeSongs(a, b), c), mergeSongs(a, mergeSongs(b, c))]) expect(all.filter(hasHeart).map(({ made }) => made)).toEqual(expect.arrayContaining(loved));
    }
  });
});

const songs = new Map(await Promise.all(LEVELS.map(async ({ world, level: one }) => [nameOfLevel(world, one), await loadSong(world, one)] as const)));
const keysOf = ({ keys }: Expected) => (keys === "clap" ? [] : keys);

describe("playing freely", () => {
  /** Plays these notes one second after the other. */
  function play(follower: Follower, strokes: readonly (readonly number[])[], from = 0): (number | undefined)[] {
    return strokes.map((keys, i) => {
      const at = keys.map((key) => follower.play(key, from + i));
      return at.at(-1)?.index;
    });
  }

  it("goes along with each song from its first note to its last one, and begins again", () => {
    for (const [name, song] of songs) {
      const { notes } = passageOf(song, song.phrases);
      const follower = new Follower(notes);
      const strokes = notes.map(keysOf);
      expect(play(follower, [...strokes, strokes[0]]), name).toEqual([...notes.map(({ index }) => index), 0]);
    }
  });

  const [first] = songs.values();
  const { notes } = passageOf(first, first.phrases);

  it("says nothing to other keys, and does not lose its place", () => {
    const follower = new Follower(notes);
    expect(follower.play(keysOf(notes[0])[0], 0)?.index).toBe(0);
    for (const [i, key] of [97, 98, 99].entries()) expect(follower.play(key, i + 1)).toBeUndefined();
    expect(follower.last?.index).toBe(0);
    expect(follower.play(keysOf(notes[1])[0], 5)?.index).toBe(1);
  });

  it("finds back when a note was left out or not heard", () => {
    const scale = [60, 62, 64, 65, 67, 69, 71, 72].map((key, index): Expected => ({ index, keys: [key], start: index, length: 1, notes: [], phrase: 0 }));
    const follower = new Follower(scale);
    expect(play(follower, [[60], [64], [65], [67]])).toEqual([0, undefined, 3, 4]);
    // And if the child begins somewhere before.
    expect(play(follower, [[62], [64], [65]], 10)).toEqual([undefined, undefined, 3]);
  });

  it("needs not all of a chord, in whatever order", () => {
    const chords = [[60, 64, 67], [59, 62], [60]].map((keys, index): Expected => ({ index, keys, start: index, length: 1, notes: [], phrase: 0 }));
    const follower = new Follower(chords);
    expect([follower.play(67, 0)?.index, follower.play(60, 0.4)?.index, follower.play(62, 1)?.index, follower.play(60, 2)?.index]).toEqual([0, 0, 1, 2]);
  });

  it("has rules which judge nothing, for each song and for the own ones", () => {
    for (const song of [...songs.values(), songOf(own(3))]) {
      const rules = rulesOf({ kind: "free", song });
      expect(rules.next).toMatchObject({ do: "free", wins: false });
      expect(("passage" in rules.next ? rules.next.passage.notes.length : 0)).toBeGreaterThan(0);
      // Heard once, with the band.
      const heard = rulesOf({ kind: "listen", song }, { heard: 2 });
      expect(heard.next).toMatchObject({ do: "hear", progress: { won: 2, of: 3 } });
      expect(bandOf(passageOf(song, song.phrases), song.written.sharps).length).toBeGreaterThan(0);
    }
  });
});
