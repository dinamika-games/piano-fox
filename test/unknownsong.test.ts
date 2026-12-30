// "Fox detective, case 5": that the tunes are those of the levels, which pictures come together, that nothing sounds or is named before the child has
// played, how a song is found, which help comes, and that whoever plays comes to the end.
// The robot plays all levels with more children with ROBOT_ALL=1, as in `robotsongs.test.ts`.

import { describe, expect, it } from "vitest";
import { Frame, type Status } from "../src/game/frame.ts";
import type { GameEvent } from "../src/game/game.ts";
import { type Part, rulesOf } from "../src/game/rules.ts";
import { planStage } from "../src/game/stageplan.ts";
import { randomNumbers } from "../src/games/seed.ts";
import { drawingOf, TUNE_PICTURES } from "../src/games/tunepictures.ts";
import { unknownSong } from "../src/games/unknownsong.ts";
import { hasUnknownSongs, PICTURES, SONGS, songOfTune, TUNES, unknownSongs } from "../src/games/unknowntunes.ts";
import type { Source } from "../src/input/played.ts";
import { gamesIn } from "../src/level/games.ts";
import { titleOf } from "../src/level/titles.ts";
import { passageOf } from "../src/judge/passage.ts";
import { Timekeeper } from "../src/judge/timekeeper.ts";
import { UnknownSongs, type UnknownSongsState } from "../src/judge/unknownsongs.ts";
import { LEVELS, loadSong } from "../src/music/songs.ts";
import { nameOfLevel } from "../src/progress/store.ts";
import { Air } from "../src/sound/air.ts";
import { pick } from "./children.ts";
import { playLevel, type Robot } from "./robot.ts";
import { BY_KEYS, BY_MIDI, GIVES_UP, HESITATES, NONSENSE, PERFECT, SOMETIMES_UNHEARD, WRONG_KEYS } from "./robots.ts";

const all = await Promise.all(LEVELS.map(async ({ world, level }) => await loadSong(world, level)));
const levelOf = ({ written: { world, level } }: (typeof all)[number]) => nameOfLevel(world, level);
const songs = all.filter((song) => levelOf(song) >= "5-03");
const NACHTMUSIK = await loadSong(5, 3);
const optionsOf = (song = NACHTMUSIK) => unknownSongs(song);

describe("the tunes", () => {
  it.each(TUNES.map((tune) => [tune.level, tune] as const))("%s: is the beginning of the song of its level, tone by tone", (level, tune) => {
    const song = all.find((one) => levelOf(one) === level)!;
    const own = songOfTune(tune);
    const [phrase] = own.phrases;
    // The phrases of a song may be shorter than the tune.
    const whole = passageOf(song, song.phrases);
    const played = whole.notes.flatMap(({ notes, start }) => notes.filter(({ hand }) => hand === tune.hand).map(({ key, length }) => [key, start, length] as const));
    const wanted = phrase.notes.map(({ key, start, length }) => [key, start, length] as const);
    expect(played.slice(0, wanted.length)).toEqual(wanted);
    expect(played[wanted.length]?.[1] ?? Infinity).toBeGreaterThanOrEqual(phrase.length - 1e-6);
    expect([own.beatsPerBar, phrase.upbeat, own.written.sharps, own.written.tempo]).toEqual([song.beatsPerBar, song.phrases[0].upbeat, song.written.sharps, song.written.tempo]);
  });

  it("are short, for one hand, and each has a picture of its own", () => {
    for (const tune of TUNES) {
      const { phrases: [{ notes, length }] } = songOfTune(tune);
      expect(notes.length, tune.level).toBeGreaterThanOrEqual(6);
      expect(notes.length, tune.level).toBeLessThanOrEqual(16);
      expect((length * 60) / tune.tempo, tune.level).toBeLessThanOrEqual(10);
    }
    expect(new Set(TUNES.map(({ picture }) => picture)).size).toBe(TUNES.length);
  });

  it("tell their title nowhere: neither the song which is drawn nor its picture", () => {
    for (const { level, picture } of TUNES) {
      const song = all.find((one) => levelOf(one) === level)!;
      const told = JSON.stringify(songOfTune(TUNES.find((tune) => tune.level === level)!)) + drawingOf(TUNE_PICTURES[picture]);
      for (const title of [...song.written.titles, titleOf(song, "en")]) expect(told).not.toContain(title);
      expect(TUNE_PICTURES[picture]).not.toMatch(/<title|<text|aria-label|class=/);
    }
  });
});

describe("a phone", () => {
  it.each([[830, 385], [786, 330], [640, 320]])("%s × %s: each tune fits, as nobody shall have to turn it from song to song", (width, height) => {
    const turned = TUNES.filter((tune) => planStage(width, height, { song: songOfTune(tune), phrases: [0], phrase: 0, whole: false, fingers: false, upright: unknownSong.upright, least: 64 }).turn);
    expect(turned.map(({ level }) => level)).toEqual([]);
  });

  it("asks to be turned at the beginning, and never in the midst of the game", () => {
    for (const tune of TUNES) expect(planStage(361, 760, { song: songOfTune(tune), phrases: [0], phrase: 0, whole: false, fingers: false, upright: unknownSong.upright, least: 64 }).turn).toBe(true);
  });
});

describe("the riddles", () => {
  it("are for all levels from 5-03 on, where they take turns with the other games of the ear, and for none where too few songs came before", () => {
    expect(all.filter(hasUnknownSongs).every((song) => levelOf(song) > "3-01")).toBe(true);
    expect(songs.every(hasUnknownSongs)).toBe(true);
    expect(gamesIn("ear", NACHTMUSIK, "piano")[0]).toBe("unknownsong");
    const offered = songs.filter((song) => gamesIn("ear", song, "piano").includes("unknownsong"));
    expect(offered.length).toBeGreaterThanOrEqual(4);
  });

  it("have three pictures which are unlike each other, only of earlier levels, and never the same song twice", () => {
    for (const song of songs) {
      const { draw, riddleOf } = optionsOf(song);
      const random = randomNumbers(7);
      for (let game = 0; game < 30; game++) {
        const used: string[] = [];
        for (let i = 0; i < 3 * SONGS; i++) {
          const name = draw({ number: i % SONGS, helped: Math.floor(i / SONGS), used }, random);
          const [level, ...levels] = name.split(" ");
          const tunes = levels.map((one) => TUNES.find((tune) => tune.level === one)!);
          expect(levels.every((one) => one < levelOf(song))).toBe(true);
          expect([levels.length, new Set(levels).size]).toEqual([PICTURES, PICTURES]);
          const likes = tunes.flatMap(({ like }) => like ?? []);
          expect(new Set(likes).size, name).toBe(likes.length);
          expect(used.some((other) => other.startsWith(`${level} `))).toBe(false);
          used.push(name);
          const { truth, versions, passage } = riddleOf(name)!;
          expect(levels[truth]).toBe(level);
          expect(versions[truth]).toEqual(passage);
          // Whether it is high or low tells nothing.
          const mean = (keys: number[]) => keys.reduce((sum, key) => sum + key, 0) / keys.length;
          const keysOf = ({ notes }: typeof passage) => notes.flatMap(({ keys }) => keys as number[]);
          for (const version of versions) expect(Math.abs(mean(keysOf(version)) - mean(keysOf(passage)))).toBeLessThanOrEqual(6);
          // And they differ soon.
          const start = (one: typeof passage) => one.notes.slice(0, 6).map(({ start, keys }) => `${start} ${(keys as number[])[0] - (one.notes[0].keys as number[])[0]}`).join(" ");
          expect(new Set(versions.map(start)).size).toBe(PICTURES);
        }
      }
    }
  });
});

type Tap = number | "again" | "take" | undefined;

/** `taps`: what the child does whenever it may choose, one second later; `plays`: what it strikes for the note which is asked for, 0.6 s later. */
function open({ source = "computer keys" as Source, state = undefined as unknown, seed = 1, taps = ((part) => (part.witnesses!.now === part.witnesses!.truth ? "take" : part.witnesses!.truth)) as (part: Part, count: number) => Tap, plays = ((right) => right) as (right: number, count: number) => number | "clap" | undefined } = {}) {
  const clock = { currentTime: 0, state: "running" as AudioContextState, outputLatency: 0 };
  const events: { at: number; event: GameEvent }[] = [];
  const parts: Part[] = [];
  const changes: unknown[] = [];
  const states: unknown[] = [];
  /** All what the game sounds, but for the keys which the child touches. */
  const sounded: { at: number; do: string }[] = [];
  let coming: { what: number | "clap"; seconds: number }[] = [];
  let status: Status["is"] = "waiting";
  let tapAt = Infinity;
  let [tapped, struck] = [0, 0];
  const air = new Air(clock, () => () => {}, { onDeaf() {}, onTick() {}, onTicking() {} });
  const rules = rulesOf({ kind: "ear", unknown: { ...optionsOf(), random: randomNumbers(seed) } }, state);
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
        tapAt = next.do === "choose" ? clock.currentTime + 1 : Infinity;
      },
      hear(event) {
        events.push({ at: clock.currentTime, event });
        if (event.what === "ask") strike((event.note.keys as number[])[0]);
      },
      over(change) {
        changes.push(change);
        tapAt = Infinity;
        return 1;
      },
    }],
    keeper: new Timekeeper(),
    now: () => clock.currentTime,
    sound(passage, beat) {
      if (passage.notes.length > 1) sounded.push({ at: clock.currentTime, do: parts.at(-1)!.do });
      const one = { start: beat.start, end: Math.max(...passage.notes.map(({ start, length }) => beat.secondsAt(start + length))), stop: () => (one.end = Math.min(one.end, clock.currentTime)) };
      return one;
    },
    onStatus: ({ is }) => (status = is),
    onChange: () => states.push(structuredClone(rules.state)),
  });
  if (source === "microphone") frame.setHeardUntil(0);
  frame.start();
  const run = (seconds: number, isOver = () => false) => {
    const until = clock.currentTime + seconds;
    while (clock.currentTime < until && !isOver() && status !== "done") {
      clock.currentTime += 1 / 60;
      if (clock.currentTime >= tapAt) {
        tapAt = Infinity;
        const tap = taps(parts.at(-1)!, tapped++);
        if (tap === "take") frame.choose(parts.at(-1)!.witnesses!.now, true);
        else if (tap !== undefined) frame.choose(tap === "again" ? undefined : tap);
      }
      const now = coming.filter(({ seconds }) => seconds <= clock.currentTime);
      coming = coming.filter((one) => !now.includes(one));
      for (const { what, seconds } of now) frame.add({ what, seconds, certainty: 1, source });
      if (source === "microphone") frame.setHeardUntil(clock.currentTime - 0.3);
      frame.update();
    }
  };
  return {
    rules, frame, clock, parts, changes, states, sounded, run,
    get part() {
      return parts.at(-1)!;
    },
    get status() {
      return status;
    },
    get kept() {
      return rules.state as UnknownSongsState;
    },
    does: () => parts.map((part) => (part.witnesses?.now === undefined ? part.do : `${part.do} ${part.witnesses.now === part.witnesses.truth ? "right" : "wrong"}`)),
    hows: () => events.flatMap(({ event }) => (event.what === "verdict" ? [event.how] : [])),
  };
}
const wrongIn = ({ witnesses }: Part) => witnesses!.left.find((i) => i !== witnesses!.truth) ?? witnesses!.truth;
/** Takes the wrong one, as long as there is one. */
const errs = (part: Part): Tap => (part.witnesses!.now !== undefined ? "take" : wrongIn(part));

describe("the case", () => {
  it("one plays, hears it as a whole, hears a picture, and takes it", () => {
    const one = open();
    one.run(400);
    expect(one.status).toBe("done");
    // The last one is the answer itself: there is only to be seen what came of it.
    expect(one.does().slice(0, 6)).toEqual(["find", "hear", "choose", "hear right", "choose right", "choose right"]);
    expect(one.changes.filter((change) => change !== "heard")).toEqual(["won", "won", "all won"]);
    expect(one.hows().every((how) => how === "right")).toBe(true);
    expect(new Set(one.kept.found).size).toBe(SONGS);
  });

  it("nothing sounds, and no picture is there, before all is played: not by the space bar, by waiting, or by wrong keys", () => {
    // It strikes a wrong key, the largest key of the computer, and then nothing for a minute.
    const one = open({ plays: (right, count) => (count < 2 ? right + 1 : count === 2 ? "clap" : undefined) });
    one.run(60);
    one.frame.again();
    one.frame.choose(0);
    one.frame.choose(0, true);
    one.run(5);
    expect(one.does()).toEqual(["find"]);
    expect(one.sounded).toEqual([]);
    expect(one.part.witnesses).toBeUndefined();
  });

  it("nobody can take a picture which was not chosen, or which is away", () => {
    const songs = new UnknownSongs({ ...optionsOf(), random: randomNumbers(1) });
    expect([songs.choose(), songs.choose(0), songs.choose(0, true)]).toEqual([false, false, false]);
    const again = new UnknownSongs(optionsOf(), { ...songs.state, step: "choose", gone: [songs.riddle!.truth === 0 ? 1 : 0] });
    expect(again.choose(undefined, true)).toBe(false);
    expect(again.choose(songs.riddle!.truth === 0 ? 1 : 0)).toBe(false);
    expect(again.choose(3)).toBe(false);
    expect(again.choose(songs.riddle!.truth)).toBe(true);
  });

  it("one listens to the pictures and to the song itself as often as one likes", () => {
    const one = open({ taps: (_, count) => ([0, 1, 2, 1, "again", 2, 0] as const)[count] });
    one.run(200, () => one.kept.step === "choose" && one.parts.filter((part) => part.do === "hear").length === 8);
    one.run(5);
    expect(one.part.do).toBe("choose");
    expect(one.changes.every((change) => change === "heard")).toBe(true);
    expect(one.part).toMatchObject({ clues: 0, wins: true, progress: { won: 0 } });
  });

  it("if nothing is chosen, the song sounds again, at most three times", () => {
    const one = open({ taps: () => undefined });
    one.run(400);
    expect(one.sounded).toHaveLength(4);
    expect(one.part.do).toBe("choose");
  });

  it("a wrong picture goes away, and tones are shown beside the notes; then another song comes later in its place", () => {
    const one = open({ taps: (part, count) => (count < 2 ? errs(part) : part.witnesses!.now === undefined ? part.witnesses!.truth : "take") });
    one.run(100, () => one.changes.includes("more help"));
    const [first] = one.kept.used;
    one.run(60, () => one.part.do === "hear" && one.part.witnesses!.now === undefined && one.part.clues === 1);
    expect(one.part.witnesses!.left).toHaveLength(2);
    one.run(100, () => one.changes.includes("helped"));
    expect(one.kept).toMatchObject({ open: [1, 2, 0], helped: [1, 0, 0], found: [], step: "play", gone: [] });
    expect(one.kept.used[0]).toBe(first);
    expect(one.kept.used).toHaveLength(2);
  });

  it("whoever always takes a wrong picture comes to the end at the third time", () => {
    const one = open({ taps: errs });
    one.run(4000);
    expect(one.status).toBe("done");
    expect(one.changes.filter((change) => change === "helped")).toHaveLength(2 * SONGS);
    expect(one.changes.filter((change) => change === "won" || change === "all won")).toHaveLength(SONGS);
  });

  it("wrong keys cost nothing; the key is shown after three, and only for this note", () => {
    const one = open({ plays: (right, count) => (count < 3 ? right + 1 : right) });
    one.run(60, () => one.rules.next.do === "find" && one.rules.next.showKeys);
    expect(one.hows()).toEqual(["mistake", "mistake", "mistake"]);
    one.run(5, () => one.hows().includes("right"));
    expect(one.rules.next).toMatchObject({ do: "find", showKeys: false });
    one.run(200, () => one.changes.includes("won"));
    expect(one.changes).toContain("won");
  });

  it("goes on at the same place; what is damaged begins anew", () => {
    const one = open({ taps: (part, count) => (count < 2 || part.witnesses!.now === undefined ? (part.progress!.won === 0 ? (part.witnesses!.now === undefined ? part.witnesses!.truth : "take") : errs(part)) : "take") });
    one.run(300, () => one.changes.includes("more help"));
    const again = open({ state: JSON.parse(JSON.stringify(one.states.at(-1))), seed: 9 });
    expect(JSON.stringify(again.rules.next)).toBe(JSON.stringify(one.rules.next));
    expect(again.rules.next).toMatchObject({ do: "hear", progress: { won: 1 }, clues: 1 });
    const good = one.states.at(-1) as UnknownSongsState;
    for (const state of [null, 3, {}, { ...good, open: [7] }, { ...good, helped: [1] }, { ...good, used: ["1-02 1-03 1-04 1-08"] }, { ...good, used: [] }, { ...good, found: 3 }]) {
      expect(new UnknownSongs(optionsOf(), state).state).toMatchObject({ open: [0, 1, 2], helped: [0, 0, 0], gone: [], step: "play" });
    }
    // The true one never goes away.
    const { truth } = new UnknownSongs(optionsOf(), good).riddle!;
    expect(new UnknownSongs(optionsOf(), { ...good, gone: [truth] }).state).toMatchObject({ gone: [], step: "play", open: good.open });
  });
});

describe("the robot", () => {
  const OTHERS = ["listen", "eye", "beat", "phrases", "concert"] as const;
  const play = (robot: Robot, song = NACHTMUSIK, seed = 1, minutes = 60) => playLevel(robot, seed, { song, only: "ear", won: ["listen"], games: { ear: "unknownsong" }, minutes });
  /** Neither knows nor listens. */
  const GUESSES: Robot = { name: "guesses the picture", chooses: ({ witnesses }, random) => witnesses!.now ?? pick(random, witnesses!.ready) };
  /** Hears nothing and knows no song, but sees the rings beside the notes. */
  const DEAF: Robot = { name: "is deaf", chooses: ({ witnesses, clues }, random) => (clues! > 0 ? witnesses!.truth : (witnesses!.now ?? pick(random, witnesses!.ready))) };

  it.each(songs.map((song, i) => [song.file, song, i] as const))("%s: to the end, whoever plays", (_, song, i) => {
    for (const robot of process.env.ROBOT_ALL === undefined ? [[WRONG_KEYS, GUESSES, PERFECT][i % 3]] : [PERFECT, BY_KEYS, WRONG_KEYS, GUESSES, DEAF]) {
      const { problems, sittings: [{ isDone, mistakes }] } = play(robot, song);
      expect([robot.name, problems, isDone]).toEqual([robot.name, [], true]);
      if (robot === PERFECT || robot === BY_KEYS) expect(mistakes).toBe(0);
    }
  });

  it.each([HESITATES, SOMETIMES_UNHEARD, BY_KEYS, BY_MIDI, GUESSES, DEAF].map((robot) => [robot.name, robot] as const))("%s: also to the end", (_, robot) => {
    for (const seed of [1, 2]) {
      const { problems, sittings: [{ isDone }] } = play(robot, NACHTMUSIK, seed);
      expect([problems, isDone]).toEqual([[], true]);
    }
  });

  it.each(["keys", "piano"] as const)("gives up and comes back, by the %s", (way) => {
    const { problems, done } = playLevel({ ...GIVES_UP, way }, 1, { song: NACHTMUSIK, won: OTHERS, games: { ear: "unknownsong" } });
    expect(problems).toEqual([]);
    expect(done).toContain("ear");
  });

  it("nobody wins by nonsense within four minutes", () => {
    for (const robot of NONSENSE) for (const seed of [1, 2]) {
      const { problems, sittings: [{ isDone }] } = play(robot, NACHTMUSIK, seed, 4);
      expect([robot.name, problems, isDone]).toEqual([robot.name, [], false]);
    }
  });

  it("guessing takes much longer than knowing", () => {
    const seconds = (robot: Robot) => [1, 2, 3, 4, 5, 6].reduce((sum, seed) => sum + play(robot, NACHTMUSIK, seed).sittings[0].seconds, 0) / 6;
    const [knows, guesses, deaf] = [seconds(PERFECT), seconds(GUESSES), seconds(DEAF)];
    if (process.env.ROBOT_TIMES !== undefined) process.stderr.write(`${JSON.stringify({ knows, guesses, deaf })}\n`);
    expect(knows).toBeLessThan(200);
    expect(guesses).toBeGreaterThan(1.4 * knows);
  });
});
