// How often the decision is right: the tables of docs/DECISION.md. It needs what
// listen.mjs heard:
//
//     node tools/decision/measure.mjs [--sweep]
//
// With --sweep, it compares thresholds, on the part of the sounds for tuning only.

import { load } from "../tuning/network.mjs";
import { answersOf, heardScenes } from "./evidence.mjs";

const { THRESHOLDS } = await load("src/hearing/decision.ts");
const { highestShare } = await load("src/recording/cases.ts");
const { judge, measureAlone, MISTAKES, otherChords, pick, resultOf } = await load("tools/decision/judge.ts");
const { randomNumbers } = await load("test/sounds.ts");
const PARTS = ["tuning", "held out"];

const only = process.argv.includes("--sweep") || process.argv.includes("--tuning");
const scenes = heardScenes(({ part }) => !only || part === "tuning");

const oneIn = (share) => (share === 0 ? "0" : `1 in ${(1 / share).toFixed(1 / share < 10 ? 1 : 0)}`);
const tally = () => ({ right: 0, wrong: 0, "not sure": 0, total: 0 });
function add(tallies, name, result) {
  tallies[name] ??= tally();
  tallies[name][result]++;
  tallies[name].total++;
}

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
        const { other, missing, extra } = otherChords(keys, random);
        for (const name of names) {
          add(group("hands right"), name, right);
          if (other !== undefined) add(group("hands other"), name, ask(other, answer).result);
          if (missing !== undefined) add(group("hands missing"), name, ask(missing, answer).result);
          add(group("hands extra"), name, ask(extra, answer).result);
        }
      }
    }
  }
  return result;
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
  const most = highestShare(all[outcome], all.total);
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
