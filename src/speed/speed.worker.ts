// The web worker which measures how long the network computes. It loads the same
// network in the same way as the worker which listens.

import { env } from "onnxruntime-web/wasm";
import { loadNetwork, NetworkMissing } from "../hearing/runtime.ts";
import { type Clock, clockResolution, runAtFullSpeed, runAtLivePace, type StepTime } from "./pace.ts";
import { generateSteps } from "./sound.ts";

/** The only message to the worker. To stop it, the page terminates it. */
export interface SpeedStart {
  networkUrl: string;
  /** Undefined: as many as ONNX Runtime chooses. */
  threads: number | undefined;
  durationMs: number;
}

export type SpeedMessage =
  | {
      type: "ready";
      threads: number;
      modelBytes: number;
      modelHash: string;
      runtimeVersion: string;
      clockMs: number;
    }
  | { type: "fullSpeed"; computeMs: number[]; totalMs: number }
  /** About once a second. */
  | { type: "steps"; steps: StepTime[] }
  | { type: "done" }
  | { type: "failed"; missing: boolean; message: string };

// Some seconds: enough for a median, too short to warm the phone.
const FULL_SPEED_STEPS = 200;
const STEPS_PER_MESSAGE = 32;

const tell = (message: SpeedMessage) => postMessage(message);

const clock: Clock = {
  now: () => performance.now(),
  async waitUntil(time) {
    const delay = time - performance.now();
    if (delay > 0) await new Promise((resolve) => setTimeout(resolve, delay));
  },
};

/** The same as `sha256sum` tells, and as Git LFS calls the file. */
async function sha256(data: Uint8Array<ArrayBuffer>): Promise<string> {
  const hash = new Uint8Array(await crypto.subtle.digest("SHA-256", data));
  return Array.from(hash, (byte) => byte.toString(16).padStart(2, "0")).join("");
}

async function measure({ networkUrl, threads, durationMs }: SpeedStart): Promise<void> {
  const loaded = await loadNetwork(networkUrl, threads);
  tell({
    type: "ready",
    threads: loaded.threads,
    modelBytes: loaded.model.length,
    modelHash: await sha256(loaded.model),
    runtimeVersion: env.versions.web ?? "?",
    clockMs: clockResolution(clock.now),
  });

  // Made before, so that this is not measured.
  const sound = generateSteps();
  const compute = (step: number) => loaded.network.step(sound[step % sound.length]);

  tell({ type: "fullSpeed", ...(await runAtFullSpeed(compute, clock, FULL_SPEED_STEPS)) });
  loaded.network.reset();

  let steps: StepTime[] = [];
  const send = () => {
    tell({ type: "steps", steps });
    steps = [];
  };
  await runAtLivePace(compute, clock, durationMs, (step) => {
    steps.push(step);
    if (steps.length === STEPS_PER_MESSAGE) send();
  });
  send();
  tell({ type: "done" });
}

addEventListener("message", ({ data }: MessageEvent<SpeedStart>) => {
  measure(data).catch((error) =>
    tell({ type: "failed", missing: error instanceof NetworkMissing, message: String(error) }),
  );
});
