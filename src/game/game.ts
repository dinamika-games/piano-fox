// What a game is: a small module which only draws. It gets the notes, what happened, and the beat, and never says what
// is right or wrong. How to write one, with an example: docs/GAMES.md.

import type { Beat } from "../judge/beat.ts";
import type { Distance } from "../judge/distance.ts";
import type { Expected, Passage } from "../judge/passage.ts";
import type { Ending, NoteVerdict } from "../judge/try.ts";
import type { Played } from "../input/played.ts";
import type { AnyChange, Part, RulesChoice } from "./rules.ts";
import type { Stage } from "./stage.ts";
import type { ThingName } from "./things.ts";
import type { Track } from "./stageplan.ts";
import type { BandNote } from "../music/band.ts";
import type { Room } from "../music/layout.ts";

/** NOTE: All times are in seconds on the clock of what one hears now, as `Moment.now`. */
export type GameEvent =
  /**
   * The game sounds this now; the child listens. `band`: what sounds with it.
   *
   * "again", only in ear games, also while it is the child's turn: the same once more, as the child asked for it, has played another key, or has
   * not answered for a while.
   */
  | { what: "sounds"; passage: Passage; beat: Beat; why?: "again"; band?: readonly BandNote[] }
  /** The beat runs: at first with so many beats of count-in, and again after it had to wait. */
  | { what: "beat"; beat: Beat; countIn: number }
  /** The beat stands still at this note, as it is late. */
  | { what: "wait"; note: Expected }
  /** This note is to be played next: here the fox goes. With a beat, `due` is when it should be there, perhaps already over. */
  | { what: "ask"; note: Expected; due?: number }
  /**
   * Something was played, or was missing.
   * - "right": the fox goes on, at the next "ask"
   * - "mistake": it may stumble, always funny and never hurt
   * - "unsure": we did not hear it well, or do not know yet how late the device is. Nothing may look like a mistake
   */
  | { what: "verdict"; how: "right" | "mistake" | "unsure"; note?: Expected; verdict: NoteVerdict; distance?: Distance; time?: HeardTime }
  /** The reader has come to this note: by the beat, or as it was played. */
  | { what: "at"; note: Expected }
  /** Only when nothing is judged. */
  | { what: "played"; played: Played }
  /** The help has changed in the midst of it, e.g., the keys are shown now; or a phrase of the concert is won. */
  | { what: "changed"; part: Part; change: AnyChange };

/**
 * With a beat: how the time of a strike was, whatever the tone was; `undefined` if nothing was struck.
 * - "waited": the beat waited for it, or found back to the child. It is no mistake
 * - "unsure": off the beat, but perhaps only since we do not know the delay of the device yet
 */
export type HeardTime = "in time" | "too early" | "too late" | "waited" | "unsure";

export interface Moment {
  /** In seconds: what one hears now. */
  now: number;
  /** In beats from the start of the passage, negative in the count-in; `undefined`: there is no beat. It never goes past a note for which the beat may wait. */
  beat?: number;
  isWaiting: boolean;
  /** Also without a beat, for how quickly things move. */
  secondsPerBeat: number;
}

/** All are optional: draw only what your game has more than the fox and the notes. */
export interface Game {
  /** A try begins, also the same one again after a pause or a mistake. Put everything to its place. */
  begin?(part: Part): void;
  hear?(event: GameEvent): void;
  /** The try is over. Returns for how many seconds there is something to see before the next one begins. */
  over?(change: AnyChange | undefined, ending: Ending): number | void;
  /** Another size, or another line of music: all places are other ones now. */
  placed?(): void;
  /** About 30 times a second. Change nothing if nothing moves, as the hearing needs the processor. */
  draw?(moment: Moment): void;
  /** The game is closed. */
  end?(): void;
}

/** What the list of games knows of each. */
export interface GameKind {
  /** The movements of the fox which it shows besides the usual ones, see docs/FOX.md. */
  movements?: readonly string[];
  /** The things and animals which it shows, see docs/PICTURES.md. They are loaded before it begins. */
  things?: readonly ThingName[];
  /** Movements and things which it also shows up to twice as large, as at the end of the concert. */
  large?: { movements: readonly string[]; things: readonly ThingName[] };
  rules: RulesChoice["kind"];
  /** Without notes on the screen: how high the fox is, in CSS pixels, if it shall not have its usual size. */
  foxHeight?(size: { width: number; height: number }): number;
  /** What is to be clapped is not written on the screen, but shown by the game in its own way. */
  withoutNotes?: boolean;
  /** Only for a rhythm on one line: the fox runs on a way of its own above the notes. */
  track?: Track;
  /** On one staff: what the game draws below the notes, besides the notes themselves. With two staffs there is room between them. */
  room?: Room;
  /** Also on a phone, there are no notes where the keys on the screen are, and the game may stand there. The notes may get a little smaller for it. */
  keepsGround?: true;
  /** On a phone held upright, it can be played as well, if the notes fit: a phrase then needs several lines. Otherwise, the phone has to be turned. */
  upright?: boolean;
  make(stage: Stage): Game;
}
