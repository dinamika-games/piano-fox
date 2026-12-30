// The morning round (DESIGN.md, section 5): which two or three phrases of earlier levels come back at the start of a session, by how long ago and how shaky
// they were. Knows no browser and no clock. Why so: docs/SESSIONS.md, "The morning round".

import type { KeptGame } from "../game/keeping.ts";
import type { Day } from "../game/stars.ts";
import type { Phrase, Song } from "../music/song.ts";
import { finishedIn, type PhraseRecord, RESTS, withPlayed } from "./phrases.ts";
import type { LevelProgress, ProgressStore, Session } from "./store.ts";

/** A single phrase would not mix anything. */
const LEAST = 2;
const MOST = 3;
/** So many songs are looked at: more phrases would not fit into the round anyway, and each song is a file. */
const MOST_SONGS = 6;

export interface RoundPhrase {
  /** By `nameOfLevel`. */
  level: string;
  /** Which of `written.phrases`. */
  phrase: number;
}

const daysOf = (day: Day): number => Date.parse(`${day}T00:00:00Z`) / 86_400_000;

/** 1: it is due today; 2: it has waited twice as long as it should. A day which is still to come is of a wrong clock, so nobody knows how long ago it was. */
function urgencyOf({ day, steady }: Pick<PhraseRecord, "day" | "steady">, today: Day): number {
  const age = daysOf(today) - daysOf(day);
  return age < 0 ? 1 : age / RESTS[steady];
}

/** The day on which all phrases of the level were won; `undefined`: not yet, so the child still works at them there. */
const wonOn = ({ stars, done }: LevelProgress): Day | undefined => done.phrases ?? stars.notes;

/** Of a level which was won before anything was written down of its phrases, nobody knows how shaky they were. */
const unknown = (phrase: number, day: Day): PhraseRecord => ({ phrase, day, mistakes: 0, steady: 1 });

/** By the clock of the device: whether one still says "Good morning!" */
export const isMorning = (now: Date): boolean => now.getHours() < 12;

/** Whether a round is to be offered today at all. `isFresh`: the child has just sat down, and has not played yet. */
export const mayHaveRound = ({ morning }: Pick<Session, "morning">, today: Day, isFresh: boolean): boolean => isFresh && morning !== today;

/** Of which levels the songs are needed for `chooseRound`, the most urgent one first. `next`: where the child goes on now, and practises anyway. */
export function levelsForRound({ levels }: Pick<Session, "levels">, next: string | undefined, today: Day): string[] {
  const all = Object.entries(levels).flatMap(([name, level]) => {
    const day = wonOn(level);
    if (day === undefined || name === next) return [];
    const urgency = Math.max(...(level.phrases ?? [unknown(0, day)]).map((one) => urgencyOf(one, today)));
    return urgency >= 1 ? [{ name, urgency }] : [];
  });
  return all.sort((a, b) => b.urgency - a.urgency || (a.name < b.name ? -1 : 1)).slice(0, MOST_SONGS).map(({ name }) => name);
}

/** What is played, and in which rhythm. */
const soundOf = ({ notes }: Pick<Phrase, "notes">): string => notes.map(({ key, hand, start }) => `${hand} ${key} ${start.toFixed(3)}`).join();

/** Each phrase of a song once, by its `written` number. */
function phrasesOf({ phrases }: Pick<Song, "phrases">): Phrase[] {
  const known = new Set<number>();
  return phrases.filter(({ written }) => !known.has(written) && known.add(written) !== undefined);
}

/**
 * Two or three phrases, from the first level to the last; none if fewer are due. The most urgent ones, but rather of different songs. None which sounds like
 * another one of the round, as in "Hot Cross Buns". `songs`: by the names from `levelsForRound`; one which could not be loaded may be missing.
 */
export function chooseRound({ levels }: Pick<Session, "levels">, songs: ReadonlyMap<string, Song>, today: Day): RoundPhrase[] {
  const due = [...songs].flatMap(([level, song]) => {
    const { phrases: records = [], ...progress } = levels[level] ?? { stars: {}, done: {} };
    const day = wonOn({ ...progress, begun: {} });
    if (day === undefined) return [];
    return phrasesOf(song).map((phrase) => {
      const record = records.find((one) => one.phrase === phrase.written) ?? unknown(phrase.written, day);
      return { level, phrase: phrase.written, urgency: urgencyOf(record, today), mistakes: record.mistakes, sound: soundOf(phrase) };
    });
  }).filter(({ urgency }) => urgency >= 1);
  due.sort((a, b) => b.urgency - a.urgency || b.mistakes - a.mistakes || (a.level < b.level ? -1 : a.level > b.level ? 1 : a.phrase - b.phrase));
  const chosen: typeof due = [];
  for (const isOtherSong of [true, false]) {
    for (const one of due) {
      if (chosen.length < MOST && !chosen.some(({ sound, level }) => sound === one.sound || (isOtherSong && level === one.level))) chosen.push(one);
    }
  }
  if (chosen.length < LEAST) return [];
  return chosen.sort((a, b) => (a.level < b.level ? -1 : a.level > b.level ? 1 : a.phrase - b.phrase)).map(({ level, phrase }) => ({ level, phrase }));
}

/** A song of its own with only this phrase, for the rules. */
export function pieceOf(song: Song, phrase: number): Song {
  const own = phrasesOf(song).find(({ written }) => written === phrase);
  if (own === undefined) throw new Error(`${song.file} has no phrase ${phrase}.`);
  return { ...song, phrases: [own] };
}

/**
 * One phrase of the round is over. The others which sound the same are known just as well. NOTE: What was won before anything was written down of its phrases is
 * written down now, or only this one would ever come back.
 */
export function afterRound(level: LevelProgress, song: Song, phrase: number, result: { mistakes: number; isLetGo?: boolean }, today: Day): PhraseRecord[] {
  const all = phrasesOf(song);
  const day = wonOn(level) ?? today;
  const records = all.map(({ written }) => level.phrases?.find((one) => one.phrase === written) ?? unknown(written, day));
  const sound = soundOf(all.find(({ written }) => written === phrase) ?? { notes: [] });
  return all.filter((one) => soundOf(one) === sound).reduce((now, { written }) => withPlayed(now, written, result, today), records);
}

/** For `openGame`: writes down each phrase as soon as it is over. Nothing else of the levels changes, so no star comes or goes. */
export function keepRound(store: ProgressStore, round: readonly RoundPhrase[], songs: ReadonlyMap<string, Song>, today: () => Day): (state: KeptGame) => void {
  let counted = 0;
  return ({ time, rules }) => {
    const finished = finishedIn(rules);
    store.change((session) => {
      session.time = time;
      for (const [i, { mistakes, skipped = false }] of finished.entries()) {
        const { level: name, phrase } = round[i];
        const level = session.levels[name];
        if (i >= counted && level !== undefined) level.phrases = afterRound(level, songs.get(name)!, phrase, { mistakes, isLetGo: skipped }, today());
      }
    });
    counted = finished.length;
  };
}
