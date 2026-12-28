// Asks the network about all steps of a recording, and keeps the answers: it takes about as long
// as the recording itself, and the rest of the evaluation only seconds. Whoever marks strikes or
// changes a threshold need not wait for it again.

import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { KEY_COUNT, type KeyProbabilities } from "../../src/hearing/keys.ts";
import type { StepNetwork } from "../../src/hearing/listener.ts";
import type { AskNetwork, Steps } from "./hear.ts";

const PER_STEP = 2 * KEY_COUNT;

/** Always anew. */
export async function askAll(network: StepNetwork, steps: Steps): Promise<KeyProbabilities[]> {
  const answers: KeyProbabilities[] = [];
  network.reset();
  for (const step of steps) {
    if (step === null) network.reset();
    else answers.push(await network.step(step));
  }
  return answers;
}

/**
 * Asks only for what is not in `folder` yet. `version` has to change with the network and the code
 * around it. `open` is called only if the network is needed.
 */
export function askWithMemory(folder: string, version: string, open: () => Promise<StepNetwork>): AskNetwork {
  let network: Promise<StepNetwork> | undefined;
  return async (steps) => {
    const hash = createHash("sha256").update(version);
    for (const step of steps) hash.update(step === null ? "gap" : new Uint8Array(step.buffer, step.byteOffset, step.byteLength));
    const path = join(folder, `${hash.digest("hex")}.f32`);
    const count = steps.filter((step) => step !== null).length;
    const known = read(path, count);
    if (known !== undefined) return known;
    network ??= open();
    const answers = await askAll(await network, steps);
    const all = new Float32Array(count * PER_STEP);
    answers.forEach(({ struck, sounding }, i) => {
      all.set(struck, i * PER_STEP);
      all.set(sounding, i * PER_STEP + KEY_COUNT);
    });
    try {
      mkdirSync(folder, { recursive: true });
      // Complete or not there at all, also if somebody stops it now.
      writeFileSync(`${path}.part`, new Uint8Array(all.buffer));
      renameSync(`${path}.part`, path);
    } catch {
      // No space left, perhaps: next time it takes as long again.
    }
    return answers;
  };
}

function read(path: string, count: number): KeyProbabilities[] | undefined {
  let bytes: Buffer;
  try {
    bytes = readFileSync(path);
  } catch {
    return undefined;
  }
  if (bytes.length !== 4 * count * PER_STEP) return undefined;
  const all = new Float32Array(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length));
  return Array.from({ length: count }, (_, i) => ({
    struck: all.slice(i * PER_STEP, i * PER_STEP + KEY_COUNT),
    sounding: all.slice(i * PER_STEP + KEY_COUNT, (i + 1) * PER_STEP),
  }));
}
