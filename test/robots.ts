// The made-up children for the robot of `robot.ts`. How often they err and how fast they learn is chosen by us, and not measured: they
// have to lead through all the help and out of it again, and not to be like a certain child.

import { type Asked, type Robot, type Stroke } from "./robot.ts";
import { pick, type Random } from "./children.ts";

const between = (random: Random, from: number, to: number) => from + (to - from) * random();
const right = ({ note: { keys } }: Asked): Stroke => ({ what: keys === "clap" ? "clap" : keys[0] });
/** Who has seen its mistake makes it less often. */
const stillErrs = ({ seen, random }: Asked, share: number, learns = 0.75) => random() < share * learns ** seen;
/** Nobody is exact: within 60 ms, which is never a mistake. */
const steady = (random: Random) => between(random, -0.06, 0.06);

export const PERFECT: Robot = { name: "without mistakes" };
export const BY_KEYS: Robot = { name: "without mistakes, on the keys of the computer", way: "keys" };
export const BY_MIDI: Robot = { name: "without mistakes, on a digital piano whose cable is loose", midi: true, unplugged: 0.3 };
export const HESITATES: Robot = {
  name: "hesitates",
  thinks: [1, 6],
  strikes: (asked) => [{ ...right(asked), late: asked.beat !== undefined && stillErrs(asked, 0.3) ? between(asked.random, 0.4, 3) : steady(asked.random) }],
};
export const WRONG_KEYS: Robot = {
  name: "strikes wrong keys",
  strikes(asked) {
    const { what } = right(asked);
    if (what === "clap") return stillErrs(asked, 0.15) ? [{ what }, { what, late: asked.beat! / 2 }] : [{ what, late: steady(asked.random) }];
    return [{ what: stillErrs(asked, 0.3) ? what + pick(asked.random, [-2, -1, 1, 2, 4]) : what, late: steady(asked.random) }];
  },
};
/** Any key of the octave in *Hide and seek*, also after a wrong one; else without mistakes. */
export const GUESSES: Robot = {
  name: "only guesses who calls",
  strikes: (asked) => [asked.sublevel === "ear" ? { what: pick(asked.random, [60, 62, 64, 65, 67, 69, 71]) } : { ...right(asked), late: steady(asked.random) }],
};
export const LEAVES_OUT: Robot = {
  name: "leaves notes out",
  strikes: (asked) => (asked.beat !== undefined && stillErrs(asked, 0.3) ? [] : [{ ...right(asked), late: steady(asked.random) }]),
};
/** It keeps a beat of its own, and gets closer to that of the game. */
const runsAway = (name: string, share: number): Robot => ({
  name,
  strikes: (asked) => [{ ...right(asked), late: asked.beat === undefined ? 0 : share * asked.since * 0.7 ** asked.seenInAll }],
});
/** Now early, now late, but never by as much as 120 ms, which is never a mistake: DESIGN.md, section 9. */
export const UNSTEADY: Robot = { name: "is never quite exact", strikes: (asked) => [{ ...right(asked), late: between(asked.random, -0.09, 0.09) }] };
export const TOO_FAST = runsAway("gets too fast", -0.14);
export const TOO_SLOW = runsAway("gets too slow", 0.16);
export const GIVES_UP: Robot = { name: "gives up and comes back", leaves: 0.25, strikes: WRONG_KEYS.strikes };
export const ONLY_CLAPS: Robot = { name: "only claps", way: "claps", strikes: LEAVES_OUT.strikes };
/** As often as on the held-out pianos of docs/REPETITION.md, "When we are not sure". */
export const HARDLY_HEARD: Robot = { name: "plays right, but is often not heard", unheard: 0.07, unclear: 0.03, strikes: (asked) => [{ ...right(asked), late: steady(asked.random) }] };

/** Wrong keys and wrong moments, on a digital piano. */
export const ERRS_BY_MIDI: Robot = { name: "errs on a digital piano", midi: true, strikes: (asked) => (asked.beat !== undefined && asked.random() < 0.3 ? HESITATES : WRONG_KEYS).strikes!(asked) };

/** Whoever comes to the end of the level with a piano. */
export const AT_THE_PIANO: readonly Robot[] = [PERFECT, HESITATES, WRONG_KEYS, GUESSES, LEAVES_OUT, UNSTEADY, TOO_FAST, TOO_SLOW, GIVES_UP, HARDLY_HEARD, BY_MIDI, ERRS_BY_MIDI];

const always = (name: string, every: number, strike: (random: Random, count: number) => number | "clap" | undefined): Robot => ({ name, nonsense: { every, strike } });
/** They never listen nor look. */
export const NONSENSE: readonly Robot[] = [
  always("is silent", 1, () => undefined),
  always("always strikes C", 0.75, () => 60),
  always("always strikes E", 0.4, () => 64),
  always("hammers on any keys", 0.3, (random) => 48 + Math.floor(random() * 29)),
  always("runs up and down the keys", 0.25, (_, count) => 60 + Math.abs((count % 24) - 12)),
  always("claps on and on", 0.3, () => "clap"),
  always("claps now and then", 0.5, (random) => (random() < 0.5 ? "clap" : undefined)),
];
