// The band which plays along with the child in the concert: what it plays, when, and that it is silent as soon as the music stops.

import { describe, expect, it } from "vitest";
import { Frame } from "../src/game/frame.ts";
import type { Part } from "../src/game/rules.ts";
import { rulesOf } from "../src/game/rules.ts";
import type { Source } from "../src/input/played.ts";
import { Beat } from "../src/judge/beat.ts";
import { Count } from "../src/judge/count.ts";
import { passageOf } from "../src/judge/passage.ts";
import { Timekeeper } from "../src/judge/timekeeper.ts";
import type { News, NoteVerdict } from "../src/judge/try.ts";
import { accompanimentIn, accompanimentOf, type BandNote } from "../src/music/band.ts";
import { loadSong } from "../src/music/songs.ts";
import type { Song } from "../src/music/song.ts";
import { Accompanist } from "../src/sound/accompanist.ts";
import { Air } from "../src/sound/air.ts";
import { isBandOn, setBandOn } from "../src/sound/bandsetting.ts";
import { isSounded } from "../src/sound/strike.ts";
import { AHEAD } from "../src/sound/ticker.ts";
import { SONGS, TWO_HANDS } from "./game.ts";

const SONG = SONGS["Hot Cross Buns"];
const ALL: Readonly<Record<string, Song>> = {
  ...SONGS, TWO_HANDS,
  ...Object.fromEntries(await Promise.all([[1, 10], [2, 1], [3, 1], [3, 9], [5, 1], [5, 6], [5, 10]].map(async ([world, level]) => [`${world}-${level}`, await loadSong(world, level)] as const))),
};
const STEP = 1 / 60;

describe("what the band plays along", () => {
  it("is never a key which the child has at the same time, nor a semitone beside it, in any song", () => {
    for (const [name, song] of Object.entries(ALL)) {
      const whole = passageOf(song, song.phrases);
      const band = accompanimentOf(whole, song.written.sharps);
      expect(band.length, name).toBeGreaterThan(0);
      for (const { voice, key, start, length } of band) {
        expect(["bass", "chord"]).toContain(voice);
        expect(isSounded(key)).toBe(true);
        expect(start).toBeGreaterThanOrEqual(whole.upbeat);
        expect(start + length).toBeLessThanOrEqual(whole.length + 1e-6);
        const together = whole.notes.flatMap((note) => note.notes.filter((one) => note.start < start + length - 1e-6 && note.start + one.length > start + 1e-6)).map((one) => Math.abs(one.key - key));
        expect(together.some((far) => far === 0 || far % 12 === 1 || far % 12 === 11), `${name}, beat ${start}`).toBe(false);
      }
    }
  });

  it("leaves the bass to the left hand, and goes above its tune", () => {
    const song = ALL["2-1"];
    const band = accompanimentOf(passageOf(song, song.phrases), song.written.sharps);
    expect(band.every(({ voice, key }) => voice === "chord" && key >= 64)).toBe(true);
  });

  it("is the same music when the child goes on from a later phrase", () => {
    const song = ALL["1-10"];
    const whole = passageOf(song, song.phrases);
    const band = accompanimentOf(whole, song.written.sharps);
    expect(accompanimentIn(band, whole, whole)).toEqual(band);
    const part = passageOf(song, song.phrases.slice(2));
    const from = whole.length - part.length;
    const rest = accompanimentIn(band, whole, part);
    expect(rest.map(({ key, start }) => [key, start + from])).toEqual(band.filter(({ start }) => start >= from).map(({ key, start }) => [key, start]));
  });

  it("is only there where all is played as written, and only in the concert", () => {
    expect((rulesOf({ kind: "concert", song: SONG }).next as Part).along?.length).toBeGreaterThan(0);
    expect((rulesOf({ kind: "song", song: SONG }).next as Part).along).toBeUndefined();
    expect((rulesOf({ kind: "concert", song: SONG }, { mistakes: 3, stage: "slower" }).next as Part).along).toBeUndefined();
  });
});

function played() {
  const all: { notes: readonly BandNote[]; seconds: number; told: number; stoppedAt?: number }[] = [];
  let now = 0;
  const band = new Accompanist((notes, seconds) => {
    const one: (typeof all)[number] = { notes, seconds, told: now };
    all.push(one);
    return { stop: () => void (one.stoppedAt ??= now) };
  });
  return {
    all, band,
    run(until: number) {
      for (; now < until; now += STEP) band.update(now);
    },
  };
}
const NOTES: BandNote[] = [{ voice: "bass", key: 48, start: 0, length: 1 }, { voice: "chord", key: 52, start: 1, length: 0.6 }, { voice: "chord", key: 55, start: 1, length: 0.6 }, { voice: "chord", key: 55, start: 2, length: 0.6 }];
const passage = passageOf(SONG, SONG.phrases);
const beatNews = (start: number, from = -4): News => ({ what: "beat", beat: new Beat(start, 60), from, countIn: from < 0 ? 4 : 0, count: new Count(passage, 60), waits: true });
const verdict = (index: number, result: NoteVerdict["result"]): News => ({ what: "verdict", verdict: { result, note: passage.notes[index], played: [], seconds: 0 } });
const END: News = { what: "end", ending: { won: false, verdicts: [], mistakes: [], open: [], played: [], until: 0 } };

describe("the accompanist", () => {
  it("is silent in the count-in, starts exactly with the beat, and is planned only a little ahead", () => {
    const { all, band, run } = played();
    band.begin(NOTES, 3);
    band.hear(beatNews(4));
    run(8);
    expect(all.map(({ seconds, notes }) => [seconds, notes.length])).toEqual([[4, 1], [5, 2], [6, 1]]);
    for (const { seconds, told } of all) expect(seconds - told).toBeLessThanOrEqual(AHEAD);
    expect(all.every(({ stoppedAt }) => stoppedAt === undefined)).toBe(true);
  });

  it("is silent at once when the music stops, also what was already planned", () => {
    const { all, band, run } = played();
    band.begin(NOTES, 3);
    band.hear(beatNews(4));
    run(4.9);
    band.hear(verdict(0, "wrong"));
    band.hear(END);
    run(9);
    expect(all.map(({ seconds }) => seconds)).toEqual([4, 5]);
    for (const { stoppedAt } of all) expect(stoppedAt).toBeCloseTo(4.9, 1);
  });

  it("waits with the beat, and goes on with it", () => {
    const { all, band, run } = played();
    band.begin(NOTES, 3);
    band.hear(beatNews(4));
    run(4.9);
    band.hear({ what: "wait", note: passage.notes[1] });
    run(6.3);
    // Its strike was a moment ago.
    band.hear(beatNews(5.25, 1));
    run(9);
    expect(all.filter(({ stoppedAt }) => stoppedAt === undefined).map(({ seconds }) => seconds)).toEqual([4, 7.25]);
  });

  it("finishes the last bar when the last note was right, but not when it was wrong", () => {
    for (const result of ["right", "wrong"] as const) {
      const { all, band, run } = played();
      band.begin(NOTES, 1);
      band.hear(beatNews(4));
      run(4.05);
      band.hear(verdict(0, result));
      band.hear(END);
      run(9);
      expect(all.filter(({ stoppedAt }) => stoppedAt === undefined).length).toBe(result === "right" ? 3 : 0);
    }
  });

  it("leaves out what a page which hung would play too late", () => {
    const { all, band, run } = played();
    band.begin(NOTES, 3);
    band.hear(beatNews(4));
    run(3.5);
    band.update(4.99);
    expect(all).toEqual([]);
    band.update(5.8);
    expect(all.map(({ seconds }) => seconds)).toEqual([6]);
  });

  it("can be switched off, and the device keeps it", () => {
    const { all, band, run } = played();
    band.isOn = false;
    band.begin(NOTES, 3);
    band.hear(beatNews(4));
    run(8);
    expect(all).toEqual([]);
    const kept = new Map<string, string>();
    const storage = { getItem: (key: string) => kept.get(key) ?? null, setItem: (key: string, value: string) => void kept.set(key, value), removeItem: (key: string) => void kept.delete(key) };
    expect(isBandOn(storage)).toBe(true);
    setBandOn(storage, false);
    expect(isBandOn(storage)).toBe(false);
  });
});

/** The whole concert by a child on the keys: `wrong` and `missing` are the numbers of the questions with a beat. */
function concert(song: Song, { source = "computer keys" as Source, wrong = [] as number[], missing = [] as number[], late = 0, pauseAt = undefined as number | undefined } = {}) {
  const clock = { currentTime: 0, state: "running" as AudioContextState, outputLatency: 0 };
  const rules = rulesOf({ kind: "concert", song, encore: true });
  const along: { seconds: number; start: number; stoppedAt?: number }[] = [];
  const own: number[] = [];
  const stops: { at: number; why: string }[] = [];
  const tries: { start: number; from: number; band: number }[] = [];
  let coming: { key: number; at: number }[] = [];
  let asks = 0;
  const band = new Accompanist((notes, seconds) => {
    const one: (typeof along)[number] = { seconds, start: notes[0].start };
    along.push(one);
    return { stop: () => void (one.stoppedAt ??= clock.currentTime) };
  });
  const changes: string[] = [];
  const frame: Frame = new Frame({
    rules, keeper: new Timekeeper(), now: () => clock.currentTime,
    air: new Air(clock, () => () => {}, { onDeaf() {}, onTick() {}, onTicking() {} }),
    along: { band, soundsKeys: source !== "midi" },
    games: [{
      begin: () => void (coming = []),
      hear(event) {
        if (event.what === "beat") tries.push({ start: event.beat.start, from: event.countIn, band: 0 });
        if (event.what !== "ask") return;
        const at = (event.due ?? clock.currentTime + 0.5) + late;
        const n = event.due === undefined ? -1 : asks++;
        if (missing.includes(n)) return;
        for (const key of event.note.keys as number[]) coming.push({ key: key + (wrong.includes(n) ? 6 : 0), at });
      },
      over(change, ending) {
        if (change !== "all won" && change !== "heard") stops.push({ at: clock.currentTime, why: ending.mistakes[0]?.result ?? String(change) });
        return 3;
      },
    }],
    sound({ notes, length }, beat, encore) {
      if (encore === undefined) own.push(...(notes[0].keys as number[]));
      const one = { start: beat.start, end: beat.secondsAt(length), stop: () => void (one.end = clock.currentTime) };
      return one;
    },
    onChange: (change) => changes.push(change),
  });
  frame.start();
  for (let isPaused = false; clock.currentTime < 400 && frame.status.is !== "done"; ) {
    clock.currentTime += STEP;
    if (!isPaused && pauseAt !== undefined && clock.currentTime > pauseAt) {
      isPaused = true;
      frame.pause();
      const sounding = along.filter(({ seconds, stoppedAt }) => seconds > pauseAt && stoppedAt === undefined).length;
      expect(sounding).toBe(0);
      clock.currentTime += 5;
      frame.resume();
    }
    for (const { key, at } of coming.filter((one) => one.at <= clock.currentTime)) frame.add({ what: key, seconds: at, certainty: 1, source });
    coming = coming.filter(({ at }) => at > clock.currentTime);
    frame.update();
  }
  return { along, own, stops, tries, changes, isDone: frame.status.is === "done" };
}

describe("the concert with the band", () => {
  it("plays every note of it, each at its beat, in songs of all worlds", () => {
    for (const [name, song] of Object.entries(ALL)) {
      if (new Set(song.phrases.map(({ tempo }) => tempo.song)).size > 1) continue;
      const { along, own, tries, stops, isDone } = concert(song);
      expect([name, isDone, stops]).toEqual([name, true, []]);
      const whole = passageOf(song, song.phrases);
      const wanted = new Set(accompanimentOf(whole, song.written.sharps).map(({ start }) => start));
      expect(along.map(({ start }) => start), name).toEqual([...wanted]);
      expect(tries.length).toBe(1);
      // All which the child strikes sounds, also each key of a chord.
      expect([...own].sort(), name).toEqual(whole.notes.flatMap((note) => note.keys as number[]).sort());
      const beat = 60 / song.phrases[0].tempo.song;
      for (const { seconds, start } of along) expect(seconds).toBeCloseTo(tries[0].start + start * beat, 6);
    }
  });

  it("never goes on after a mistake, and comes back with the next try at full tempo", () => {
    for (const plan of [{ wrong: [8] }, { missing: [8] }, { missing: [0] }]) {
      const { along, stops, isDone } = concert(SONG, plan);
      expect(isDone).toBe(true);
      expect(stops[0].why).toBe(plan.wrong === undefined ? "missing" : "wrong");
      const [{ at }] = stops;
      // What began before is stopped, and nothing begins until the next try.
      for (const one of along.filter(({ seconds }) => seconds <= at + AHEAD)) if (one.seconds > at) expect(one.stoppedAt).toBeCloseTo(at, 1);
      const again = along.filter(({ seconds, stoppedAt }) => seconds > at && stoppedAt === undefined);
      expect(again[0].seconds).toBeGreaterThan(at + 3);
    }
  });

  it("does not come one more beat after a note which is missing", () => {
    // The first note is left out: at most the bass on it was heard.
    const { along, stops } = concert(SONG, { missing: [0] });
    expect(along.filter(({ seconds }) => seconds <= stops[0].at).length).toBe(1);
  });

  it("is silent in a pause, and begins anew after it", () => {
    const { isDone, changes } = concert(SONG, { pauseAt: 9 });
    expect(isDone).toBe(true);
    expect(changes).toContain("stopped");
  });

  it("lets the keys of the computer sound, but a digital piano sounds by itself", () => {
    const keys = passageOf(SONG, SONG.phrases).notes.flatMap((note) => note.keys as number[]);
    expect(concert(SONG).own).toEqual(keys);
    expect(concert(SONG, { source: "midi" }).own).toEqual([]);
    // Also the wrong one.
    expect(concert(SONG, { wrong: [3] }).own[3]).toBe(keys[3] + 6);
  });
});
