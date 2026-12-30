// The songs of "The unknown song" (DESIGN.md, section 3): their beginnings, as the child has met them in earlier levels, and which three pictures there
// are to choose from. Why these: docs/GAMES.md, "Case 5: the unknown song". Knows no browser.

import type { Hand } from "../music/abc.ts";
import { KEYS } from "../music/songofkeys.ts";
import { readSong, type Song } from "../music/song.ts";
import { type Expected, type Passage, passageOf } from "../judge/passage.ts";
import type { SongRiddle, UnknownSongsOptions } from "../judge/unknownsongs.ts";
import { nameOfLevel } from "../progress/store.ts";
import type { TunePicture } from "./tunepictures.ts";

/** So many songs are to be found. */
export const SONGS = 3;
export const PICTURES = 3;

export interface Tune {
  /** Where the child has met it. */
  level: string;
  /** What the song tells of. */
  picture: TunePicture;
  /** Never beside another one which is nearly the same picture. */
  like?: "bird" | "night" | "plant";
  hand: Hand;
  /** As in ABC; the unit is a quarter note. */
  meter: "2/4" | "3/4" | "4/4";
  /** The key signature; flats are negative. */
  sharps: number;
  /** That of the song itself, not the slow one: so one knows it best. */
  tempo: number;
  /**
   * The beginning in ABC, without fingers, as in all reading games.
   *
   * NOTE: It is written here once more, so that the game needs not load seventeen songs. A test compares each tone with the file of its level.
   */
  notes: string;
}

/** In the order of the levels. */
export const TUNES: readonly Tune[] = [
  { level: "1-02", picture: "moon", like: "night", hand: "right", meter: "4/4", sharps: 0, tempo: 104, notes: "C C C D | E2 D2 | C E D D | C4 |" },
  { level: "1-03", picture: "lamb", hand: "right", meter: "4/4", sharps: 0, tempo: 108, notes: "E D C D | E E E2 | D D D2 | E G G2 |" },
  { level: "1-04", picture: "cuckoo", like: "bird", hand: "right", meter: "3/4", sharps: 0, tempo: 112, notes: "G E z | G E z | D C D | C2 z |" },
  { level: "1-08", picture: "bells", hand: "right", meter: "4/4", sharps: 0, tempo: 120, notes: "E E E2 | E E E2 | E G C D | E4 |" },
  { level: "2-01", picture: "bee", hand: "left", meter: "4/4", sharps: 0, tempo: 100, notes: "G,2 F,2 | E,2 z2 | D, E, F, D, | C,2 z2 |" },
  { level: "2-02", picture: "duck", like: "bird", hand: "left", meter: "4/4", sharps: 0, tempo: 104, notes: "C, D, E, F, | G,2 G,2 | A, A, A, A, | G,4 |" },
  { level: "2-03", picture: "star", like: "night", hand: "left", meter: "4/4", sharps: 0, tempo: 100, notes: "C, C, G, G, | A, A, G,2 | F, F, E, E, | D, D, C,2 |" },
  { level: "2-04", picture: "bridge", hand: "left", meter: "4/4", sharps: 0, tempo: 104, notes: "G, A, G, F, | E, F, G,2 | D, E, F,2 | E, F, G,2 |" },
  { level: "2-06", picture: "barn", hand: "left", meter: "4/4", sharps: -1, tempo: 112, notes: "F, F, F, F, | D, D, C,2 | A, A, G, G, | F,2 z2 |" },
  { level: "3-04", picture: "hat", hand: "right", meter: "2/4", sharps: 0, tempo: 96, notes: "C/C/ D/E/ | C/E/ D/B,/ | C/C/ D/E/ | C B, |" },
  { level: "3-06", picture: "cradle", like: "night", hand: "right", meter: "3/4", sharps: 0, tempo: 80, notes: "E/E/ | G E E | G z E/G/ | c B A | A G |" },
  { level: "3-07", picture: "ship", hand: "right", meter: "4/4", sharps: 0, tempo: 112, notes: "A A/A/ A A/A/ | A D F A |" },
  { level: "3-08", picture: "tree", like: "plant", hand: "right", meter: "3/4", sharps: -1, tempo: 88, notes: "C/ | F/F/ F3/2 G/ | A/A/ A3/2 F/ | G/A/ B E | G F z/ |" },
  { level: "3-09", picture: "cake", hand: "right", meter: "3/4", sharps: 1, tempo: 108, notes: "D/D/ | E D G | F2 |" },
  { level: "3-10", picture: "goose", like: "bird", hand: "right", meter: "2/4", sharps: 0, tempo: 88, notes: "C/D/ E/F/ | G/G/ G/G/ | A/F/ c/A/ | G3/2 z/ |" },
  { level: "4-09", picture: "swan", like: "bird", hand: "right", meter: "4/4", sharps: 0, tempo: 80, notes: "E2 A,/B,/C/D/ | E3/2 C/ E3/2 C/ |" },
  { level: "5-01", picture: "flower", like: "plant", hand: "right", meter: "4/4", sharps: 1, tempo: 126, notes: "G | B B B A/G/ | d3 d/c/ | B B B A/G/ | d3 |" },
];

/** What is asked for in each place: first a tune for the right hand from world 1, then one in the bass, at last one with eighths. */
const PLACES: readonly ((tune: Tune) => boolean)[] = [({ level }) => level < "2-01", ({ hand }) => hand === "left", ({ level }) => level > "3-01"];

/** As a song of its own. NOTE: Its title tells nothing, and nobody sees it. */
export function songOfTune({ hand, meter, sharps, tempo, notes }: Tune): Song {
  const isRight = hand === "right";
  const text = [
    "%abc-2.1", "X:101", "T:?", "C:Trad.", "B:None, as each has its source in the file of its level", "Z:abc-copyright CC0 1.0",
    "%%piano-fox:world 1", "%%piano-fox:level 1", `%%piano-fox:slow-tempo ${tempo}`, `M:${meter}`, "L:1/4", `Q:1/4=${tempo}`,
    isRight ? "V:RH clef=treble" : "V:LH clef=bass", `K:${KEYS[sharps + 7]}`, `[V:${isRight ? "RH" : "LH"}] ${notes}`, "",
  ];
  return readSong("an unknown song", text.join("\n"));
}

const keysOf = ({ notes }: Passage): number[] => notes.flatMap(({ keys }) => (keys === "clap" ? [] : keys));
const meanOf = (passage: Passage) => keysOf(passage).reduce((sum, key, _, all) => sum + key / all.length, 0);

/** By octaves as close to the other one as it can be: else one would only have to listen whether it is high or low. */
export function besideOf(passage: Passage, other: Passage): Passage {
  const by = 12 * Math.round((meanOf(other) - meanOf(passage)) / 12);
  return { ...passage, notes: passage.notes.map((note): Expected => ({ ...note, keys: note.keys === "clap" ? "clap" : note.keys.map((key) => key + by) })) };
}

/** Those which the child has met before the level of this song. On the pages of the developers, there may be too few of them: then all. */
function tunesBefore({ written: { world, level } }: Song): readonly Tune[] {
  const known = TUNES.filter((tune) => tune.level < nameOfLevel(world, level));
  return hasEnough(known) ? known : TUNES;
}
const hasEnough = (tunes: readonly Tune[]) => PLACES.every((fits) => tunes.some(fits));

/** Whether enough songs came before this one. */
export const hasUnknownSongs = ({ written: { world, level } }: Song): boolean => hasEnough(TUNES.filter((tune) => tune.level < nameOfLevel(world, level)));

/** For the rules. A riddle is told by the level of its song, and those of the three pictures. */
export function unknownSongs(song: Song): UnknownSongsOptions {
  const tunes = tunesBefore(song);
  const byLevel = new Map(tunes.map((tune) => [tune.level, tune]));
  const songs = new Map(tunes.map((tune) => [tune.level, songOfTune(tune)]));
  const passages = new Map([...songs].map(([level, one]) => [level, passageOf(one, one.phrases)]));
  return {
    count: SONGS,
    keys: [...new Set([...passages.values()].flatMap(keysOf))].sort((a, b) => a - b),
    draw({ number, used }, random) {
      const pick = <Item>(all: readonly Item[]): Item => all[Math.min(all.length - 1, Math.floor(random() * all.length))];
      const known = new Set(used.map((name) => name.split(" ")[0]));
      const fresh = tunes.filter(({ level }) => !known.has(level));
      const others = tunes.filter(({ level }) => level !== used.at(-1)?.split(" ")[0]);
      // Whoever comes again finds another song, of the same kind if there still is one.
      const tune = pick([fresh.filter(PLACES[number % PLACES.length]), fresh, others].find(({ length }) => length > 0)!);
      const chosen = [tune];
      while (chosen.length < PICTURES) chosen.push(pick(tunes.filter((one) => !chosen.some((other) => other === one || (other.like !== undefined && other.like === one.like)))));
      for (let i = chosen.length - 1; i > 0; i--) {
        const j = Math.min(i, Math.floor(random() * (i + 1)));
        [chosen[i], chosen[j]] = [chosen[j], chosen[i]];
      }
      return [tune, ...chosen].map(({ level }) => level).join(" ");
    },
    riddleOf(name): SongRiddle | undefined {
      const [level, ...levels] = name.split(" ");
      const all = levels.flatMap((one) => byLevel.get(one) ?? []);
      const truth = levels.indexOf(level);
      const [own, passage] = [songs.get(level), passages.get(level)];
      if (own === undefined || passage === undefined || truth < 0 || all.length !== PICTURES || new Set(levels).size !== PICTURES) return undefined;
      const versions = all.map((tune) => besideOf(passages.get(tune.level)!, passage));
      return { song: own, passage, pictures: all.map(({ picture }) => picture), versions, tempos: all.map(({ tempo }) => tempo), truth };
    },
  };
}
