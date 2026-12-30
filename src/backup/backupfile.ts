// The file of a backup: all children of this device, and nothing which belongs to the device (docs/BACKUP.md). A file can come from anywhere, so
// each value is checked when it is read. Knows no browser.

import { type Day, dayOf } from "../game/stars.ts";
import { STEADIEST } from "../judge/timekeeper.ts";
import { WIDE } from "../judge/timing.ts";
import { isUntouched, mergeChildren, portable } from "../progress/merge.ts";
import { mergeSongs } from "../progress/ownsongs.ts";
import { type Begun, isDay, isObject, isWhole, type LevelProgress, readSession, type Session } from "../progress/store.ts";
import { upgraded, VERSION } from "../progress/versions.ts";
import { BACKUP_TEXTS } from "../texts.ts";

const APP = "piano-fox";
const FILE = "backup";

/** In bytes. Browsers keep about 5 million characters for a site, and nine children have about 118 000 of them. */
export const LARGEST_FILE = 5_000_000;
const MOST_CHILDREN = 100;
/** There are 50. */
const MOST_LEVELS = 100;
/** In characters: where a child is in a game takes less than 2000. */
const LONGEST_STATE = 20_000;
/** No song has so many phrases, and no game so many rounds. */
const MOST_PHRASES = 1000;
/** What an adult can sensibly set, see `Timekeeper.setWider`. */
const WIDEST = 3;

/** With the day, and without any name of a child. */
export const nameOfBackup = (now: Date): string => `piano-fox-${dayOf(now)}.json`;

/** Those who have something to lose. */
export const childrenToBackUp = (children: readonly Session[]): Session[] => children.filter((child) => !isUntouched(child)).map(portable);

export function writeBackup(children: readonly Session[], now: number): string {
  return JSON.stringify({ app: APP, file: FILE, version: VERSION, about: BACKUP_TEXTS.inFile, saved: now, sessions: childrenToBackUp(children) }, null, 1);
}

export interface Backup {
  children: Session[];
  /** In milliseconds since 1970; `undefined` if we do not know it. */
  saved: number | undefined;
  /** `false`: some of it could not be read, and is left out. */
  isWhole: boolean;
}

/**
 * - "foreign": another file
 * - "newer": of a later version of the game, which we would read wrongly
 * - "damaged": ours, but for example only the first half of it
 * - "empty": ours, but without any child
 * - "huge": no backup is so large
 */
export type BackupProblem = "foreign" | "newer" | "damaged" | "empty" | "huge";

export function readBackup(text: string, now: number): Backup | BackupProblem {
  if (text.length > LARGEST_FILE) return "huge";
  let data: unknown;
  try {
    data = JSON.parse(text.replace(/^\uFEFF/, ""));
  } catch {
    // Such as one which was not copied to its end.
    return /^\s*\{\s*"app"\s*:\s*"piano-fox"/.test(text.slice(0, 200)) || text.trim() === "" ? "damaged" : "foreign";
  }
  if (!isObject(data) || data.app !== APP || data.file !== FILE) return "foreign";
  const { version, saved } = data;
  const sessions = upgraded(Array.isArray(data.sessions) ? data.sessions : [], version);
  if (sessions === "newer") return "newer";
  if (sessions === undefined || !Array.isArray(data.sessions)) return "damaged";
  try {
    const read = sessions.slice(0, MOST_CHILDREN).flatMap((one) => readChild(one));
    if (read.length === 0) return sessions.length === 0 ? "empty" : "damaged";
    // NOTE: Whoever comes twice is merged as well.
    const children = mergeChildren([], read.map((child) => notAfter(child, now)));
    return { children, saved: isTime(saved) && saved > 0 ? saved : undefined, isWhole: isWhole(sessions, read) };
  } catch {
    // Nested so deeply that nothing can be done with it.
    return "damaged";
  }
}

const isTime = (value: unknown): value is number => typeof value === "number" && Number.isFinite(value) && Math.abs(value) < 8.64e15;
const isRealDay = (value: unknown): value is Day => isDay(value) && !Number.isNaN(Date.parse(value)) && new Date(value).toISOString().startsWith(value);
const isCount = (value: unknown): value is number => typeof value === "number" && Number.isInteger(value) && value >= 0 && value <= MOST_PHRASES;

/** More strictly than what this browser has stored itself. */
function readChild(data: unknown): Session[] {
  const [child] = readSession(data);
  if (child === undefined || !/^[\w-]{1,40}$/.test(child.id)) return [];
  const { share, wider } = isObject(child.time) ? child.time : {};
  const time = {
    ...(isTime(share) ? { share: Math.min(Math.max(share, STEADIEST), WIDE) } : {}),
    ...(isTime(wider) ? { wider: Math.min(Math.max(wider, 1), WIDEST) } : {}),
  };
  const { morning, days = [], notes = [], ...rest } = child;
  const realDays = days.filter(({ day }) => isRealDay(day));
  const realNotes = notes.filter(({ day }) => isRealDay(day));
  const levels = Object.entries(child.levels).slice(0, MOST_LEVELS).filter(([name]) => /^\d-\d\d$/.test(name));
  return [portable({ ...rest, ...(isRealDay(morning) ? { morning } : {}), ...(realDays.length > 0 ? { days: realDays } : {}), ...(realNotes.length > 0 ? { notes: realNotes } : {}), time, levels: Object.fromEntries(levels.map(([name, level]) => [name, readLevel(level)])) })];
}

function readLevel({ stars, done, begun, paces = [], phrases = [] }: LevelProgress): LevelProgress {
  const days = paces.filter(({ day }) => isRealDay(day));
  const played = phrases.filter(({ day }) => isRealDay(day));
  const real = <Days extends object>(days: Days) => Object.fromEntries(Object.entries(days).filter(([, day]) => isRealDay(day))) as Days;
  return {
    stars: real(stars), done: real(done), ...(days.length > 0 ? { paces: days } : {}), ...(played.length > 0 ? { phrases: played } : {}),
    begun: Object.fromEntries(Object.entries(begun).flatMap(([name, one]) => {
      const state = isRealDay(one.on) ? readState(one.state) : undefined;
      return state === undefined ? [] : [[name, { ...one, state }]];
    })),
  };
}

/** NOTE: What is in `rules` and `watched`, the games themselves check, as only they know what fits to the song. */
function readState(data: Record<string, unknown>): Begun["state"] | undefined {
  if (JSON.stringify(data).length > LONGEST_STATE) return undefined;
  const { rules, watched, progress } = data;
  const { won, of } = isObject(progress) ? progress : {};
  return {
    ...(isObject(rules) ? { rules } : {}),
    ...(isObject(watched) ? { watched } : {}),
    ...(isCount(won) && isCount(of) && won <= of ? { progress: { won, of } } : {}),
  };
}

/** The clock of the other device may have been wrong. What seems to come from the future would be the latest for years. */
function notAfter(child: Session, now: number): Session {
  const timely = (time: number) => Math.min(Math.max(0, time), now);
  const { created, updated, played, dressed, songs } = child;
  return {
    ...child, created: timely(created), updated: timely(updated),
    ...(played === undefined ? {} : { played: timely(played) }),
    ...(dressed === undefined ? {} : { dressed: timely(dressed) }),
    // NOTE: A file which was changed by hand may have more of them than we keep.
    ...(songs === undefined ? {} : { songs: mergeSongs([], songs.map((song) => ({ ...song, made: timely(song.made), ...(song.heart === undefined ? {} : { heart: { ...song.heart, changed: timely(song.heart.changed) } }) }))) }),
  };
}
