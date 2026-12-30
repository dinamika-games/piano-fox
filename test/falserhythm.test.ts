// "Fox detective, case 3": which length is false in all the songs, when a thief is caught, which help comes, that the witness can be heard again, that
// the game does not hear itself, and that whoever plays comes to the end. docs/GAMES.md, "The false rhythm".
// The robot plays all songs with more children with ROBOT_ALL=1, as in `robotsongs.test.ts`.

import { describe, expect, it } from "vitest";
import { Frame, type Status } from "../src/game/frame.ts";
import type { GameEvent } from "../src/game/game.ts";
import { type Part, type Rules, rulesOf } from "../src/game/rules.ts";
import { falseRhythms, hasFalseRhythms, movesIn, rhythmScenesOf, THIEVES, tuneOf } from "../src/games/falserhythms.ts";
import { randomNumbers } from "../src/games/seed.ts";
import type { Source } from "../src/input/played.ts";
import type { ClappedRiddle } from "../src/judge/clappedcases.ts";
import type { Passage } from "../src/judge/passage.ts";
import { Timekeeper } from "../src/judge/timekeeper.ts";
import { toleranceOf } from "../src/judge/timing.ts";
import { gamesIn } from "../src/level/games.ts";
import { LEVELS, loadSong } from "../src/music/songs.ts";
import { PLAN } from "../src/progress/plan.ts";
import { Air } from "../src/sound/air.ts";
import { playLevel, type Robot } from "./robot.ts";
import { BY_KEYS, BY_MIDI, GIVES_UP, HARDLY_HEARD, LEAVES_OUT, NONSENSE, PERFECT, TOO_FAST, TOO_SLOW, UNSTEADY, WRONG_KEYS } from "./robots.ts";

const all = await Promise.all(LEVELS.map(async ({ world, level }) => await loadSong(world, level)));
const levelOf = ({ file }: { file: string }) => file.slice(6, 10);
/** From its first level on. */
const later = all.filter((song) => levelOf(song) >= PLAN.falserhythm.from);
const songs = later.filter(hasFalseRhythms);
const BIRTHDAY = await loadSong(3, 9);
const startsOf = ({ notes }: Passage) => notes.map(({ start }) => start);

describe("which length is false", () => {
  it("there are some in each song from level 3-09 on, but for one which is too quick to clap", () => {
    expect(later.filter((song) => !hasFalseRhythms(song)).map(levelOf)).toEqual(["5-08"]);
  });

  it.each(songs.map((song) => [levelOf(song), song] as const))("%s: one tone, clearly too early or too late, in bars which stay full", (_, song) => {
    const tune = tuneOf(song);
    expect(tune.written.hands).toHaveLength(1);
    const beat = 60 / Math.max(...tune.phrases.map(({ tempo }) => tempo.slow));
    for (const scene of rhythmScenesOf(tune)) {
      const { notes, length, beatsPerBar, upbeat } = scene.passage;
      expect(notes.length).toBeGreaterThanOrEqual(4);
      expect(notes.length).toBeLessThanOrEqual(9);
      expect(length).toBeLessThanOrEqual(8 + 1e-6);
      // It ends at a bar line, or with the phrase.
      const whole = tune.phrases[scene.phrase];
      const isAtLine = Math.abs(((length - upbeat) / beatsPerBar) % 1) < 1e-6;
      expect(isAtLine || whole.notes.at(-1) === notes.at(-1)!.notes[0]).toBe(true);
      expect(movesIn(tune, scene).length).toBeGreaterThanOrEqual(2);
    }
    const random = randomNumbers(5);
    const { draw, riddleOf } = falseRhythms(tune);
    let last: string | undefined;
    for (let i = 0; i < 100; i++) {
      const name = draw({ number: i % THIEVES, last }, random);
      expect(name).not.toBe(last);
      last = name;
      const { passage, sounds, moved } = riddleOf(name)!;
      expect(riddleOf(name)).toEqual(riddleOf(name));
      expect(passage.notes.every(({ keys }) => keys === "clap")).toBe(true);
      const [written, heard] = [startsOf(passage), startsOf(sounds)];
      expect(written.flatMap((start, n) => (Math.abs(start - heard[n]) > 1e-6 ? [n] : []))).toEqual([moved]);
      expect(moved).toBeGreaterThan(0);
      // Never in time by chance, however wide an adult has made the tolerance.
      expect(Math.abs(written[moved] - heard[moved]) * beat).toBeGreaterThan(toleranceOf(beat, undefined, 9));
      // The tones are the same, and each lasts until the next one.
      for (const [n, note] of sounds.notes.entries()) {
        expect(note.keys).toEqual(note.notes.map(({ key }) => key));
        expect(note.length * beat).toBeGreaterThan(0.29);
        const next = heard[n + 1] ?? sounds.length;
        expect(note.start + note.length).toBeLessThanOrEqual(next + 1e-6);
      }
      expect(sounds.notes[moved - 1].start + sounds.notes[moved - 1].length).toBeCloseTo(heard[moved]);
      const [old, now] = [passage.notes[moved - 1].length, sounds.notes[moved - 1].length];
      expect(Math.max(old / now, now / old)).toBeGreaterThanOrEqual(1.5 - 1e-6);
    }
  });

  it("is played with claps, and stands beside another game or alone", () => {
    expect(gamesIn("ear", BIRTHDAY, "piano")[0]).toBe("falserhythm");
    expect(gamesIn("ear", BIRTHDAY, "claps")).toEqual(["falserhythm"]);
    expect(gamesIn("ear", BIRTHDAY, "piano")).not.toContain("falsetone");
    expect(gamesIn("ear", all.find((song) => levelOf(song) === "5-08")!, "piano")).not.toContain("falserhythm");
  });
});

interface Child {
  source?: Source;
  /** In beats from the start of the answer; `undefined`: silence. */
  claps?: (riddle: ClappedRiddle, count: number) => readonly number[] | undefined;
  state?: unknown;
  seed?: number;
  song?: typeof BIRTHDAY;
  /** What the microphone hears of the witness, in seconds after each tone. */
  hearsItself?: number;
}

function open({ source = "computer keys", claps = () => undefined, state, seed = 1, song = BIRTHDAY, hearsItself }: Child = {}) {
  const tune = tuneOf(song);
  const cases = { ...falseRhythms(tune), random: randomNumbers(seed) };
  const rules: Rules = rulesOf({ kind: "woodpecker", song: tune, cases }, state);
  const clock = { currentTime: 0, state: "running" as AudioContextState, outputLatency: 0 };
  const events: { at: number; event: GameEvent }[] = [];
  const parts: Part[] = [];
  const changes: unknown[] = [];
  let spans: readonly { from: number; until: number }[] = [];
  let coming: number[] = [];
  let status: Status["is"] = "waiting";
  let count = 0;
  const air = new Air(clock, () => () => {}, { onDeaf: (now) => (spans = now), onTick() {}, onTicking() {} });
  const frame = new Frame({
    rules, air,
    games: [{
      begin(next) {
        parts.push(next);
        coming = next.do === "ready" ? [clock.currentTime + 1] : [];
      },
      hear(event) {
        events.push({ at: clock.currentTime, event });
        if (event.what === "sounds" && hearsItself !== undefined) coming.push(...event.passage.notes.map((note) => event.beat.secondsAt(note.start) + hearsItself));
        if (event.what !== "beat" || event.countIn === 0) return;
        const riddle = cases.riddleOf((rules.state as { riddle: string }).riddle)!;
        coming.push(...(claps(riddle, count++) ?? []).map((at) => event.beat.secondsAt(at)));
      },
      over(change) {
        changes.push(change);
        return 1;
      },
    }],
    keeper: new Timekeeper(),
    now: () => clock.currentTime,
    sound(passage, beat) {
      const one = { start: beat.start, end: Math.max(...passage.notes.map(({ start, length }) => beat.secondsAt(start + length))), stop: () => (one.end = Math.min(one.end, clock.currentTime)) };
      return one;
    },
    onStatus: ({ is }) => (status = is),
  });
  if (source === "microphone") frame.setHeardUntil(0);
  frame.start();
  return {
    rules, frame, parts, changes, clock,
    get status() {
      return status;
    },
    events: (what: GameEvent["what"]) => events.filter(({ event }) => event.what === what),
    hows: () => events.flatMap(({ event }) => (event.what === "verdict" ? [event.how] : [])),
    run(seconds: number, isOver = () => false) {
      const until = clock.currentTime + seconds;
      while (clock.currentTime < until && !isOver() && !["done", "offer"].includes(status)) {
        clock.currentTime += 1 / 60;
        const now = coming.filter((at) => at <= clock.currentTime);
        coming = coming.filter((at) => at > clock.currentTime);
        for (const at of now) if (source !== "microphone" || !spans.some(({ from, until: to }) => at >= from && at <= to)) frame.add({ what: "clap", seconds: at, certainty: 1, source });
        if (source === "microphone") frame.setHeardUntil(clock.currentTime - 0.3);
        frame.update();
      }
    },
  };
}
const asWritten = ({ passage }: ClappedRiddle) => startsOf(passage);
const asHeard = ({ sounds }: ClappedRiddle) => startsOf(sounds);

describe("the case", () => {
  it("is over when five thieves are caught", () => {
    for (const source of ["computer keys", "screen", "midi", "microphone"] as const) {
      const one = open({ source, claps: asWritten });
      one.run(300);
      expect([source, one.status]).toEqual([source, "done"]);
      expect(one.changes).toEqual(["phrase won", "phrase won", "phrase won", "phrase won", "all won"]);
      expect(one.parts.map(({ progress }) => progress?.won)).toEqual([0, 1, 2, 3, 4]);
      expect(new Set(one.hows())).toEqual(new Set(["right"]));
    }
  });

  it("whoever claps what sounded has listened, but not compared: the help comes step by step, then a break is offered", () => {
    const one = open({ claps: asHeard });
    const { riddle } = one.rules.state as { riddle: string };
    const seen: unknown[] = [];
    // With the last clue, about as many claps would do, so here it claps too often.
    const often = open({ claps: (riddle) => [...asHeard(riddle), ...asHeard(riddle).map((at) => at + 0.25)] });
    often.run(400);
    for (const { clues, tempo } of often.parts) seen.push([clues, Math.round(tempo!)]);
    expect(seen).toEqual([[0, 80], [0, 80], [1, 64], [1, 64], [2, 64], [2, 64]]);
    expect(often.changes).toEqual(["same again", "more help", "same again", "more help", "same again", "offer"]);
    expect(often.status).toBe("offer");
    often.frame.answer("again");
    expect(often.status).toBe("playing");

    one.run(400, () => one.changes.length === 5);
    expect(one.changes).toEqual(["same again", "more help", "same again", "more help", "phrase won"]);
    expect((one.rules.state as { riddle: string }).riddle).not.toBe(riddle);
  });

  it("another clap may fail, but not the one of the thief", () => {
    const without = (which: (riddle: ClappedRiddle) => number) => (riddle: ClappedRiddle) => asWritten(riddle).filter((_, i) => i !== which(riddle));
    const first = (claps: Child["claps"], source: Source = "computer keys") => {
      const one = open({ claps, source });
      one.run(60, () => one.changes.length > 0);
      return one.changes[0];
    };
    expect(first(without(({ moved, passage }) => (moved === passage.notes.length - 1 ? moved - 1 : moved + 1)))).toBe("phrase won");
    expect(first(without(({ moved }) => moved))).toBe("same again");
    // The microphone may have missed it.
    expect(first(without(({ moved }) => moved), "microphone")).toBe("forgiven");
    // But not each time.
    const never = open({ claps: without(({ moved }) => moved), source: "microphone" });
    never.run(400, () => never.changes.length === 3);
    expect(never.changes).toEqual(["forgiven", "same again", "forgiven"]);
    // At both moments, the right and the false one.
    expect(first((riddle) => [...asWritten(riddle), riddle.sounds.notes[riddle.moved].start].sort((a, b) => a - b))).toBe("same again");
    expect(first(() => undefined)).toBe("not heard");
  });

  it("waits for one clap if nobody is there", () => {
    const one = open({ claps: (riddle, count) => (count === 0 ? undefined : asWritten(riddle)) });
    one.run(300);
    expect(one.changes.slice(0, 3)).toEqual(["not heard", "ready", "phrase won"]);
    expect(one.status).toBe("done");
  });

  it("plays again when the witness is tapped, which costs nothing", () => {
    const one = open({ claps: asWritten });
    one.run(60, () => one.events("beat").length === 1);
    const before = JSON.stringify(one.rules.state);
    one.frame.again();
    expect(one.changes).toEqual([]);
    expect(JSON.stringify(one.rules.state)).toBe(before);
    // While it plays, a tap changes nothing.
    one.run(1);
    one.frame.again();
    one.run(60, () => one.changes.length > 0);
    expect(one.events("sounds")).toHaveLength(2);
    expect(one.changes).toEqual(["phrase won"]);
  });

  it("does not take its own tones for claps", () => {
    const one = open({ source: "microphone", hearsItself: 0.05 });
    one.run(60, () => one.changes.length > 0);
    expect(one.changes).toEqual(["not heard"]);
  });

  it("goes on at the same riddle, with the same help; what is damaged begins anew", () => {
    const one = open({ claps: (riddle, count) => (count === 0 ? asWritten(riddle) : asHeard(riddle)) });
    one.run(300, () => one.changes.length === 3);
    const kept = JSON.parse(JSON.stringify(one.rules.state)) as object;
    const again = open({ state: kept, seed: 9 });
    expect(JSON.stringify(again.rules.next)).toBe(JSON.stringify(one.rules.next));
    expect(again.parts[0]).toMatchObject({ clues: 1, progress: { won: 1, of: THIEVES } });
    for (const state of [null, 3, {}, { ...kept, riddle: "0 0 21" }, { ...kept, riddle: 7 }, { ...kept, won: 9 }]) {
      expect(open({ state }).rules.state).toMatchObject({ won: 0, misses: 0, at: "play" });
    }
    expect(open({ state: { ...kept, misses: "x", at: "?", unsure: -1 } }).rules.state).toMatchObject({ won: 1, misses: 0, at: "play", unsure: 0 });
  });
});

describe("the robot", () => {
  const OTHERS = ["listen", "eye", "beat", "phrases", "concert"] as const;
  const play = (robot: Robot, song: typeof BIRTHDAY, seed = 1) =>
    playLevel(robot, seed, { song, games: { ear: "falserhythm" }, ...(robot.leaves === undefined ? { only: "ear", won: ["listen"], minutes: 120 } : { won: OTHERS, sitsAtMost: 60, days: 1 }) });

  it.each(songs.map((song) => [levelOf(song), song] as const))("%s without mistakes: nothing is called wrong or unclear", (_, song) => {
    for (const robot of process.env.ROBOT_ALL === undefined ? [PERFECT] : [PERFECT, BY_KEYS, BY_MIDI, UNSTEADY]) {
      const report = play(robot, song);
      expect([robot.name, report.problems]).toEqual([robot.name, []]);
      expect(report.done).toContain("ear");
      expect(report.sittings.reduce((sum, { mistakes, unsure, offers }) => sum + mistakes + unsure + offers, 0)).toBe(0);
    }
  }, 60_000);

  const SOME = process.env.ROBOT_ALL === undefined ? songs.filter((song) => ["3-09", "4-08", "5-04"].includes(levelOf(song))) : songs;
  it.each(SOME.map((song) => [levelOf(song), song] as const))("%s: to the end, whoever plays", (_, song) => {
    for (const robot of [BY_KEYS, BY_MIDI, UNSTEADY, WRONG_KEYS, LEAVES_OUT, TOO_FAST, TOO_SLOW, GIVES_UP, HARDLY_HEARD]) {
      const report = play(robot, song);
      expect([robot.name, report.problems]).toEqual([robot.name, []]);
      expect([robot.name, report.done]).toEqual([robot.name, expect.arrayContaining(["ear"])]);
    }
  }, 120_000);

  it.each(NONSENSE.map((robot) => [robot.name, robot] as const))("catches nobody at once who %s", (_, robot) => {
    const report = playLevel(robot, 1, { song: BIRTHDAY, only: "ear", games: { ear: "falserhythm" }, won: ["listen"], minutes: 4 });
    expect(report.problems).toEqual([]);
    expect(report.done).not.toContain("ear");
  });
});
