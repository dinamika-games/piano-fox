// "Sleeping bear" without a browser: where the bears sleep, that the fox is still in each rest, and that only a clap in a rest wakes a bear.

import { describe, expect, it } from "vitest";
import { FoxActor } from "../src/game/foxactor.ts";
import type { Sprite } from "../src/game/sprite.ts";
import { THINGS } from "../src/game/things.ts";
import { BEAR_SAYS, sleepingBear } from "../src/games/bear.ts";
import { beatOfClap, caveOf, FOX, hopsOf, type Signs, silenceAt, silencesOf } from "../src/games/cave.ts";
import { Beat } from "../src/judge/beat.ts";
import { Judge } from "../src/judge/judge.ts";
import { InTime } from "../src/judge/intime.ts";
import { type Passage, passageOf } from "../src/judge/passage.ts";
import { PLAIN_TIME } from "../src/judge/timing.ts";
import type { NoteVerdict } from "../src/judge/try.ts";
import { gamesIn } from "../src/level/games.ts";
import { offerOf } from "../src/level/offers.ts";
import { rhythmOf } from "../src/music/parts.ts";
import type { HeadPlace } from "../src/music/sheet.ts";
import { LEVELS, loadSong } from "../src/music/songs.ts";
import { nameOfLevel } from "../src/progress/store.ts";
import { SAYS } from "../src/texts.ts";
import { rhythm } from "./game.ts";
import { playLevel, type Robot } from "./robot.ts";
import { BY_KEYS, BY_MIDI, GIVES_UP, LEAVES_OUT, NONSENSE, ONLY_CLAPS, PERFECT, SOMETIMES_UNHEARD, TOO_SLOW, WRONG_KEYS } from "./robots.ts";

const D = 20;
const TEMPO = 80;
const RHYTHMS: Record<string, Passage> = {
  "rests in between": rhythm(1, 1, 1, -1, 1, 1, 1, -1),
  "a rest at the start": rhythm(-1, 1, 1, 1, 4),
  "short rests": rhythm(1, -0.5, 0.5, 1, -0.5, 0.5, 0.5, 0.5, 1, 2),
  "a long rest": rhythm(2, 2, -3, 1),
  "an echo in the rests": rhythm(-1, 1, -1, 1, -1, 1, -1, 1),
};
const EACH = Object.entries(RHYTHMS);

describe("the rests", () => {
  it("are found by the notes, and those next to each other are one", () => {
    expect(silencesOf(rhythm(-1, 1, -1, -1, 1, -2))).toEqual([
      { from: 0, until: 1, after: undefined, before: 0 },
      { from: 2, until: 4, after: 0, before: 1 },
      { from: 5, until: 7, after: 1 },
    ]);
    expect(silencesOf(rhythm(1, 1, 2, 4))).toEqual([]);
  });

  it("at the end have a bear only if a clap there would be heard", () => {
    expect(silencesOf(rhythm(1, 1, 1.5, -0.5))).toEqual([]);
    expect(silencesOf(rhythm(1, 1, 1, -1))).toHaveLength(1);
  });
});

/** All verdicts, if somebody claps at these beats, and so many seconds late. */
function verdictsOf(passage: Passage, beats: readonly number[], delay = 0): { verdicts: NoteVerdict[]; beat: Beat } {
  const verdicts: NoteVerdict[] = [];
  let beat: Beat | undefined;
  const judge = new Judge((news) => {
    if (news.what === "beat") ({ beat } = news);
    if (news.what === "verdict") verdicts.push(news.verdict);
  });
  judge.begin(new InTime(passage, { tempo: TEMPO, time: { ...PLAIN_TIME, delay: { ...PLAIN_TIME.delay, claps: delay } } }), 0);
  for (const one of beats) judge.add({ what: "clap", seconds: beat!.secondsAt(one) + delay, certainty: 1, source: "microphone" });
  judge.setTime(60, 60);
  return { verdicts, beat: beat! };
}
/** Which rests are woken. */
function wokenBy(passage: Passage, beats: readonly number[], delay = 0): (number | undefined)[] {
  const { verdicts, beat } = verdictsOf(passage, beats, delay);
  return verdicts.filter(({ result }) => result === "too many").map((verdict) => silenceAt(silencesOf(passage), passage, beatOfClap(verdict, beat, delay)));
}

describe("a clap", () => {
  it.each(EACH)("%s: in a rest, on each of its beats, wakes the bear there", (_, passage) => {
    const right = passage.notes.map(({ start }) => start);
    silencesOf(passage).forEach(({ from, until }, k) => {
      for (let beat = from; beat < until - 1e-6 && beat < passage.length - 0.5; beat++) {
        for (const off of [-0.1, 0, 0.1]) for (const delay of [0, 0.2]) expect(wokenBy(passage, [...right, beat + off].sort((a, b) => a - b), delay), `at ${beat + off}`).toEqual([k]);
      }
    });
  });

  it.each(EACH)("%s: if it is only early or late, up to 0.45 beats, it wakes nobody", (_, passage) => {
    const right = passage.notes.map(({ start }) => start);
    for (const [i, { start }] of passage.notes.entries()) {
      const gaps = [i - 1, i + 1].flatMap((n) => passage.notes[n] ?? []).map((other) => Math.abs(other.start - start));
      for (const off of [-0.45, -0.35, -0.2, 0.2, 0.35, 0.45]) {
        // Beside quick notes, it would be one for the next note.
        if (Math.abs(off) >= Math.min(...gaps) / 2) continue;
        expect(wokenBy(passage, right.map((beat, n) => (n === i ? beat + off : beat))), `note ${i}, ${off}`).toEqual([]);
      }
    }
  });

  it.each(EACH)("%s: struck twice, it wakes nobody either", (_, passage) => {
    for (const { start } of passage.notes) {
      const claps = [...passage.notes.map((note) => note.start), start + 0.15].sort((a, b) => a - b);
      expect(wokenBy(passage, claps).filter((one) => one !== undefined), `after ${start}`).toEqual([]);
    }
  });

  it("along with the count-in does no harm, also before a rest", () => {
    const passage = RHYTHMS["a rest at the start"];
    const { verdicts } = verdictsOf(passage, [-4, -3, -2, -1, ...passage.notes.map(({ start }) => start)]);
    expect(verdicts.map(({ result }) => result)).toEqual(["right", "right", "right", "right"]);
  });
});

/** As abcjs spaces them: by the root of the length, and the rests as the notes. */
function written(passage: Passage): { heads: HeadPlace[]; signs: Signs[] } {
  const silences = silencesOf(passage);
  const place = (x: number): HeadPlace => ({ x, y: 200, width: 24, height: 18, lineDistance: D });
  const all = [...passage.notes.map(({ start, length }) => ({ start, length, rest: undefined as number | undefined })), ...silences.map(({ from, until }, rest) => ({ start: from, length: until - from, rest }))].sort((a, b) => a.start - b.start);
  const [heads, signs]: [HeadPlace[], Signs[]] = [[], []];
  let x = 150;
  for (const { length, rest } of all) {
    if (rest === undefined) heads.push(place(x));
    else signs.push({ silence: rest, places: [place(x)], isAfter: silences[rest].after !== undefined, isBefore: silences[rest].before !== undefined });
    x += 4 * D * Math.sqrt(length);
  }
  return { heads, signs };
}

describe("the cave", () => {
  it.each(EACH)("%s: a bear sleeps at each rest, between the fox and the next note, and above the stems", (_, passage) => {
    const { heads, signs } = written(passage);
    const { bears, fox, rows } = caveOf(silencesOf(passage), heads, signs, 1200)!;
    expect(bears).toHaveLength(silencesOf(passage).length);
    for (const { x, y, height, signs: { silence } } of bears) {
      const { after, before } = silencesOf(passage)[silence];
      const half = (THINGS["bear-asleep"].size[0] * height) / 2;
      expect(x - half).toBeGreaterThan(after === undefined ? rows[0].x : heads[after].x);
      if (before !== undefined) expect(x).toBeLessThan(heads[before].x);
      expect(x + half).toBeLessThanOrEqual(1200);
      expect(y).toBeLessThan(200 - 3.5 * D);
      expect(height).toBeLessThanOrEqual(1.1 * fox);
    }
  });

  it("the longer the rest, the larger the bear", () => {
    const heightOf = (rest: number) => {
      const passage = rhythm(4, -rest, 4);
      const { heads, signs } = written(passage);
      return caveOf(silencesOf(passage), heads, signs, 2000)!.bears[0].height;
    };
    expect(heightOf(0.5)).toBeLessThan(heightOf(1));
    expect(heightOf(1)).toBeLessThan(heightOf(2));
  });

  it("has two bears if a rest goes on in the next line, and none where no line is shown", () => {
    const passage = rhythm(1, 1, -2, 1, 1);
    const at = (x: number, y: number): HeadPlace => ({ x, y, width: 24, height: 18, lineDistance: D });
    const heads = [at(150, 200), at(230, 200), at(230, 430), at(310, 430)];
    const signs: Signs[] = [{ silence: 0, places: [at(310, 200)], isAfter: true, isBefore: false }, { silence: 0, places: [at(150, 430)], isAfter: false, isBefore: true }];
    const cave = caveOf(silencesOf(passage), heads, signs, 400)!;
    expect(cave.rows).toHaveLength(2);
    expect(cave.bears.map(({ y }) => y)).toEqual(cave.rows.map(({ y }) => y));
    expect(caveOf(silencesOf(passage), heads.map(() => undefined), [], 400)).toBeUndefined();
  });
});

describe("the fox", () => {
  const SPRITE = { name: "stand", loop: true, beats: 1, still: 0, moments: { takeOff: 0, landing: 1 }, frames: [{ duration: 1, paws: {} }, { duration: 1, paws: {} }], sheets: [] } as unknown as Sprite;
  const actorFor = (passage: Passage, beat: Beat, still = false) => {
    const { heads, signs } = written(passage);
    const cave = caveOf(silencesOf(passage), heads, signs, 1200)!;
    const actor = new FoxActor((where) => ("find" in where ? where.find() : undefined), () => SPRITE, () => FOX * D);
    actor.stand({ find: () => cave.rows[0] });
    actor.follow(hopsOf(passage, beat, () => cave, still), beat.length);
    return { actor, cave };
  };

  it.each(EACH.flatMap(([name, passage]) => [60, 80, 120].map((tempo) => [name, tempo, passage] as const)))("%s at %i: it leaves the ground when a note is due, and does not move in any rest", (_, tempo, passage) => {
    const beat = new Beat(5, tempo);
    const { actor, cave } = actorFor(passage, beat);
    const silences = silencesOf(passage);
    let last = actor.pictureAt(0, false)!;
    for (let now = 0.01; now < beat.secondsAt(passage.length); now += 0.01) {
      const picture = actor.pictureAt(now, false)!;
      const at = beat.beatAt(now);
      if (silences.some(({ from, until }) => at > from + 0.02 && at < until - 0.02)) expect([picture.x, picture.y], `at beat ${at}`).toEqual([last.x, last.y]);
      last = picture;
    }
    for (const [i, { start }] of passage.notes.entries()) {
      const { actor: other } = actorFor(passage, beat);
      const before = other.pictureAt(beat.secondsAt(start) - 0.005, false)!;
      const after = other.pictureAt(beat.secondsAt(start) + 0.05, false)!;
      expect(after.x, `note ${i}`).toBeGreaterThan(before.x);
    }
    expect(last.x).toBe(cave.spots.at(-1)!.x);
  });

  it("with less motion, it is simply at each note from its time on", () => {
    const passage = RHYTHMS["rests in between"];
    const beat = new Beat(5, TEMPO);
    const { actor, cave } = actorFor(passage, beat, true);
    for (let now = 0; now < beat.secondsAt(passage.length) - 0.01; now += 0.01) {
      const at = passage.notes.filter(({ start }) => beat.secondsAt(start) <= now).length - 1;
      expect(actor.pictureAt(now, true)!.x, `at ${now}`).toBe(at < 0 ? cave.rows[0].x : cave.spots[at].x);
    }
  });
});

describe("in the levels", () => {
  it("is offered where at least two phrases have a rest to be clapped around, and with two hands not for the rests of one of them", async () => {
    const fitting: string[] = [];
    for (const { world, level } of LEVELS) {
      const song = await loadSong(world, level);
      const name = nameOfLevel(world, level);
      if (name >= "1-07" && offerOf("bear").fits!(song)) fitting.push(name);
      const withBears = rhythmOf(song).phrases.filter((phrase) => silencesOf(passageOf(rhythmOf(song), [phrase], "claps")).length > 0);
      expect(offerOf("bear").fits!(song), name).toBe(withBears.length >= 2);
    }
    expect(fitting).toEqual(["1-07", "2-01", "2-06", "2-07", "2-09", "2-10", "3-01", "3-06", "5-01", "5-03", "5-05", "5-06"]);
    expect(gamesIn("beat", await loadSong(1, 7), "claps")[0]).toBe("bear");
  });

  it("hushes only for a clap in a rest, and not for one too many elsewhere", () => {
    expect(BEAR_SAYS.mistakes.woken).toBe(SAYS.hush);
    expect(BEAR_SAYS.mistakes["too many"]).toBe("");
    expect(Object.values(SAYS)).toContain(BEAR_SAYS.begin);
    expect(sleepingBear.rules).toBe("clapping");
  });
});

/** Claps in the first rest, or somewhere where nothing is, until it has seen the bear often enough. */
const WAKES: Robot = { name: "claps in the rests", strikes: ({ note, part, beat, seen, random }) => {
  const next = part.passage.notes[note.index + 1]?.start ?? part.passage.length;
  const isBeforeRest = next - note.start - note.length >= 1 - 1e-6;
  return [{ what: "clap" }, ...(isBeforeRest && random() < 0.7 * 0.75 ** seen ? [{ what: "clap" as const, late: note.length * beat! }] : [])];
} };

describe("the robot", () => {
  const SOME = [[1, 7], [2, 7], [3, 6], [5, 5]] as const;
  it.each(SOME.flatMap(([world, level]) => [PERFECT, BY_KEYS, BY_MIDI, ONLY_CLAPS, LEAVES_OUT, WRONG_KEYS, WAKES, TOO_SLOW, SOMETIMES_UNHEARD, GIVES_UP].map((robot) => [`${world}-0${level}`, robot.name, world, level, robot] as const)))("%s as a child which %s: it comes to the end, and no promise is broken", async (_, __, world, level, robot) => {
    const song = await loadSong(world, level);
    let done = false;
    // Who gives up comes back on another day; here, each time is a new one, so it only has to break no promise.
    for (const seed of [1, 2]) {
      const report = playLevel(robot, seed, { song, only: "beat", games: { beat: "bear" }, won: ["listen", "ear", "eye"], minutes: 600 });
      expect(report.problems).toEqual([]);
      done ||= report.done.includes("beat");
      if (robot === PERFECT || robot === BY_KEYS) expect(report.sittings[0]).toMatchObject({ isDone: true, mistakes: 0, offers: 0, most: 1 });
      if (robot === WAKES) expect(report.sittings[0].mistakes).toBeGreaterThan(0);
    }
    if (robot !== GIVES_UP) expect(done).toBe(true);
  });

  it("who gives up in the midst and comes back wins it, too", async () => {
    const song = await loadSong(1, 7);
    const report = playLevel(GIVES_UP, 1, { song, games: { beat: "bear" }, minutes: 600 });
    expect(report.problems).toEqual([]);
    expect(report.done).toContain("beat");
  });

  it.each(NONSENSE.map((robot) => [robot.name, robot] as const))("nobody wins who %s", async (_, robot) => {
    const report = playLevel(robot, 1, { song: await loadSong(1, 7), only: "beat", games: { beat: "bear" }, won: ["listen", "ear", "eye"], minutes: 4 });
    expect(report.problems).toEqual([]);
    expect(report.done).not.toContain("beat");
  });
});
