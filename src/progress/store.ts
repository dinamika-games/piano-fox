// What a child has reached, kept in the browser of this device: the stars, which sublevels were won, and where it was in the
// midst of one. All under one key, as a list of sessions, one for each child (DESIGN.md, section 11). What belongs to a child and what to
// the device: docs/SESSIONS.md. Backing up: `../backup/`.

import { type Coat, coatOr, PAINTED } from "../game/coat.ts";
import type { KeptGame } from "../game/keeping.ts";
import type { Day, Stars } from "../game/stars.ts";
import type { DeviceStorage, GameStorage } from "../hearing/pianostore.ts";
import type { TimekeeperState } from "../judge/timekeeper.ts";
import { mergeChildren, portable, withDevice } from "./merge.ts";
import { type GameName, type Reached, type SublevelName, SUBLEVELS } from "./sublevels.ts";

export const PROGRESS_STORAGE_KEY = "piano-fox";
/** With the time behind it: what could not be read. */
const ASIDE = `${PROGRESS_STORAGE_KEY}-unreadable-`;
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
  /** When anything of it was changed last. */
  updated: number;
  /** When this child played last; missing if it has not yet. */
  played?: number;
  /** Typed by whoever can write, and may be left out. It stays on this device. */
  name?: string;
  /** Of its fox; missing: as it is painted. */
  coat?: Coat;
  /** When name or colours were changed last; missing if never, or before 30 December 2026. So a merged backup takes the later look, whoever has played since. */
  dressed?: number;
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

/** In characters. */
export const LONGEST_NAME = 20;

/** Without what cannot be seen, and not too long to be shown; `undefined` if nothing is left. */
export function readName(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  const name = [...value.replace(/[\p{Cc}\s]+/gu, " ").trim()].slice(0, LONGEST_NAME).join("").trim();
  return name === "" ? undefined : name;
}

/** E.g., "1-01", as the files of the songs begin. */
export const nameOfLevel = (world: number, level: number): string => `${world}-${String(level).padStart(2, "0")}`;

export const isObject = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);
export const isDay = (value: unknown): value is Day => typeof value === "string" && /^\d{4}-\d\d-\d\d$/.test(value);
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

export function readSession(data: unknown): Session[] {
  if (!isObject(data) || typeof data.id !== "string") return [];
  const levels = isObject(data.levels) ? Object.entries(data.levels).map(([name, level]) => [name, readLevel(level)] as const) : [];
  const updated = numberOr(data.updated, 0);
  // Before there were several children, only playing changed anything.
  const played = numberOr(data.played, levels.length > 0 ? updated : 0);
  const name = readName(data.name);
  const dressed = numberOr(data.dressed, 0);
  return [{
    id: data.id, created: numberOr(data.created, 0), updated,
    ...(played > 0 ? { played } : {}),
    ...(name === undefined ? {} : { name }),
    ...(isObject(data.coat) ? { coat: coatOr(data.coat, PAINTED) } : {}),
    ...(dressed > 0 ? { dressed } : {}),
    ...(isObject(data.time) ? { time: data.time } : {}),
    levels: Object.fromEntries(levels),
  }];
}

/** `undefined` if it is not ours, or of a later version, which we would damage. */
export function readProgress(data: unknown): Progress | undefined {
  if (!isObject(data) || data.app !== APP || data.version !== VERSION || !Array.isArray(data.sessions)) return undefined;
  const sessions = data.sessions.flatMap(readSession);
  return { app: APP, version: VERSION, last: typeof data.last === "string" ? data.last : (sessions.at(0)?.id ?? ""), sessions };
}

/** Whether it is a progress, though perhaps with damaged parts. */
export function isReadable(text: string): boolean {
  try {
    return readProgress(JSON.parse(text)) !== undefined;
  } catch {
    return false;
  }
}

/** Whether all which was stored is there after reading it. What reading adds does not matter. */
export function isWhole(stored: unknown, read: unknown): boolean {
  if (typeof stored !== "object" || stored === null) return stored === read;
  if (typeof read !== "object" || read === null || Array.isArray(stored) !== Array.isArray(read)) return false;
  return Object.entries(stored).every(([name, value]) => isWhole(value, (read as Record<string, unknown>)[name]));
}

/** What one can choose for a child. */
export type Look = Pick<Session, "name" | "coat">;

/**
 * NOTE: Each one belongs to the child which was chosen in it, and not to who played last on this device: in another tab, this may be
 * another child. And it is read anew each time, so that two open tabs do not wipe out what the other one has reached.
 */
export class ProgressStore {
  private readonly storage: DeviceStorage & Partial<GameStorage>;
  private readonly now: () => number;
  /** Who plays. As long as nobody was chosen: who played last. */
  private child: string | undefined;
  /** The `id` of a child which is not kept yet, so that what is kept elsewhere, as its claps, is found again later. */
  private newId: string | undefined;
  /** What was read last, only to look at: the screen of the level asks for it many times in a row. */
  private seen: { text: string; progress: Progress } | undefined;
  /** What we have written last, so it is whole. */
  private written: string | undefined;
  /** Something could not be read, and was put aside. */
  private hasDamage = false;

  /** `storage` is `gameStorage()`, so whatever the browser refuses to keep holds until the page is closed. */
  constructor(storage: DeviceStorage & Partial<GameStorage>, now: () => number = Date.now) {
    this.storage = storage;
    this.now = now;
  }

  /** All children of this device, always in the same order, so that each finds its fox in the same place. */
  get children(): readonly Session[] {
    return this.load().sessions;
  }

  /** Who plays. On a new device it is a child without a name, which is kept as soon as it has reached something. */
  get session(): Session {
    return this.find(this.load()) ?? this.fresh();
  }

  /** Since the page was opened, something could not be read. */
  get wasDamaged(): boolean {
    return this.hasDamage;
  }

  /** Whoever plays was deleted meanwhile, in another tab. */
  get isGone(): boolean {
    const progress = this.load();
    return progress.sessions.length > 0 && this.find(progress) === undefined;
  }

  level(name: string): LevelProgress {
    return this.session.levels[name] ?? { stars: {}, done: {}, begun: {} };
  }

  /** From now on, this child plays. */
  play(id: string): void {
    this.child = id;
    const progress = this.load(true);
    if (progress.last === id || this.find(progress) === undefined) return;
    progress.last = id;
    this.save(progress);
  }

  /** Another child, which plays from now on. */
  add({ name, coat }: Look): void {
    const progress = this.load(true);
    const session: Session = { ...this.fresh(), ...withoutGaps({ name: readName(name), coat }) };
    progress.sessions.push(session);
    progress.last = this.child = session.id;
    this.save(progress);
  }

  /** The child on a new device is there before it has reached anything, so that it can be shown, and get a name. */
  keep(): void {
    if (this.load().sessions.length === 0) this.add({});
  }

  /** Another name, or other colours: it does not count as playing. */
  dress(id: string, { name, coat }: Look): void {
    const progress = this.load(true);
    const at = progress.sessions.findIndex((one) => one.id === id);
    if (at < 0) return;
    const { name: _name, coat: _coat, ...rest } = progress.sessions[at];
    progress.sessions[at] = { ...rest, ...withoutGaps({ name: readName(name), coat }), updated: this.now(), dressed: this.now() };
    this.save(progress);
  }

  /** For good, with all it has reached, also from what was damaged and put aside. */
  remove(id: string): void {
    const progress = this.load(true);
    const gone = progress.sessions.filter((one) => one.id === id);
    progress.sessions = progress.sessions.filter((one) => one.id !== id);
    if (progress.last === id) progress.last = "";
    if (this.child === id && progress.sessions.length === 0) this.child = undefined;
    this.save(progress);
    for (const child of gone) forgetAside(this.storage, child);
  }

  /**
   * From a backup, as `readBackup` gives it. "add": nothing which was won here or there is lost. "replace": only the children of the backup are
   * left. Returns whether it worked: if the browser has no room for it, all stays as it was.
   */
  restore(children: readonly Session[], how: "add" | "replace"): boolean {
    const progress = this.load(true);
    const before = this.storage.getItem(PROGRESS_STORAGE_KEY);
    const isRefused = () => this.storage.isKept === false;
    const wasRefused = isRefused();
    const mine = progress.sessions;
    const sessions = (how === "add" ? mergeChildren(mine.map(portable), children) : children).map((one) => withDevice(one, mine.find(({ id }) => id === one.id)));
    const isThere = (id: string) => sessions.some((one) => one.id === id);
    this.save({ ...progress, last: isThere(progress.last) ? progress.last : (sessions.at(0)?.id ?? ""), sessions });
    if (!wasRefused && isRefused()) {
      this.written = before ?? undefined;
      if (before === null) this.storage.removeItem(PROGRESS_STORAGE_KEY);
      else this.storage.setItem(PROGRESS_STORAGE_KEY, before);
      return false;
    }
    for (const child of mine) if (!isThere(child.id)) forgetAside(this.storage, child);
    if (this.child !== undefined && !isThere(this.child)) this.child = undefined;
    return true;
  }

  /** What was reached by playing. */
  change(what: (session: Session) => void): void {
    const progress = this.load(true);
    let session = this.find(progress);
    if (session === undefined) {
      // NOTE: It was deleted meanwhile, so it stays deleted; and it must not get into another child.
      if (progress.sessions.length > 0) return;
      session = this.fresh();
      progress.sessions.push(session);
    }
    this.child = session.id;
    what(session);
    session.played = session.updated = this.now();
    progress.last = session.id;
    this.save(progress);
  }

  changeLevel(name: string, what: (level: LevelProgress, session: Session) => void): void {
    this.change((session) => what((session.levels[name] ??= { stars: {}, done: {}, begun: {} }), session));
  }

  private find({ sessions, last }: Progress): Session | undefined {
    const byId = (id: string) => sessions.find((one) => one.id === id);
    return this.child === undefined ? (byId(last) ?? sessions.at(0)) : byId(this.child);
  }

  private fresh(): Session {
    const now = this.now();
    // By chance, too, so that two devices never give the same one: later, their files are merged.
    this.newId ??= `${now.toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
    return { id: this.newId, created: now, updated: now, levels: {} };
  }

  private save(progress: Progress): void {
    if (progress.sessions.some(({ id }) => id === this.newId)) this.newId = undefined;
    this.written = JSON.stringify(progress);
    this.storage.setItem(PROGRESS_STORAGE_KEY, this.written);
  }

  /** `toChange`: one of its own, not shared with whoever has asked before. */
  private load(toChange = false): Progress {
    const text = this.storage.getItem(PROGRESS_STORAGE_KEY);
    const empty: Progress = { app: APP, version: VERSION, last: "", sessions: [] };
    if (text === null) return empty;
    if (!toChange && this.seen?.text === text) return this.seen.progress;
    let progress: Progress | undefined;
    try {
      const data: unknown = JSON.parse(text);
      progress = readProgress(data);
      if (progress !== undefined && (text === this.written || isWhole(data, progress))) {
        if (!toChange) this.seen = { text, progress };
        return progress;
      }
    } catch {
      // It is damaged.
    }
    this.putAside(text);
    // The rest goes on. Kept at once, so that it is put aside only once.
    this.save(progress ?? empty);
    return progress ?? empty;
  }

  /** What we cannot read is not lost: perhaps a later version can. */
  private putAside(text: string): void {
    this.hasDamage = true;
    const aside = `${ASIDE}${this.now()}`;
    this.storage.setItem(aside, text);
    if (this.storage.isKept !== false) return;
    // There is no room for it, so it stays where it is.
    this.storage.removeItem(aside);
    this.storage.protect?.(PROGRESS_STORAGE_KEY);
  }
}

/** A child which was deleted is not kept in what was put aside, either: neither its name nor what it has won. */
export function forgetAside(storage: DeviceStorage & Partial<GameStorage>, child: Session): void {
  for (const key of storage.names?.() ?? []) {
    if (!key.startsWith(ASIDE)) continue;
    const text = storage.getItem(key);
    if (text === null) continue;
    const rest = withoutChild(text, child);
    if (rest === undefined) storage.removeItem(key);
    else if (rest !== text) storage.setItem(key, rest);
  }
}

/** What was put aside, without this child; `undefined` if nothing else is in it, or if it is so damaged that we cannot take the child out. */
function withoutChild(text: string, { id, name }: Session): string | undefined {
  const isIn = (one: string) => one.includes(JSON.stringify(id)) || (name !== undefined && one.includes(JSON.stringify(name)));
  if (!isIn(text)) return text;
  try {
    const data: unknown = JSON.parse(text);
    if (!isObject(data) || !Array.isArray(data.sessions)) return undefined;
    // NOTE: Another child may have the same name. If it can be told apart by its `id`, it stays.
    const sessions = data.sessions.filter((one: unknown) => !isObject(one) || (typeof one.id === "string" ? one.id !== id : !isIn(JSON.stringify(one))));
    const rest = JSON.stringify({ ...data, ...(data.last === id ? { last: "" } : {}), sessions });
    return sessions.length === 0 || rest.includes(JSON.stringify(id)) ? undefined : rest;
  } catch {
    return undefined;
  }
}

const withoutGaps = ({ name, coat }: Look): Look => ({ ...(name === undefined ? {} : { name }), ...(coat === undefined ? {} : { coat }) });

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
