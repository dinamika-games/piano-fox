// "Fox detective, case 2": which tone is stolen in all the songs, that it knocks instead, how one may look for it, which help comes, that the game
// does not hear itself, and that whoever plays comes to the end.
// The robot plays all songs with more children with ROBOT_ALL=1, as in `robotsongs.test.ts`.

import { describe, expect, it } from "vitest";
import { Frame, type Status } from "../src/game/frame.ts";
import type { GameEvent } from "../src/game/game.ts";
import { type Part, rulesOf } from "../src/game/rules.ts";
import { THIEVES } from "../src/games/falsetones.ts";
import { hasMissingTones, holesOf, missingTones, robbedScenesOf, wayFor } from "../src/games/missingtones.ts";
import { randomNumbers } from "../src/games/seed.ts";
import type { Source } from "../src/input/played.ts";
import { Cases } from "../src/judge/cases.ts";
import type { Expected } from "../src/judge/passage.ts";
import { Timekeeper } from "../src/judge/timekeeper.ts";
import { gamesIn } from "../src/level/games.ts";
import { LEVELS, loadSong } from "../src/music/songs.ts";
import { Air } from "../src/sound/air.ts";
import { pick } from "./children.ts";
import { playLevel, type Robot } from "./robot.ts";
import { BY_KEYS, BY_MIDI, FORGETS_A_HAND, GIVES_UP, HESITATES, NONSENSE, PERFECT, SOMETIMES_UNHEARD, WRONG_KEYS } from "./robots.ts";

const all = (await Promise.all(LEVELS.map(async ({ world, level }) => await loadSong(world, level)))).filter(({ written: { world, level } }) => world > 2 || (world === 2 && level >= 7));
const songs = all.filter(hasMissingTones);
const LONG_AGO = await loadSong(2, 7);
const keysOf = (notes: readonly Expected[]) => notes.map(({ keys }) => [...(keys as readonly number[])]);

describe("which tone is stolen", () => {
  it("there are some in each song from level 2-07 on, but for one; there, the case before comes", () => {
    const without = all.filter((song) => !hasMissingTones(song));
    expect(without.map(({ file }) => file.slice(6, 10))).toEqual(["5-04"]);
    expect(gamesIn("ear", LONG_AGO, "piano")[0]).toBe("missingtone");
    expect(gamesIn("ear", LONG_AGO, "piano")).not.toContain("falsetone");
    expect(gamesIn("ear", without[0], "piano")).not.toContain("missingtone");
  });

  it.each(songs.map((song) => [song.file, song] as const))("%s: one tone of the tune, with others before and after it, and it knocks there", (_, song) => {
    const random = randomNumbers(3);
    const { draw, riddleOf } = missingTones(song);
    let last: string | undefined;
    for (let i = 0; i < 100; i++) {
      const place = { number: i % THIEVES, helped: i % 3, last };
      const name = draw(place, random);
      expect(name).not.toBe(last);
      if (place.helped > 0) expect(name.split(" ")[0]).not.toBe(last?.split(" ")[0]);
      last = name;
      const { phrase, passage, sounds, told, answer } = riddleOf(name)!;
      expect(told).toEqual(passage);
      expect(passage.notes.every(({ notes }) => notes.every((note) => song.phrases[phrase].notes.includes(note)))).toBe(true);
      const [written, heard] = [keysOf(passage.notes), keysOf(sounds.notes)];
      const others = written.flatMap((keys, n) => (String(keys) === String(heard[n]) ? [] : [n]));
      expect(others).toHaveLength(1);
      const [n] = others;
      expect([n > 0, n < written.length - 1]).toEqual([true, true]);
      expect(sounds.knocks).toEqual([passage.notes[n].start]);
      const [[key]] = keysOf(answer.notes);
      expect(heard[n]).toEqual(written[n].filter((one) => one !== key));
      expect(Math.max(...written[n])).toBe(key);
      const [note] = answer.notes[0].notes;
      expect([note.key, note.places.length]).toEqual([key, 1]);
      expect(note.length).toBeGreaterThanOrEqual(0.5 - 1e-6);
      // Nothing else is written on its stem.
      expect(passage.notes[n].notes.filter(({ hand }) => hand === note.hand)).toHaveLength(1);
    }
  });

  it("follows from the tones beside it at first; later one has to know the tune", () => {
    const of = (world: number, helped = 0) => Array.from({ length: THIEVES }, (_, number) => wayFor({ number, helped, world }));
    expect(of(2)).toEqual(["led", "led", "near", "near", "leap"]);
    expect(of(4)).toEqual(["led", "near", "near", "leap", "leap"]);
    expect(of(4, 1)).toEqual(["led", "led", "led", "near", "near"]);
    const [scene] = robbedScenesOf(LONG_AGO);
    const tones = keysOf(scene.passage.notes).flat();
    for (const { index, note, way } of holesOf(LONG_AGO, scene.passage)) {
      const steps = [note.key - tones[index - 1], tones[index + 1] - note.key];
      if (way === "led") expect([Math.sign(steps[0]) === Math.sign(steps[1]), Math.max(...steps.map(Math.abs)) <= 2]).toEqual([true, true]);
    }
  });

  it("is never one for which the song itself has another tone, with all else the same", () => {
    for (const song of songs) for (const { passage } of robbedScenesOf(song)) {
      const [first] = passage.notes[0].notes;
      const until = passage.notes.at(-1)!.start;
      // All places of the song which begin in the same way.
      const places = song.phrases.flatMap(({ notes }) => notes.filter(({ key }) => key === first.key).map(({ start }) => notes.filter((one) => one.start > start - 1e-6 && one.start < start + until + 1e-6)));
      const own = passage.notes.flatMap(({ notes }) => notes);
      for (const { note } of holesOf(song, passage)) for (const there of places) {
        if (there.length !== own.length) continue;
        const others = own.flatMap((one, i) => (there[i].key === one.key && Math.abs(there[i].start - there[0].start - (one.start - own[0].start)) < 1e-6 ? [] : [one]));
        expect(others.length === 1 && others[0] === note, `${song.file} ${note.start}`).toBe(false);
      }
    }
  });
});

/** `plays`: what the child strikes `after` seconds after the witness has finished, each time it has played. */
function open({ source = "computer keys" as Source, song = LONG_AGO, state = undefined as unknown, seed = 1, plays = (() => []) as (part: Part, answer: number, count: number) => { key: number; after: number }[] } = {}) {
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
  const cases = { ...missingTones(song), random: randomNumbers(seed) };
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
/** The key beside it. */
const besides = (answer: number) => answer + 2;

describe("the case", () => {
  it("is over when five tones are found", () => {
    const one = open({ plays: (_, answer) => [{ key: answer, after: 1 }] });
    one.run(300);
    expect(one.status).toBe("done");
    expect(one.changes).toEqual(["won", "won", "won", "won", "all won"]);
    for (const { passage, sounds, answer } of one.parts) {
      expect(sounds!.knocks).toHaveLength(1);
      expect(keysOf(passage.notes)).not.toEqual(keysOf(sounds!.notes));
      expect(passage.notes.flatMap(({ notes }) => notes)).toContain(answer!.notes[0].notes[0]);
    }
  });

  it("two wrong keys cost nothing; after three, the tone was not found by the ear", () => {
    const tries = (wrong: number) => {
      const one = open({ plays: (_, answer) => [...Array(wrong).fill(besides(answer)), answer].map((key, i) => ({ key, after: 0.5 + i })) });
      one.run(60, () => one.changes.length > 0);
      return one.changes;
    };
    expect(tries(0)).toEqual(["won"]);
    expect(tries(1)).toEqual(["won"]);
    expect(tries(2)).toEqual(["won"]);
    expect(tries(3)).toEqual(["helped"]);
  });

  it("whoever tries keys one soon after the other is not interrupted", () => {
    const one = open({ plays: (_, answer) => [answer + 4, answer + 2, answer].map((key, i) => ({ key, after: 1 + 1.5 * i })) });
    one.run(60, () => one.changes.length > 0);
    expect(one.sounds()).toHaveLength(1);
  });

  it("the help: the bars with the tone, then where it was, then the key", () => {
    const one = open({ plays: (part, answer) => [{ key: part.showKeys ? answer : besides(answer), after: 0.5 }] });
    const seen: [number | undefined, boolean][] = [];
    for (let i = 0; i < 7; i++) {
      seen.push([one.part.clues, one.part.showKeys]);
      one.run(60, () => one.sounds().length > i + 1 || one.changes.length > 0);
    }
    expect(seen).toEqual([[0, false], [0, false], [1, false], [1, false], [2, false], [2, false], [2, true]]);
    const written = keysOf(one.parts[0].passage.notes);
    const isWhole = one.sounds().slice(0, 7).map(({ passage }) => String(keysOf(passage.notes)) === String(written) && passage.knocks === undefined);
    // The tone sounds as soon as the first help is due.
    expect(isWhole).toEqual([false, false, true, true, true, true, true]);
    expect(one.changes).toEqual(["helped"]);
  });

  it("a child who hears nothing at all comes to the end by what it sees", () => {
    const one = open({ plays: (part, answer) => [{ key: part.clues === 2 ? answer : besides(answer), after: 1 }] });
    one.run(1500);
    expect(one.status).toBe("done");
    expect(one.changes.filter((change) => change === "helped")).toHaveLength(THIEVES);
  });

  it("does not take its own sound for the child, and hears whoever answers right after it", () => {
    // It hears all of the witness, also the stolen tone, when that sounds as a help.
    const itself = open({ source: "microphone", plays: (part) => part.passage.notes.map(({ keys }, i, { length }) => ({ key: (keys as number[])[0], after: 0.05 - 0.5 * (length - 1 - i) })) });
    itself.run(60);
    expect(itself.hows()).toEqual([]);
    const child = open({ source: "microphone", plays: (_, answer) => [{ key: answer, after: 0.35 }] });
    child.run(200);
    expect(child.hows()).toEqual(Array(THIEVES).fill("right"));
  });

  it("goes on at the same riddle, with the same help; what is damaged begins anew", () => {
    const one = open({ plays: (part, answer) => [{ key: part.progress?.won === 0 ? answer : besides(answer), after: 0.5 }] });
    one.run(120, () => one.hows().length === 3);
    const again = open({ state: one.states.at(-1), seed: 9 });
    const plain = ({ rules }: typeof one) => JSON.stringify(rules.next);
    expect(plain(again)).toBe(plain(one));
    expect([again.part.clues, again.part.progress?.won]).toEqual([1, 1]);
    const good = one.states.at(-1) as object;
    for (const state of [null, {}, { ...good, riddle: "0 0" }, { ...good, riddle: "99 1" }, { ...good, riddle: "x" }]) {
      expect(new Cases(missingTones(LONG_AGO), state).state).toMatchObject({ open: [0, 1, 2, 3, 4], helped: [0, 0, 0, 0, 0], wrong: 0 });
    }
  });
});

describe("the robot", () => {
  const OTHERS = ["listen", "eye", "beat", "phrases", "concert"] as const;
  const play = (robot: Robot, song: (typeof songs)[number], seed = 1, minutes = 60) => playLevel(robot, seed, { song, only: "ear", won: ["listen"], games: { ear: "missingtone" }, minutes });
  /** It strikes any key which stands in the scene, and never listens. */
  const GUESSES: Robot = { name: "guesses among the notes", strikes: ({ part, random }) => [{ what: pick(random, [...new Set(keysOf(part.passage.notes).flat())]) }] };

  it.each(songs.map((song, i) => [song.file, song, i] as const))("%s: to the end, whoever plays", (_, song, i) => {
    for (const robot of process.env.ROBOT_ALL === undefined ? [i % 3 === 0 ? WRONG_KEYS : PERFECT] : [PERFECT, BY_KEYS, WRONG_KEYS, GUESSES]) {
      const { problems, sittings: [{ isDone, mistakes }] } = play(robot, song);
      expect([robot.name, problems, isDone]).toEqual([robot.name, [], true]);
      if (robot === PERFECT || robot === BY_KEYS) expect(mistakes).toBe(0);
    }
  });

  it.each(["2-07", "3-08", "4-08"])("%s: also who hesitates, is not always heard, has a loose cable, or gives up and comes back", (name) => {
    const song = songs.find(({ file }) => file.includes(name))!;
    for (const robot of [HESITATES, SOMETIMES_UNHEARD, BY_KEYS, BY_MIDI, FORGETS_A_HAND, GUESSES]) for (const seed of [1, 2]) {
      const { problems, sittings: [{ isDone }] } = play(robot, song, seed);
      expect([robot.name, problems, isDone]).toEqual([robot.name, [], true]);
    }
    const { problems, done } = playLevel({ ...GIVES_UP, way: "keys" }, 1, { song, won: OTHERS, games: { ear: "missingtone" } });
    expect(problems).toEqual([]);
    expect(done).toContain("ear");
  });

  it("nobody wins by nonsense within four minutes", () => {
    for (const robot of NONSENSE) for (const seed of [1, 2]) {
      const { problems, sittings: [{ isDone }] } = play(robot, LONG_AGO, seed, 4);
      expect([robot.name, problems, isDone]).toEqual([robot.name, [], false]);
    }
  });

  it("guessing takes much longer than hearing it", () => {
    const seconds = (robot: Robot) => [1, 2, 3, 4, 5].reduce((sum, seed) => sum + play(robot, LONG_AGO, seed).sittings[0].seconds, 0) / 5;
    const [hears, guesses] = [seconds(PERFECT), seconds(GUESSES)];
    expect(hears).toBeLessThan(150);
    expect(guesses).toBeGreaterThan(1.5 * hears);
  });
});
