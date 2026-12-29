// The way of the fox in "The run": when it jumps from note to note, and when it also runs. Knows no browser.
// Why it goes so: docs/GAMES.md, "The run".
//
// It lands on each note when this is due, and goes on only when the note was answered. The microphone answers about
// a third of a second after the strike, so what is left of the note is the time for the way.

import type { GameEvent } from "../game/game.ts";
import type { Found, Leg, Point, Where } from "../game/foxactor.ts";
import type { Expected } from "../judge/passage.ts";

/**
 * In seconds. The answer of the microphone needs about 0.35 s, and the shortest jump which one can see 0.2 s. So for a note which
 * is due so soon after the last one, the fox does not wait for the answer, and would only go back if the beat has to wait.
 */
export const TOO_QUICK = 0.6;
/** In beats: so long the last leap before a note flies. */
const FLIGHT = 0.56;
/** In heights of the fox: how wide it leaps out of the run, and from which way on there is something to run before it. */
const LEAP = 1.5;
const FAR = 2;
/** In heights of the fox: so far it gallops in a beat (`travel` in public/fox/run.json). */
const GALLOP = 1.553;
/** In seconds: a shorter run would only be a twitch. */
const SHORTEST_RUN = 0.2;
/** So much of the time to the first note of the next line it takes to leave the last one. */
const LEAVES = 0.45;

export interface Trip {
  /** Where it stands, or will have landed. */
  from: Where;
  to: Where;
  /** If `to` is on another line: where the fox leaves the last one, and where it comes in. */
  turn?: { exit: Found; entry: Found };
  now: number;
  due: number;
  /** In pixels: how high the fox is. */
  height: number;
  secondsPerBeat: number;
  pointOf(where: Where): Point | undefined;
}

/** `undefined`: it is only a jump. The fox is at `to` exactly when this is `due`. */
export function wayTo({ from, to, turn, now, due, height, secondsPerBeat, pointOf }: Trip): Leg[] | undefined {
  const start = pointOf(from);
  if (start === undefined || pointOf(to) === undefined) return undefined;
  const takeOff = due - Math.min(FLIGHT * secondsPerBeat, 0.6 * (due - now));
  if (turn !== undefined) {
    if (due <= now) return undefined;
    const isRun = takeOff - now >= SHORTEST_RUN / LEAVES;
    const comes = isRun ? now + LEAVES * (takeOff - now) : now;
    return [
      ...(isRun ? [{ how: "run", to: turn.exit, from: now, until: comes, still: from } as const] : []),
      { how: "appear", to: turn.entry, from: comes, until: comes, still: from },
      { how: "leap", to, from: takeOff, until: due, higher: 0.1, still: turn.entry },
    ];
  }
  /** Before the note, at the height from which it comes: asked anew in each picture, as the phone may be turned. */
  const edge: Found = {
    find() {
      const [here, there] = [pointOf(from), pointOf(to)];
      return here && there && { x: there.x - LEAP * height, y: here.y };
    },
  };
  const across = ((pointOf(to) as Point).x - start.x) / height;
  if (across < FAR || takeOff - now < SHORTEST_RUN) return undefined;
  // It rather stands for a moment than running in slow motion.
  const runs = Math.max(now, takeOff - ((across - LEAP) / GALLOP) * secondsPerBeat);
  return [
    { how: "run", to: edge, from: runs, until: takeOff, still: from },
    { how: "leap", to, from: takeOff, until: due, higher: 0.1, still: from },
  ];
}

/** The notes for which the fox sets out as soon as this one is asked for: itself, and all which are due too soon after it. */
export function setsOutFor(notes: readonly Expected[], asked: Expected, secondsPerBeat: number): Expected[] {
  return notes.slice(asked.index).filter((note) => note === asked || (note.start - asked.start) * secondsPerBeat < TOO_QUICK);
}

/** What one sees at a note: how the tone was, and apart from it, how the time was. */
export interface Answer {
  /** "Unheard": we are not sure, and it must not look like a mistake. `undefined`: nothing to be told. */
  tone?: "right" | "wrong" | "unheard";
  time?: "in time" | "too early" | "too late" | "waited" | "unsure" | "missing";
}

export function answerOf({ how, verdict: { result }, time }: Pick<GameEvent & { what: "verdict" }, "how" | "verdict" | "time">): Answer {
  switch (result) {
    case "right":
    case "hesitated":
    case "too early":
    case "too late":
      return { tone: "right", time };
    case "wrong":
      // Otherwise it was rather our ears.
      return how === "mistake" ? { tone: "wrong", time } : { tone: "unheard" };
    case "missing":
      return how === "mistake" ? { time: "missing" } : { tone: "unheard" };
    case "not sure":
      return { tone: "unheard" };
    case "too many":
      return {};
  }
}
