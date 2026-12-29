// "Listen" and the concert without a browser: what sounds, what the child gets back after a mistake, the band, and the stars.

import { describe, expect, it } from "vitest";
import { Frame, type Status } from "../src/game/frame.ts";
import type { GameEvent } from "../src/game/game.ts";
import { type Part, type RulesChoice, rulesOf } from "../src/game/rules.ts";
import { dayOf, type Performance, PerformanceWatcher, starCount, type Stars, starsAfter } from "../src/game/stars.ts";
import { FRIEND_COUNT, friendsAfter, hopAt } from "../src/games/friends.ts";
import { isBeside } from "../src/games/therun.ts";
import type { Source } from "../src/input/played.ts";
import { passageOf } from "../src/judge/passage.ts";
import type { RepetitionState } from "../src/judge/repetition.ts";
import { Timekeeper } from "../src/judge/timekeeper.ts";
import { type BandNote, bandOf } from "../src/music/band.ts";
import { Air } from "../src/sound/air.ts";
import { isSounded } from "../src/sound/strike.ts";
import { SONGS } from "./game.ts";

const SONG = SONGS["Hot Cross Buns"];
const COUNT = SONG.phrases.length;

/** `wrong`: at which questions with a beat, counted from 0, another key is struck. */
function open(choice: RulesChoice & { kind: "listen" | "concert" | "song" }, { wrong = [] as number[], source = "microphone" as Source, state = undefined as unknown, watched = undefined as unknown, heardUntil = undefined as number | undefined } = {}) {
  const clock = { currentTime: 0, state: "running" as AudioContextState, outputLatency: 0 };
  const parts: Part[] = [];
  const events: GameEvent[] = [];
  const changes: string[] = [];
  const sounded: { from: number; band?: readonly BandNote[] }[] = [];
  const statuses: Status["is"][] = [];
  const won: Performance[] = [];
  let coming: { key: number; at: number }[] = [];
  let asks = 0;
  const rules = rulesOf(choice, state);
  const watcher = choice.kind === "listen" ? undefined : new PerformanceWatcher(choice.kind, choice.song, watched);
  const air = new Air(clock, () => () => {}, { onDeaf() {}, onTick() {}, onTicking() {} });
  const frame = new Frame({
    rules, air,
    keeper: new Timekeeper(),
    now: () => clock.currentTime,
    games: [
      {
        begin(part) {
          parts.push(part);
          coming = [];
        },
        hear(event) {
          events.push(event);
          if (event.what !== "ask") return;
          const isWrong = event.due !== undefined && wrong.includes(asks);
          if (event.due !== undefined) asks++;
          coming.push({ key: (event.note.keys as number[])[0] + (isWrong ? 6 : 0), at: event.due ?? clock.currentTime + 0.5 });
        },
      },
      ...(watcher === undefined ? [] : [watcher]),
    ],
    sound({ notes, length }, beat, band) {
      expect(notes.length).toBeGreaterThan(0);
      const one = { start: beat.start, end: beat.secondsAt(length), stop: () => void (one.end = clock.currentTime) };
      sounded.push({ from: beat.start, band });
      return one;
    },
    written: choice.song.written,
    onStatus: ({ is }) => statuses.push(is),
    onChange(change) {
      changes.push(change);
      if (change === "all won" && watcher !== undefined) won.push(watcher.resultOf((rules.state as RepetitionState).finished));
    },
  });
  if (heardUntil !== undefined) frame.setHeardUntil(heardUntil);
  frame.start();
  return {
    frame, rules, parts, events, changes, sounded, statuses, won, clock, watcher,
    run(seconds: number, isOver = () => false) {
      const until = clock.currentTime + seconds;
      while (clock.currentTime < until && !isOver()) {
        clock.currentTime += 1 / 60;
        const now = coming.filter(({ at }) => at <= clock.currentTime);
        coming = coming.filter((one) => !now.includes(one));
        for (const { key, at } of now) frame.add({ what: key, seconds: at, certainty: 1, source });
        frame.update();
        // The hearing keeps up, if there is any; or it stays where it was.
      }
    },
  };
}

describe("Listen", () => {
  it("plays the whole song three times, the last time with the band and at its own tempo, and judges nothing", () => {
    const one = open({ kind: "listen", song: SONG });
    // Whatever is played.
    for (let i = 0; i < 100; i++) one.frame.add({ what: 60 + i, seconds: i / 2, certainty: 1, source: "computer keys" });
    one.run(200, () => one.frame.status.is === "done");
    expect(one.changes).toEqual(["heard", "heard", "all won"]);
    expect(one.parts.map(({ do: what, tempo }) => [what, tempo])).toEqual([["hear", 80], ["hear", 80], ["hear", 108]]);
    expect(one.parts.every(({ passage }) => passage.notes.length === 17)).toBe(true);
    expect(one.sounded.map(({ band }) => band !== undefined)).toEqual([false, false, true]);
    expect(new Set(one.events.map(({ what }) => what))).toEqual(new Set(["at", "sounds"]));
    expect(one.events.filter(({ what }) => what === "at").length).toBe(3 * 17);
  });

  it("begins the same time again after a pause, and goes on there when the page was closed", () => {
    const one = open({ kind: "listen", song: SONG });
    one.run(35);
    expect(one.parts.at(-1)?.progress).toEqual({ won: 1, of: 3 });
    one.frame.pause();
    one.frame.resume();
    expect(one.parts.at(-1)?.progress).toEqual({ won: 1, of: 3 });
    expect(one.sounded.length).toBe(3);
    const later = open({ kind: "listen", song: SONG }, { state: JSON.parse(JSON.stringify(one.rules.state)) });
    expect(later.parts[0].progress).toEqual({ won: 1, of: 3 });
    for (const state of [null, { heard: 9 }, { heard: "x" }, { heard: -1 }, 3]) expect(rulesOf({ kind: "listen", song: SONG }, state ?? undefined).next).toMatchObject({ do: "hear" });
  });
});

describe("the concert", () => {
  const concert = { kind: "concert", song: SONG, encore: true } as const;

  it("lets the band play only when all is won, and then ends", () => {
    const one = open(concert);
    one.run(200, () => one.frame.status.is === "done");
    expect(one.changes).toEqual(["phrase won", "phrase won", "phrase won", "all won", "heard"]);
    expect(one.parts.map(({ do: what }) => what)).toEqual(["play", "hear"]);
    const last = one.events.map(({ what }) => what).lastIndexOf("verdict");
    expect(one.events.findIndex(({ what }) => what === "sounds")).toBeGreaterThan(last);
    expect(one.sounded).toHaveLength(1);
    expect(one.won).toEqual([{ of: "concert", phrases: Array(COUNT).fill({ skipped: false, helped: false, onPiano: true }) }]);
  });

  it("goes on from the current phrase after a mistake, not from the beginning", () => {
    // In the third phrase, then once more at its start.
    const one = open(concert, { wrong: [8] });
    one.run(200, () => one.frame.status.is === "done");
    expect(one.parts.map(({ do: what, phrase }) => [what, phrase])).toEqual([["play", 0], ["find", 2], ["play", 2], ["hear", 0]]);
    expect(one.parts[2].passage.notes.length).toBe(8 + 3);
    // One mistake brings no help yet.
    expect(one.won[0].phrases.map(({ helped }) => helped)).toEqual([false, false, false, false]);
  });

  it("tells which phrase needed help", () => {
    const one = open(concert, { wrong: [3, 4, 5] });
    one.run(300, () => one.frame.status.is === "done");
    expect(one.frame.status.is).toBe("done");
    expect(one.won[0].phrases.map(({ helped }) => helped)).toEqual([false, true, false, false]);
  });

  it("does not wait for the hearing while the band plays", () => {
    const one = open(concert);
    one.run(200, () => one.parts.at(-1)?.do === "hear");
    one.frame.setHeardUntil(0);
    one.run(60, () => one.frame.status.is === "done");
    expect(one.statuses).not.toContain("late");
    expect(one.frame.status.is).toBe("done");
  });

  it("keeps the band for later if the child leaves before", () => {
    const one = open(concert);
    one.run(200, () => one.changes.includes("all won"));
    expect(one.won).toHaveLength(1);
    const later = open(concert, { state: JSON.parse(JSON.stringify(one.rules.state)) });
    expect(later.parts[0].do).toBe("hear");
    later.run(60, () => later.frame.status.is === "done");
    expect(later.changes).toEqual(["heard"]);
    const { state } = later.rules;
    expect(rulesOf(concert, state).next).toEqual({ do: "done" });
  });

  it("begins the band again after a pause", () => {
    const one = open(concert);
    one.run(200, () => one.parts.at(-1)?.do === "hear");
    one.run(4);
    one.frame.pause();
    one.frame.resume();
    one.run(60, () => one.frame.status.is === "done");
    expect(one.changes.slice(-2)).toEqual(["stopped", "heard"]);
  });

  it("gives no stars for the keys of the computer, but for the phrases which were then played on the piano", () => {
    const one = open(concert, { source: "computer keys" });
    one.run(200, () => one.frame.status.is === "done");
    expect(one.won[0].phrases.every(({ onPiano }) => !onPiano)).toBe(true);
    const digital = open(concert, { source: "midi" });
    digital.run(200, () => digital.frame.status.is === "done");
    expect(digital.won[0].phrases.every(({ onPiano }) => onPiano)).toBe(true);
    // Two phrases by finger, then the third one stops; the state goes on with a piano.
    const some = open(concert, { source: "screen", wrong: [8] });
    some.run(200, () => some.parts.length === 2);
    const later = open(concert, { state: some.rules.state, watched: JSON.parse(JSON.stringify(some.watcher?.state)) });
    later.run(200, () => later.frame.status.is === "done");
    expect(later.won[0].phrases.map(({ onPiano }) => onPiano)).toEqual([false, false, true, true]);
  });
});

describe("the stars", () => {
  const all = (of: Performance["of"], other: Partial<Performance["phrases"][number]> = {}): Performance => ({ of, phrases: [{ skipped: false, helped: false, onPiano: true }, { skipped: false, helped: false, onPiano: true, ...other }] });

  it("come one after the other, the third one on another day", () => {
    let stars: Stars = starsAfter({}, all("song", { helped: true }), "2026-12-29");
    expect(stars).toEqual({ notes: "2026-12-29" });
    stars = starsAfter(stars, all("concert", { helped: true }), "2026-12-29");
    expect(starCount(stars)).toBe(2);
    expect(starsAfter(stars, all("concert"), "2026-12-29")).toEqual(stars);
    expect(starsAfter(stars, all("concert", { helped: true }), "2026-12-30")).toEqual(stars);
    stars = starsAfter(stars, all("concert"), "2026-12-30");
    expect(stars).toEqual({ notes: "2026-12-29", beat: "2026-12-29", heart: "2026-12-30" });
    // The first day stays.
    expect(starsAfter(stars, all("concert"), "2027-01-05")).toEqual(stars);
  });

  it("are not for skipped phrases, nor for the keys of the computer; and the concert brings the first one, too", () => {
    for (const of of ["song", "concert"] as const) for (const other of [{ skipped: true }, { onPiano: false }]) expect(starsAfter({}, all(of, other), "2026-12-29")).toEqual({});
    expect(starsAfter({}, { of: "concert", phrases: [] }, "2026-12-29")).toEqual({});
    expect(starCount(starsAfter({}, all("concert"), "2026-12-29"))).toBe(2);
  });

  it("take the day of the child, not that of Greenwich", () => {
    expect(dayOf(new Date(2026, 0, 5, 0, 1))).toBe("2026-01-05");
    expect(dayOf(new Date(2026, 0, 5, 23, 59))).toBe("2026-01-05");
  });
});

describe("the band", () => {
  const passage = passageOf(SONG, SONG.phrases);
  const band = bandOf(passage, 0);
  const of = (voice: string) => band.filter((note) => note.voice === voice);

  it("plays home, fifth and home below E D C, and C and G below the middle", () => {
    expect(of("bass").map(({ key }) => key)).toEqual([48, 43, 48, 48, 48, 43, 48, 48, 48, 48, 43, 43, 48, 43, 48, 48]);
    expect(of("tune").map(({ key, start }) => [key - 12, start])).toEqual(passage.notes.map(({ keys, start }) => [(keys as number[])[0], start]));
    // In the three rests of two beats.
    expect(new Set(of("answer").map(({ start }) => Math.floor(start / 8)))).toEqual(new Set([0, 1, 3]));
  });

  it("only plays keys which sound, and ends with the song, for every song", () => {
    for (const [name, song] of Object.entries(SONGS)) {
      const whole = passageOf(song, song.phrases);
      const notes = bandOf(whole, song.written.sharps);
      expect(notes.length, name).toBeGreaterThan(0);
      for (const { key, start, length } of notes) {
        expect(isSounded(key), `${name}: ${key}`).toBe(true);
        expect(start).toBeGreaterThanOrEqual(0);
        expect(length).toBeGreaterThan(0);
        expect(start + length).toBeLessThanOrEqual(whole.length + 1e-6);
      }
    }
  });

  it("comes one by one with the phrases, all of them with the last one", () => {
    expect([0, 1, 2, 3, 4].map((won) => friendsAfter(won, 4))).toEqual([0, 1, 2, 3, 4]);
    for (const phrases of [1, 2, 3, 6, 9]) {
      expect(friendsAfter(0, phrases)).toBe(0);
      expect(friendsAfter(phrases, phrases)).toBe(FRIEND_COUNT);
    }
  });

  it("hops when it plays", () => {
    expect(hopAt([1, 2], 0.9)).toBe(0);
    expect(hopAt([1, 2], 1.15)).toBeCloseTo(1);
    expect(hopAt([1, 2], 1.5)).toBe(0);
    expect(hopAt([1, 2], 2.1)).toBeGreaterThan(0);
  });
});

describe("the way of the fox", () => {
  it("goes straight on to a line beside this one, though Chrome sets it a part of a pixel higher", () => {
    // As measured on a phone; the fox ran out of the picture, over the notes to come.
    expect(isBeside({ top: 168.46875, lineDistance: 12 }, { top: 168.4375 })).toBe(true);
    expect(isBeside({ top: 60, lineDistance: 12 }, { top: 200 })).toBe(false);
  });
});
