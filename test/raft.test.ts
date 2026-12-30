// "The raft" without a browser: the four rides, where all is on the river, and above all, that a child which keeps the beat alone in the fog is
// judged fairly.

import { describe, expect, it } from "vitest";
import { Frame } from "../src/game/frame.ts";
import { rulesOf } from "../src/game/rules.ts";
import { raft } from "../src/games/raft.ts";
import { foxHeightOn, leanOf, paddleAt, planRiver, raftAt, ridesOf } from "../src/games/river.ts";
import { randomNumbers } from "../src/games/seed.ts";
import type { Beat } from "../src/judge/beat.ts";
import { InTime } from "../src/judge/intime.ts";
import { Judge } from "../src/judge/judge.ts";
import { type Rhythm, RhythmRepetition } from "../src/judge/rhythm.ts";
import { Timekeeper } from "../src/judge/timekeeper.ts";
import { PLAIN_TIME, toleranceOf } from "../src/judge/timing.ts";
import type { NoteVerdict } from "../src/judge/try.ts";
import { gamesIn } from "../src/level/games.ts";
import { LEVELS, loadSong } from "../src/music/songs.ts";
import { nameOfLevel } from "../src/progress/store.ts";
import { Air } from "../src/sound/air.ts";
import { rhythm } from "./game.ts";
import { playLevel, type Robot } from "./robot.ts";
import { BY_KEYS, BY_MIDI, GIVES_UP, LEAVES_OUT, NONSENSE, ONLY_CLAPS, PERFECT, SOMETIMES_UNHEARD, TOO_FAST, TOO_SLOW, UNSTEADY, WRONG_KEYS } from "./robots.ts";

const TIME = { ...PLAIN_TIME, tolerance: (beat: number) => toleranceOf(beat, 0.25, 1.5) };

describe("the rides", () => {
  it("have even beats in whole bars of the song, 8 or 9 and at last 12, and the fog begins with a bar", async () => {
    for (const { world, level } of LEVELS) {
      const own = await loadSong(world, level);
      const { song, fogs } = ridesOf(own);
      const name = nameOfLevel(world, level);
      expect([song.beatsPerBar, song.partsPerBeat], name).toEqual([own.beatsPerBar, own.partsPerBeat]);
      expect(song.phrases).toHaveLength(4);
      expect(song.phrases.map(({ length }) => length), name).toEqual(own.beatsPerBar === 3 ? [9, 9, 9, 12] : [8, 8, 8, 12]);
      for (const { notes, length, upbeat, tempo } of song.phrases) {
        expect(upbeat).toBe(0);
        expect(notes.map(({ start }) => start)).toEqual(Array.from({ length }, (_, i) => i));
        expect(tempo.slow).toBeGreaterThanOrEqual(50);
        expect(tempo.slow).toBeLessThanOrEqual(Math.max(...own.phrases.map((one) => one.tempo.song)));
      }
      expect(fogs.map((fog) => fog?.hides)).toEqual([undefined, false, true, true]);
      for (const fog of fogs.slice(1)) expect(fog!.from % own.beatsPerBar).toBe(0);
    }
  });

  it("are new in 3-04, also for who only claps", async () => {
    const song = await loadSong(3, 4);
    expect(gamesIn("beat", song, "claps")[0]).toBe("raft");
    expect(gamesIn("beat", song, "piano")[0]).toBe("raft");
    expect(raft.rules).toBe("clapping");
  });
});

/** What is told if the child claps at these beats, by the beat which it heard. */
function verdictsOf(beats: number, claps: readonly number[], aloneFrom?: number): NoteVerdict[] {
  const verdicts: NoteVerdict[] = [];
  let heard: Beat | undefined;
  const judge = new Judge((news) => {
    if (news.what === "beat" && news.countIn > 0) heard = news.beat;
    if (news.what === "verdict") verdicts.push(news.verdict);
  });
  judge.begin(new InTime(rhythm(...Array.from({ length: beats }, () => 1)), { tempo: 75, time: TIME, aloneFrom }), 0);
  for (const at of claps) judge.add({ what: "clap", seconds: heard!.secondsAt(at), certainty: 1, source: "microphone" });
  judge.setTime(60, 60);
  return verdicts;
}
/** With the beat until it falls silent, and then so much slower; faster, if negative. */
const drifting = (beats: number, from: number, slower: number) => Array.from({ length: beats }, (_, i) => (i < from ? i : from - 1 + (i - from + 1) * (1 + slower)));
const resultsOf = (...all: Parameters<typeof verdictsOf>) => verdictsOf(...all).map(({ result }) => result);
const RIGHT = Array.from({ length: 12 }, () => "right");

describe("alone with the beat", () => {
  it.each([-0.2, -0.14, -0.08, 0, 0.08, 0.14, 0.2])("a steady tempo of its own, %f slower, is right to the end", (slower) => {
    expect(resultsOf(12, drifting(12, 4, slower), 4)).toEqual(RIGHT);
  });

  it.each([-0.2, -0.08, 0.08, 0.2])("with the beat, the same tempo (%f slower) would be called wrong", (slower) => {
    expect(resultsOf(12, drifting(12, 4, slower))).not.toEqual(RIGHT);
  });

  it.each([-0.45, -0.38, 0.38, 0.45])("another tempo, %f slower, is told, and never in the wrong direction", (slower) => {
    const flaw = resultsOf(12, drifting(12, 4, slower), 4).find((result) => result !== "right");
    // Far off, a clap may be closer to the beat before or after.
    expect(slower > 0 ? ["too late", "missing"] : ["too early", "too many"]).toContain(flaw);
  });

  it("a clap left out, or one too many, is told as such, and the others stay right", () => {
    const all = Array.from({ length: 12 }, (_, i) => i);
    expect(resultsOf(12, all.filter((i) => i !== 7), 4)).toEqual(RIGHT.map((right, i) => (i === 7 ? "missing" : right)));
    expect(resultsOf(12, [...all, 6.5].sort((a, b) => a - b), 4).filter((result) => result !== "right")).toEqual(["too many"]);
  });

  it("half as fast or twice as fast is never right", () => {
    expect(resultsOf(12, [0, 1, 2, 3, 5, 7, 9, 11], 4)).not.toEqual(RIGHT);
    expect(resultsOf(12, [0, 1, 2, 3, 3.5, 4, 4.5, 5, 5.5, 6, 6.5, 7], 4)).not.toEqual(RIGHT);
  });

  it("teaches nothing about the delay of the device", () => {
    const strikes = verdictsOf(12, drifting(12, 4, 0.1), 4).map(({ strike }) => strike !== undefined);
    expect(strikes).toEqual(Array.from({ length: 12 }, (_, i) => i < 4));
  });

  it("an average first grader, with 65 ms of spread, is seldom called wrong, and mostly not even if 20% faster", () => {
    const random = randomNumbers(3);
    const normal = () => Math.sqrt(-2 * Math.log(1 - random())) * Math.cos(2 * Math.PI * random());
    const wrong = (slower: number) => Array.from({ length: 200 }, () => resultsOf(8, drifting(8, 4, slower).map((beat) => beat + (0.065 * normal()) / 0.8), 4)).filter((results) => results.some((one) => one !== "right")).length / 200;
    expect(wrong(0)).toBeLessThan(0.02);
    expect(wrong(-0.08)).toBeLessThan(0.05);
    expect(wrong(-0.2)).toBeLessThan(0.35);
    expect(wrong(-0.4)).toBeGreaterThan(0.95);
  });
});

describe("the fog", () => {
  const FOG = { from: 4, hides: true };
  const beats: Rhythm = { passage: rhythm(1, 1, 1, 1, 1, 1, 1, 1), tempo: 75, fog: FOG };
  /** One try; `claps` in beats. */
  function clap(repetition: RhythmRepetition, claps: readonly number[]): string | undefined {
    let change: string | undefined;
    let heard: Beat | undefined;
    const judge = new Judge((news) => {
      if (news.what === "play") judge.setQuiet(news.beat.secondsAt(8));
      if (news.what === "beat" && news.countIn > 0) heard = news.beat;
      change = repetition.hear(news) ?? change;
    });
    judge.begin(repetition.newTry(TIME)!, 0);
    judge.setTime(0, 0);
    for (const at of claps) judge.add({ what: "clap", seconds: heard!.secondsAt(at), certainty: 1, source: "computer keys" });
    judge.setTime(90, 90);
    return change;
  }
  const fogOf = ({ step }: RhythmRepetition) => (step.do === "play" ? step.fog : undefined);
  const ALL = [0, 1, 2, 3, 4, 5, 6, 7];

  it("goes with the help, and comes back step by step; only with all of it, the ride is won", () => {
    const repetition = new RhythmRepetition([beats]);
    const wrong = [0, 1, 2, 3.45, 4, 5, 6, 7];
    const seen = [fogOf(repetition)];
    for (let i = 0; i < 4; i++) {
      clap(repetition, wrong);
      seen.push(fogOf(repetition));
    }
    expect(seen).toEqual([FOG, FOG, { from: 4, hides: false }, undefined, undefined]);
    const back = [];
    for (let i = 0; i < 8 && repetition.step.do !== "done"; i++) {
      const { step } = repetition;
      if (step.do === "play") back.push([step.stage, step.fog?.hides]);
      clap(repetition, step.do === "play" ? step.passage.notes.map(({ start }) => start) : ALL);
    }
    expect(back.slice(-3)).toEqual([["slower", undefined], ["shown first", false], ["as written", true]]);
    expect(repetition.step.do).toBe("done");
  });

  it("is won faster than the beat, too, and the try is not taken for one which was stopped", () => {
    expect(clap(new RhythmRepetition([beats]), drifting(8, 4, -0.14))).toBe("all won");
    expect(clap(new RhythmRepetition([beats]), drifting(8, 4, 0.14))).toBe("all won");
  });

  /** Plays the third ride in the frame of the games, and tells at which beats it ticked. */
  function ticksOf(claps: readonly number[]): number[] {
    const { song, fogs } = ridesOf(four);
    const rules = rulesOf({ kind: "clapping", song, fogs }, { finished: [{ mistakes: 0 }, { mistakes: 0 }] });
    const clock = { currentTime: 0, state: "running" as AudioContextState };
    let ticks: number[] = [];
    const air = new Air(clock, (seconds) => {
      ticks.push(seconds);
      return () => void (ticks = ticks.filter((one) => one !== seconds));
    }, { onDeaf() {}, onTick() {}, onTicking() {} });
    let heard: Beat | undefined;
    let isOver = false;
    const frame = new Frame({
      rules, air, keeper: new Timekeeper(), now: () => clock.currentTime,
      sound: () => ({ start: 0, end: 0, stop() {} }),
      games: [{
        hear: (event) => void (event.what === "beat" && event.countIn > 0 && (heard = event.beat)),
        over: () => void (isOver = true),
      }],
    });
    frame.start();
    const open = [...claps];
    while (!isOver && clock.currentTime < 60) {
      clock.currentTime += 0.02;
      while (heard !== undefined && open.length > 0 && heard.secondsAt(open[0]) <= clock.currentTime) frame.add({ what: "clap", seconds: heard.secondsAt(open.shift()!), certainty: 1, source: "computer keys" });
      frame.update();
    }
    // Slower than 80, it also ticks between the beats. In the fog, the beat has gone a little with the child.
    return ticks.map((seconds) => heard!.beatAt(seconds)).filter((beat) => Math.abs(beat - Math.round(beat)) < 0.1).map(Math.round);
  }

  it("silences the tick, and after a mistake it is back", async () => {
    four = await loadSong(3, 5);
    expect(ticksOf(ALL)).toEqual([-4, -3, -2, -1, 0, 1, 2, 3]);
    for (const claps of [ALL.filter((beat) => beat !== 5), [0, 1, 2, 3, 4, 5.45, 6, 7]]) expect(ticksOf(claps)).toEqual([-4, -3, -2, -1, 0, 1, 2, 3, 6, 7]);
  });
  let four: Awaited<ReturnType<typeof loadSong>>;
});

describe("the river", () => {
  const SIZES = [[1256, 800], [1156, 820], [796, 1180], [830, 385], [786, 330], [361, 760], [320, 560]] as const;
  it.each(SIZES)("on %i by %i, all is on the screen, evenly apart, and below the beat", (width, height) => {
    for (const beats of [3, 4, 8, 9, 12]) {
      const river = planRiver({ width, height }, beats);
      expect(river.floats).toHaveLength(beats);
      expect(river.fox).toBe(foxHeightOn({ width, height }));
      expect(river.start.x).toBeGreaterThan(0.8 * river.fox);
      expect(river.end.x).toBeLessThan(width - 0.8 * river.fox);
      expect(river.start.y - river.fox).toBeGreaterThan(134 - 5);
      expect(river.floats[0].y + river.below + river.sign).toBeLessThan(height);
      river.floats.forEach(({ x }, i) => expect(raftAt(river, i).x).toBeCloseTo(x));
      expect(raftAt(river, -1)).toEqual(river.start);
      expect(raftAt(river, -5)).toEqual(river.start);
      expect(raftAt(river, beats).x).toBeCloseTo(river.end.x);
    }
  });

  it("the paddle comes from behind and strikes on each beat, without a jump", () => {
    for (let beat = 0; beat < 8; beat++) expect(paddleAt(beat)).toEqual({ swing: -1, lift: 0 });
    for (let beat = -3; beat < 8; beat += 0.01) {
      expect(Math.abs(paddleAt(beat + 0.01).swing - paddleAt(beat).swing)).toBeLessThan(0.1);
      expect(Math.abs(paddleAt(beat + 0.01).lift - paddleAt(beat).lift)).toBeLessThan(0.1);
    }
  });

  it("the raft leans forward if a clap was early and back if it was late, and not if it was close", () => {
    expect(leanOf(-0.4, 0.3)).toBe(10);
    expect(leanOf(0.4, 0.3)).toBe(-10);
    expect(Math.abs(leanOf(0.1, 0.3))).toBe(0);
    expect(leanOf(0.25, 0.3)).toBeGreaterThan(-4);
  });
});

/** Keeps a beat of its own, as soon as it is alone. */
const DRIFTS: Robot = {
  name: "gets faster in the fog",
  strikes: ({ note, part, beat }) => [{ what: "clap", late: part.fog?.hides === true ? -0.12 * beat! * Math.max(0, note.start - part.fog.from + 1) : 0 }],
};

describe("the robot", () => {
  const SOME = [[3, 4], [3, 6], [4, 8], [5, 5]] as const;
  const CHILDREN = [PERFECT, BY_KEYS, BY_MIDI, ONLY_CLAPS, LEAVES_OUT, WRONG_KEYS, UNSTEADY, TOO_FAST, TOO_SLOW, SOMETIMES_UNHEARD, GIVES_UP, DRIFTS];
  it.each(SOME.flatMap(([world, level]) => CHILDREN.map((robot) => [`${world}-0${level}`, robot.name, world, level, robot] as const)))("%s as a child which %s: it comes to the end, and no promise is broken", async (_, __, world, level, robot) => {
    const song = await loadSong(world, level);
    let done = false;
    for (const seed of [1, 2]) {
      const report = playLevel(robot, seed, { song, only: "beat", games: { beat: "raft" }, won: ["listen", "ear", "eye"], minutes: 600 });
      expect(report.problems).toEqual([]);
      done ||= report.done.includes("beat");
      if (robot === PERFECT || robot === BY_KEYS || robot === DRIFTS) expect(report.sittings[0]).toMatchObject({ isDone: true, mistakes: 0, offers: 0, most: 1 });
    }
    if (robot !== GIVES_UP) expect(done).toBe(true);
  });

  it("takes about a minute without mistakes", async () => {
    const report = playLevel(PERFECT, 1, { song: await loadSong(3, 4), only: "beat", games: { beat: "raft" }, won: ["listen", "ear", "eye"] });
    expect(report.sittings[0].seconds).toBeGreaterThan(35);
    expect(report.sittings[0].seconds).toBeLessThan(80);
  });

  it.each(NONSENSE.map((robot) => [robot.name, robot] as const))("nobody wins who %s", async (_, robot) => {
    const report = playLevel(robot, 1, { song: await loadSong(3, 4), only: "beat", games: { beat: "raft" }, won: ["listen", "ear", "eye"], minutes: 4 });
    expect(report.problems).toEqual([]);
    expect(report.done).not.toContain("beat");
  });
});
