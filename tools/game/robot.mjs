// The robot in Chrome: plays the whole level on the built page twice, side by side, without mistakes and with some, on the keys of the
// computer. It took 12 minutes with seed 1, as the music has its own time. Needs nothing but Chrome.
//
// Usage: npm run robot [-- --seed 2] [--device phone]; the options are those of level.mjs, which also plays with a recorded piano.
// For the rules alone, with many kinds of children, there is test/robot.test.ts, which needs seconds. Both: docs/LEVEL.md, "The robot".

import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";

const LEVEL = fileURLToPath(new URL("level.mjs", import.meta.url));
const codes = await Promise.all(["keys", "mistakes"].map((by, i) => new Promise((resolve, reject) => {
  const child = spawn(process.execPath, [LEVEL, by, "--port", String(4421 + i), ...process.argv.slice(2)], { stdio: "inherit" });
  child.on("error", reject);
  child.on("exit", resolve);
})));
const isGood = codes.every((code) => code === 0);
console.log(isGood ? "All was as it should be." : "Something was BAD, see above.");
process.exitCode = isGood ? 0 : 1;
