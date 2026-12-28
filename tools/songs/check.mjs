// Tells what is wrong in the songs, for those who write them:
//
//     npm run song                                      # all in songs/
//     npm run song -- songs/1-01-hot-cross-buns.abc …   # only these, and what a person must check
//
// songs/README.md explains the rules. `npm test` checks all songs with the same code.

import { existsSync, readFileSync } from "node:fs";
import { basename, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { runnerImport } from "vite";

const load = async (path) => (await runnerImport(fileURLToPath(new URL(path, import.meta.url)), { configFile: false, logLevel: "error" })).module;
const { checkFolder, checkSong, forAPerson } = await load("check.ts");
const { namesIn, SONGS } = await load("folder.ts");

// npm runs this in the main folder; the paths are meant from where the person is.
const from = process.env.INIT_CWD ?? process.cwd();
const given = process.argv.slice(2);
const missing = given.filter((path) => !/\.abc$/.test(path) || !existsSync(resolve(from, path)));
if (missing.length > 0) {
  console.error(`Not a song which is there: ${missing.join(", ")}\nUsage: npm run song -- [songs/1-01-hot-cross-buns.abc ...]`);
  process.exit(1);
}

const names = namesIn(SONGS);
const paths = given.length > 0 ? given.map((path) => resolve(from, path)) : names.filter((name) => name.endsWith(".abc")).map((name) => resolve(SONGS, name));
const inFolder = checkFolder(names);
let wrong = given.length === 0 ? inFolder.length : 0;
if (given.length === 0) for (const problem of inFolder) console.log(problem);

const year = new Date().getFullYear();
for (const path of paths) {
  const file = `songs/${basename(path)}`;
  const text = readFileSync(path, "utf8");
  // With a single file, also if its level is taken by another one.
  const problems = [...checkSong(file, text, year), ...(given.length > 0 ? inFolder.filter((problem) => problem.startsWith(`${file}: `)) : [])];
  wrong += problems.length;
  if (problems.length === 0) console.log(`${file}: All that a program can check is right.`);
  for (const problem of problems) console.log(problem);
  if (given.length > 0 && problems.length === 0) {
    console.log("\nWhat a person must still check:");
    for (const question of forAPerson(file, text)) console.log(`  * ${question}`);
    console.log("");
  }
}
if (paths.length === 0) console.log("There are no songs yet.");
if (wrong > 0) {
  console.log(`\n${wrong} ${wrong === 1 ? "problem" : "problems"}. The words in [brackets] name the rule; songs/README.md explains it, and how to write an exception.`);
  process.exitCode = 1;
}
