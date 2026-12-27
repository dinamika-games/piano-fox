// Loads the network into ONNX Runtime Web, in the web worker.

import { env, InferenceSession } from "onnxruntime-web/wasm";
import runtimeUrl from "onnxruntime-web/ort-wasm-simd-threaded.mjs?url";
import wasmUrl from "onnxruntime-web/ort-wasm-simd-threaded.wasm?url";
import { Network } from "./network.ts";
import { STEP_SIZE } from "./soundstream.ts";

/** The file of the network does not exist on this site. */
export class NetworkMissing extends Error {}

// Without Git LFS, there is only a small text in place of the file, see
// https://github.com/git-lfs/git-lfs/blob/main/docs/spec.md
const LFS_POINTER = "version https://git-lfs";

/**
 * `url` is that of the ONNX model. Without `threads`, ONNX Runtime chooses.
 *
 * NOTE: ONNX Runtime takes several threads only where the page is isolated
 * (see `vite.config.ts`), and otherwise one. It then starts workers of its own,
 * from `runtimeUrl`. Without that address, it would start them from the file
 * which contains it, thus from our own worker.
 */
export async function loadNetwork(
  url: string,
  threads?: number,
): Promise<{ network: Network; threads: number; modelBytes: number }> {
  const response = await fetch(url);
  if (response.status === 404) throw new NetworkMissing(`There is no ${url}.`);
  if (!response.ok) throw new Error(`The network could not be loaded: ${response.status} ${response.statusText}`);
  const model = new Uint8Array(await response.arrayBuffer());
  if (new TextDecoder().decode(model.subarray(0, LFS_POINTER.length)) === LFS_POINTER) {
    throw new NetworkMissing(`${url} was not fetched from Git LFS.`);
  }

  if (threads !== undefined) env.wasm.numThreads = threads;
  env.wasm.wasmPaths = {
    mjs: new URL(runtimeUrl, import.meta.url).href,
    wasm: new URL(wasmUrl, import.meta.url).href,
  };
  const session = await InferenceSession.create(model, { executionProviders: ["wasm"] });
  const network = new Network(session);
  // The first step is slow, as it still gets its memory.
  await network.step(new Float32Array(STEP_SIZE));
  network.reset();
  return { network, threads: env.wasm.numThreads ?? 1, modelBytes: model.length };
}
