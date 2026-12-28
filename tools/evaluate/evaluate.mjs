// Prints the table of goals (DESIGN.md, section 9) from the recordings:
//
//     npm run evaluate                       # all in recordings/, packed or unpacked
//     npm run evaluate -- <folder or ZIP> …  # only these
//     npm run evaluate -- --published        # those in test/recordings/, against what is noted
//     npm run evaluate -- --published --note # and notes the new numbers
//
// docs/RECORDINGS.md, "The evaluation", tells how to read it.

import { createHash } from "node:crypto";
import { existsSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { relative } from "node:path";
import { LOCAL, PUBLISHED } from "../recordings/rules.mjs";
import { file, load, openNetwork } from "../tuning/network.mjs";

const { evaluate, notesOf, print, worseThan } = await load("tools/evaluate/evaluate.ts");
const { askWithMemory } = await load("tools/evaluate/network.ts");

const MODEL = file("public/network/piano.onnx");
const NOTES = file("test/published-results.json");
const OPTIONS = ["--published", "--note"];

const options = process.argv.slice(2).filter((argument) => argument.startsWith("--"));
const paths = process.argv.slice(2).filter((argument) => !argument.startsWith("--"));
const published = options.includes("--published");
const unknown = options.filter((option) => !OPTIONS.includes(option));
const missing = paths.filter((path) => !existsSync(path));
if (unknown.length > 0 || missing.length > 0 || (published ? paths.length > 0 : options.includes("--note"))) {
  if (missing.length > 0) console.error(`Not there: ${missing.join(", ")}`);
  console.error("Usage: npm run evaluate -- [folder or ZIP archive ...]\n       npm run evaluate -- --published [--note]");
  process.exit(1);
}

const place = published ? PUBLISHED : LOCAL;
// As short as possible in the output, and still a path which one can open from here.
const folders = paths.length > 0 ? paths : [relative(process.cwd(), file(place)) || "."].filter(() => existsSync(file(place)));

// Without Git LFS, there is only a pointer of some hundred bytes.
const hasNetwork = existsSync(MODEL) && statSync(MODEL).size > 1e6;
let askNetwork;
if (hasNetwork) {
  const version = createHash("sha256");
  for (const path of ["public/network/piano.onnx", "src/hearing/network.ts", "package-lock.json"]) version.update(readFileSync(file(path)));
  askNetwork = askWithMemory(file(`${LOCAL}/.heard/`), version.digest("hex"), openNetwork);
}

const evaluation = await evaluate(folders, {
  askNetwork,
  onProgress: ({ path }, i, count) => console.error(`Listening to ${i + 1} of ${count}: ${path}`),
});
console.log(`\n${print(evaluation, paths.length > 0 ? paths.join(", ") : `${place}/`)}`);

if (published) {
  const now = notesOf(evaluation.results);
  if (options.includes("--note")) {
    if (!hasNetwork) throw new Error("Without the network, there is nothing to note. Run `git lfs pull`.");
    writeFileSync(NOTES, `${JSON.stringify(now, null, 2)}\n`);
    console.log(`\nNoted in ${relative(process.cwd(), NOTES)}. Look at the difference before you commit it.`);
  } else {
    const worse = worseThan(JSON.parse(readFileSync(NOTES, "utf8")), now);
    console.log(worse.length === 0 ? "\nNothing is worse than noted." : `\nWorse than noted:\n  ${worse.join("\n  ")}`);
    if (worse.length > 0) process.exitCode = 1;
  }
}
