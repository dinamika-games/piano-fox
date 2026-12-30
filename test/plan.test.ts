import { describe, expect, it } from "vitest";
import { fileOf, filesIn } from "../src/voice/sentences.ts";
import { FILES, offerOf, WRITTEN } from "../src/level/offers.ts";
import { gameOf, gamesIn } from "../src/level/games.ts";
import { hasRests } from "../src/level/songparts.ts";
import { TITLES, titleOf } from "../src/level/titles.ts";
import { LEVELS, loadSong } from "../src/music/songs.ts";
import { GAME_NAMES, type GameName, gamesFor, PLAN, type StopName, worksWith } from "../src/progress/plan.ts";
import { nameOfLevel } from "../src/progress/store.ts";
import { SUBLEVELS } from "../src/progress/sublevels.ts";
import { LEVEL_TEXTS, SAYS } from "../src/texts.ts";

const all = () => true;
const [PLAY, CLAP] = [fileOf(SAYS.play), fileOf(SAYS.clap)];
const EVERY = Array.from({ length: 50 }, (_, i) => nameOfLevel(Math.floor(i / 10) + 1, (i % 10) + 1));

describe("the plan of the games", () => {
  it("brings at most one new game in a level after the first", () => {
    const news = GAME_NAMES.map((name) => PLAN[name].from).filter((from) => from !== "1-01");
    expect(new Set(news).size).toBe(news.length);
    for (const from of news) expect(EVERY).toContain(from);
  });

  it("has a name on the screen for each", () => {
    for (const name of GAME_NAMES) expect(LEVEL_TEXTS.names).toHaveProperty(PLAN[name].family ?? name);
  });

  it("offers one or two in each sublevel, the new one first", () => {
    for (const level of EVERY) {
      for (const { name } of SUBLEVELS) {
        const games = gamesFor(name, level, all);
        expect(games.length, `${level} ${name}`).toBeGreaterThan(0);
        expect(games.length).toBeLessThanOrEqual(2);
        expect(new Set(games).size).toBe(games.length);
      }
      const isNew = GAME_NAMES.find((name) => PLAN[name].from === level && level !== "1-01");
      if (isNew !== undefined) expect(gamesFor(PLAN[isNew].in, level, all)[0]).toBe(isNew);
    }
  });

  it("has the shorter game for two hands first in world 5, and the run before", () => {
    for (const level of EVERY.filter((one) => one > "3-05")) expect(gamesFor("phrases", level, all), level).toEqual(level < "5-01" ? ["run", "cub"] : ["cub", "run"]);
  });

  it("lets each game come again after its first level, except the adventures", () => {
    const later = (name: GameName) => EVERY.filter((level) => level > PLAN[name].from && gamesFor(PLAN[name].in, level, all).includes(name)).length;
    for (const name of GAME_NAMES) if (PLAN[name].only) expect(later(name), name).toBe(0);
    else expect(later(name), name).toBeGreaterThan(0);
  });

  it("has the adventure instead of the concert, and only the newest of a family", () => {
    expect(gamesFor("concert", "1-10", all)).toEqual(["race"]);
    expect(gamesFor("concert", "1-10", (name) => name !== "race")).toEqual(["concert"]);
    expect(gamesFor("concert", "2-09", all)).toEqual(["concert"]);
    for (const level of EVERY) expect(gamesFor("ear", level, all).filter((name) => PLAN[name].family === "detective").length).toBeLessThanOrEqual(1);
  });

  it("has no keys for who only claps", () => {
    const claps = (stop: StopName, level: string) => gamesFor(stop, level, (name) => worksWith(PLAN[name].with, "claps"));
    expect(claps("beat", "4-05")).not.toContain("mill");
    expect(claps("ear", "1-05")).toEqual([]);
  });
});

describe("the games which are written", () => {
  it("have a place in the plan, and the first of each sublevel is there", () => {
    for (const file of FILES) expect(GAME_NAMES).toContain(file);
    for (const { games } of SUBLEVELS) expect(WRITTEN).toContain(games[0]);
  });

  it.each(WRITTEN)("%s says at most four phrases", (name) => {
    // On a digital piano, "clap" is another word: only one of the two is said.
    const says = filesIn(offerOf(name).says).filter((file, _, files) => file !== PLAY || !files.some((other) => other === CLAP));
    expect(says.length).toBeLessThanOrEqual(4);
  });

  it("can be made from each song which they are offered for", async () => {
    for (const { world, level } of LEVELS) {
      const song = await loadSong(world, level);
      for (const { name } of SUBLEVELS) {
        const games = gamesIn(name, song, "piano");
        expect(games.length, `${nameOfLevel(world, level)} ${name}`).toBeGreaterThan(0);
        for (const game of games) expect(gameOf(game, song).rules.kind).toBeTypeOf("string");
      }
    }
  });

  it("have songs with rests for the bear in its first level", async () => {
    expect(hasRests(await loadSong(1, 7))).toBe(true);
    expect(hasRests(await loadSong(4, 5))).toBe(true);
  });
});

describe("the title of a song", () => {
  it("in another language is one of its file", async () => {
    for (const [name, titles] of Object.entries(TITLES)) {
      const [world, level] = name.split("-").map(Number);
      const song = await loadSong(world, level);
      for (const [code, title] of Object.entries(titles)) {
        expect(song.written.titles, name).toContain(title);
        expect(titleOf(song, code)).toBe(title);
      }
      expect(titleOf(song, "xx")).toBe(song.written.titles[0]);
    }
  });
});
