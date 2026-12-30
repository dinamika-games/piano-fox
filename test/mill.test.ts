// "The mill" without a browser: which rests are clapped, how keys and claps are judged in one passage, and that children come to its end.

import { describe, expect, it } from "vitest";
import { hasMill, millSongOf } from "../src/games/millsong.ts";
import { MILL_SAYS } from "../src/games/mill.ts";
import type { Played, Source } from "../src/input/played.ts";
import { Beat } from "../src/judge/beat.ts";
import { Count } from "../src/judge/count.ts";
import { InTime } from "../src/judge/intime.ts";
import { Judge } from "../src/judge/judge.ts";
import { type Passage, passageOf } from "../src/judge/passage.ts";
import { PLAIN_TIME } from "../src/judge/timing.ts";
import type { NoteVerdict } from "../src/judge/try.ts";
import { gamesIn } from "../src/level/games.ts";
import { offerOf } from "../src/level/offers.ts";
import { LEVELS, loadSong } from "../src/music/songs.ts";
import { hasClaps, playedIn, type Song } from "../src/music/song.ts";
import { SAYS } from "../src/texts.ts";
import { playLevel, type Robot } from "./robot.ts";
import { BY_KEYS, BY_MIDI, ERRS_BY_MIDI, GIVES_UP, LEAVES_OUT, NONSENSE, PERFECT, SOMETIMES_UNHEARD, TOO_SLOW, WRONG_KEYS } from "./robots.ts";

const songs = await Promise.all(LEVELS.map(async ({ world, level, file }) => ({ world, level, file, song: await loadSong(world, level) })));
const named = songs.map((one) => [one.file.slice(6, 10), one.song] as const);
const songAt = (name: string): Song => named.find(([one]) => one === name)![1];
const NOT_THERE = ["4-08", "4-10", "5-02", "5-08"];

describe("the song of the mill", () => {
  it("has enough rests in most songs", () => {
    expect(named.filter(([, song]) => !hasMill(millSongOf(song))).map(([name]) => name)).toEqual(NOT_THERE);
  });

  it.each(named)("%s keeps all its tones where they were, and each rest has one clap", (_, song) => {
    const mill = millSongOf(song);
    const { hand } = song.written.hands[0];
    for (const phrase of mill.phrases) {
      const own = song.phrases.find(({ start }) => start === phrase.start)!;
      const before = playedIn({ ...own, plays: hand });
      for (const { key, start, length } of phrase.notes) {
        const same = before.find((one) => one.key === key && one.start === start);
        expect(same).toBeDefined();
        expect(length).toBeGreaterThan(0);
        expect(length).toBeLessThanOrEqual(same!.length + 1e-6);
      }
      // What is clapped lies in no tone, and has a sign of its own in the text.
      const signs = new Set(mill.written.phrases[phrase.written].items[hand]!.flatMap((item) => (item.kind === "rest" ? [item.place.from] : [])));
      const claps = phrase.claps!;
      expect(claps.length).toBeGreaterThan(0);
      for (const clap of claps) {
        expect(signs.has(clap.places[0].from)).toBe(true);
        expect(phrase.notes.some(({ start, length }) => start < clap.start + clap.length - 1e-6 && clap.start < start + length - 1e-6)).toBe(false);
      }
      expect(new Set(claps.map(({ start }) => start)).size).toBe(claps.length);
    }
  });

  it.each(named)("%s has bars as long as before", (_, song) => {
    const { hand } = song.written.hands[0];
    const lengths = ({ written }: Song) => written.phrases.map(({ items }) => {
      const bars = [0];
      for (const item of items[hand] ?? []) if (item.kind === "bar") bars.push(0);
      else if (item.kind !== "ending") bars[bars.length - 1] += item.length;
      return bars.map((bar) => Math.round(bar * 64));
    });
    expect(lengths(millSongOf(song))).toEqual(lengths(song));
  });

  it("is offered only where there is enough to clap, and says no more than four phrases", () => {
    expect(gamesIn("beat", songAt("4-05"), "piano")).toContain("mill");
    expect(gamesIn("beat", songAt("4-04"), "piano")).not.toContain("mill");
    for (const name of NOT_THERE) expect(gamesIn("beat", songAt(name), "piano")).not.toContain("mill");
    expect(offerOf("mill").says).toBe(MILL_SAYS);
    const said = Object.values(MILL_SAYS);
    expect(new Set(said).size).toBeLessThanOrEqual(4);
    for (const text of said) expect(Object.values(SAYS)).toContain(text);
  });
});

/** C, a clap, D, E, a clap, at 60 beats a minute. */
const KEYS = [60, "clap", 62, 64, "clap"] as const;
const PASSAGE: Passage = {
  notes: KEYS.map((key, index) => ({ index, keys: key === "clap" ? key : [key], start: index, length: 1, notes: [], phrase: 0 })),
  length: 5, beatsPerBar: 4, upbeat: 0,
};
type Strike = [what: Played["what"] | "unclear", beat: number, certainty?: number];

function verdictsOf(strikes: readonly Strike[], { source = "microphone", waits = false }: { source?: Source; waits?: boolean } = {}): NoteVerdict[] {
  const verdicts: NoteVerdict[] = [];
  let beat = new Beat(0, 60);
  const judge = new Judge((news) => {
    if (news.what === "beat" && news.countIn > 0) ({ beat } = news);
    if (news.what === "verdict") verdicts.push(news.verdict);
  });
  judge.begin(new InTime(PASSAGE, { tempo: 60, time: PLAIN_TIME, waits }), 10);
  for (const [what, at, certainty = 0.95] of strikes) {
    const seconds = beat.secondsAt(at) + PLAIN_TIME.delay.piano;
    if (what === "unclear") judge.addUnclear(seconds);
    else judge.add({ what, seconds, certainty: what === "clap" ? 0.5 : certainty, source });
  }
  for (let now = 10; now < 40; now += 0.05) judge.setTime(now, now - 0.3);
  return verdicts;
}
const results = (...given: Parameters<typeof verdictsOf>) => verdictsOf(...given).map(({ result }) => result);
const RIGHT: Strike[] = [[60, 0], ["clap", 1], [62, 2], [64, 3], ["clap", 4]];
/** `RIGHT` with another strike at the first rest. */
const atRest = (...others: Strike[]): Strike[] => [RIGHT[0], ...others, ...RIGHT.slice(2)];

describe("keys and claps in one passage", () => {
  it.each(["microphone", "computer keys", "screen"] as const)("are right in time, by %s", (source) => {
    expect(results(RIGHT, { source })).toEqual(Array(5).fill("right"));
  });

  it("take no key for a clap", () => {
    expect(results(atRest([60, 1])).at(-1)).toBe("missing");
    expect(results(atRest([60, 1]), { source: "midi" }).at(-1)).toBe("missing");
  });

  it("are not sure at a rest where a tone was not clear, as a clap may seem to be one", () => {
    expect(results(atRest([67, 1, 0.5]))[1]).toBe("not sure");
  });

  it("do not mind a clap where a key is due", () => {
    expect(results([["clap", 0.3], ...RIGHT, ["clap", 2.4]])).toEqual(Array(5).fill("right"));
  });

  it("never take a noise before a rest for a clap which came too early", () => {
    expect(results(atRest(["clap", 0.6], ["clap", 1]))).toEqual(Array(5).fill("right"));
    expect(results(atRest(["clap", 0.6]))[1]).toBe("not sure");
    // A finger on the screen makes no noise.
    expect(results(atRest(["clap", 0.6]), { source: "screen" })[1]).toBe("too early");
  });

  it("wait for a late clap, but not for one which was left out", () => {
    const late = verdictsOf([RIGHT[0], ["clap", 2.5], [62, 3.5], [64, 4.5], ["clap", 5.5]], { waits: true });
    expect(late.map(({ result }) => result)).toEqual(["right", "hesitated", "hesitated", "hesitated", "hesitated"].map((one, i) => (late[i].result === "right" ? "right" : one)));
    expect(late[1].result).toBe("hesitated");
    expect(results(atRest(), { waits: true })).toEqual(["right", "missing"]);
  });

  it("have no tick where a clap is due, but in a rhythm all ticks stay", () => {
    const count = new Count(PASSAGE, 60);
    expect([0, 1, 2, 3, 4].map((beat) => count.isSilentAt(beat))).toEqual([false, true, false, false, true]);
    const rhythm = new Count({ ...PASSAGE, notes: PASSAGE.notes.filter(({ keys }) => keys === "clap") }, 60);
    expect(rhythm.isSilentAt(1)).toBe(false);
  });

  it("are both in the passage of a phrase, in their order", () => {
    const mill = millSongOf(songAt("4-05"));
    expect(hasClaps(mill)).toBe(true);
    const { notes } = passageOf(mill, [mill.phrases[0]]);
    expect(notes.filter(({ keys }) => keys === "clap")).toHaveLength(mill.phrases[0].claps!.length);
    expect(notes.map(({ start }) => start)).toEqual(notes.map(({ start }) => start).sort((a, b) => a - b));
    expect(notes.map(({ index }) => index)).toEqual(notes.map((_, i) => i));
  });
});

const SOME = process.env.ROBOT_ALL !== undefined ? named.filter(([name]) => (name >= "4-05" || name < "2") && !NOT_THERE.includes(name)).map(([name]) => name) : ["1-01", "4-05", "5-04", "5-05", "5-06"];
const LIMIT = 600_000;

describe.each(SOME)("a child in %s", (name) => {
  const play = (robot: Robot, seed = 1) => playLevel(robot, seed, { song: songAt(name), won: ["listen", "ear", "eye"], only: "beat", games: { beat: "mill" }, minutes: 600 });

  it.each([PERFECT, BY_KEYS, BY_MIDI].map((robot) => [robot.name, robot] as const))("%s wins without help, and gets no star for it", (_, robot) => {
    const { problems, sittings: [sitting], stars } = play(robot);
    expect(problems).toEqual([]);
    expect([sitting.isDone, sitting.mistakes, sitting.unsure]).toEqual([true, 0, 0]);
    expect(stars).toEqual({});
  }, LIMIT);

  it.each([WRONG_KEYS, LEAVES_OUT, TOO_SLOW, SOMETIMES_UNHEARD, ERRS_BY_MIDI].map((robot) => [robot.name, robot] as const))("which %s comes to the end, and no promise is broken", (_, robot) => {
    const { problems, sittings: [sitting] } = play(robot);
    expect(problems).toEqual([]);
    expect(sitting.isDone).toBe(true);
  }, LIMIT);

  it("which gives up finds the same place again", () => {
    const { problems, done } = playLevel(GIVES_UP, 1, { song: songAt(name), won: ["listen", "ear", "eye"], games: { beat: "mill" }, sitsAtMost: 100, minutes: 600, days: 200 });
    // It goes on to the other sublevels, which have tests of their own.
    expect(problems.filter((problem) => problem.includes(", beat on "))).toEqual([]);
    expect(done).toContain("beat");
  }, LIMIT);
});

it.each(NONSENSE.map((robot) => [robot.name, robot] as const))("nobody wins who %s", (_, robot) => {
  const { problems, sittings: [sitting] } = playLevel(robot, 1, { song: songAt("4-05"), won: ["listen", "ear", "eye"], only: "beat", games: { beat: "mill" }, minutes: 10 });
  expect(problems).toEqual([]);
  expect(sitting.isDone).toBe(false);
}, LIMIT);
