// Reads a large file, and tells how much of it is there.

/** In bytes. `total` is missing if the server does not tell it, or compresses the file, as it then tells another number. */
export interface DownloadProgress {
  loaded: number;
  total?: number;
}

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
