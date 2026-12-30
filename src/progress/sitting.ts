// How long a child has played without a rest, for the yawn of the fox (DESIGN.md, section 2): after about ten minutes, it suggests a break. Kept for one sitting,
// on this device. Knows no browser. Why so: docs/SESSIONS.md, "The end of a session".

import type { GameKind } from "../game/game.ts";
import { type DeviceStorage, isNumber } from "../hearing/pianostore.ts";

export const SITTING_STORAGE_KEY = "piano-fox-sitting";
const VERSION = 1;
/** In seconds: three or four sublevels. After it was told once, so much again. */
export const LONG_ENOUGH = 10 * 60;
/** In milliseconds: whoever has not played for so long has had a break, and begins a new sitting. */
export const PAUSED = 15 * 60 * 1000;
/** In seconds: without a tone, a tap or something to hear for so long, nobody is there. */
const AWAY = 30;
/** In seconds: between two pictures of a game there is never so much time, unless it was paused, or the page was hidden. */
const GAP = 1;

interface Entry {
  /** Played since the last break. */
  seconds: number;
  /** When it was told last, in milliseconds since 1970. */
  at: number;
}

/** Only those which still sit there, so nothing stays of a child for longer. */
function load(storage: DeviceStorage, now: number): Record<string, Entry> {
  try {
    const data: unknown = JSON.parse(storage.getItem(SITTING_STORAGE_KEY) ?? "null");
    const { version, children } = (typeof data === "object" && data !== null ? data : {}) as Record<string, unknown>;
    if (version !== VERSION || typeof children !== "object" || children === null) return {};
    return Object.fromEntries(Object.entries(children as Record<string, unknown>).flatMap(([id, entry]) => {
      const { seconds, at } = (typeof entry === "object" && entry !== null ? entry : {}) as Record<string, unknown>;
      return isNumber(seconds) && seconds >= 0 && isNumber(at) && at <= now && at > now - PAUSED ? [[id, { seconds, at }]] : [];
    }));
  } catch {
    return {};
  }
}

/** Counts the time in which a game goes on. `at` and `alive` are in seconds on the clock of that game. */
export class PlayTime {
  seconds = 0;
  private last: number | undefined;
  private until = -Infinity;

  /** With each picture of the game. */
  at(now: number): void {
    const { last } = this;
    this.last = now;
    if (last === undefined || now <= last || now - last > GAP || now > this.until) return;
    this.seconds += now - last;
  }

  /** Somebody has played, or there is something to hear until then. */
  alive(until: number): void {
    this.until = Math.max(this.until, until);
  }
}

export class Sitting {
  private readonly storage: DeviceStorage;
  private readonly now: () => number;
  private readonly onPlayed: ((child: string, seconds: number) => void) | undefined;

  /** `onPlayed`: a child has played for so long just now, for whoever counts its days. */
  constructor(storage: DeviceStorage, now: () => number = Date.now, onPlayed?: (child: string, seconds: number) => void) {
    this.storage = storage;
    this.now = now;
    this.onPlayed = onPlayed;
  }

  /** This child has not played for a while. */
  isFresh(child: string): boolean {
    return load(this.storage, this.now())[child] === undefined;
  }

  /** In seconds, since it sat down, or since the fox yawned last. */
  playedBy(child: string): number {
    return load(this.storage, this.now())[child]?.seconds ?? 0;
  }

  isLong(child: string): boolean {
    return this.playedBy(child) >= LONG_ENOUGH;
  }

  add(child: string, seconds: number): void {
    this.set(child, this.playedBy(child) + seconds);
  }

  /** The fox has yawned: whatever the child chose, it is not asked again soon. */
  told(child: string): void {
    this.set(child, 0);
  }

  /** It is deleted, and nothing of it stays. */
  forget(child: string): void {
    const { [child]: _gone, ...children } = load(this.storage, this.now());
    this.storage.setItem(SITTING_STORAGE_KEY, JSON.stringify({ version: VERSION, children }));
  }

  private set(child: string, seconds: number): void {
    const at = this.now();
    this.storage.setItem(SITTING_STORAGE_KEY, JSON.stringify({ version: VERSION, children: { ...load(this.storage, at), [child]: { seconds: Math.round(seconds), at } } }));
  }

  /** The same game, whose time counts for this child. It is kept after each try, and at the end. */
  timed(kind: GameKind, child: string): GameKind {
    return {
      ...kind,
      make: (stage) => {
        const game = kind.make(stage);
        const time = new PlayTime();
        const keep = () => {
          this.add(child, time.seconds);
          this.onPlayed?.(child, time.seconds);
          time.seconds = 0;
        };
        const alive = () => time.alive(stage.now + AWAY);
        return {
          ...game,
          begin(part) {
            alive();
            game.begin?.(part);
          },
          hear(event) {
            if (event.what === "sounds") time.alive(event.beat.secondsAt(event.passage.length));
            else if (event.what === "played" || event.what === "verdict") alive();
            game.hear?.(event);
          },
          over(change, ending) {
            alive();
            const seen = game.over?.(change, ending);
            keep();
            return seen;
          },
          draw(moment) {
            time.at(moment.now);
            game.draw?.(moment);
          },
          end() {
            keep();
            game.end?.();
          },
        };
      },
    };
  }
}
