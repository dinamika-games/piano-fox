// Writes all which the fox can say in a language as JSON, for make.py: `says` of its file in `src/texts/`.
//
//     node tools/voice/list.mjs en

import { runnerImport } from "vite";
import { fileURLToPath } from "node:url";

const [language = "en"] = process.argv.slice(2);
const path = fileURLToPath(new URL(`../../src/texts/${language}.ts`, import.meta.url));
const { says } = (await runnerImport(path, { configFile: false, logLevel: "error" })).module.default;
process.stdout.write(JSON.stringify(Object.entries(says).map(([name, text]) => ({ name, text }))));
