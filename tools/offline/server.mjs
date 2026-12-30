// A server for tools/game/offline.mjs, which can be stopped, slowed down and given another build. It sends what GitHub Pages does: a folder below the
// site, files packed with gzip and to keep for ten minutes, and no isolation.

import { existsSync, readFileSync } from "node:fs";
import { createServer } from "node:http";
import { extname, join } from "node:path";
import { gzipSync } from "node:zlib";

const TYPES = { ".html": "text/html", ".js": "text/javascript", ".mjs": "text/javascript", ".css": "text/css", ".wasm": "application/wasm", ".json": "application/json", ".webmanifest": "application/manifest+json", ".webp": "image/webp", ".png": "image/png", ".mp3": "audio/mpeg" };
const PACKED = /\.(html|m?js|css|json|webmanifest|wasm|onnx)$/;

export async function serve({ port, folder = "/piano-fox/", dist }) {
  const packed = new Map();
  const state = {
    dist,
    /** Another service worker than that of the build. */
    worker: undefined,
    /** In bytes a second, for all together. */
    rate: Infinity,
    /** Of a file whose name matches, only a third is sent. */
    breaks: undefined,
    /** All that was asked for, and how many bytes went over the wire. */
    asked: [],
    bytes: 0,
  };
  let free = 0;
  const server = createServer(async (request, answer) => {
    const { pathname } = new URL(request.url, "http://x");
    const name = pathname.slice(folder.length) || "index.html";
    const file = join(state.dist, name);
    state.asked.push(name);
    if (!pathname.startsWith(folder) || !file.startsWith(state.dist) || !existsSync(file)) return answer.writeHead(404).end();
    const isPacked = PACKED.test(name);
    const pack = (bytes) => (isPacked ? gzipSync(bytes, { level: 1 }) : bytes);
    if (!packed.has(file)) packed.set(file, pack(readFileSync(file)));
    const content = name === "sw.js" && state.worker !== undefined ? pack(state.worker) : packed.get(file);
    const tag = `"${content.length}-${content.subarray(-16).toString("hex")}"`;
    const headers = { "Content-Type": TYPES[extname(file)] ?? "application/octet-stream", "Cache-Control": "max-age=600", ETag: tag, Vary: "Accept-Encoding", ...(isPacked ? { "Content-Encoding": "gzip" } : {}) };
    if (request.headers["if-none-match"] === tag) return answer.writeHead(304, headers).end();
    answer.writeHead(200, { ...headers, "Content-Length": content.length });
    const isClosed = new Promise((resolve) => answer.once("close", resolve));
    for (let at = 0; at < content.length && !answer.destroyed; at += 65536) {
      if (state.breaks?.test(name) && at > content.length / 3) return answer.destroy();
      const piece = content.subarray(at, at + 65536);
      state.bytes += piece.length;
      if (state.rate < Infinity) {
        const now = performance.now();
        free = Math.max(free, now) + (1000 * piece.length) / state.rate;
        await new Promise((resolve) => setTimeout(resolve, free - now));
      }
      if (!answer.write(piece)) await Promise.race([isClosed, new Promise((resolve) => answer.once("drain", resolve))]);
    }
    answer.end();
  });
  const start = () => new Promise((resolve, reject) => server.once("error", reject).listen(port, "127.0.0.1", resolve));
  const stop = async () => {
    if (!server.listening) return;
    const isOver = new Promise((resolve) => server.close(resolve));
    server.closeAllConnections();
    await isOver;
  };
  await start();
  return { state, start, stop, address: `http://127.0.0.1:${port}${folder}` };
}
