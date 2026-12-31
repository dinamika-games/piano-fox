// Writes all which the fox can say in a language as JSON, for make.py: `says` and `stories` of its file in `src/texts/`.
//
//     node tools/voice/list.mjs en

import { runnerImport } from "vite";
import { fileURLToPath } from "node:url";

const [language = "en"] = process.argv.slice(2);
const load = async (file) => (await runnerImport(fileURLToPath(new URL(`../../src/${file}.ts`, import.meta.url)), { configFile: false, logLevel: "error" })).module;
const [texts, { sentencesOf }] = await Promise.all([load(`texts/${language}`), load("voice/spoken")]);
process.stdout.write(JSON.stringify(sentencesOf(texts.default)));
