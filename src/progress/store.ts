// What a child has reached, kept in the browser of this device: the stars, which sublevels were won, and where it was in the
// midst of one. All under one key, as a list of sessions, one for each child (DESIGN.md, section 11). So far there is only one session
// without a name; choosing, naming and backing up come in step 2 of TODO.md.

import type { KeptGame } from "../game/gamepage.ts";
import type { Day, Stars } from "../game/stars.ts";
import type { DeviceStorage } from "../hearing/pianostore.ts";
import type { TimekeeperState } from "../judge/timekeeper.ts";
import { type GameName, type Reached, type SublevelName, SUBLEVELS } from "./sublevels.ts";

export const PROGRESS_STORAGE_KEY = "piano-fox";
const APP = "piano-fox";
const VERSION = 1;

/** A sublevel which was begun, and not yet played to its end. */
export interface Begun {
  game: GameName;
  /** When it was played last. */
  on: Day;
  /** It is won, but the band has not played to its end yet. */
  isWon?: true;
  /** Of the rules, without the time, which belongs to the child and not to the game. */
  state: Omit<KeptGame, "time">;
}

export interface LevelProgress {
  stars: Stars;
  done: Partial<Record<SublevelName, Day>>;
  begun: Partial<Record<SublevelName, Begun>>;
}

export interface Session {
  id: string;
  /** In milliseconds since 1970. */
  created: number;
  updated: number;
  /** How late this child is on this device, for each way to play. */
  time?: Partial<TimekeeperState>;
  /** By `nameOfLevel`. */
  levels: Record<string, LevelProgress>;
}

/** All which is stored. */
export interface Progress {
  app: typeof APP;
  version: typeof VERSION;
  /** The `id` of who played last. */
  last: string;
  sessions: Session[];
}

/** E.g., "1-01", as the files of the songs begin. */
export const nameOfLevel = (world: number, level: number): string => `${world}-${String(level).padStart(2, "0")}`;

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);
const isDay = (value: unknown): value is Day => typeof value === "string" && /^\d{4}-\d\d-\d\d$/.test(value);
const numberOr = (value: unknown, other: number): number => (typeof value === "number" && Number.isFinite(value) ? value : other);

function readLevel(data: unknown): LevelProgress {
  const { stars, done, begun } = isObject(data) ? data : {};
  const daysOf = <Name extends string>(value: unknown, names: readonly Name[]): Partial<Record<Name, Day>> =>
    Object.fromEntries(names.flatMap((name) => (isObject(value) && isDay(value[name]) ? [[name, value[name]]] : []))) as Partial<Record<Name, Day>>;
  const level: LevelProgress = { stars: daysOf(stars, ["notes", "beat", "heart"]), done: daysOf(done, SUBLEVELS.map(({ name }) => name)), begun: {} };
  for (const { name, games } of SUBLEVELS) {
    const one = isObject(begun) ? begun[name] : undefined;
    if (!isObject(one) || !isDay(one.on) || !isObject(one.state)) continue;
    const game = games.find((known) => known === one.game);
    // NOTE: What is in the state, the rules themselves check, as only they know what fits to the song.
    if (game !== undefined) level.begun[name] = { game, on: one.on, ...(one.isWon === true ? { isWon: true } : {}), state: one.state };
  }
  return level;
}

function readSession(data: unknown): Session[] {
  if (!isObject(data) || typeof data.id !== "string") return [];
  const levels = isObject(data.levels) ? Object.entries(data.levels).map(([name, level]) => [name, readLevel(level)] as const) : [];
  return [{ id: data.id, created: numberOr(data.created, 0), updated: numberOr(data.updated, 0), ...(isObject(data.time) ? { time: data.time } : {}), levels: Object.fromEntries(levels) }];
}

/** `undefined` if it is not ours, or of a later version, which we would damage. */
export function readProgress(data: unknown): Progress | undefined {
  if (!isObject(data) || data.app !== APP || data.version !== VERSION || !Array.isArray(data.sessions)) return undefined;
  const sessions = data.sessions.flatMap(readSession);
  return { app: APP, version: VERSION, last: typeof data.last === "string" ? data.last : (sessions.at(0)?.id ?? ""), sessions };
}

export class ProgressStore {
  private readonly storage: DeviceStorage;
  private readonly now: () => number;

  /** `storage` is `gameStorage()`, so whatever the browser refuses to keep holds until the page is closed. */
  constructor(storage: DeviceStorage, now: () => number = Date.now) {
    this.storage = storage;
    this.now = now;
  }

  /** Who plays: so far, always the same one. */
  get session(): Session {
    return sessionOf(this.load(), this.now());
  }

  level(name: string): LevelProgress {
    return this.session.levels[name] ?? { stars: {}, done: {}, begun: {} };
  }

  /** NOTE: It is read anew each time, so that two open tabs do not wipe out what the other one has reached. */
  change(what: (session: Session) => void): void {
    const progress = this.load();
    const session = sessionOf(progress, this.now());
    if (!progress.sessions.includes(session)) progress.sessions.push(session);
    what(session);
    session.updated = this.now();
    progress.last = session.id;
    this.storage.setItem(PROGRESS_STORAGE_KEY, JSON.stringify(progress));
  }

  changeLevel(name: string, what: (level: LevelProgress, session: Session) => void): void {
    this.change((session) => what((session.levels[name] ??= { stars: {}, done: {}, begun: {} }), session));
  }

  private load(): Progress {
    const text = this.storage.getItem(PROGRESS_STORAGE_KEY);
    const empty: Progress = { app: APP, version: VERSION, last: "", sessions: [] };
    if (text === null) return empty;
    try {
      const progress = readProgress(JSON.parse(text));
      if (progress !== undefined) return progress;
    } catch {
      // It is damaged.
    }
    // What we cannot read is put aside and not lost: perhaps a later version can.
    this.storage.setItem(`${PROGRESS_STORAGE_KEY}-unreadable-${this.now()}`, text);
    this.storage.removeItem(PROGRESS_STORAGE_KEY);
    return empty;
  }
}

function sessionOf({ sessions, last }: Progress, now: number): Session {
  return sessions.find(({ id }) => id === last) ?? sessions.at(0) ?? { id: `${now.toString(36)}`, created: now, updated: now, levels: {} };
}

/** Where to go on, for `openGame`; `undefined`: from the beginning. A concert which was won waits only for its band, and only today. */
export function goesOnAt({ begun }: LevelProgress, name: SublevelName, game: GameName, today: Day): Begun["state"] | undefined {
  const one = begun[name];
  return one === undefined || one.game !== game || (one.isWon === true && one.on !== today) ? undefined : one.state;
}

/** How much of a sublevel is won, from 0 to 1, for the ring around its picture; `undefined` if it is not begun. */
export function shareOf({ begun }: LevelProgress, name: SublevelName): number | undefined {
  const { isWon, state } = begun[name] ?? {};
  const { won, of } = state?.progress ?? {};
  if (isWon === true || typeof won !== "number" || typeof of !== "number" || !(won > 0) || !(of > 0)) return undefined;
  return Math.min(1, won / of);
}

export const reachedOf = ({ stars, done }: LevelProgress): Reached => ({ stars, done });
