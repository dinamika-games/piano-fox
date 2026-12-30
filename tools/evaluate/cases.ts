// What a recording says about the goals of DESIGN.md, section 9: case by case, with what went
// wrong. docs/RECORDINGS.md, "The evaluation", tells the rules.

import { CLAP_CERTAINTY } from "../../src/hearing/clapfinder.ts";
import { THRESHOLDS, TOGETHER, TOGETHER_SINGLE } from "../../src/hearing/decision.ts";
import { MATCH_TOLERANCE } from "../../src/hearing/matching.ts";
import type { Label } from "../../src/recording/label.ts";
import { TAIL } from "../../src/recording/plan.ts";
import { keyName } from "../../src/developertexts.ts";
import { randomNumbers } from "../../test/sounds.ts";
import { judge, measureAlone, MISTAKES, otherChords, pick, resultOf } from "../decision/judge.ts";
import { align, type Light } from "./align.ts";
import type { Heard, Hole } from "./hear.ts";
import type { Mark, Recording } from "./recordings.ts";

export type MeasureId =
  | "rightWrong"
  | "rightUnsure"
  | "otherAccepted"
  | "mistakeAccepted"
  | "handsWrong"
  | "handsUnsure"
  | "handsOther"
  | "handsMissing"
  | "handsExtra"
  | "handsMistake"
  | "onset"
  | "clapMissed"
  | "falseClap"
  | "knock"
  | "falseClapQuiet";

/** What we know of one measure from one recording. */
export interface Count {
  /** For a measure for each minute: how many there were. */
  errors: number;
  cases: number;
  /** Left out, since nobody can tell which light they belong to. */
  unclear: number;
  minutes: number;
}

export interface Mistake {
  measure: MeasureId;
  /** In the file. */
  seconds: number;
  text: string;
}

/** Nobody plays: how often a key would have been right, or wrong, in a minute. */
export interface Alone {
  what: string;
  minutes: number;
  right: number;
  mostRight: number;
  wrong: number;
}

export interface Judged {
  counts: Map<MeasureId, Count>;
  mistakes: Mistake[];
  /** Cases left out, and why. */
  leftOut: { seconds: number; reason: string }[];
  /** The errors of the onset in seconds, below 0: too early; `undefined`: missed. */
  onsetErrors: (number | undefined)[];
  alone?: Alone;
}

/** Such a large error of the onset misses the goal (DESIGN.md, section 9). */
export const LARGEST_ERROR = 0.03;
/** What sounds so long before and after a hole may come out differently, in seconds; see `DEAF_AFTER_GAP`. */
const AROUND_HOLE = 0.25;
/** The verdict needs so much sound after the strike. */
const NEEDED_AFTER = 0.5;
/** Strikes so close are one, for the assignment. */
const ONE_STRIKE = 0.06;
/** The game would ask so long before the first light. */
const BEFORE_FIRST = 1;

const percent = (share: number) => `${Math.round(100 * share)}%`;
const names = (keys: readonly unknown[]) => keys.map((key) => (typeof key === "number" ? keyName(key) : String(key))).join("+") || "nothing";

export const hasVoices = ({ voices, task }: Label) => voices || task.voice !== "none";

type Asked = Label["asked"];

/** Only what was surely played: before the end of the file, and not the last one if it broke off. */
export function askedIn({ asked, ending }: Label, seconds: number): Asked {
  const inside = asked.filter((one) => one.seconds < seconds);
  // NOTE: Of a closed page, `asked` has the whole plan, and the last one before its end is not sure, either.
  return ending === "complete" && inside.length === asked.length ? inside : inside.slice(0, -1);
}

export function judgeRecording({ label, marks }: Recording, heard: Heard): Judged {
  const judged: Judged = { counts: new Map(), mistakes: [], leftOut: [], onsetErrors: [] };
  const asked = askedIn(label, heard.seconds);
  if (marks !== undefined) judgeMarks(marks, heard, judged);
  if (asked.length === 0) return judged;
  if (label.task.mode === "clapping") judgeClaps(label, asked, heard, judged);
  else if (heard.told.length > 0) judgeKeys(label, asked, heard, judged);
  return judged;
}

function countOf({ counts }: Judged, measure: MeasureId): Count {
  const count = counts.get(measure) ?? { errors: 0, cases: 0, unclear: 0, minutes: 0 };
  counts.set(measure, count);
  return count;
}

function addCase(judged: Judged, measure: MeasureId, seconds: number, error: string | undefined): void {
  const count = countOf(judged, measure);
  count.cases++;
  if (error === undefined) return;
  count.errors++;
  judged.mistakes.push({ measure, seconds, text: error });
}

const touches = (holes: readonly Hole[], from: number, to: number) => holes.find((hole) => hole.from < to + AROUND_HOLE && hole.to > from - AROUND_HOLE);
const reasonOf = ({ kind }: Hole) => (kind === "lost" ? "sound was lost there" : "the sound has a hole of zeros there");

/** The lights at which something is played, each with the lights around it. */
function lightsOf(asked: Asked, isPlayed: (one: Asked[number]) => boolean) {
  const struck = asked.flatMap((one, i) => (isPlayed(one) ? [i] : []));
  const lights: Light[] = struck.map((i) => {
    const { seconds } = asked[i];
    const from = asked[i - 1]?.seconds ?? seconds - BEFORE_FIRST;
    return { seconds, from, to: asked[i + 1]?.seconds ?? seconds + Math.max(BEFORE_FIRST, seconds - from) };
  });
  return { struck, lights };
}

// The piano.

function judgeKeys(label: Label, asked: Asked, heard: Heard, judged: Judged): void {
  const { told, holes } = heard;
  if (asked.every(({ play, expected }) => play.length === 0 && expected.length === 0)) {
    // Some of the talking may have come before it lit up.
    const what = label.task.voice !== "none" ? label.task.voice : label.voices ? "voices" : label.task.noise ? "noise" : "silence";
    const { right, wrong, mostRight, minutes } = measureAlone({ told, seconds: heard.seconds });
    judged.alone = { what, right, wrong, mostRight, minutes };
    return;
  }

  // What sounded, together with the keys which the network heard there.
  const played = told.flatMap(({ played }) => (played !== undefined && typeof played.what === "number" ? [{ ...played, what: played.what }] : []));
  const sounds = [
    ...played.map(({ seconds, what, certainty }) => ({ seconds, keys: new Map([[what, certainty]]) })),
    ...heard.onsets.filter(({ range }) => range === "keys").map(({ seconds }) => ({ seconds, keys: new Map<number, number>() })),
  ].sort((a, b) => a.seconds - b.seconds);
  const strikes: typeof sounds = [];
  for (const { seconds, keys } of sounds) {
    const last = strikes.at(-1);
    if (last === undefined || seconds - last.seconds > ONE_STRIKE) strikes.push({ seconds, keys: new Map(keys) });
    else for (const [key, certainty] of keys) last.keys.set(key, Math.max(certainty, last.keys.get(key) ?? 0));
  }

  const { struck, lights } = lightsOf(asked, ({ play }) => play.length > 0);
  const playedAt = (i: number) => asked[struck[i]].play as readonly number[];
  const fits = (strike: number, i: number) => {
    const { keys } = strikes[strike];
    const sum = playedAt(i).reduce((sum, key) => sum + (keys.get(key) ?? 0), 0);
    return sum === 0 ? 0 : 0.5 + sum / playedAt(i).length;
  };
  // The right key is worth the most. But that must not hide the errors: any other sound at the time counts, too.
  const { heard: found, late } = align(lights, strikes, (strike, i) => fits(strike, i) + (strikes[strike].keys.size > 0 ? 0.6 : 0.5));

  const used = new Set(found);
  const times = found.map((index, i) => {
    if (index === undefined) return lights[i].seconds + late;
    // The first key of a chord may come somewhat before the others.
    const { seconds } = strikes[index];
    const first = playedAt(i).length > 1 ? strikes.find((one, j) => !used.has(j) && seconds - one.seconds > 0 && seconds - one.seconds <= TOGETHER && fits(strikes.indexOf(one), i) > 0) : undefined;
    return (first ?? strikes[index]).seconds;
  });
  // The key was heard, but outside of the time between the lights: then nobody can tell what belongs where.
  const strays = found.flatMap((index, i) => {
    if (index !== undefined) return [];
    const [from, to] = [asked[struck[i] - 2]?.seconds ?? 0, asked[struck[i] + 2]?.seconds ?? heard.seconds];
    return strikes.filter(({ seconds }, j) => !used.has(j) && seconds > from && seconds < to && playedAt(i).some((key) => (strikes[j].keys.get(key) ?? 0) >= THRESHOLDS.echo)).map(({ seconds }) => ({ i, seconds }));
  });

  const random = randomNumbers([...label.id].reduce((hash, letter) => (Math.imul(hash, 31) + letter.charCodeAt(0)) | 0, 7));
  const heardBetween = (since: number, end: number) => {
    const keys = played.filter(({ seconds }) => seconds >= since && seconds < end).map(({ what, certainty }) => `${keyName(what)} ${percent(certainty)}`);
    if (keys.length > 0) return keys.join(", ");
    return told.some(({ unclear }) => unclear !== undefined && unclear >= since && unclear < end) ? "a sound, but no key" : "nothing";
  };

  /** Judges what was heard between the strikes before and after, at the time `at`. */
  const judgeAt = (one: Asked[number], next: Asked[number] | undefined, before: number, at: number, after: number, isUnclear: boolean) => {
    const { play, expected } = one as { play: readonly number[]; expected: readonly number[] };
    const isHands = play.length > 1 || expected.length > 1;
    const isRight = play.join() === expected.join();
    // One too many: the game already waits for the next one.
    const wanted = expected.length > 0 ? expected : ((next?.expected ?? []) as readonly number[]);
    if (wanted.length === 0) return;
    const measures: MeasureId[] = !isRight
      ? [isHands ? "handsMistake" : "mistakeAccepted"]
      : isHands
        ? ["handsWrong", "handsUnsure", "handsOther", "handsMissing", "handsExtra"]
        : ["rightWrong", "rightUnsure", "otherAccepted"];
    const together = asked.some(({ play }) => play.length > 1) ? TOGETHER : TOGETHER_SINGLE;
    const since = Math.min(before + together, at - 0.1);
    const end = Math.max(Math.min(after - 0.03, heard.seconds), at + 0.15);
    // NOTE: Drawn also for what is left out, so that the others stay the same.
    const other = play.length === 1 ? [play[0] + pick(random, MISTAKES)] : undefined;
    const chords = play.length > 1 ? otherChords(play, random) : undefined;

    const hole = touches(holes, since, Math.min(end, at + NEEDED_AFTER));
    if (hole !== undefined) {
      judged.leftOut.push({ seconds: at, reason: `${names(play)}: ${reasonOf(hole)}` });
      return;
    }
    if (isUnclear) {
      judged.leftOut.push({ seconds: at, reason: `${names(play)}: played too early or too late to tell which light it belongs to` });
      for (const measure of measures) countOf(judged, measure).unclear++;
      return;
    }
    const ask = (keys: readonly number[]) => resultOf(judge(told, keys, since, end)).result;
    const text = heardBetween(since, end);
    const accepted = (measure: MeasureId, keys: readonly number[] | undefined) => {
      if (keys === undefined) return;
      const isAccepted = ask(keys) === "right";
      addCase(judged, measure, at, isAccepted ? `${names(play)} played, ${names(keys)} expected: accepted. Heard: ${text}` : undefined);
    };
    if (!isRight) {
      accepted(measures[0], wanted);
      return;
    }
    const result = ask(play);
    const says = (what: string) => `${names(play)} played and expected: ${what}. Heard: ${text}`;
    addCase(judged, measures[0], at, result === "wrong" ? says("called wrong") : undefined);
    addCase(judged, measures[1], at, result === "not sure" ? says(text === "nothing" ? "no answer" : "not sure") : undefined);
    if (other !== undefined) accepted("otherAccepted", other);
    accepted("handsOther", chords?.other);
    accepted("handsMissing", chords?.missing);
    accepted("handsExtra", chords?.extra);
  };

  asked.forEach((one, index) => {
    if (one.play.length === 0 && one.expected.length === 0) return;
    // A tone left out has no strike of its own, but lies between those of the others.
    const own = struck.indexOf(index);
    const previous = own >= 0 ? own - 1 : struck.filter((i) => i < index).length - 1;
    const following = own >= 0 ? own + 1 : previous + 1;
    const at = own >= 0 ? times[own] : one.seconds + late;
    const before = previous >= 0 ? times[previous] : at - BEFORE_FIRST;
    const after = following < struck.length ? times[following] : at + 1;
    const isUnclear = strays.some(({ i, seconds }) => i === own || (seconds >= before && seconds < after));
    judgeAt(one, asked[index + 1], before, at, after, isUnclear);
  });
}

// Clapping.

function judgeClaps(label: Label, asked: Asked, heard: Heard, judged: Judged): void {
  const { sounds, holes } = heard;
  const isClap = (index: number) => sounds[index].certainty >= CLAP_CERTAINTY;
  const { struck, lights } = lightsOf(asked, ({ play }) => play.length > 0);
  const { heard: found, late } = align(lights, sounds, (sound) => 0.6 + (isClap(sound) ? 1 : 0.4 * sounds[sound].certainty), 0.5);
  const used = new Set(found);
  const others = sounds.filter((_, i) => isClap(i) && !used.has(i));
  const unclearClaps = new Set<number>();
  const isKnocking = asked.some(({ play }) => play.includes("knock"));

  struck.forEach((index, i) => {
    const at = found[i] === undefined ? lights[i].seconds + late : sounds[found[i]!].seconds;
    const what = names(asked[index].play);
    const hole = touches(holes, at, at);
    if (hole !== undefined) {
      judged.leftOut.push({ seconds: at, reason: `${what}: ${reasonOf(hole)}` });
      return;
    }
    const isHeard = found[i] !== undefined && isClap(found[i]!);
    // It was a clap, but not when this one was asked for: late, or something else.
    const near = isHeard ? [] : others.filter(({ seconds }) => seconds > lights[i].from && seconds < lights[i].to);
    if (near.length > 0) {
      for (const { seconds } of near) unclearClaps.add(seconds);
      judged.leftOut.push({ seconds: at, reason: `${what}: a clap was heard at ${near[0].seconds.toFixed(2)} s, too early or too late to tell whether it is this one` });
      countOf(judged, isKnocking ? "knock" : "clapMissed").unclear++;
      return;
    }
    const sound = found[i] === undefined ? undefined : sounds[found[i]!];
    const said = sound === undefined ? "nothing" : `${sound.what}, ${percent(sound.certainty)} a clap${sound.tooSoft ? ", too soft for this level" : ""}`;
    addCase(judged, isKnocking ? "knock" : "clapMissed", at, isHeard ? undefined : `Heard: ${said}`);
  });
  if (isKnocking) return;

  // From the first light on, until the last beat is over.
  const from = asked[0].seconds - 0.3 * label.task.beatSeconds;
  const last = label.asked[asked.length]?.seconds ?? Infinity;
  const to = Math.min(last, Math.max(asked.at(-1)!.seconds, heard.seconds - TAIL), heard.seconds);
  const isInside = (seconds: number) => seconds >= from && seconds < to;
  const without = holes.reduce((sum, hole) => sum + Math.max(0, Math.min(to, hole.to + AROUND_HOLE) - Math.max(from, hole.from - AROUND_HOLE)), 0);
  const measure = label.task.voice === "counting" ? "falseClap" : "falseClapQuiet";
  const count = countOf(judged, measure);
  count.minutes += Math.max(0, to - from - without) / 60;
  for (const { seconds, certainty } of others) {
    if (!isInside(seconds) || touches(holes, seconds, seconds)) continue;
    if (unclearClaps.has(seconds)) {
      count.unclear++;
      continue;
    }
    count.errors++;
    judged.mistakes.push({ measure, seconds, text: `${percent(certainty)} a clap` });
  }
}

// The time of the strikes.

function judgeMarks(marks: readonly Mark[], { onsets, holes, seconds: end }: Heard, judged: Judged): void {
  for (const { seconds, what } of marks) {
    if (seconds > end) {
      judged.leftOut.push({ seconds, reason: "marked after the end of the sound" });
      continue;
    }
    const hole = touches(holes, seconds, seconds);
    if (hole !== undefined) {
      judged.leftOut.push({ seconds, reason: `marked strike: ${reasonOf(hole)}` });
      continue;
    }
    const range = what === "clap" ? "claps" : "keys";
    const errors = onsets.filter((onset) => onset.range === range).map((onset) => onset.seconds - seconds);
    const error = errors.length === 0 ? Infinity : errors.reduce((best, other) => (Math.abs(other) < Math.abs(best) ? other : best));
    const isMissed = Math.abs(error) > MATCH_TOLERANCE;
    judged.onsetErrors.push(isMissed ? undefined : error);
    const text = isMissed
      ? `${what} marked, no onset within ${1000 * MATCH_TOLERANCE} ms`
      : `${what} marked, onset ${Math.abs(1000 * error).toFixed(0)} ms too ${error < 0 ? "early" : "late"}`;
    addCase(judged, "onset", seconds, isMissed || Math.abs(error) >= LARGEST_ERROR ? text : undefined);
  }
}
