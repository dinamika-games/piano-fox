// Lets git run check.mjs before each commit. `npm install` calls it, so that nobody has to think of it.
//
//     node tools/recordings/hook.mjs
//
// Touches no hook of others, such as those of Git LFS, and never makes `npm install` fail.

import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, realpathSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const MARK = "# Made by tools/recordings/hook.mjs of Piano Fox.";
// NOTE: An older commit may be checked out, which has no check yet.
const HOOK = `#!/bin/sh
${MARK}
# Keeps recordings with voices out of the public repository.
[ -f tools/recordings/check.mjs ] || exit 0
command -v node >/dev/null 2>&1 || { echo >&2 "Node.js was not found, so the recordings cannot be checked. Nothing was committed."; exit 1; }
exec node tools/recordings/check.mjs
`;
const BY_HAND = "Add this line to it yourself:\n\n    node tools/recordings/check.mjs || exit 1\n";

const root = realpathSync(fileURLToPath(new URL("../..", import.meta.url)));
const git = (...args) => execFileSync("git", args, { cwd: root, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();

function install() {
  // The source without git, or inside of another repository.
  if (process.env.CI || realpathSync(git("rev-parse", "--show-toplevel")) !== root) return;
  const folder = resolve(root, git("rev-parse", "--git-path", "hooks"));
  const path = join(folder, "pre-commit");
  if (folder !== resolve(root, git("rev-parse", "--git-common-dir"), "hooks")) {
    // `core.hooksPath` is set, maybe for all repositories of this person.
    console.warn(`NOTE: The check of the recordings is NOT switched on, as your hooks lie in ${folder}, in \`pre-commit\`. ${BY_HAND}`);
    return;
  }
  if (existsSync(path) && !readFileSync(path, "utf8").includes(MARK)) {
    if (readFileSync(path, "utf8").includes("tools/recordings/check.mjs")) return;
    console.warn(`NOTE: The check of the recordings is NOT switched on, as there is a hook already: ${path}. ${BY_HAND}`);
    return;
  }
  mkdirSync(folder, { recursive: true });
  writeFileSync(path, HOOK, { mode: 0o755 });
}

try {
  install();
} catch (error) {
  // Without git, there is nothing to protect.
  if (existsSync(join(root, ".git"))) console.warn(`NOTE: The check of the recordings is NOT switched on: ${error.message}`);
}
