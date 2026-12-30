// The made-up children for the robot of `robot.ts`. How often they err and how fast they learn is chosen by us, and not measured: they
// have to lead through all the help and out of it again, and not to be like a certain child.

import { type Asked, keysOf, type Robot, type Stroke } from "./robot.ts";
import { pick, type Random } from "./children.ts";

const between = (random: Random, from: number, to: number) => from + (to - from) * random();
/** All keys which belong together, so late. */
const right = ({ note }: Asked, late: number): Stroke[] => keysOf(note).map((what) => ({ what, late }));
/** Who has seen its mistake makes it less often. */
const stillErrs = ({ seen, random }: Asked, share: number, learns = 0.75) => random() < share * learns ** seen;
/** Nobody is exact: within 60 ms, which is never a mistake. But one finger cannot strike quick notes at any distance. */
const steady = ({ random, beat, note, part }: Asked) => {
  const gaps = [note.index - 1, note.index + 1].flatMap((i) => part.passage.notes[i] ?? []).map(({ start }) => Math.abs(start - note.start) * (beat ?? 1));
  const most = Math.min(0.06, 0.2 * Math.min(...gaps));
  return between(random, -most, most);
};

export const PERFECT: Robot = { name: "without mistakes" };
export const BY_KEYS: Robot = { name: "without mistakes, on the keys of the computer", way: "keys" };
export const BY_MIDI: Robot = { name: "without mistakes, on a digital piano whose cable is loose", midi: true, unplugged: 0.3 };
export const HESITATES: Robot = {
  name: "hesitates",
  thinks: [1, 6],
  strikes: (asked) => right(asked, asked.beat !== undefined && stillErrs(asked, 0.3) ? between(asked.random, 0.4, 3) : steady(asked)),
};
export const WRONG_KEYS: Robot = {
  name: "strikes wrong keys",
  strikes(asked) {
    const [first, ...others] = right(asked, 0);
    const { what } = first;
    if (what === "clap") return stillErrs(asked, 0.15) ? [{ what }, { what, late: asked.beat! / 2 }] : [{ what, late: steady(asked) }];
    // Of several keys, one is wrong.
    const struck = { what: stillErrs(asked, 0.3) ? what + pick(asked.random, [-2, -1, 1, 2, 4]) : what };
    const late = steady(asked);
    return [struck, ...others].map((one) => ({ ...one, late }));
  },
};
/** At first, one strike of twenty is wrong: to see how long a game takes a child which plays quite well. */
export const SLIPS: Robot = {
  name: "slips now and then",
  strikes(asked) {
    const all = right(asked, steady(asked));
    if (!stillErrs(asked, 0.05)) return all;
    const [first, ...others] = all;
    if (first.what === "clap") return [first, { what: "clap", late: asked.beat! / 2 }];
    return [{ ...first, what: first.what + pick(asked.random, [-2, -1, 1, 2]) }, ...others];
  },
};
/** Any key of the octave in *Hide and seek*, also after a wrong one; else without mistakes. */
export const GUESSES: Robot = {
  name: "only guesses who calls",
  strikes: (asked) => (asked.sublevel === "ear" ? [{ what: pick(asked.random, asked.tones.slice(0, 7)) }] : right(asked, steady(asked))),
};
export const LEAVES_OUT: Robot = {
  name: "leaves notes out",
  strikes: (asked) => (asked.beat !== undefined && stillErrs(asked, 0.3) ? [] : right(asked, steady(asked))),
};
/** Where both hands strike together, it forgets one of them. */
export const FORGETS_A_HAND: Robot = {
  name: "forgets a hand",
  strikes(asked) {
    const all = right(asked, steady(asked));
    const hands = asked.note.notes.map(({ hand }) => hand);
    if (new Set(hands).size < 2 || !stillErrs(asked, 0.3)) return all;
    const forgotten = pick(asked.random, ["right", "left"] as const);
    return all.filter((_, i) => hands[i] !== forgotten);
  },
};
/** It keeps a beat of its own, and gets closer to that of the game. */
const runsAway = (name: string, share: number): Robot => ({
  name,
  strikes: (asked) => right(asked, asked.beat === undefined ? 0 : share * asked.since * 0.7 ** asked.seenInAll),
});
/** Now early, now late, but never by as much as 120 ms, which is never a mistake: DESIGN.md, section 9. */
export const UNSTEADY: Robot = { name: "is never quite exact", strikes: (asked) => right(asked, 1.5 * steady(asked)) };
export const TOO_FAST = runsAway("gets too fast", -0.14);
export const TOO_SLOW = runsAway("gets too slow", 0.16);
export const GIVES_UP: Robot = { name: "gives up and comes back", leaves: 0.25, strikes: WRONG_KEYS.strikes };
export const ONLY_CLAPS: Robot = { name: "only claps", way: "claps", strikes: LEAVES_OUT.strikes };
/** As often as on the held-out pianos of docs/REPETITION.md, "When we are not sure". */
export const HARDLY_HEARD: Robot = { name: "plays right, but is often not heard", unheard: 0.07, unclear: 0.03, strikes: (asked) => right(asked, steady(asked)) };
/** The same without the softest tones. With one in ten not heard, longer phrases and concerts take hours: docs/LEVEL.md, "The robot". */
export const SOMETIMES_UNHEARD: Robot = { ...HARDLY_HEARD, name: "plays right, but is sometimes not heard", unheard: 0.016, unclear: 0.012 };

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
