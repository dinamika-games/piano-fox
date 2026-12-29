// Loads the network into ONNX Runtime Web, in the web worker.

import { env, InferenceSession } from "onnxruntime-web/wasm";
import runtimeUrl from "onnxruntime-web/ort-wasm-simd-threaded.mjs?url";
import wasmUrl from "onnxruntime-web/ort-wasm-simd-threaded.wasm?url";
import { Network } from "./network.ts";
import { STEP_SIZE } from "./soundstream.ts";

/** The file of the network does not exist on this site. */
export class NetworkMissing extends Error {}

/** In bytes. `total` is missing if the server does not tell it, or compresses the file, as it then tells another number. */
export interface DownloadProgress {
  loaded: number;
  total?: number;
}

/** What comes when the file of the network is here: the program (ONNX Runtime) is loaded, and then the network is made ready in it. */
export type AfterModel = "program" | "start";

/** Not each of the hundreds of pieces is worth telling. */
const TOLD_EVERY = 250_000;

/** The whole body, telling how much of it is there. */
export async function readAll(response: Response, onProgress: (progress: DownloadProgress) => void = () => {}): Promise<Uint8Array<ArrayBuffer>> {
  const length = response.headers.has("Content-Encoding") ? 0 : Number(response.headers.get("Content-Length") ?? 0);
  const total = length > 0 ? { total: length } : {};
  if (response.body === null) return new Uint8Array(await response.arrayBuffer());
  const pieces: Uint8Array[] = [];
  let loaded = 0;
  let told = 0;
  onProgress({ loaded, ...total });
  const reader = response.body.getReader();
  for (let next = await reader.read(); !next.done; next = await reader.read()) {
    pieces.push(next.value);
    loaded += next.value.length;
    if (loaded - told < TOLD_EVERY) continue;
    told = loaded;
    onProgress({ loaded, ...total });
  }
  const all = new Uint8Array(loaded);
  let at = 0;
  for (const piece of pieces) {
    all.set(piece, at);
    at += piece.length;
  }
  onProgress({ loaded, total: loaded });
  return all;
}

// Without Git LFS, there is only a small text in place of the file, see
// https://github.com/git-lfs/git-lfs/blob/main/docs/spec.md
const LFS_POINTER = "version https://git-lfs";

/**
 * The smallest network: `y = x`, one number. ONNX Runtime loads its program only with its first network, and does not tell when it is
 * here. So with this one, we can load it beside our own network, and tell what is going on.
 */
const SMALLEST = new Uint8Array([
  8, 8, 58, 55, 10, 16, 10, 1, 120, 18, 1, 121, 34, 8, 73, 100, 101, 110, 116, 105, 116, 121, 18, 1, 103, 90, 15, 10, 1, 120, 18, 10, 10, 8, 8, 1, 18, 4,
  10, 2, 8, 1, 98, 15, 10, 1, 121, 18, 10, 10, 8, 8, 1, 18, 4, 10, 2, 8, 1, 66, 2, 16, 13,
]);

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
  onProgress: (progress: DownloadProgress, then?: AfterModel) => void = () => {},
): Promise<{ network: Network; threads: number; model: Uint8Array<ArrayBuffer> }> {
  const response = await fetch(url);
  if (response.status === 404) throw new NetworkMissing(`There is no ${url}.`);
  if (!response.ok) throw new Error(`The network could not be loaded: ${response.status} ${response.statusText}`);
  const model = await readAll(response, onProgress);
  if (new TextDecoder().decode(model.subarray(0, LFS_POINTER.length)) === LFS_POINTER) {
    throw new NetworkMissing(`${url} was not fetched from Git LFS.`);
  }

  if (threads !== undefined) env.wasm.numThreads = threads;
  env.wasm.wasmPaths = {
    mjs: new URL(runtimeUrl, import.meta.url).href,
    wasm: new URL(wasmUrl, import.meta.url).href,
  };
  const all = { loaded: model.length, total: model.length };
  onProgress(all, "program");
  await (await InferenceSession.create(SMALLEST, { executionProviders: ["wasm"] })).release();
  onProgress(all, "start");
  const session = await InferenceSession.create(model, { executionProviders: ["wasm"] });
  const network = new Network(session);
  // The first step is slow, as it still gets its memory.
  await network.step(new Float32Array(STEP_SIZE));
  network.reset();
  return { network, threads: env.wasm.numThreads ?? 1, model };
}
