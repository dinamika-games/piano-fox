// The tables of docs/RECORDINGS.md: the parts with their time, and the cases for each goal.
//
//     node tools/recordings/plan.mjs

import { fileURLToPath } from "node:url";
import { runnerImport } from "vite";

// The code of the page itself. Not every Node.js reads TypeScript, but Vite does.
const file = (path) => fileURLToPath(new URL(`../../${path}`, import.meta.url));
const load = async (path) => (await runnerImport(file(path), { configFile: false, logLevel: "error" })).module;
const { casesNeeded, highestMean } = await load("src/recording/cases.ts");
const { casesOf, lengthOf, PARTS, TASKS, tasksOf } = await load("src/recording/plan.ts");
const { RECORDING_TEXTS } = await load("src/developertexts.ts");

const minutes = (seconds) => (seconds / 60).toFixed(1);

console.log("| Part | Tasks | Sound, min | Your time, min | Until then, min |\n|---|---|---|---|---|");
let sum = 0;
for (const id of PARTS) {
  const { sound, all } = lengthOf(tasksOf(id));
  sum += all;
  const name = RECORDING_TEXTS.parts[id].title;
  console.log(`| ${name} | ${tasksOf(id).length} | ${minutes(sound)} | ${minutes(all)} | ${minutes(sum)} |`);
}
const total = lengthOf(TASKS);
console.log(`\nAll: ${minutes(total.sound)} min of sound, ${minutes(total.all)} min with the pauses.\n`);

const needed = (goal) => [0, 1, 2].map((errors) => casesNeeded(1 / goal, errors)).join(", ");
const listening = [0, 1, 2].map((count) => highestMean(count).toFixed(1)).join(", ");
console.log("Cases needed with 0, 1 and 2 errors:");
for (const goal of [200, 50, 30, 20, 10]) console.log(`  below 1 in ${goal}: ${needed(goal)}`);
console.log(`  below 1 a minute, in minutes: ${listening}\n`);

console.log("Cases after each part:");
PARTS.forEach((id, i) => {
  const until = TASKS.filter(({ part }) => PARTS.indexOf(part) <= i);
  console.log(`  ${id}: ${JSON.stringify(casesOf(until), (_, value) => (typeof value === "number" ? +value.toFixed(1) : value))}`);
});
