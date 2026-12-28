// Fails if a recording which must not be public is in git, or is about to get there.
//
//     node tools/recordings/check.mjs
//
// Runs before each commit (hook.mjs) and in `npm test` (test/published.test.ts).

import { execFileSync } from "node:child_process";
import { closeSync, openSync, readSync, realpathSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { pointerIn, problemsOf } from "./rules.mjs";

const ROOT = fileURLToPath(new URL("../..", import.meta.url));

/** All files as git would commit them now, also those which were there before. */
export function filesInGit(root = ROOT) {
  const git = (args, input) => execFileSync("git", args, { cwd: root, input, maxBuffer: Infinity });
  const entries = git(["ls-files", "--stage", "-z"])
    .toString("utf8")
    .split("\0")
    .filter((line) => line !== "")
    .map((line) => {
      const [, mode, id, path] = /^(\d+) ([0-9a-f]+) \d\t(.*)$/s.exec(line);
      return { mode, id, path };
    })
    // Another repository inside this one has no content here.
    .filter(({ mode }) => mode !== "160000");
  const objects = resolve(root, git(["rev-parse", "--git-common-dir"]).toString("utf8").trim(), "lfs/objects");
  const answer = git(["cat-file", "--batch"], entries.map(({ id }) => `${id}\n`).join(""));
  let at = 0;
  return entries.map(({ id, path }) => {
    // "<id> blob <size>", the bytes, and an end of line.
    const end = answer.indexOf(10, at);
    const [, type, size] = answer.toString("utf8", at, end).split(" ");
    if (type !== "blob") throw new Error(`Git does not give the content of ${path} (${id}).`);
    const bytes = answer.subarray(end + 1, end + 1 + Number(size));
    at = end + 2 + Number(size);
    const sha256 = pointerIn(bytes);
    return { path, bytes, beginning: sha256 && beginningOf(join(objects, sha256.slice(0, 2), sha256.slice(2, 4), sha256)) };
  });
}

/** `undefined` if Git LFS did not fetch the file, as in CI. */
function beginningOf(path) {
  let file;
  try {
    file = openSync(path);
  } catch {
    return undefined;
  }
  try {
    const bytes = Buffer.alloc(16);
    return bytes.subarray(0, readSync(file, bytes));
  } finally {
    closeSync(file);
  }
}

if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const problems = problemsOf(filesInGit());
  if (problems.length > 0) {
    console.error("This must not get into the public repository:\n");
    for (const problem of problems) console.error(`  ${problem}`);
    console.error("\nTake it out with `git rm --cached -- <file>`; the file stays on this computer.");
    console.error('See docs/RECORDINGS.md, "What may be published".');
    process.exit(1);
  }
}
