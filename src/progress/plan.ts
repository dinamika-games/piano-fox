// Which game trains what, and from which level on a child meets it (DESIGN.md, section 3, "Which game when"). All games stand here, also those
// which nobody has written yet: a game is offered as soon as its file is in `../level/offers/`, so nobody has to change this list for it.
// Why each comes where it does: docs/WORLDS.md. Knows no browser.

import type { Way } from "../hello/flow.ts";

export type SublevelName = "listen" | "ear" | "eye" | "beat" | "phrases" | "concert";
/** "extra" stands beside the way through the level: whoever likes plays it, and nothing waits for it. */
export type StopName = SublevelName | "extra";
/** What the child plays with. For "nothing", it only listens. */
export type With = "nothing" | "piano" | "hands";

export interface Planned {
  readonly in: StopName;
  readonly with: With;
  /** By `nameOfLevel`: the level in which it is new. At most one for each level after the first. */
  readonly from: string;
  /** Only in the level `from`, and there instead of all others of its sublevel. */
  readonly only?: true;
  /** From this level on, it stands before the older ones of its sublevel, so it is what a child without a choice of its own plays. */
  readonly firstFrom?: string;
  /** Of the same family, only the newest one is played. Its name on the screen is that of the family. */
  readonly family?: "detective";
}

const plan = <Name extends string>(games: Record<Name, Planned>) => games;

/** NOTE: The first one of each sublevel is always there, and has to stay the first: what was begun in it is kept under the name of the sublevel. */
export const PLAN = plan({
  listen: { in: "listen", with: "nothing", from: "1-01" },

  burrows: { in: "ear", with: "piano", from: "1-01" },
  falsetone: { in: "ear", with: "piano", from: "1-05", family: "detective" },
  echo: { in: "ear", with: "piano", from: "2-05" },
  missingtone: { in: "ear", with: "piano", from: "2-07", family: "detective" },
  falserhythm: { in: "ear", with: "hands", from: "3-09", family: "detective" },
  swappedbars: { in: "ear", with: "piano", from: "4-06", family: "detective" },
  unknownsong: { in: "ear", with: "piano", from: "5-03", family: "detective" },

  stones: { in: "eye", with: "piano", from: "1-01" },
  climbing: { in: "eye", with: "piano", from: "2-03" },
  goosechase: { in: "eye", with: "piano", from: "3-07" },
  snowedtracks: { in: "eye", with: "piano", from: "4-02" },

  hurdles: { in: "beat", with: "hands", from: "1-01" },
  woodpecker: { in: "beat", with: "hands", from: "1-02" },
  bear: { in: "beat", with: "hands", from: "1-07" },
  raft: { in: "beat", with: "hands", from: "3-04" },
  mill: { in: "beat", with: "piano", from: "4-05" },

  run: { in: "phrases", with: "piano", from: "1-01" },
  // In world 5, "The run" brings each phrase three times, and this one twice: about two thirds of the time.
  cub: { in: "phrases", with: "piano", from: "3-05", firstFrom: "5-01" },

  concert: { in: "concert", with: "piano", from: "1-01" },
  race: { in: "concert", with: "piano", from: "1-10", only: true },
  maze: { in: "concert", with: "piano", from: "2-10", only: true },
  rapids: { in: "concert", with: "piano", from: "3-10", only: true },
  sledge: { in: "concert", with: "piano", from: "4-10", only: true },
  northernlights: { in: "concert", with: "piano", from: "5-10", only: true },

  ownsong: { in: "extra", with: "piano", from: "1-08" },
});
export type GameName = keyof typeof PLAN;
export const GAME_NAMES = Object.keys(PLAN) as GameName[];

/** A child chooses between so many. */
const CHOICES = 2;

/** Whether it works as the child plays now: who only claps has no keys; with those of the screen, all of it works. */
export const worksWith = (what: With, way: Way): boolean => what !== "piano" || way !== "claps";

/** From 0 on. NOTE: It may be larger than the number of songs, as a level without a song counts, too. */
const numberOf = (level: string): number => {
  const [world, one] = level.split("-").map(Number);
  return 10 * (world - 1) + one - 1;
};

/**
 * What a child can choose from in a sublevel of this level: one game, or two. A new one is always among them, and is the first; if it knows more than
 * two, they take turns from level to level. `isThere`: whether it is written, fits this song, and can be played now.
 */
export function gamesFor(stop: StopName, level: string, isThere: (name: GameName) => boolean): GameName[] {
  const known = GAME_NAMES.filter((name) => PLAN[name].in === stop && (PLAN[name].only === true ? PLAN[name].from === level : PLAN[name].from <= level) && isThere(name));
  const own = known.find((name) => PLAN[name].only);
  if (own !== undefined) return [own];
  const all = known.filter((name) => PLAN[name].family === undefined || !known.some((other) => PLAN[other].family === PLAN[name].family && PLAN[other].from > PLAN[name].from));
  const isNew = all.find((name) => PLAN[name].from === level && level !== FIRST);
  const others = all.filter((name) => name !== isNew);
  const turned = others.map((_, i) => others[(i + numberOf(level)) % others.length]);
  // Two are always in the same order, so that a child finds each in its place; only `firstFrom` changes it, once.
  const chosen = isNew !== undefined ? [isNew, ...turned] : others.length > CHOICES ? turned : others;
  const isFirst = (name: GameName) => name === isNew || (PLAN[name].firstFrom !== undefined && PLAN[name].firstFrom <= level);
  return chosen.slice(0, CHOICES).sort((one, other) => Number(isFirst(other)) - Number(isFirst(one)));
}
const FIRST = "1-01";
