// Runs the network on the sounds of tools/network/sounds.py, for the other tools here.

import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { env, InferenceSession } from "onnxruntime-web/wasm";
import { runnerImport } from "vite";

const NEAR = 0.1; // seconds

export const file = (path) => fileURLToPath(new URL(`../../${path}`, import.meta.url));
// The code of the page itself. Not every Node.js reads TypeScript, but Vite does.
export const load = async (path) => (await runnerImport(file(path), { configFile: false, logLevel: "error" })).module;
const { Network, NETWORK_DELAY } = await load("src/hearing/network.ts");
const { NETWORK_RATE, STEP_SIZE } = await load("src/hearing/soundstream.ts");
const { StrikeFinder } = await load("src/hearing/strikes.ts");
const { Resampler } = await load("src/hearing/resampler.ts");

/** One channel of 32-bit floats, as sounds.py writes it. */
export function readWav(path) {
  const bytes = readFileSync(path);
  for (let at = 12; at < bytes.length; at += 8 + bytes.readUInt32LE(at + 4)) {
    if (bytes.toString("latin1", at, at + 4) !== "data") continue;
    const size = bytes.readUInt32LE(at + 4);
    return new Float32Array(bytes.buffer.slice(bytes.byteOffset + at + 8, bytes.byteOffset + at + 8 + size));
  }
  throw new Error(`${path} has no sound.`);
}

export async function openNetwork() {
  env.wasm.wasmBinary = readFileSync(file("node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.wasm"));
  env.wasm.numThreads = 1;
  return new Network(await InferenceSession.create(readFileSync(file("public/network/piano.onnx"))));
}

/** As a piano which is off by so many cents would sound. The times shrink, too: by the factor `speed`. */
export function shifted(sound, cents) {
  const speed = 2 ** (cents / 1200);
  if (cents === 0) return { sound, speed };
  const resampler = new Resampler(NETWORK_RATE, NETWORK_RATE);
  resampler.setSpeed(speed);
  return { sound: resampler.process(sound), speed };
}

/** The strikes which the network finds, with the times of `sound` before `speed`. */
export async function listen(network, sound, speed = 1) {
  network.reset();
  const finder = new StrikeFinder();
  const strikes = [];
  for (let end = STEP_SIZE; end <= sound.length; end += STEP_SIZE) {
    const answer = await network.step(sound.slice(end - STEP_SIZE, end));
    strikes.push(...finder.find({ ...answer, seconds: ((end - NETWORK_DELAY) / NETWORK_RATE) * speed, computeMs: 0 }));
  }
  return strikes;
}

/** How many strikes were found, each only once, and how many were invented. */
export function count(expected, found) {
  const left = [...found];
  let hits = 0;
  for (const strike of expected) {
    let best = -1;
    left.forEach(({ key, seconds }, i) => {
      const distance = Math.abs(seconds - strike.seconds);
      if (key !== strike.key || distance > NEAR) return;
      if (best < 0 || distance < Math.abs(left[best].seconds - strike.seconds)) best = i;
    });
    if (best < 0) continue;
    hits++;
    left.splice(best, 1);
  }
  return { found: hits, invented: left.length };
}
