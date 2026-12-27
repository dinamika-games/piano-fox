// The network in ONNX Runtime Web against the original in PyTorch, on the first
// seconds of a tune. `tools/network/check.py` writes what the original answers.
//
// NOTE: The network is in Git LFS. Where it was not fetched, as in most jobs on
// GitHub, this is left out, except where NEEDS_NETWORK is set.

import { existsSync, readFileSync, statSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { env, InferenceSession } from "onnxruntime-web/wasm";
import { describe, expect, it } from "vitest";
import { Decision } from "../src/hearing/decision.ts";
import { Evidence } from "../src/hearing/evidence.ts";
import { Network, NETWORK_DELAY } from "../src/hearing/network.ts";
import { OnsetDetector } from "../src/hearing/onsets.ts";
import { NETWORK_RATE, STEP_SIZE } from "../src/hearing/soundstream.ts";
import { addTone, silence } from "./sounds.ts";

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

  it("leads to the right decision, from the sound on", { timeout: 300_000 }, async () => {
    const sound = silence(4.5, NETWORK_RATE);
    // Middle C, the D beside it, C again, and C with E.
    for (const [key, start] of [[60, 0.8], [62, 1.6], [60, 2.4], [60, 3.2], [64, 3.2]]) {
      addTone(sound, NETWORK_RATE, start, key, 0.2, 0.6);
    }

    env.wasm.wasmBinary = readFileSync(WASM);
    env.wasm.numThreads = 1;
    const network = new Network(await InferenceSession.create(readFileSync(MODEL)));
    const verdicts: [string, number][] = [];
    const questions = [[60], [60], [60], [60, 64]];
    const decision = new Decision(({ result, seconds, until }) => {
      verdicts.push([result, seconds]);
      const keys = questions.shift();
      decision.ask(keys && { keys, since: until });
    });
    decision.ask({ keys: questions.shift()!, since: 0 });
    const evidence = new Evidence({
      onPlayed: (played) => decision.addPlayed(played),
      onUnclear: (seconds) => decision.addUnclear(seconds),
      onComplete: (seconds) => decision.setComplete(seconds),
    });
    const onsets = new OnsetDetector(NETWORK_RATE, (onset) => evidence.addOnset(onset));
    for (let at = 0; at + STEP_SIZE <= sound.length; at += STEP_SIZE) {
      const samples = sound.slice(at, at + STEP_SIZE);
      onsets.add(samples, at);
      const seconds = (at + STEP_SIZE - NETWORK_DELAY) / NETWORK_RATE;
      evidence.add({ ...(await network.step(samples)), seconds, computeMs: 0 });
    }
    expect(verdicts.map(([result]) => result)).toEqual(["right", "wrong", "right", "right"]);
    [0.8, 1.6, 2.4, 3.2].forEach((start, i) => expect(Math.abs(verdicts[i][1] - start)).toBeLessThan(0.03));
  });
});
