// What we know when we are "not sure": prints the first tables of docs/REPETITION.md, "When we are not sure". It needs what
// listen.mjs heard:
//
//     node tools/decision/doubts.mjs
//
// For each strike it asks for the right key and for another one, and lists what the rules (`src/judge/doubt.ts`) make of it.

import { load } from "../tuning/network.mjs";
import { answersOf, heardScenes } from "./evidence.mjs";

const { judge, MISTAKES, otherChords, pick, resultOf } = await load("tools/decision/judge.ts");
const { whyOf } = await load("src/judge/doubt.ts");
const { randomNumbers } = await load("test/sounds.ts");

/** In seconds: what a note is in time for at 80 beats a minute, and until when the rules listen for it. */
const IN_TIME = 0.19;
const NEAR = 0.375;
const RESULTS = ["right", "wrong", "unclear", "some keys", "octave", "other key", "talking", "not in time", "nothing"];

const tables = {};
function add(table, row, result) {
  const counts = ((tables[table] ??= {})[row] ??= Object.fromEntries(RESULTS.map((one) => [one, 0])));
  counts[result]++;
}

/** As `InTime` sees it: the reason if we are not sure, or "nothing", which is then told as missing. */
function outcome({ told }, keys, { since, end, seconds }) {
  const { result } = resultOf(judge(told, keys, since, end));
  if (result !== "not sure") return result;
  const sounds = told.flatMap(({ played, unclear }) => (played !== undefined ? [{ seconds: played.seconds, played }] : unclear !== undefined ? [{ seconds: unclear }] : []));
  const near = sounds.filter((one) => one.seconds >= Math.max(since, seconds - NEAR) && one.seconds < Math.min(end, seconds + NEAR));
  if (near.length === 0) return "nothing";
  const why = whyOf(keys, near);
  if (why === "talking") return why;
  return near.some((one) => Math.abs(one.seconds - seconds) <= IN_TIME) ? why : "not in time";
}

const random = randomNumbers(7);
for (const scene of heardScenes(({ kind, condition }) => (kind === "melody" && condition !== "gaps") || kind === "hands")) {
  const { kind, condition, part } = scene;
  for (const answer of answersOf(scene)) {
    const { keys, layer } = answer;
    if (kind === "hands") {
      const { missing, other } = otherChords(keys, random);
      add(`Two hands, ${part}`, "all right", outcome(scene, keys, answer));
      if (missing !== undefined) add(`Two hands, ${part}`, "a key missing", outcome(scene, missing, answer));
      if (other !== undefined) add(`Two hands, ${part}`, "one key another one", outcome(scene, other, answer));
      continue;
    }
    for (const [name, key] of [["right", keys[0]], ["another key", keys[0] + pick(random, MISTAKES)]]) {
      const result = outcome(scene, [key], answer);
      const rows = [condition === "talking" ? "somebody talks" : "nobody talks"];
      if (condition !== "talking") rows.push(layer === 1 ? "nobody talks, softest" : "nobody talks, not the softest");
      for (const row of rows) add(`Single tones, ${part}`, `${name}: ${row}`, result);
    }
  }
}
for (const [title, rows] of Object.entries(tables)) {
  const used = RESULTS.filter((result) => Object.values(rows).some((counts) => counts[result] > 0));
  console.log(`\n### ${title}\n\n| | Strikes | ${used.join(" | ")} |\n|---|---|${used.map(() => "---|").join("")}`);
  for (const [row, counts] of Object.entries(rows)) {
    const total = RESULTS.reduce((sum, result) => sum + counts[result], 0);
    console.log(`| ${row} | ${total} | ${used.map((result) => (counts[result] === 0 ? "–" : `${((100 * counts[result]) / total).toFixed(1)}%`)).join(" | ")} |`);
  }
}
