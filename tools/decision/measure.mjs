// How often the decision is right: the tables of docs/DECISION.md. It needs what
// listen.mjs heard:
//
//     node tools/decision/measure.mjs [--sweep]
//
// With --sweep, it compares thresholds, on the part of the sounds for tuning only.

import { existsSync, readFileSync } from "node:fs";
import { file, load } from "../tuning/network.mjs";
import { listScenes } from "./scenes.mjs";

const { Evidence } = await load("src/hearing/evidence.ts");
const { Decision, THRESHOLDS, TOGETHER, TOGETHER_SINGLE } = await load("src/hearing/decision.ts");
const { randomNumbers } = await load("test/sounds.ts");
const PARTS = ["tuning", "held out"];
/** The tick of test/sounds.ts has 600 Hz, a little above D5. */
const TICK_KEY = 74;

/** What the decision is told, in order: a strike, something unclear, or that all until a moment is known. */
function evidenceOf({ heard, onsets, ticks }) {
  const told = [];
  let now = 0;
  const evidence = new Evidence({
    onPlayed: (played) => told.push({ played, now }),
    onUnclear: (unclear) => told.push({ unclear, now }),
    onComplete: (complete) => told.push({ complete, now }),
  });
  let onset = 0;
  let tick = 0;
  for (const [seconds, keys] of heard) {
    // As in the worker: the onset is told about 60 ms after it, the network needs 160 ms.
    now = seconds + 0.16;
    while (onsets[onset]?.seconds < now - 0.06) evidence.addOnset(onsets[onset++]);
    while (ticks[tick] < now) evidence.addTick({ seconds: ticks[tick++], key: TICK_KEY });
    const struck = new Float32Array(88);
    const sounding = new Float32Array(88);
    for (const [key, one, other] of keys) {
      struck[key] = one;
      sounding[key] = other;
    }
    evidence.add({ seconds, struck, sounding, computeMs: 0 });
  }
  return told;
}

const only = process.argv.includes("--sweep") || process.argv.includes("--tuning");
const scenes = listScenes().flatMap((scene) => {
  if (only && scene.part !== "tuning") return [];
  const path = file(`tools/decision/downloads/heard/${scene.name}.json`);
  if (!existsSync(path)) {
    console.error(`Not there yet: ${scene.name}`);
    return [];
  }
  const heard = JSON.parse(readFileSync(path, "utf8"));
  return [{ ...scene, answers: heard.answers, told: evidenceOf(heard), seconds: heard.heard.at(-1)[0] }];
});

/** The verdicts on what was told of the time from `since` to `end`. */
function judge(told, keys, since, end, thresholds) {
  const verdicts = [];
  let now = 0;
  const decision = new Decision((verdict) => verdicts.push({ ...verdict, now }), thresholds);
  decision.ask({ keys, since });
  // A strike is told after it happened, so all before this index is too old.
  let first = 0;
  for (let step = 2 ** Math.floor(Math.log2(told.length)); step >= 1; step /= 2) {
    if (told[first + step]?.now < since) first += step;
  }
  for (let i = first; i < told.length; i++) {
    const { played, unclear, complete, now: when } = told[i];
    now = when;
    const seconds = played?.seconds ?? unclear ?? complete;
    if (seconds < since) continue;
    if (complete !== undefined) decision.setComplete(complete);
    else if (seconds >= end) continue;
    else if (played) decision.addPlayed(played);
    else decision.addUnclear(unclear);
    if (complete > end + 1) break;
  }
  decision.setComplete(end + 3);
  return verdicts;
}

// What an answer comes to: the first "right" or "wrong", and otherwise "not sure".
const resultOf = (verdicts) => verdicts.find(({ result }) => result !== "not sure") ?? { result: "not sure" };

/** Each answer with the time in which it counts: after the last one, and before the next. */
function* answersOf({ answers }) {
  const together = answers.some(({ keys, later }) => keys.length > 1 && later === undefined) ? TOGETHER : TOGETHER_SINGLE;
  for (let i = 0; i < answers.length; i++) {
    const since = i === 0 ? 0 : answers[i - 1].seconds + together + (answers[i - 1].later ?? 0);
    const end = (answers[i + 1]?.seconds ?? answers[i].seconds + 1) - 0.03;
    yield { ...answers[i], since, end, before: answers[i - 1]?.keys };
  }
}

/** The upper end of the interval of Wilson (1927), at 95%: how large the true share may be. */
function atMost(count, total) {
  const z = 1.96;
  const share = count / total;
  const middle = share + (z * z) / (2 * total);
  return (middle + z * Math.sqrt((share * (1 - share)) / total + (z * z) / (4 * total * total))) / (1 + (z * z) / total);
}
const oneIn = (share) => (share === 0 ? "0" : `1 in ${(1 / share).toFixed(1 / share < 10 ? 1 : 0)}`);
const tally = () => ({ right: 0, wrong: 0, "not sure": 0, total: 0 });
function add(tallies, name, result) {
  tallies[name] ??= tally();
  tallies[name][result]++;
  tallies[name].total++;
}

// The mistakes of children, as we guess them: mostly a key next to the right one. In
// semitones, how far the key which is expected lies from the one which was played.
const MISTAKES = [1, -1, 1, -1, 2, -2, 2, -2, 2, -2, 3, -3, 4, -4, 5, -5, 7, -7, 12, -12];
const pick = (random, items) => items[Math.floor(random() * items.length)];

/** All answers of these sounds, expected as played or otherwise. */
function measure(chosen, thresholds = THRESHOLDS) {
  const result = { late: [] };
  const random = randomNumbers(7);
  for (const scene of chosen) {
    const { kind, condition, piano, part, told } = scene;
    const ask = (keys, { since, end }) => resultOf(judge(told, keys, since, end, thresholds));
    const group = (name) => (result[name] ??= {});
    for (const answer of answersOf(scene)) {
      const { keys, layer, before, seconds } = answer;
      if (kind === "melody") {
        const right = ask(keys, answer);
        // Sound is lost on a device which is too slow, and that is not what the goals are about.
        const names = condition === "gaps" ? [`sound: ${condition}`] : ["all", `sound: ${condition}`, `piano: ${piano}`, `loudness: ${layer}`];
        if (condition !== "gaps" && condition !== "talking") names.push("nobody talks");
        if (condition !== "gaps" && layer > 1) names.push("without the softest tones");
        for (const name of names) add(group("right"), name, right.result);
        if (right.result === "right" && condition !== "gaps") result.late.push(right.now - seconds);
        const wrong = ask([keys[0] + pick(random, MISTAKES)], answer);
        for (const name of names) add(group("other"), name, wrong.result);
        for (const distance of [1, 2, 5, 7, 12]) {
          for (const sign of [-1, 1]) add(group("other"), `distance: ${distance}`, ask([keys[0] + sign * distance], answer).result);
        }
        if (before !== undefined && before[0] !== keys[0]) add(group("other"), "distance: the key before", ask(before, answer).result);
      } else if (kind === "touching") {
        add(group("special"), "The neighbouring key touched, too", ask(keys.slice(0, 1), answer).result);
      } else if (kind === "corrected") {
        add(group("special"), "A wrong key, then the right one", ask(keys.slice(1), answer).result);
      } else if (kind === "hands") {
        const names = ["all", `sound: ${condition}`, `piano: ${piano}`, `keys: ${keys.length}`];
        const right = ask(keys, answer).result;
        const at = Math.floor(random() * keys.length);
        const changed = keys.map((key, i) => (i === at ? key + pick(random, MISTAKES) : key));
        const more = [...keys, pick(random, keys) + pick(random, [3, 4, 5, 7])];
        for (const name of names) {
          add(group("hands right"), name, right);
          if (new Set(changed).size === keys.length) add(group("hands other"), name, ask(changed, answer).result);
          if (new Set(more).size > keys.length) add(group("hands missing"), name, ask(more, answer).result);
          add(group("hands extra"), name, ask(keys.filter((_, i) => i !== at), answer).result);
        }
      }
    }
  }
  return result;
}

/** Nobody plays: how often each result comes in a minute, over all keys which may be expected. */
function measureAlone({ told, seconds }, thresholds = THRESHOLDS) {
  const counts = { right: 0, wrong: 0, "not sure": 0 };
  let mostRight = 0;
  const keys = Array.from({ length: 39 }, (_, i) => 43 + i);
  for (const key of keys) {
    let right = 0;
    const decision = new Decision((verdict) => {
      counts[verdict.result]++;
      if (verdict.result === "right") right++;
      if (verdict.result !== "not sure") decision.ask({ keys: [key], since: verdict.until });
    }, thresholds);
    decision.ask({ keys: [key], since: 0 });
    for (const { played, unclear, complete } of told) {
      if (played) decision.addPlayed(played);
      else if (unclear !== undefined) decision.addUnclear(unclear);
      else decision.setComplete(complete);
    }
    mostRight = Math.max(mostRight, right);
  }
  const minutes = seconds / 60;
  for (const result of Object.keys(counts)) counts[result] /= minutes * keys.length;
  return { ...counts, mostRight: mostRight / minutes, minutes };
}

const of = (part, ...kinds) => scenes.filter((scene) => scene.part === part && kinds.includes(scene.kind));
const cell = (count, total) => `${count} of ${total}${count === 0 ? "" : ` (${oneIn(count / total)})`}`;

if (process.argv.includes("--sweep")) {
  const chosen = scenes.filter(({ part }) => part === "tuning");
  console.log("| expected | other | extra | echo | Right called wrong | not sure | Other accepted | not sure | Hands: right called wrong | not sure | other accepted | missing accepted | extra accepted | Talking: right, wrong a minute | singing |");
  console.log("|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|");
  const tries = [THRESHOLDS];
  for (const expected of [0.1, 0.15, 0.2, 0.3, 0.4, 0.5]) tries.push({ ...THRESHOLDS, expected });
  for (const other of [0.5, 0.6, 0.7, 0.8, 0.9, 0.95]) tries.push({ ...THRESHOLDS, other });
  for (const extra of [0.4, 0.5, 0.6, 0.7, 0.8, 0.9]) tries.push({ ...THRESHOLDS, extra });
  for (const echo of [0.2, 0.3, 0.5, 0.7]) tries.push({ ...THRESHOLDS, echo });
  for (const thresholds of tries) {
    const { right, other, ...hands } = measure(chosen, thresholds);
    const alone = (condition) => {
      const scene = chosen.find((scene) => scene.kind === "alone" && scene.condition === condition);
      if (scene === undefined) return "–";
      const { right, wrong } = measureAlone(scene, thresholds);
      return `${right.toFixed(2)}, ${wrong.toFixed(2)}`;
    };
    const all = (name) => hands[name]?.all ?? tally();
    const { expected, other: strict, extra, echo } = thresholds;
    console.log(
      `| ${[expected, strict, extra, echo, right.all.wrong, right.all["not sure"], other.all.right, other.all["not sure"], all("hands right").wrong, all("hands right")["not sure"], all("hands other").right, all("hands missing").right, all("hands extra").right, alone("talking"), alone("singing")].join(" | ")} |`,
    );
  }
  const totals = measure(chosen);
  console.log(`\nOf ${totals.right.all.total} single tones and ${totals["hands right"]?.all.total} times two hands.`);
  process.exit();
}

const results = Object.fromEntries(PARTS.map((part) => [part, measure(of(part, "melody", "touching", "corrected", "hands"))]));

console.log("**The goals:**\n");
console.log("| Measure | Goal | On the sounds for tuning | Held out | The true share may be up to | Met? |");
console.log("|---|---|---|---|---|---|");
for (const [name, goal, group, outcome, some = "all"] of [
  ["A right single tone called wrong", 200, "right", "wrong"],
  ["The same, if nobody talks", 200, "right", "wrong", "nobody talks"],
  ["A right single tone answered with \"not sure\"", 30, "right", "not sure"],
  ["The same, without the softest tones of each piano", 30, "right", "not sure", "without the softest tones"],
  ["Another single tone accepted", 30, "other", "right"],
  ["Two hands: right, called wrong", 200, "hands right", "wrong"],
  ["Two hands: right, answered with \"not sure\"", 30, "hands right", "not sure"],
  ["Two hands: one key another one, accepted", 10, "hands other", "right"],
  ["Two hands: a key missing, accepted", 10, "hands missing", "right"],
  ["Two hands: a key too many, accepted", 10, "hands extra", "right"],
]) {
  const cells = PARTS.map((part) => results[part][group]?.[some] ?? tally()).map((all) => cell(all[outcome], all.total));
  const all = results["held out"][group]?.[some] ?? tally();
  const most = atMost(all[outcome], all.total);
  const verdict = all[outcome] / all.total >= 1 / goal ? "No" : most < 1 / goal ? "Yes" : "Not shown: too few cases";
  console.log(`| ${name} | below 1 in ${goal} | ${cells.join(" | ")} | ${oneIn(most)} | ${verdict} |`);
}

const RIGHT_AND_OTHER = [["right", "The right tone"], ["other", "Another tone"]];
const HANDS = [["hands right", "All right"], ["hands other", "One key another one"], ["hands missing", "One key missing"], ["hands extra", "One key too many"]];
const counts = (all) => (all === undefined ? "–" : `${all.right} / ${all.wrong} / ${all["not sure"]}`);
function table(part, groups) {
  const names = [...new Set(groups.flatMap(([group]) => Object.keys(results[part][group] ?? {})))].sort();
  console.log(`\n**${part}** (each cell: right / wrong / not sure)\n\n| | ${groups.map(([, title]) => title).join(" | ")} |\n|---|${groups.map(() => "---|").join("")}`);
  for (const name of names) console.log(`| ${name} | ${groups.map(([group]) => counts(results[part][group]?.[name])).join(" | ")} |`);
}
for (const part of PARTS) table(part, RIGHT_AND_OTHER);
for (const part of PARTS) table(part, HANDS);
for (const part of PARTS) table(part, [["special", "The verdict"]]);

console.log("\n**Nobody plays**, for each minute, on average over the 39 keys which may be expected:\n");
console.log("| Sound | Part | Minutes | Right | Right, for the worst key | Wrong | Not sure |\n|---|---|---|---|---|---|---|");
for (const scene of scenes.filter(({ kind }) => kind === "alone")) {
  const { right, wrong, mostRight, minutes, ...rest } = measureAlone(scene);
  console.log(`| ${scene.condition} | ${scene.part} | ${minutes.toFixed(1)} | ${right.toFixed(2)} | ${mostRight.toFixed(1)} | ${wrong.toFixed(2)} | ${rest["not sure"].toFixed(1)} |`);
}
for (const part of PARTS) {
  const late = results[part].late.sort((a, b) => a - b);
  const at = (share) => late[Math.ceil(share * late.length) - 1]?.toFixed(2);
  console.log(`\n"Right" comes ${at(0.5)} s after the strike (median), 95% within ${at(0.95)} s, without the time for computing (${part}).`);
}
