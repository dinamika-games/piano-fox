// "Fox detective, case 1": which tone is false in all the songs, when a thief is caught and when it slips away, which help comes, that the game does
// not hear itself, and that whoever plays comes to the end.
// The robot plays all songs with more children with ROBOT_ALL=1, as in `robotsongs.test.ts`.

import { describe, expect, it } from "vitest";
import { Frame, type Status } from "../src/game/frame.ts";
import type { GameEvent } from "../src/game/game.ts";
import { type Part, rulesOf } from "../src/game/rules.ts";
import { falseKeysFor, falseTones, hasFalseTones, howFarFor, scenesOf, suspectsOf, THIEVES } from "../src/games/falsetones.ts";
import { randomNumbers } from "../src/games/seed.ts";
import type { Source } from "../src/input/played.ts";
import { Cases } from "../src/judge/cases.ts";
import type { Expected } from "../src/judge/passage.ts";
import { Timekeeper } from "../src/judge/timekeeper.ts";
import { LEVELS, loadSong } from "../src/music/songs.ts";
import { Air } from "../src/sound/air.ts";
import { pick } from "./children.ts";
import { playLevel, type Robot } from "./robot.ts";
import { BY_KEYS, BY_MIDI, FORGETS_A_HAND, GIVES_UP, HESITATES, NONSENSE, PERFECT, SOMETIMES_UNHEARD, WRONG_KEYS } from "./robots.ts";

const all = await Promise.all(LEVELS.map(async ({ world, level }) => await loadSong(world, level)));
const songs = all.filter(hasFalseTones);
const AUNT_RHODY = await loadSong(1, 5);
const keysOf = (notes: readonly Expected[]) => notes.map(({ keys }) => [...(keys as readonly number[])]);

describe("which tone is false", () => {
  it("there are some in each song from level 1-05 on, but for one which has nearly only one key in each bar", () => {
    const without = all.filter((song) => !hasFalseTones(song)).map(({ file }) => file.slice(6, 10));
    expect(without).toEqual(["1-01", "2-02"]);
  });

  it.each(songs.map((song) => [song.file, song] as const))("%s: one note, clearly to be heard, and never like another place of the song", (_, song) => {
    const random = randomNumbers(3);
    const { draw, riddleOf } = falseTones(song);
    for (const { phrase, passage } of scenesOf(song)) {
      expect(passage.notes.length).toBeGreaterThanOrEqual(5);
      expect(new Set(keysOf(passage.notes).flat()).size).toBeGreaterThanOrEqual(3);
      expect(suspectsOf(passage).length).toBeGreaterThanOrEqual(2);
      expect(passage.notes.every(({ notes }) => notes.every((note) => song.phrases[phrase].notes.includes(note)))).toBe(true);
    }
    let last: string | undefined;
    for (let i = 0; i < 100; i++) {
      const place = { number: i % THIEVES, helped: i % 3, last };
      const name = draw(place, random);
      if (place.helped > 0) expect(name.split(" ")[0]).not.toBe(last?.split(" ")[0]);
      last = name;
      const { passage, sounds, answer } = riddleOf(name)!;
      expect(riddleOf(name)).toEqual(riddleOf(name));
      const [written, heard] = [keysOf(passage.notes), keysOf(sounds.notes)];
      const others = written.flatMap((keys, n) => (String(keys) === String(heard[n]) ? [] : [n]));
      expect(others).toHaveLength(1);
      const [n] = others;
      const wrong = heard[n].filter((key) => !written[n].includes(key));
      const right = written[n].filter((key) => !heard[n].includes(key));
      expect([wrong.length, right.length]).toEqual([1, 1]);
      expect(keysOf(answer.notes)).toEqual([right]);
      expect((wrong[0] - right[0]) % 12).not.toBe(0);
      // The highest of all which sounds, and not the same as before or after it.
      expect(Math.max(...heard[n])).toBe(wrong[0]);
      expect([...(written[n - 1] ?? []), ...(written[n + 1] ?? [])]).not.toContain(wrong[0]);
      expect(passage.notes[n].length).toBeGreaterThanOrEqual(0.5 - 1e-6);
      expect(sounds.notes.map(({ start, length }) => [start, length])).toEqual(passage.notes.map(({ start, length }) => [start, length]));
    }
  });

  it("is far off at first, and later the next tone; after help, it is easier again", () => {
    const of = (world: number, helped = 0) => Array.from({ length: THIEVES }, (_, number) => howFarFor({ number, helped, world }));
    expect(of(1)).toEqual(["far", "far", "near", "near", "next"]);
    expect(of(2)).toEqual(["near", "near", "next", "next", "next"]);
    expect(of(2, 1)).toEqual(of(1));
    const [scene] = scenesOf(AUNT_RHODY);
    const steps = (howFar: "far" | "next") => suspectsOf(scene.passage).flatMap((suspect) => falseKeysFor(AUNT_RHODY, scene, suspect, howFar).map((key) => Math.abs(key - suspect.note.key)));
    expect(Math.min(...steps("far"))).toBeGreaterThanOrEqual(5);
    expect(Math.max(...steps("next"))).toBeLessThanOrEqual(2);
  });
});

/** `plays`: what the child strikes `after` seconds after the witness has finished, each time it has played. */
function open({ source = "computer keys" as Source, song = AUNT_RHODY, state = undefined as unknown, seed = 1, plays = (() => []) as (part: Part, answer: number, count: number) => { key: number; after: number }[] } = {}) {
  const clock = { currentTime: 0, state: "running" as AudioContextState, outputLatency: 0 };
  const events: { at: number; event: GameEvent }[] = [];
  const parts: Part[] = [];
  const changes: unknown[] = [];
  const states: unknown[] = [];
  let spans: readonly { from: number; until: number }[] = [];
  let coming: { what: number; seconds: number }[] = [];
  let status: Status["is"] = "waiting";
  let part!: Part;
  let count = 0;
  const air = new Air(clock, () => () => {}, { onDeaf: (now) => (spans = now), onTick() {}, onTicking() {} });
  const cases = { ...falseTones(song), random: randomNumbers(seed) };
  const rules = rulesOf({ kind: "ear", song, cases }, state);
  const answerOf = () => (cases.riddleOf((rules.state as { riddle: string }).riddle)!.answer.notes[0].keys as number[])[0];
  const frame = new Frame({
    rules, air,
    games: [{
      begin(next) {
        parts.push((part = next));
        coming = [];
        count = 0;
      },
      hear(event) {
        events.push({ at: clock.currentTime, event });
        if (event.what === "changed") ({ part } = event);
        if (event.what !== "sounds") return;
        const end = Math.max(...event.passage.notes.map(({ start, length }) => event.beat.secondsAt(start + length)));
        for (const { key, after } of plays(part, answerOf(), count++)) coming.push({ what: key, seconds: end + after });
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
      const now = coming.filter(({ seconds }) => seconds <= clock.currentTime);
      coming = coming.filter((one) => !now.includes(one));
      for (const { what, seconds } of now) if (source !== "microphone" || !spans.some(({ from, until }) => seconds >= from && seconds <= until)) frame.add({ what, seconds, certainty: 1, source });
      if (source === "microphone") frame.setHeardUntil(clock.currentTime - 0.3);
      frame.update();
    }
  };
  return {
    rules, clock, parts, changes, states, run,
    get part() {
      return part;
    },
    get status() {
      return status;
    },
    sounds: () => events.flatMap(({ at, event }) => (event.what === "sounds" ? [{ at, ...event }] : [])),
    hows: () => events.flatMap(({ event }) => (event.what === "verdict" ? [event.how] : [])),
  };
}
/** Another key which stands in the scene. */
const otherIn = ({ passage }: Part, answer: number) => keysOf(passage.notes).flat().find((key) => key !== answer)!;

describe("the case", () => {
  it("is over when five thieves are caught, each at the first suspicion", () => {
    const one = open({ plays: (_, answer) => [{ key: answer, after: 1 }] });
    one.run(300);
    expect(one.status).toBe("done");
    expect(one.changes).toEqual(["won", "won", "won", "won", "all won"]);
    expect(one.parts.map(({ progress }) => progress?.won)).toEqual([0, 1, 2, 3, 4]);
    // What is to be read is never what sounds.
    for (const { passage, sounds } of one.parts) expect(keysOf(passage.notes)).not.toEqual(keysOf(sounds!.notes));
  });

  it("after a wrong suspicion, the witness plays the same, slower; the help comes step by step, and with the key shown, nobody is stuck", () => {
    const one = open({ plays: (part, answer) => [{ key: part.showKeys ? answer : otherIn(part, answer), after: 0.5 }] });
    const seen: [number, number | undefined, boolean][] = [];
    for (let i = 0; i < 7; i++) {
      seen.push([one.part.tempo!, one.part.clues, one.part.showKeys]);
      one.run(60, () => one.sounds().length > i + 1 || one.changes.length > 0);
    }
    expect(seen).toEqual([[80, 0, false], [64, 0, false], [52, 1, false], [52, 1, false], [52, 2, false], [52, 2, false], [52, 2, true]]);
    const sounds = one.sounds().slice(0, 7);
    for (const { passage, why } of sounds.slice(1)) expect([keysOf(passage.notes), why]).toEqual([keysOf(sounds[0].passage.notes), "again"]);
    // Slipped away: another scene comes later in its place, and what helped is there from the start.
    expect(one.changes).toEqual(["helped"]);
    expect((one.rules.state as { open: number[] }).open).toEqual([1, 2, 3, 4, 0]);
    expect(one.rules.next).toMatchObject({ progress: { won: 0, of: 5 }, clues: 0 });
  });

  it("whoever tries one key after the other catches nobody by the ear, but still comes to the end by the clues", () => {
    const one = open({
      plays(part, answer) {
        const keys = [...new Set(keysOf(part.passage.notes).flat())].filter((key) => key !== answer);
        return part.clues === 2 ? [{ key: answer, after: 1 }] : [...keys, answer].map((key, i) => ({ key, after: 0.5 + i }));
      },
    });
    one.run(1200);
    expect(one.status).toBe("done");
    expect(one.changes.filter((change) => change === "helped")).toHaveLength(2 * THIEVES);
    expect(one.parts.map(({ clues }) => clues)).toEqual([0, 1, 2].flatMap((clues) => Array(THIEVES).fill(clues)));
  });

  it("several keys at once do not catch it", () => {
    const one = open({ source: "midi", plays: (_, answer) => [-2, -1, 0, 1, 2].map((by) => ({ key: answer + by, after: 1 })) });
    one.run(20, () => one.changes.length > 0);
    expect(one.changes).toEqual([]);
  });

  it("does not take its own sound for the child, and hears whoever answers right after it", () => {
    // It hears the witness itself, also the last tone which rings on.
    const itself = open({ source: "microphone", plays: (part) => part.sounds!.notes.map(({ keys }, i, { length }) => ({ key: (keys as number[])[0], after: 0.05 - 0.5 * (length - 1 - i) })) });
    itself.run(60);
    expect(itself.hows()).toEqual([]);
    const child = open({ source: "microphone", plays: (_, answer) => [{ key: answer, after: 0.35 }] });
    child.run(200);
    expect(child.hows()).toEqual(Array(THIEVES).fill("right"));
  });

  it("gives time to think, and then plays again, at most three times", () => {
    const one = open();
    one.run(200);
    const sounds = one.sounds();
    expect(sounds).toHaveLength(4);
    for (const [i, { at }] of sounds.slice(1).entries()) expect(at - sounds[i].at).toBeGreaterThan(20);
    expect(one.part).toMatchObject({ clues: 0, tempo: 80 });
  });

  it("goes on at the same riddle, with the same help; what is damaged begins anew", () => {
    const one = open({ plays: (part, answer) => [{ key: part.progress?.won === 0 ? answer : otherIn(part, answer), after: 0.5 }] });
    one.run(120, () => one.hows().length === 3);
    const again = open({ state: one.states.at(-1), seed: 9 });
    const plain = ({ rules }: typeof one) => JSON.stringify(rules.next);
    expect(plain(again)).toBe(plain(one));
    expect([again.part.clues, again.part.progress?.won]).toEqual([1, 1]);
    const good = one.states.at(-1) as object;
    for (const state of [null, 3, {}, { ...good, open: [7] }, { ...good, helped: [1] }, { ...good, riddle: "0 0 21" }, { ...good, riddle: "x" }, { ...good, wrong: -1 }]) {
      expect(new Cases(falseTones(AUNT_RHODY), state).state).toMatchObject({ open: [0, 1, 2, 3, 4], helped: [0, 0, 0, 0, 0], wrong: 0 });
    }
  });
});

describe("the robot", () => {
  const OTHERS = ["listen", "eye", "beat", "phrases", "concert"] as const;
  const play = (robot: Robot, song: (typeof songs)[number], seed = 1, minutes = 60) => playLevel(robot, seed, { song, only: "ear", won: ["listen"], games: { ear: "falsetone" }, minutes });
  /** It strikes any key which stands in the scene. */
  const GUESSES: Robot = { name: "guesses among the notes", strikes: ({ part, random }) => [{ what: pick(random, keysOf(part.passage.notes).flat()) }] };

  it.each(songs.map((song, i) => [song.file, song, i] as const))("%s: to the end, whoever plays", (_, song, i) => {
    for (const robot of process.env.ROBOT_ALL === undefined ? [i % 3 === 0 ? WRONG_KEYS : PERFECT] : [PERFECT, BY_KEYS, WRONG_KEYS, GUESSES]) {
      const { problems, sittings: [{ isDone, mistakes }] } = play(robot, song);
      expect([robot.name, problems, isDone]).toEqual([robot.name, [], true]);
      if (robot === PERFECT || robot === BY_KEYS) expect(mistakes).toBe(0);
    }
  });

  it.each(["1-05", "3-08", "4-08"])("%s: also who hesitates, is not always heard, has a loose cable, or gives up and comes back", (name) => {
    const song = songs.find(({ file }) => file.includes(name))!;
    for (const robot of [HESITATES, SOMETIMES_UNHEARD, BY_KEYS, BY_MIDI, FORGETS_A_HAND, GUESSES]) for (const seed of [1, 2]) {
      const { problems, sittings: [{ isDone }] } = play(robot, song, seed);
      expect([robot.name, problems, isDone]).toEqual([robot.name, [], true]);
    }
    const { problems, done } = playLevel({ ...GIVES_UP, way: "keys" }, 1, { song, won: OTHERS, games: { ear: "falsetone" } });
    expect(problems).toEqual([]);
    expect(done).toContain("ear");
  });

  it("nobody wins by nonsense within four minutes", () => {
    for (const robot of NONSENSE) for (const seed of [1, 2]) {
      const { problems, sittings: [{ isDone }] } = play(robot, AUNT_RHODY, seed, 4);
      expect([robot.name, problems, isDone]).toEqual([robot.name, [], false]);
    }
  });

  it("guessing takes much longer than listening", () => {
    const seconds = (robot: Robot) => [1, 2, 3, 4, 5].reduce((sum, seed) => sum + play(robot, AUNT_RHODY, seed).sittings[0].seconds, 0) / 5;
    const [listens, guesses] = [seconds(PERFECT), seconds(GUESSES)];
    expect(listens).toBeLessThan(120);
    expect(guesses).toBeGreaterThan(2 * listens);
  });
});
