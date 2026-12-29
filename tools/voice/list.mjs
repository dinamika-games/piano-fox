// Writes all which the fox can say as JSON, for make.py: from `src/voice/sentences.ts`, so from the texts of the page themselves.

import { runnerImport } from "vite";
import { fileURLToPath } from "node:url";

const path = fileURLToPath(new URL("../../src/voice/sentences.ts", import.meta.url));
const { SENTENCES } = (await runnerImport(path, { configFile: false, logLevel: "error" })).module;
process.stdout.write(JSON.stringify(SENTENCES));
