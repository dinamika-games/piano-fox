// The network in ONNX Runtime Web against the original in PyTorch, on the first
// seconds of a tune. `tools/network/check.py` writes what the original answers.
//
// NOTE: The network is in Git LFS. Where it was not fetched, as in most jobs on
// GitHub, this is left out, except where NEEDS_NETWORK is set.

import { existsSync, readFileSync, statSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { env, InferenceSession } from "onnxruntime-web/wasm";
import { describe, expect, it } from "vitest";
import { Network } from "../src/hearing/network.ts";
import { STEP_SIZE } from "../src/hearing/soundstream.ts";

const file = (path: string) => fileURLToPath(new URL(`../${path}`, import.meta.url));
const MODEL = file("public/network/piano.onnx");
const WASM = file("node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.wasm");

// Without Git LFS, there is only a pointer of some hundred bytes.
const fetched = existsSync(MODEL) && statSync(MODEL).size > 1e6;

interface Reference {
  /** 16 bits a sample, at 16 kHz, in Base64. */
  samples: string;
  /** Step, key from 0, struck and sounding; all others are below 0.001. */
  heard: [number, number, number, number][];
}

describe.skipIf(!fetched && process.env.NEEDS_NETWORK === undefined)("the network", () => {
  it("answers as the original, also after it was reset", { timeout: 300_000 }, async () => {
    const { samples, heard }: Reference = JSON.parse(readFileSync(file("test/network-reference.json"), "utf8"));
    const bytes = Buffer.from(samples, "base64");
    const sound = Float32Array.from({ length: bytes.length / 2 }, (_, i) => bytes.readInt16LE(2 * i) / 32768);

    env.wasm.wasmBinary = readFileSync(WASM);
    env.wasm.numThreads = 1;
    const network = new Network(await InferenceSession.create(readFileSync(MODEL)));

    const largestDifference = async (steps: number) => {
      let largest = 0;
      for (let n = 0; n < steps; n++) {
        const { struck, sounding } = await network.step(sound.slice(n * STEP_SIZE, (n + 1) * STEP_SIZE));
        for (const [step, key, wasStruck, wasSounding] of heard) {
          if (step !== n) continue;
          largest = Math.max(largest, Math.abs(struck[key] - wasStruck), Math.abs(sounding[key] - wasSounding));
          struck[key] = sounding[key] = 0;
        }
        largest = Math.max(largest, ...struck, ...sounding);
      }
      return largest;
    };

    expect(heard.length).toBeGreaterThan(100);
    expect(await largestDifference(sound.length / STEP_SIZE)).toBeLessThan(0.002);
    network.reset();
    expect(await largestDifference(60)).toBeLessThan(0.002);
  });
});
