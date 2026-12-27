// How much accuracy the smaller versions of the network lose, in the runtime of
// the browser: WebAssembly computes 8-bit weights differently from a processor.
//
//     node tools/network/compare.mjs [--sounds=<part of their names>] [name of a version ...]
//
// It needs what sounds.py and export.py --all write. For the speed, see speed.mjs.

import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { env, InferenceSession } from "onnxruntime-web/wasm";
import { runnerImport } from "vite";

const PRESENT = "float32";
const NEAR = 0.1; // seconds

const file = (path) => fileURLToPath(new URL(`../../${path}`, import.meta.url));
const downloads = (name) => file(`tools/network/downloads/${name}`);

// The code of the page itself. Not every Node.js reads TypeScript, but Vite does.
const load = async (path) => (await runnerImport(file(path), { configFile: false, logLevel: "error" })).module;
const { Network, NETWORK_DELAY } = await load("src/hearing/network.ts");
const { NETWORK_RATE, STEP_SIZE } = await load("src/hearing/soundstream.ts");
const { StrikeFinder } = await load("src/hearing/strikes.ts");

/** One channel of 32-bit floats, as sounds.py writes it. */
function readWav(path) {
  const bytes = readFileSync(path);
  for (let at = 12; at < bytes.length; at += 8 + bytes.readUInt32LE(at + 4)) {
    if (bytes.toString("latin1", at, at + 4) !== "data") continue;
    const size = bytes.readUInt32LE(at + 4);
    return new Float32Array(bytes.buffer.slice(bytes.byteOffset + at + 8, bytes.byteOffset + at + 8 + size));
  }
  throw new Error(`${path} has no sound.`);
}

async function listen(network, sound) {
  network.reset();
  const finder = new StrikeFinder();
  const heard = [];
  const strikes = [];
  for (let end = STEP_SIZE; end <= sound.length; end += STEP_SIZE) {
    const answer = await network.step(sound.slice(end - STEP_SIZE, end));
    heard.push(answer);
    strikes.push(...finder.find({ ...answer, seconds: (end - NETWORK_DELAY) / NETWORK_RATE, computeMs: 0 }));
  }
  return { heard, strikes };
}

/** Pairs strikes of the same key which are near in time, each only once. */
function pair(expected, found) {
  const invented = [...found];
  const missed = [];
  for (const strike of expected) {
    let best = -1;
    invented.forEach(({ key, seconds }, i) => {
      if (key !== strike.key || Math.abs(seconds - strike.seconds) > NEAR) return;
      if (best < 0 || Math.abs(seconds - strike.seconds) < Math.abs(invented[best].seconds - strike.seconds)) best = i;
    });
    if (best < 0) missed.push(strike);
    else invented.splice(best, 1);
  }
  return { missed, invented };
}

function differences(ours, theirs) {
  let sum = 0;
  let largest = 0;
  let count = 0;
  ours.forEach(({ struck, sounding }, n) => {
    for (const [mine, other] of [
      [struck, theirs[n].struck],
      [sounding, theirs[n].sounding],
    ]) {
      mine.forEach((probability, key) => {
        const difference = Math.abs(probability - other[key]);
        sum += difference;
        largest = Math.max(largest, difference);
        count++;
      });
    }
  });
  return { mean: sum / count, largest };
}

env.wasm.wasmBinary = readFileSync(file("node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.wasm"));
env.wasm.numThreads = 1;
const start = async (name) =>
  new Network(await InferenceSession.create(readFileSync(downloads(`candidates/${name}.onnx`))));

const { values, positionals } = parseArgs({ options: { sounds: { type: "string", default: "" } }, allowPositionals: true });
const pieces = JSON.parse(readFileSync(downloads("sounds.json"), "utf8"));
const present = await start(PRESENT);
const names = positionals.filter((name) => name !== PRESENT);
const versions = new Map();
for (const name of names) versions.set(name, await start(name));

// Lost and gained: strikes which only one of the two versions has right.
console.log("| Sound | Version | Found | Missed | Invented | Lost | Gained | Difference, mean | largest |");
console.log("|---|---|---|---|---|---|---|---|---|");
const totals = new Map();
for (const piece of pieces.filter(({ file }) => file.includes(values.sounds))) {
  const sound = readWav(downloads(piece.file));
  const reference = await listen(present, sound);
  const before = new Set(pair(piece.strikes, reference.strikes).missed);
  for (const name of [PRESENT, ...names]) {
    const { heard, strikes } = name === PRESENT ? reference : await listen(versions.get(name), sound);
    const { missed, invented } = pair(piece.strikes, strikes);
    const after = new Set(missed);
    const lost = missed.filter((strike) => !before.has(strike)).length;
    const gained = [...before].filter((strike) => !after.has(strike)).length;
    const { mean, largest } = differences(heard, reference.heard);
    const counts = [piece.strikes.length - missed.length, missed.length, invented.length, lost, gained];
    totals.set(name, counts.map((count, i) => count + (totals.get(name)?.[i] ?? 0)));
    const label = piece.file.replace(/^sound-|\.wav$/g, "");
    console.log(`| ${label} | ${name} | ${counts.join(" | ")} | ${mean.toExponential(1)} | ${largest.toFixed(3)} |`);
  }
}
for (const [name, counts] of totals) console.log(`| all | ${name} | ${counts.join(" | ")} | | |`);
