// The visible beat, without a browser: where its ball is at any moment. The beats of a bar lie
// around a ring, as the hours of a clock, and the ball hops from one to the next. It lands on the beat, and
// one sees it coming: people kept time with a ball which bounces like a real one as steadily as with a metronome (Gan et al., 2015).

import type { Pulse } from "../judge/pulse.ts";

export interface BeatPicture {
  /** Around the ring, from the top and clockwise: the beats, and between them, if they are counted, the parts. */
  places: number;
  /** Every so many places is a beat; the others are drawn smaller. */
  parts: number;
  /** The place where the ball landed last. */
  place: number;
  /** What one counts there. */
  says: number | "and";
  /** Which part of the way to the next place has passed, from 0 on and below 1. */
  part: number;
  /** The beat stands still, as a note is late. */
  isWaiting: boolean;
}

/** Such a part of the way, the ball lies still first: so it moves less, and one sees where it landed. */
const RESTS = 0.35;

/** `audible` is the moment which one hears now, `Air.audible(…)`; `undefined`: there is no beat. */
export function beatPictureAt(pulse: Pulse, audible: number): BeatPicture | undefined {
  const { count, isWaiting } = pulse;
  const beat = pulse.shownAt(audible);
  if (count === undefined || beat === undefined) return undefined;
  const { tick, part } = count.at(beat);
  const { parts, beatsPerBar } = count;
  const places = Math.round(beatsPerBar * parts);
  const place = parts === 3 ? (tick.says as number) - 1 : typeof tick.says === "number" ? (tick.says - 1) * parts : placeOfAnd(count, tick.beat);
  return { places, parts, place, says: tick.says, part, isWaiting };
}

/** An "and" says no number, but the beat before it does. */
function placeOfAnd(count: NonNullable<Pulse["count"]>, beat: number): number {
  const { tick } = count.at(beat - 1 / count.parts);
  return ((tick.says as number) - 1) * count.parts + 1;
}

/** Where the ball is: which part of the way it has gone, and how high it is, both from 0 to 1. `still`: it only changes its place. */
export function hopAt(part: number, still: boolean): { gone: number; height: number } {
  if (still || part <= RESTS) return { gone: 0, height: 0 };
  const gone = (part - RESTS) / (1 - RESTS);
  // As thrown: evenly forward, and up and down by gravity.
  return { gone, height: 4 * gone * (1 - gone) };
}
