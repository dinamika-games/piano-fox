// The table of goals (DESIGN.md, section 9), and what one may say about each.
//
// "Met" only if even the bad end of the 95% interval meets the goal, and "not met" only if even the
// good end misses it: Wilson (1927) for shares, Garwood (1936) for events in a minute.

import type { Label } from "../../src/recording/label.ts";
import { casesNeeded, highestMean, highestShare, lowestMean, lowestShare } from "../../src/recording/cases.ts";
import { type Count, hasVoices, type Judged, type MeasureId } from "./cases.ts";

export interface Result {
  label: Label;
  judged: Judged;
}

interface Measure {
  id: MeasureId;
  title: string;
  /** The share, or how many in a minute, below which it has to be. Without: only to know it. */
  goal?: number;
  each: "case" | "minute";
}

const QUIET = "while nobody talks";
const VOICES = "while somebody talks or counts";

const share = (id: MeasureId, title: string, oneIn?: number): Measure => ({ id, title, goal: oneIn && 1 / oneIn, each: "case" });
export const MEASURES: readonly Measure[] = [
  share("rightWrong", "A right tone called wrong", 200),
  share("rightUnsure", 'A right tone answered with "not sure"', 30),
  share("otherAccepted", "A wrong tone accepted (another one expected than played)", 30),
  share("mistakeAccepted", "A wrong tone accepted (mistakes really played)", 30),
  share("handsOther", "Two hands: one key another one, accepted", 10),
  share("handsMissing", "Two hands: a key missing, accepted", 10),
  share("handsExtra", "Two hands: a key too many, accepted", 10),
  share("handsMistake", "Two hands: mistakes really played, accepted", 10),
  share("handsWrong", "Two hands: right, called wrong", 200),
  share("handsUnsure", 'Two hands: right, answered with "not sure"', 30),
  share("onset", "Error of the onset 30 ms or more, or missed", 20),
  share("clapMissed", "A clap not heard", 50),
  { id: "falseClap", title: "Something else taken for a clap, while counting aloud", goal: 1, each: "minute" },
  { id: "falseClapQuiet", title: "Something else taken for a clap, nobody counts", each: "minute" },
  share("knock", "A knock on the table which does not count as a clap"),
];
export const titleOf = (id: MeasureId) => MEASURES.find((measure) => measure.id === id)!.title;

export type Verdict = "met" | "not met" | "too few cases to tell";

export interface Judgement {
  /** The 95% interval, with what is unclear as errors at one end, and not at the other. */
  low: number;
  high: number;
  verdict?: Verdict;
}

/**
 * Cases which nobody could assign may all be errors, or none. So they never help to meet a goal, nor
 * to miss it.
 */
export function judgeGoal({ goal, each }: Pick<Measure, "goal" | "each">, { errors, cases, unclear, minutes }: Count): Judgement {
  const [low, high] =
    each === "case"
      ? [lowestShare(errors, cases + unclear), highestShare(errors + unclear, cases + unclear)]
      : minutes > 0
        ? [lowestMean(errors) / minutes, highestMean(errors + unclear) / minutes]
        : [0, Infinity];
  if (goal === undefined) return { low, high };
  return { low, high, verdict: high < goal ? "met" : low > goal ? "not met" : "too few cases to tell" };
}

export function sum(results: readonly Result[], id: MeasureId): Count {
  const total: Count = { errors: 0, cases: 0, unclear: 0, minutes: 0 };
  for (const { judged } of results) {
    const count = judged.counts.get(id);
    if (count === undefined) continue;
    for (const name of ["errors", "cases", "unclear", "minutes"] as const) total[name] += count[name];
  }
  return total;
}

const isClapping = ({ asked }: Label) => asked.some(({ play }) => play.length > 0);

/** The parts of a measure which are worth a row of their own. */
function partsOf({ id }: Measure): [string, (label: Label) => boolean][] {
  if (id === "falseClap") return [["while clapping, too", isClapping], ["while only counting", (label) => !isClapping(label)]];
  if (id === "falseClapQuiet" || id === "knock") return [];
  return [[QUIET, (label) => !hasVoices(label)], [VOICES, hasVoices]];
}

const percent = (value: number) => `${(100 * value).toFixed(1)}%`;

function row(measure: Measure, title: string, results: readonly Result[]): string[] {
  const count = sum(results, measure.id);
  const { errors, cases, unclear, minutes } = count;
  const { low, high, verdict } = judgeGoal(measure, count);
  const isShare = measure.each === "case";
  const nothing = isShare ? cases + unclear === 0 : minutes === 0;
  const goal = measure.goal === undefined ? "–" : isShare ? `below 1 in ${Math.round(1 / measure.goal)} (${percent(measure.goal)})` : `below ${measure.goal} a minute`;
  const all = isShare ? String(cases) : `${minutes.toFixed(1)} min`;
  return [
    title,
    goal,
    nothing ? "–" : isShare ? `${errors}${cases === 0 ? "" : ` (${percent(errors / cases)})`}` : `${errors} (${(errors / minutes).toFixed(1)} a minute)`,
    unclear > 0 ? `${all} + ${unclear} unclear` : all,
    nothing ? "–" : isShare ? `${percent(low)} to ${percent(high)}` : `${low.toFixed(1)} to ${high.toFixed(1)}`,
    verdict === undefined ? "–" : verdict + (verdict === "too few cases to tell" ? `: ${neededFor(measure, count)}` : ""),
  ];
}

/** How many are needed if no further error comes. */
function neededFor({ goal, each }: Measure, { errors, unclear, cases, minutes }: Count): string {
  const without = errors === 0 && unclear === 0 ? "without an error" : "without a further error";
  if (each === "minute") return `${Math.max(0, highestMean(errors + unclear) / goal! - minutes).toFixed(1)} more min ${without}`;
  return `${casesNeeded(goal!, errors + unclear) - cases - unclear} more ${without}`;
}

export function goalTable(results: readonly Result[]): string {
  const rows = MEASURES.flatMap((measure) => {
    const all = row(measure, measure.title, results);
    const spoken = sum(results.filter(({ label }) => hasVoices(label)), measure.id);
    if (measure.id !== "falseClap" && spoken.cases + spoken.unclear === 0) return [all];
    const parts = partsOf(measure).map(([title, belongs]) => row(measure, `  ${title}`, results.filter(({ label }) => belongs(label))));
    return [all, ...parts];
  });
  return format([["Measure", "Goal", "Errors", "Cases", "95% interval", "Verdict"], ...rows]);
}

/** Columns side by side, for a terminal. */
export function format(rows: readonly (readonly string[])[]): string {
  const widths = rows[0].map((_, column) => Math.max(...rows.map((row) => row[column].length)));
  const lines = rows.map((row) => row.map((cell, column) => cell.padEnd(widths[column])).join("  ").trimEnd());
  return [lines[0], widths.map((width) => "-".repeat(width)).join("  "), ...lines.slice(1)].join("\n");
}
