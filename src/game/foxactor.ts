// The fox of a game: it stands on a note, jumps to the next one, runs, or does something funny, and lands in time.
// A game only says where to and when; this tells which picture stands where at any moment. It keeps notes and not
// pixels, so all stays right when the phone is turned. Knows no browser: `foxview.ts` draws it.

import type { Beat } from "../judge/beat.ts";
import type { Expected, Passage } from "../judge/passage.ts";
import { frameAt, heldAt, jumpAt, secondsOf, secondsUntil, type Sprite } from "./sprite.ts";

/** On the grass, from 0 at the left edge of the screen to 1 at the right one; for games without notes, too. */
export interface Spot {
  readonly across: number;
}
export type Where = Expected | Spot;
export interface Point {
  readonly x: number;
  readonly y: number;
}

export interface FoxPicture extends Point {
  /** The name of the movement, and its frame. */
  readonly sprite: string;
  readonly frame: number;
  /** It looks to the left. */
  readonly mirrored: boolean;
}

interface Move {
  readonly how: "jump" | "run";
  readonly to: Where;
  /** In seconds. A run starts at the first and arrives at the second. */
  readonly takeOff: number;
  readonly landing: number;
  readonly secondsPerBeat: number;
}

interface Act {
  readonly sprite: string;
  readonly from: number;
  readonly secondsPerBeat: number;
  /** Until this time, if it goes on until it is told to stop. */
  until?: number;
}

/** Each try has its own passage, but the notes of the song stay the same. */
function isSame(one: Where | undefined, other: Where): boolean {
  if (one === undefined || "across" in one || "across" in other) return one === other;
  return one === other || (one.notes.length > 0 && one.notes[0] === other.notes[0]);
}

/** In beats: so long a jump flies if there is time. */
const FLIGHT = 0.56;
/** In seconds: no flight is shorter, or one would not see it. */
const SHORTEST_FLIGHT = 0.2;
/** In beats: after the landing, it straightens up. */
const SETTLES = 0.2;
/** What it shows while nothing else happens, if it is loaded. */
const IDLE = ["breathe", "stand"];

export class FoxActor {
  private readonly pointOf: (where: Where) => Point | undefined;
  private readonly spriteOf: (name: string) => Sprite | undefined;
  private readonly height: () => number;
  private base: Where | undefined;
  /** Where the base was when we saw it last: its line may have been exchanged meanwhile. */
  private last: Point | undefined;
  private moves: Move[] = [];
  private action: Act | undefined;

  /** `height` is that of the standing fox, in the same units as the points. */
  constructor(pointOf: (where: Where) => Point | undefined, spriteOf: (name: string) => Sprite | undefined, height: () => number) {
    this.pointOf = pointOf;
    this.spriteOf = spriteOf;
    this.height = height;
  }

  /** Where it stands, or is going to land last. */
  get goal(): Where | undefined {
    return this.moves.at(-1)?.to ?? this.base;
  }

  /** It is there at once. */
  stand(where: Where): void {
    this.base = where;
    this.moves = [];
    this.action = undefined;
  }

  hide(): void {
    this.base = this.last = this.action = undefined;
    this.moves = [];
  }

  /**
   * Jumps there, and lands at `landing`, or as soon as it can. What it was going to do afterwards is forgotten, but a flight
   * is finished first. The first time, it is simply there. Returns when it lands.
   */
  jumpTo(to: Where, now: number, { landing, secondsPerBeat }: { landing?: number; secondsPerBeat: number }): number {
    this.settle(now);
    if (this.base === undefined) this.stand(to);
    this.moves = this.moves.filter(({ takeOff }) => takeOff <= now);
    if (!isSame(this.goal, to)) this.addJump(to, now, landing, secondsPerBeat);
    return Math.max(now, this.moves.at(-1)?.landing ?? now);
  }

  /** From note to note, each at its beat, e.g., while the game plays it. */
  jumpAlong({ notes }: Passage, beat: Beat, now: number): void {
    this.settle(now);
    this.moves = [];
    const [first, ...others] = notes;
    if (first === undefined) return;
    if (this.base === undefined) this.stand(first);
    else if (!isSame(this.base, first)) this.addJump(first, now, beat.secondsAt(first.start), beat.length);
    for (const note of others) this.addJump(note, now, beat.secondsAt(note.start), beat.length);
  }

  /** Runs there on the ground, with paws which do not slide. */
  runTo(to: Where, from: number, until: number, secondsPerBeat: number): void {
    this.settle(from);
    if (this.base === undefined) return this.stand(to);
    this.action = undefined;
    const start = Math.max(from, this.moves.at(-1)?.landing ?? from);
    this.moves.push({ how: "run", to, takeOff: start, landing: Math.max(until, start + 0.01), secondsPerBeat });
  }

  /** Stumble, cheer, dig, yawn, … where it stands. Returns how many seconds it takes. With `loop`, until `rest`, or until something else comes. */
  act(sprite: string, now: number, { secondsPerBeat, loop = false }: { secondsPerBeat: number; loop?: boolean }): number {
    const known = this.spriteOf(sprite);
    if (known === undefined) return 0;
    this.settle(now);
    // It lands first.
    const from = this.moves.find(({ takeOff }) => takeOff <= now)?.landing ?? now;
    this.moves = this.moves.filter(({ takeOff }) => takeOff <= now);
    this.action = { sprite, from, secondsPerBeat, ...(loop ? { until: Infinity } : {}) };
    return from - now + secondsOf(known, secondsPerBeat);
  }

  /** Ends what it does with `loop`. A pose which it holds, e.g., `listen`, it leaves calmly. Returns how many seconds that takes. */
  rest(now: number): number {
    const { action } = this;
    const sprite = action && this.spriteOf(action.sprite);
    if (action?.until !== Infinity || sprite === undefined) return 0;
    action.until = now;
    const leaves = sprite.moments?.leaves;
    return leaves === undefined ? 0 : secondsOf(sprite, action.secondsPerBeat) - secondsUntil(sprite, "leaves", action.secondsPerBeat);
  }

  /** `undefined`: it is not there. `still`: for people who asked for less motion, it only changes its place. */
  pictureAt(now: number, still: boolean): FoxPicture | undefined {
    this.settle(now);
    const { base, action } = this;
    if (base === undefined) return undefined;
    const from = (this.last = this.pointOf(base) ?? this.last);
    if (from === undefined) return undefined;
    const move = this.moves.at(0);
    if (move !== undefined) {
      const picture = move.how === "jump" ? this.jump(move, from, now, still) : this.run(move, from, now, still);
      if (picture !== undefined) return picture;
    }
    const sprite = action === undefined ? undefined : this.spriteOf(action.sprite);
    if (action !== undefined && sprite !== undefined && now >= action.from) {
      const { secondsPerBeat, until } = action;
      const seconds = now - action.from;
      const playing = { secondsPerBeat, still };
      const frame = until !== undefined ? heldAt(sprite, seconds, playing, until - action.from) : seconds < secondsOf(sprite, secondsPerBeat) ? frameAt(sprite, seconds, playing) : undefined;
      if (frame !== undefined) return { ...from, sprite: action.sprite, frame, mirrored: false };
    }
    const idle = IDLE.find((name) => this.spriteOf(name) !== undefined);
    if (idle === undefined) return undefined;
    // At its own pace, whatever the beat: it only breathes.
    return { ...from, sprite: idle, frame: frameAt(this.spriteOf(idle) as Sprite, now, { secondsPerBeat: 0.75, still }), mirrored: false };
  }

  private addJump(to: Where, now: number, landing: number | undefined, secondsPerBeat: number): void {
    this.action = undefined;
    const sprite = this.spriteOf("jump");
    const crouches = sprite === undefined ? 0 : secondsUntil(sprite, "takeOff", secondsPerBeat);
    const before = this.moves.at(-1)?.landing;
    // With a little rest on the ground between two jumps, if there is time.
    const free = before === undefined ? now : before + 0.02;
    const flight = FLIGHT * secondsPerBeat;
    const wanted = landing ?? free + crouches + flight;
    // NOTE: The answer of the microphone comes 0.3 s late, so there is often less time than one would like: then it crouches less.
    const lands = Math.max(wanted, free + SHORTEST_FLIGHT + 0.03);
    const takeOff = Math.max(free + Math.min(crouches, 0.35 * (lands - free)), lands - flight);
    this.moves.push({ how: "jump", to, takeOff, landing: lands, secondsPerBeat });
  }

  /** Forgets the moves which are over. */
  private settle(now: number): void {
    for (let move = this.moves.at(0); move !== undefined; move = this.moves.at(0)) {
      const following = this.moves.at(1);
      const end = move.how === "run" ? move.landing : Math.min(move.landing + SETTLES * move.secondsPerBeat, following?.takeOff ?? Infinity);
      if (now < end) return;
      this.base = move.to;
      this.last = this.pointOf(move.to) ?? this.last;
      this.moves.shift();
    }
  }

  private jump({ to, takeOff, landing, secondsPerBeat }: Move, from: Point, now: number, still: boolean): FoxPicture | undefined {
    const sprite = this.spriteOf("jump");
    const target = this.pointOf(to) ?? from;
    if (sprite === undefined || still) return now < landing ? undefined : { ...target, ...this.standing() };
    if (now < takeOff - secondsUntil(sprite, "takeOff", secondsPerBeat)) return undefined;
    const height = this.height();
    const across = Math.abs(target.x - from.x) / height;
    const higher = Math.min(0.6, Math.max(0, 0.1 * (across - 1)));
    const { frame, lift } = jumpAt(sprite, now, { takeOff, landing, higher, secondsPerBeat });
    const share = Math.min(1, Math.max(0, (now - takeOff) / (landing - takeOff)));
    return {
      sprite: "jump",
      frame,
      x: from.x + (target.x - from.x) * share,
      y: from.y + (target.y - from.y) * share - lift * height,
      // It flies back, and looks ahead again when it has landed.
      mirrored: share > 0 && share < 1 && target.x < from.x - height,
    };
  }

  private run({ to, takeOff, landing, secondsPerBeat }: Move, from: Point, now: number, still: boolean): FoxPicture | undefined {
    const target = this.pointOf(to) ?? from;
    const share = Math.min(1, (now - takeOff) / (landing - takeOff));
    if (share < 0) return undefined;
    const at = { x: from.x + (target.x - from.x) * share, y: from.y + (target.y - from.y) * share };
    const sprite = this.spriteOf("run");
    if (sprite === undefined || still) return { ...at, ...this.standing() };
    // By the way it has gone, not by the time, so that the paws stay where they touch the ground.
    const rounds = (Math.abs(target.x - from.x) * share) / ((sprite.travel ?? 1) * this.height());
    const frame = frameAt(sprite, rounds * secondsOf(sprite, secondsPerBeat), { secondsPerBeat });
    return { ...at, sprite: "run", frame, mirrored: target.x < from.x };
  }

  private standing(): Pick<FoxPicture, "sprite" | "frame" | "mirrored"> {
    return { sprite: IDLE.find((name) => this.spriteOf(name) !== undefined) ?? "stand", frame: 0, mirrored: false };
  }
}
