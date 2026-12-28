// Copies chosen recordings without voices to where git takes them, after a person has listened.
//
//     npm run recordings:publish -- recordings/<archive>/no-voices/<name>.wav ...
//
// Asks for each of them, and leaves out what is personal in the label. Commits nothing.

import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { basename, join, resolve, sep } from "node:path";
import { createInterface } from "node:readline/promises";
import { fileURLToPath } from "node:url";
import { labelIn, publicLabel, PUBLISHED, reasonAgainst, writeLabel } from "./rules.mjs";

const FOLDER = fileURLToPath(new URL(`../../${PUBLISHED}/`, import.meta.url));
const SENTENCE = "nobody can be heard";
/** As src/recording/take.ts writes it: what comes from other programs may contain names and dates. */
const HEADER_SIZE = 58;

function read(path) {
  if (!path.endsWith(".wav")) throw new Error("is not a WAV file");
  if (resolve(path).split(sep).includes("voices")) throw new Error("lies in voices/");
  const sound = readFileSync(path);
  const text = (from, to) => sound.toString("latin1", from, to);
  const isOurs = text(0, 4) === "RIFF" && text(8, 16) === "WAVEfmt " && text(38, 42) === "fact" && text(50, 54) === "data";
  if (!isOurs || sound.readUInt32LE(54) !== sound.length - HEADER_SIZE) throw new Error("is not a WAV file as the page writes it");
  let bytes;
  try {
    bytes = readFileSync(path.replace(/\.wav$/, ".json"));
  } catch {
    throw new Error("has no label next to it");
  }
  const label = labelIn(bytes);
  if (label === undefined) throw new Error("has a label which is not one of ours");
  if (label.id !== basename(path, ".wav")) throw new Error(`has the label of another recording, ${label.id}`);
  const reason = reasonAgainst(label);
  if (reason !== undefined) throw new Error(`stays here: ${reason}`);
  return { sound, label, seconds: (sound.length - HEADER_SIZE) / sound.readUInt32LE(28) };
}

const paths = process.argv.slice(2);
if (paths.length === 0) {
  console.error("Usage: npm run recordings:publish -- recordings/<archive>/no-voices/<name>.wav ...");
  process.exit(1);
}
// NOTE: No option answers instead, on purpose: a person has to say it, for each recording.
if (!process.stdin.isTTY) {
  console.error("Only a person can say that nobody can be heard, so run this in a terminal.");
  process.exit(1);
}

const terminal = createInterface({ input: process.stdin, output: process.stdout });
console.log("Published recordings are public for good, also after they are deleted.");
for (const path of paths) {
  try {
    const { sound, label, seconds } = read(path);
    console.log(`\n${path}\n  ${label.task.title}, ${seconds.toFixed(0)} s. Note: ${label.note || "none"}`);
    console.log("  Listen to all of it, with headphones: also to the pauses, and for soft voices from another room.");
    const answer = await terminal.question(`  If it is so, type "${SENTENCE}": `);
    if (answer.trim().toLowerCase() !== SENTENCE) {
      console.log("  Not published.");
      continue;
    }
    const published = publicLabel(label, createHash("sha256").update(sound).digest("hex"));
    mkdirSync(FOLDER, { recursive: true });
    writeFileSync(join(FOLDER, `${published.id}.wav`), sound);
    writeFileSync(join(FOLDER, `${published.id}.json`), writeLabel(published));
    console.log(`  Copied to ${PUBLISHED}/${published.id}.wav and .json. Look at the label, then: npm run evaluate -- --published --note, and git add ${PUBLISHED} test/published-results.json`);
  } catch (error) {
    console.error(`\n${path}: ${error.message}`);
    process.exitCode = 1;
  }
}
terminal.close();
