// "Fox detective, case 4": which bars are swapped in all the songs, how a witness is chosen and found out, which help comes, that the game does not
// hear itself, and that whoever plays comes to the end.
// The robot plays all songs with more children with ROBOT_ALL=1, as in `robotsongs.test.ts`.

import { describe, expect, it } from "vitest";
import { Frame, type Status } from "../src/game/frame.ts";
import type { GameEvent } from "../src/game/game.ts";
import { type Part, rulesOf } from "../src/game/rules.ts";
import { tuneOf } from "../src/games/falserhythms.ts";
import { randomNumbers } from "../src/games/seed.ts";
import { hasSwappedBars, swappedBars, swapScenesOf, THIEVES } from "../src/games/swaps.ts";
import type { Source } from "../src/input/played.ts";
import { firstOther, LineUps } from "../src/judge/lineups.ts";
import type { Passage } from "../src/judge/passage.ts";
import { Timekeeper } from "../src/judge/timekeeper.ts";
import { LEVELS, loadSong } from "../src/music/songs.ts";
import { Air } from "../src/sound/air.ts";
import { pick } from "./children.ts";
import { playLevel, type Robot } from "./robot.ts";
import { BY_KEYS, BY_MIDI, GIVES_UP, HESITATES, NONSENSE, PERFECT, SOMETIMES_UNHEARD, WRONG_KEYS } from "./robots.ts";

const all = await Promise.all(LEVELS.map(async ({ world, level }) => await loadSong(world, level)));
const songs = all.filter((song) => hasSwappedBars(song) && song.file.slice(6, 10) >= "4-06");
const AULD_LANG_SYNE = await loadSong(4, 6);
const soundOf = ({ notes }: Passage) => notes.map(({ start, keys }) => `${start.toFixed(3)} ${keys}`).join(" ");

describe("which bars are swapped", () => {
  it("there are some in each song from level 4-06 on, but for the two with the quickest notes", () => {
    const without = all.filter((song) => song.file.slice(6, 10) >= "4-06" && !hasSwappedBars(song)).map(({ file }) => file.slice(6, 10));
    expect(without).toEqual(["5-06", "5-10"]);
  });

  it.each(songs.map((song) => [song.file, song] as const))("%s: three bars, short enough, and nobody takes a false order for the song", (_, song) => {
    const tune = tuneOf(song);
    const random = randomNumbers(5);
    const { draw, lineUpOf } = swappedBars(tune);
    for (const { phrase, passage, orders } of swapScenesOf(tune)) {
      expect((passage.length * 60) / tune.phrases[phrase].tempo.slow).toBeLessThanOrEqual(10.5);
      expect(passage.notes.length).toBeGreaterThanOrEqual(6);
      expect(passage.notes.length).toBeLessThanOrEqual(14);
      expect(passage.notes.every(({ start, length }) => start + length <= passage.length + 1e-6)).toBe(true);
      expect(orders.length).toBeGreaterThanOrEqual(2);
    }
    let last: string | undefined;
    const places = new Set<number>();
    for (let i = 0; i < 60; i++) {
      const name = draw({ number: i % THIEVES, helped: Math.floor(i / THIEVES) % 3, last }, random);
      expect(name.split(" ")[0]).not.toBe(last?.split(" ")[0]);
      last = name;
      const { passage, versions, truth } = lineUpOf(name)!;
      places.add(truth);
      expect(soundOf(versions[truth])).toBe(soundOf(passage));
      expect(new Set(versions.map(soundOf)).size).toBe(3);
      for (const version of versions) {
        // The same tones, each once, only at other times.
        expect(Math.min(...version.notes.map(({ start }) => start))).toBeGreaterThanOrEqual(0);
        expect(version.notes).toHaveLength(passage.notes.length);
        expect(new Set(version.notes.flatMap(({ notes }) => notes))).toEqual(new Set(passage.notes.flatMap(({ notes }) => notes)));
        expect(version.notes.map(({ index }) => index)).toEqual(passage.notes.map(({ index }) => index));
        expect(firstOther(passage, version) === -1).toBe(version === versions[truth]);
      }
    }
    expect(places.size).toBe(3);
  });

  it("in the middle, both false witnesses begin otherwise; in the last riddle, one of them begins right", () => {
    // Here each scene has all five orders.
    const { draw, lineUpOf } = swappedBars(tuneOf(songs.find(({ file }) => file.includes("5-07"))!));
    const beginRight = (number: number, seed: number) => {
      const { passage, versions, truth } = lineUpOf(draw({ number, helped: 0 }, randomNumbers(seed)))!;
      return versions.filter((version, i) => i !== truth && passage.notes[firstOther(passage, version)].start >= 2).length;
    };
    for (let seed = 1; seed <= 20; seed++) expect([beginRight(1, seed), beginRight(2, seed)]).toEqual([0, 1]);
  });
});

/** `chooses`: which witness, each time one is to be chosen; `plays`: what the child strikes for the note which is asked for, 0.6 s later. */
function open({ source = "computer keys" as Source, state = undefined as unknown, seed = 1, chooses = ((part) => part.witnesses!.truth) as (part: Part, count: number) => number | undefined, plays = ((right) => right) as (right: number, count: number) => number | undefined } = {}) {
  const song = tuneOf(AULD_LANG_SYNE);
  const clock = { currentTime: 0, state: "running" as AudioContextState, outputLatency: 0 };
  const events: { at: number; event: GameEvent }[] = [];
  const parts: Part[] = [];
  const changes: unknown[] = [];
  const states: unknown[] = [];
  let spans: readonly { from: number; until: number }[] = [];
  let coming: { what: number; seconds: number }[] = [];
  let status: Status["is"] = "waiting";
  let chooseAt = Infinity;
  let [chosen, struck] = [0, 0];
  const air = new Air(clock, () => () => {}, { onDeaf: (now) => (spans = now), onTick() {}, onTicking() {} });
  const rules = rulesOf({ kind: "ear", song, lineUps: { ...swappedBars(song), random: randomNumbers(seed) } }, state);
  const strike = (right: number) => {
    const what = plays(right, struck++);
    if (what !== undefined) coming.push({ what, seconds: clock.currentTime + 0.6 });
  };
  const frame = new Frame({
    rules, air,
    games: [{
      begin(next) {
        parts.push(next);
        coming = [];
        chooseAt = next.do === "choose" ? clock.currentTime + 1 : Infinity;
      },
      hear(event) {
        events.push({ at: clock.currentTime, event });
        if (event.what === "ask") strike((event.note.keys as number[])[0]);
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
    written: song.written,
    onStatus: ({ is }) => (status = is),
    onChange: () => states.push(structuredClone(rules.state)),
  });
  if (source === "microphone") frame.setHeardUntil(0);
  frame.start();
  const run = (seconds: number, isOver = () => false) => {
    const until = clock.currentTime + seconds;
    while (clock.currentTime < until && !isOver() && status !== "done") {
      clock.currentTime += 1 / 60;
      if (clock.currentTime >= chooseAt) {
        chooseAt = Infinity;
        const one = chooses(parts.at(-1)!, chosen++);
        if (one !== undefined) frame.choose(one);
      }
      const now = coming.filter(({ seconds }) => seconds <= clock.currentTime);
      coming = coming.filter((one) => !now.includes(one));
      for (const { what, seconds } of now) if (source !== "microphone" || !spans.some(({ from, until }) => seconds >= from && seconds <= until)) frame.add({ what, seconds, certainty: 1, source });
      if (source === "microphone") frame.setHeardUntil(clock.currentTime - 0.3);
      frame.update();
    }
  };
  return {
    rules, frame, clock, parts, changes, states, run,
    get part() {
      return parts.at(-1)!;
    },
    get status() {
      return status;
    },
    isDeafAt: (at: number) => spans.some(({ from, until }) => at >= from && at <= until),
    does: () => parts.map((part) => (part.witnesses?.now === undefined ? part.do : `${part.do} ${part.witnesses.now}`)),
    sounds: () => events.flatMap(({ at, event }) => (event.what === "sounds" ? [{ at, ...event }] : [])),
    hows: () => events.flatMap(({ event }) => (event.what === "verdict" ? [event.how] : [])),
  };
}
const liarIn = ({ witnesses }: Part) => witnesses!.left.find((i) => i !== witnesses!.truth)!;

describe("the case", () => {
  it("all three play, one is chosen and plays once more, and the child plays what is written", () => {
    const one = open();
    one.run(300);
    expect(one.status).toBe("done");
    expect(one.changes).toEqual(Array.from({ length: THIEVES }, (_, i) => ["heard", "heard", "heard", i < THIEVES - 1 ? "won" : "all won"]).flat());
    expect(one.does().slice(0, 5)).toEqual(["hear 0", "hear 1", "hear 2", "choose", `find ${one.parts[0].witnesses!.truth}`]);
    expect(one.hows().every((how) => how === "right")).toBe(true);
    expect(one.sounds()).toHaveLength(4 * THIEVES);
  });

  it("a false witness is found out at the first tone which it has played otherwise, and that is no wrong key", () => {
    const one = open({ chooses: (part, count) => (count === 0 ? liarIn(part) : part.witnesses!.truth) });
    one.run(100, () => one.changes.includes("more help"));
    const { witnesses, passage } = one.part;
    expect(one.hows()).toEqual(Array(firstOther(passage, witnesses!.versions[witnesses!.now!]) + 1).fill("right"));
    one.run(60, () => one.part.do === "choose" && one.part.witnesses!.left.length === 2);
    // The two others are left, slower, and with one more clue. It is solved, but another one comes in its place.
    expect(one.part.clues).toBe(1);
    one.run(60, () => one.changes.includes("helped"));
    expect(one.part.tempo).toBeCloseTo(0.8 * 72);
    expect(one.rules.next).toMatchObject({ progress: { won: 0, of: THIEVES }, clues: 0 });
    expect((one.rules.state as { open: number[] }).open).toEqual([1, 2, 0]);
  });

  it("whoever plays what the false witness has played has chosen it, too; another wrong key says nothing of it", () => {
    let own = 0;
    const one = open({
      chooses(part) {
        const { versions, truth } = part.witnesses!;
        // One which begins otherwise.
        const i = [0, 1, 2].find((i) => i !== truth && firstOther(part.passage, versions[i]) === 0)!;
        own = (versions[i].notes[0].keys as number[])[0];
        return i;
      },
      plays: (_, count) => (count === 0 ? 30 : own),
    });
    one.run(60, () => one.hows().length === 1);
    expect([one.hows(), one.part.do]).toEqual([["mistake"], "find"]);
    one.run(20, () => one.changes.includes("more help"));
    expect(one.changes.at(-1)).toBe("more help");
    expect(one.hows()).toEqual(["mistake", "mistake"]);
  });

  it("whoever takes a false witness each time still comes to the end: by and by, more of them are allowed", () => {
    const one = open({ chooses: liarIn });
    one.run(3000);
    expect(one.status).toBe("done");
    expect(one.changes.filter((change) => change === "helped")).toHaveLength(3 * THIEVES);
    expect(one.changes.filter((change) => change === "won" || change === "all won")).toHaveLength(THIEVES);
  });

  it("wrong keys at the true witness do not matter; the key is shown after three, and only for this note; nothing sounds in between", () => {
    const one = open({ plays: (right, count) => (count < 3 ? right + 1 : right) });
    one.run(60, () => one.rules.next.do === "find" && one.rules.next.showKeys);
    expect(one.hows()).toEqual(["mistake", "mistake", "mistake"]);
    one.run(60, () => one.changes.at(-1) !== "heard");
    expect(one.changes.at(-1)).toBe("won");
    expect(one.sounds().map(({ why }) => why)).toEqual([undefined, undefined, undefined, undefined]);
  });

  it("one listens again to each as often as one likes, but only when all have played", () => {
    const one = open({ chooses: () => undefined });
    one.run(4);
    one.frame.choose(2);
    expect(one.does()).toEqual(["hear 0"]);
    one.run(60, () => one.part.do === "choose");
    for (const i of [2, 0, 0, 1]) {
      one.frame.choose(i);
      one.run(5);
      expect(one.part).toMatchObject({ do: "find", clues: 0, wins: true, witnesses: { now: i, left: [0, 1, 2] } });
    }
    // Without a number: all of them.
    one.frame.choose();
    expect(one.does().at(-1)).toBe("hear 0");
  });

  it("if nobody is chosen, all play again, at most three times", () => {
    const one = open({ chooses: () => undefined });
    one.run(400);
    expect(one.sounds()).toHaveLength(12);
    expect(one.part.do).toBe("choose");
    expect(one.part.clues).toBe(0);
  });

  it("does not take its own sound for the child", () => {
    const one = open({ source: "microphone" });
    const { frame } = one;
    // The microphone hears each tone of the witnesses.
    let count = 0;
    let told = 0;
    one.run(45, () => {
      const now = one.clock.currentTime;
      for (const { passage, beat } of one.sounds().slice(-1)) for (const { start, keys } of passage.notes) {
        const seconds = beat.secondsAt(start) + 0.05;
        if (seconds <= told || seconds > now) continue;
        count++;
        // It is a key which may be asked for, and only the time tells that it was not the child.
        if (!one.isDeafAt(seconds)) frame.add({ what: (keys as number[])[0], seconds, certainty: 1, source: "microphone" });
      }
      told = now;
      return false;
    });
    expect(count).toBeGreaterThan(20);
    expect(one.hows().every((how) => how === "right")).toBe(true);
  });

  it("goes on at the same place; what is damaged begins anew", () => {
    const one = open({ chooses: (part, count) => (count === 1 ? liarIn(part) : part.witnesses!.truth) });
    one.run(200, () => one.changes.includes("more help"));
    const again = open({ state: one.states.at(-1), seed: 9 });
    expect(JSON.stringify(again.rules.next)).toBe(JSON.stringify(one.rules.next));
    expect(again.rules.next).toMatchObject({ do: "choose", progress: { won: 1 }, clues: 1 });
    const options = swappedBars(tuneOf(AULD_LANG_SYNE));
    const good = one.states.at(-1) as object;
    for (const state of [null, 3, {}, { ...good, open: [7] }, { ...good, helped: [1] }, { ...good, lineUp: "0 012 012 012" }, { ...good, lineUp: "x" }]) {
      expect(new LineUps(options, state).state).toMatchObject({ open: [0, 1, 2], helped: [0, 0, 0], gone: [], heard: 0 });
    }
    // The true one never goes away.
    const { truth } = new LineUps(options, good).lineUp!;
    expect(new LineUps(options, { ...good, gone: [truth] }).left).toEqual([0, 1, 2]);
  });
});

describe("the robot", () => {
  const OTHERS = ["listen", "eye", "beat", "phrases", "concert"] as const;
  const play = (robot: Robot, song: (typeof songs)[number], seed = 1, minutes = 60) => playLevel(robot, seed, { song, only: "ear", won: ["listen"], games: { ear: "swappedbars" }, minutes });
  /** It does not listen, but can read. */
  const GUESSES: Robot = { name: "guesses the witness", chooses: ({ witnesses }, random) => pick(random, witnesses!.ready) };
  /** Hears nothing, but sees the rings and the leaps of the fox: once there is a clue, it knows. */
  const DEAF: Robot = { name: "is deaf", chooses: ({ witnesses, clues }, random) => (clues! > 0 ? witnesses!.truth : pick(random, witnesses!.ready)) };

  it.each(songs.map((song, i) => [song.file, song, i] as const))("%s: to the end, whoever plays", (_, song, i) => {
    for (const robot of process.env.ROBOT_ALL === undefined ? [i % 3 === 0 ? WRONG_KEYS : i % 3 === 1 ? GUESSES : PERFECT] : [PERFECT, BY_KEYS, WRONG_KEYS, GUESSES, DEAF]) {
      const { problems, sittings: [{ isDone, mistakes }] } = play(robot, song);
      expect([robot.name, problems, isDone]).toEqual([robot.name, [], true]);
      if (robot === PERFECT || robot === BY_KEYS) expect(mistakes).toBe(0);
    }
  });

  it.each(["4-06", "4-08", "5-02"])("%s: also who hesitates, is not always heard, has a loose cable, or gives up and comes back", (name) => {
    const song = songs.find(({ file }) => file.includes(name))!;
    for (const robot of [HESITATES, SOMETIMES_UNHEARD, BY_KEYS, BY_MIDI, GUESSES, DEAF]) for (const seed of [1, 2]) {
      const { problems, sittings: [{ isDone }] } = play(robot, song, seed);
      expect([robot.name, problems, isDone]).toEqual([robot.name, [], true]);
    }
    const { problems, done } = playLevel({ ...GIVES_UP, way: "keys" }, 1, { song, won: OTHERS, games: { ear: "swappedbars" } });
    expect(problems).toEqual([]);
    expect(done).toContain("ear");
  });

  it("nobody wins by nonsense within four minutes", () => {
    for (const robot of NONSENSE) for (const seed of [1, 2]) {
      const { problems, sittings: [{ isDone }] } = play(robot, AULD_LANG_SYNE, seed, 4);
      expect([robot.name, problems, isDone]).toEqual([robot.name, [], false]);
    }
  });

  it("guessing takes much longer than listening", () => {
    const seconds = (robot: Robot) => [1, 2, 3, 4, 5, 6].reduce((sum, seed) => sum + play(robot, AULD_LANG_SYNE, seed).sittings[0].seconds, 0) / 6;
    const [listens, guesses, deaf] = [seconds(PERFECT), seconds(GUESSES), seconds(DEAF)];
    if (process.env.ROBOT_TIMES !== undefined) process.stderr.write(`${JSON.stringify({ listens, guesses, deaf })}\n`);
    expect(listens).toBeLessThan(240);
    expect(guesses).toBeGreaterThan(1.5 * listens);
  });
});
