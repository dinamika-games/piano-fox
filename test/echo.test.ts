// "Echo valley": which tones are called in all the songs, when an echo counts and which help comes, that the child always begins together with the call,
// that the game does not hear itself, where all is on the screen, and that whoever plays comes to the end.
// The robot plays all songs with more children with ROBOT_ALL=1, as in `robotsongs.test.ts`.

import { describe, expect, it } from "vitest";
import { Frame, type Status } from "../src/game/frame.ts";
import type { GameEvent } from "../src/game/game.ts";
import { keysShown, signsFor } from "../src/game/helpsteps.ts";
import { type Part, rulesOf } from "../src/game/rules.ts";
import { hasMotifs, LENGTHS, motifs, motifsOf } from "../src/games/motifs.ts";
import { randomNumbers } from "../src/games/seed.ts";
import { bubblesFor, planValley, stepOf } from "../src/games/valley.ts";
import type { Source } from "../src/input/played.ts";
import { Echoes } from "../src/judge/echoes.ts";
import type { Passage } from "../src/judge/passage.ts";
import { Timekeeper } from "../src/judge/timekeeper.ts";
import { LEVELS, loadSong } from "../src/music/songs.ts";
import { Air } from "../src/sound/air.ts";
import { pick } from "./children.ts";
import { playLevel, type Robot } from "./robot.ts";
import { BY_KEYS, BY_MIDI, FORGETS_A_HAND, GIVES_UP, HARDLY_HEARD, HESITATES, NONSENSE, PERFECT, WRONG_KEYS } from "./robots.ts";

const all = await Promise.all(LEVELS.map(async ({ world, level }) => await loadSong(world, level)));
const songs = all.filter(({ written: { world, level } }) => 10 * world + level >= 25);
const SONG = await loadSong(2, 5);
const keysOf = ({ notes }: Passage) => notes.map(({ keys }) => (keys as readonly number[])[0]);

describe("what is called", () => {
  it("there is enough in each song from level 2-05 on", () => {
    expect(songs.filter((song) => !hasMotifs(song)).map(({ file }) => file)).toEqual([]);
  });

  it.each(songs.map((song) => [song.file, song] as const))("%s: tones of one hand, one after the other, neither quick nor long", (_, song) => {
    for (const { hand } of song.written.hands) {
      for (const { phrase, passage } of motifsOf(song, hand)) {
        const { notes } = passage;
        const beat = 60 / song.phrases[phrase].tempo.slow;
        expect(notes.every((note) => note.keys.length === 1 && note.notes.every((one) => one.hand === hand && song.phrases[phrase].notes.includes(one)))).toBe(true);
        expect(new Set(keysOf(passage)).size).toBeGreaterThan(1);
        for (const [i, { start }] of notes.slice(1).entries()) expect((start - notes[i].start) * beat).toBeGreaterThan(0.29);
        expect(passage.length * beat).toBeLessThan(10);
      }
    }
    const { draw, motifOf, count, keys } = motifs(song);
    const random = randomNumbers(5);
    const past: string[] = [];
    for (let number = 0; number < count; number++) {
      const name = draw({ number, helped: 0, past }, random);
      expect(past).not.toContain(name);
      past.push(name);
      const { passage } = motifOf(name)!;
      expect(passage.notes).toHaveLength(LENGTHS[number]);
      expect(keys).toEqual(expect.arrayContaining(keysOf(passage)));
      expect(motifOf(draw({ number, helped: 9, past }, random))!.passage.notes).toHaveLength(2);
    }
  });
});

type Stroke = { key: number; after: number };
/** `plays`: what the child strikes `after` seconds after the call, for each call. */
function open({ source = "computer keys" as Source, state = undefined as unknown, seed = 1, plays = (() => []) as (part: Part, call: number) => Stroke[] } = {}) {
  const clock = { currentTime: 0, state: "running" as AudioContextState, outputLatency: 0 };
  const events: { at: number; event: GameEvent }[] = [];
  const parts: Part[] = [];
  const changes: unknown[] = [];
  const states: unknown[] = [];
  let spans: readonly { from: number; until: number }[] = [];
  let coming: { what: number; seconds: number }[] = [];
  let status: Status["is"] = "waiting";
  let part!: Part;
  let calls = 0;
  const air = new Air(clock, () => () => {}, { onDeaf: (now) => (spans = now), onTick() {}, onTicking() {} });
  const rules = rulesOf({ kind: "ear", song: SONG, echoes: { ...motifs(SONG), random: randomNumbers(seed) } }, state);
  const frame: Frame = new Frame({
    rules, air,
    games: [{
      begin: (next) => void parts.push((part = next)),
      hear(event) {
        events.push({ at: clock.currentTime, event });
        if (event.what === "changed") ({ part } = event);
        if (event.what !== "sounds") return;
        const end = Math.max(...event.passage.notes.map(({ start, length }) => event.beat.secondsAt(start + length)));
        coming = part.do === "hear" ? [] : plays(part, calls++).map(({ key, after }) => ({ what: key, seconds: end + after }));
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
    written: SONG.written,
    onStatus: ({ is }) => (status = is),
    onChange: () => states.push(structuredClone(rules.state)),
  });
  if (source === "microphone") frame.setHeardUntil(0);
  frame.start();
  const run = (seconds: number, isOver = () => false) => {
    const until = clock.currentTime + seconds;
    while (clock.currentTime < until && !isOver() && status !== "done") {
      clock.currentTime += 1 / 60;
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
      return part;
    },
    get status() {
      return status;
    },
    calls: () => events.flatMap(({ at, event }) => (event.what === "sounds" ? [{ at, ...event }] : [])),
    hows: () => events.flatMap(({ event }) => (event.what === "verdict" ? [event.how] : [])),
  };
}
const inTurn = (keys: readonly number[], first = 0.5, apart = 0.6): Stroke[] => keys.map((key, i) => ({ key, after: first + i * apart }));
const right = ({ passage }: Part) => inTurn(keysOf(passage));
/** The first ones are right, the last one is not. */
const lastWrong = ({ passage }: Part) => inTurn([...keysOf(passage).slice(0, -1), 47]);

describe("the echo", () => {
  it("is over after five calls, each longer; what was right sounds once more, with its notes", () => {
    const one = open({ plays: right });
    one.run(300);
    expect(one.status).toBe("done");
    expect(one.parts.map((part) => part.do)).toEqual(LENGTHS.flatMap(() => ["find", "hear"]));
    expect(one.parts.filter((part) => part.do === "find").map(({ passage }) => passage.notes.length)).toEqual([...LENGTHS]);
    for (let i = 0; i < one.parts.length; i += 2) expect(one.parts[i + 1].passage).toEqual(one.parts[i].passage);
    expect(one.changes.filter((change) => change !== "heard")).toEqual(["won", "won", "won", "won", "all won", undefined]);
    expect(one.hows().every((how) => how === "right")).toBe(true);
  });

  it("does not ask for the rhythm", () => {
    const one = open({ plays: ({ passage }) => keysOf(passage).map((key, i) => ({ key, after: 1 + i * i })) });
    one.run(300);
    expect([one.status, one.hows().includes("mistake")]).toEqual(["done", false]);
  });

  it("at a wrong key, all of it is called again and begins anew; the help comes step by step", () => {
    const one = open({ plays: lastWrong });
    one.run(200, () => one.changes.length === 5);
    const asked = one.parts.slice(0, 5);
    expect(one.changes).toEqual(Array(5).fill("more help"));
    expect(new Set(asked.map(({ passage }) => String(keysOf(passage)))).size).toBe(1);
    expect(asked.map(({ tempo }) => Math.round(tempo!))).toEqual([84, 67, 55, 55, 55]);
    expect(asked.map(({ clues, showKeys, wins }) => [clues, showKeys, wins])).toEqual([[0, false, true], [0, false, false], [1, false, false], [2, false, false], [2, true, false]]);
    expect(asked.map(keysShown)).toEqual(["first", "first", "first", "first", "next"]);
    const [first, ...others] = keysOf(asked[0].passage);
    expect(signsFor(asked[2], undefined)).toEqual({ now: [{ key: first }], others: [] });
    expect(signsFor(asked[3], undefined).others).toEqual([first, ...others].sort((a, b) => a - b));
  });

  it("who needed the help gets a shorter call in its place later, with the help from the start", () => {
    const one = open({ plays: (part, call) => (call < 5 ? lastWrong(part) : right(part)) });
    one.run(400);
    expect(one.status).toBe("done");
    const asked = one.parts.filter((part) => part.do === "find").slice(4);
    expect(asked.map(({ passage, clues }) => [passage.notes.length, clues])).toEqual([[2, 2], [2, 2], [3, 0], [3, 0], [4, 0], [5, 0], [2, 1]]);
  });

  it("one slip is forgiven from three tones on, but not at two, as those one could guess", () => {
    const one = open({ plays: (part) => (part.tempo! > 80 ? lastWrong(part) : right(part)) });
    one.run(400, () => one.changes.filter((change) => change !== "more help" && change !== "heard").length === 5);
    expect(one.changes.filter((change) => change !== "more help" && change !== "heard")).toEqual(["helped", "won", "won", "won", "won"]);
  });

  it("whoever begins anew by itself has made no mistake, but only once", () => {
    const again = ({ passage }: Part) => inTurn([...keysOf(passage).slice(0, 1), keysOf(passage)[0]], 0.5, 1);
    const one = open({ plays: again });
    one.run(100, () => one.changes.length === 2);
    expect(one.hows()).toEqual(["right", "unsure", "right", "mistake"]);
    expect(one.changes).toEqual(["stopped", "more help"]);
  });

  it("whoever does not answer hears it again from the start, at most three times", () => {
    const one = open({ plays: ({ passage }) => inTurn(keysOf(passage).slice(0, 1)) });
    one.run(150);
    expect(one.calls()).toHaveLength(4);
    expect(one.hows()).toEqual(Array(4).fill("right"));
    expect(one.part).toMatchObject({ clues: 0, tempo: 84 });
    one.frame.again();
    one.run(1);
    expect(one.calls()).toHaveLength(5);
  });

  it("does not take its own sound for the child, and hears whoever answers right after it", () => {
    const itself = open({ source: "microphone", plays: ({ passage: { notes } }) => notes.map(({ keys }, i) => ({ key: (keys as number[])[0], after: 0.05 - 0.7 * (notes.length - 1 - i) })) });
    itself.run(60);
    expect(itself.hows()).toEqual([]);
    const child = open({ source: "microphone", plays: ({ passage }) => inTurn(keysOf(passage), 0.35, 0.9) });
    child.run(200);
    expect([child.status, new Set(child.hows())]).toEqual(["done", new Set(["right"])]);
  });

  it("a tone which the microphone missed is no mistake, whatever comes after it", () => {
    // The second tone is lost, unless the next one is the same.
    const lost = (keys: number[]) => keys.filter((key, i) => i !== 1 || keys.length < 3 || keys[2] === key);
    const one = open({ source: "microphone", seed: 2, plays: ({ passage }) => inTurn(lost(keysOf(passage)), 0.4, 0.9) });
    one.run(60, () => one.calls().length > 7);
    expect(one.hows()).toContain("unsure");
    expect(one.hows()).not.toContain("mistake");
  });

  it("goes on at the same place, also in the midst of the reward; what is damaged begins anew", () => {
    const one = open({ plays: (part, call) => (call === 0 ? right(part) : lastWrong(part)) });
    one.run(100, () => one.changes.length === 1);
    const plain = (state: unknown) => JSON.stringify(open({ state, seed: 9 }).rules.next);
    expect(open({ state: one.states[0] }).rules.next).toMatchObject({ do: "hear", progress: { won: 1, of: 5 } });
    expect(plain(one.states[0])).toBe(JSON.stringify(one.rules.next));
    one.run(100, () => one.changes.length === 3);
    expect(plain(one.states.at(-1))).toBe(JSON.stringify(one.rules.next));
    const good = one.states.at(-1) as object;
    for (const state of [null, 3, {}, { ...good, open: [] }, { ...good, open: [7] }, { ...good, helped: [1] }, { ...good, motif: "0 0 99" }, { ...good, past: 1 }, { ...good, wrong: -1 }]) {
      expect(new Echoes(motifs(SONG), state).state).toMatchObject({ open: [0, 1, 2, 3, 4], helped: [0, 0, 0, 0, 0], wrong: 0, past: [] });
    }
  });
});

describe("where all is", () => {
  const SIZES = [[1256, 800, 170], [1156, 820, 170], [796, 1180, 170], [830, 385, 96], [786, 330, 72], [361, 760, 96]] as const;
  it.each(SIZES)("on %i × %i: nothing lies over the keys, the button or something else", (width, height, below) => {
    const plan = planValley({ width, height }, below, 5);
    expect(plan.stands.x - 0.6 * plan.fox).toBeGreaterThanOrEqual(-1);
    expect(plan.stands.y).toBeLessThanOrEqual(height - below);
    for (const { x, y } of plan.seats) expect([x > plan.stands.x + 0.5 * plan.fox, x < width, y <= height - below]).toEqual([true, true, true]);
    for (const keys of [[60, 62], [60, 60, 62], [48, 55, 60, 48], [60, 72, 64, 61, 60]]) {
      for (const heights of [false, true]) {
        const { radius, places } = bubblesFor(plan, keys, heights);
        for (const [i, { x, y }] of places.entries()) {
          expect(y - radius).toBeGreaterThanOrEqual(Math.max(50, plan.button.y + plan.button.size) - 1);
          expect(y + radius).toBeLessThanOrEqual(plan.air.bottom + 1);
          expect([x - radius >= plan.air.left - 1, x + radius <= width]).toEqual([true, true]);
          if (i > 0) expect(x - places[i - 1].x).toBeGreaterThan(2 * radius);
        }
        expect(new Set(places.map(({ y }) => y)).size).toBe(heights ? new Set(keys).size : 1);
      }
    }
  });

  it("the height tells the key: a white one is a step, a black one lies between two", () => {
    expect([60, 61, 62, 64, 65, 72].map((key) => stepOf(key) - stepOf(60))).toEqual([0, 0.5, 1, 2, 3, 7]);
  });
});

describe("the robot", () => {
  const OTHERS = ["listen", "eye", "beat", "phrases", "concert"] as const;
  const play = (robot: Robot, song: (typeof songs)[number], seed = 1, minutes = 60) => playLevel(robot, seed, { song, only: "ear", won: ["listen"], games: { ear: "echo" }, minutes });
  const { keys: KEYS } = motifs(SONG);
  /** The first key is shown, and it tries any one for the others. */
  const TRIES: Robot = { name: "tries all keys", strikes: ({ part, note, random }) => [{ what: note.index === 0 ? keysOf(part.passage)[0] : pick(random, KEYS) }] };

  it.each(songs.map((song, i) => [song.file, song, i] as const))("%s: to the end, whoever plays", (_, song, i) => {
    for (const robot of process.env.ROBOT_ALL === undefined ? [i % 3 === 0 ? WRONG_KEYS : PERFECT] : [PERFECT, BY_KEYS, WRONG_KEYS, HESITATES, HARDLY_HEARD, BY_MIDI]) {
      const { problems, sittings: [{ isDone, mistakes }] } = play(robot, song);
      expect([robot.name, problems, isDone]).toEqual([robot.name, [], true]);
      if (robot === PERFECT || robot === BY_KEYS) expect(mistakes).toBe(0);
    }
  });

  it.each(["2-05", "3-08", "4-08", "5-05"])("%s: also who hesitates, is not always heard, has a loose cable, or gives up and comes back", (name) => {
    const song = songs.find(({ file }) => file.includes(name))!;
    for (const robot of [HESITATES, HARDLY_HEARD, BY_KEYS, BY_MIDI, FORGETS_A_HAND]) for (const seed of [1, 2, 3]) {
      const { problems, sittings: [{ isDone }] } = play(robot, song, seed);
      expect([robot.name, problems, isDone]).toEqual([robot.name, [], true]);
    }
    const { problems, done } = playLevel({ ...GIVES_UP, way: "keys" }, 1, { song, won: OTHERS, games: { ear: "echo" } });
    expect(problems).toEqual([]);
    expect(done).toContain("ear");
  });

  it("nobody wins by nonsense, or by trying the keys, within four minutes", () => {
    for (const robot of [...NONSENSE, TRIES]) for (const seed of [1, 2, 3]) {
      const { problems, sittings: [{ isDone }] } = play(robot, SONG, seed, 4);
      expect([robot.name, problems.filter((one) => !one.includes("stuck")), isDone]).toEqual([robot.name, [], false]);
    }
  });

  it("whoever tries the keys and remembers which one was wrong needs much longer than who listens", () => {
    const seconds = (robot: () => Robot) => [1, 2, 3, 4, 5].reduce((sum, seed) => sum + play(robot(), SONG, seed).sittings[0].seconds, 0) / 5;
    const remembers = (): Robot => {
      const tried = new Map<string, number[]>();
      return {
        name: "tries one key after the other",
        strikes({ part, note: { index }, random }) {
          const placeOf = (i: number) => `${keysOf(part.passage)}, ${i}`;
          const own = tried.get(placeOf(index)) ?? (index === 0 ? keysOf(part.passage).slice(0, 1) : []);
          // The last one was right, or it would never have come to the next tone.
          if (index > 0 && !tried.has(placeOf(index + 1))) own.push(pick(random, KEYS.filter((key) => !own.includes(key))));
          tried.set(placeOf(index), own);
          return [{ what: own[own.length - 1] }];
        },
      };
    };
    const [listens, tries] = [seconds(() => PERFECT), seconds(remembers)];
    expect(tries).toBeGreaterThan(2 * listens);
  });
});
