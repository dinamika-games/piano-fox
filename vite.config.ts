import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import type { Plugin } from "vite";
import { defineConfig } from "vitest/config";
import { offline } from "./tools/offline/plugin.ts";

// NOTE: The cross-origin isolation lets ONNX Runtime use several threads
// (SharedArrayBuffer). The page loads nothing from other sites, so we take
// "require-corp", which Safari knows too, unlike "credentialless".
const isolation = {
  "Cross-Origin-Opener-Policy": "same-origin",
  "Cross-Origin-Embedder-Policy": "require-corp",
};

// NOTE: The built page runs only its own scripts and talks to no other site:
// the sound never leaves the device. Only in the build, as the development
// server needs its websocket and inline scripts.
const CSP = [
  "default-src 'self'",
  "script-src 'self' 'wasm-unsafe-eval'",
  "worker-src 'self' blob:",
  "connect-src 'self' data: blob:",
  "img-src 'self' data: blob:",
  "media-src 'self' blob: mediastream:",
  "style-src 'self' 'unsafe-inline'",
  "font-src 'self' data:",
  "object-src 'none'",
  "frame-src 'none'",
  "base-uri 'none'",
  "form-action 'none'",
].join("; ");

const contentSecurityPolicy: Plugin = {
  name: "content-security-policy",
  apply: "build",
  transformIndexHtml: () => [
    { tag: "meta", attrs: { "http-equiv": "Content-Security-Policy", content: CSP }, injectTo: "head-prepend" },
  ],
};

// Which version this is, written into each recording.
const app = {
  version: (JSON.parse(readFileSync(new URL("package.json", import.meta.url), "utf8")) as { version: string }).version,
  commit: commitOf(),
};

/** "+" at the end: with changes which are not committed. */
function commitOf(): string {
  const git = (...args: string[]) =>
    execFileSync("git", args, { cwd: import.meta.dirname, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();
  try {
    return git("rev-parse", "--short=10", "HEAD") + (git("status", "--porcelain") === "" ? "" : "+");
  } catch {
    // The source without its history, as in a ZIP archive from GitHub.
    return "unknown";
  }
}

// NOTE: To take the service worker away from all devices again, write `false` here and publish. Leaving out the plugin would not do it: docs/OFFLINE.md.
const OFFLINE = process.env.PIANO_FOX_OFFLINE !== "off";

export default defineConfig({
  base: "./",
  // NOTE: Without this, a missing file (such as the network) would be answered
  // with index.html instead of an error 404, unlike on GitHub Pages.
  appType: "mpa",
  plugins: [contentSecurityPolicy, offline(OFFLINE)],
  server: { headers: isolation },
  preview: { headers: isolation },
  worker: { format: "es" },
  // The first page is the game; the second is the test page of step 0; the third is for recordings, see docs/RECORDINGS.md; the fourth shows how notes are
  // drawn, see docs/ENGRAVING.md; the fifth plays the piano of the game, see docs/SOUNDS.md;
  // the sixth shows the fox, see docs/FOX.md; the seventh tries out the beat, see docs/BEAT.md; the eighth the frame of the games, see docs/GAMES.md.
  build: { target: "es2022", rolldownOptions: { input: ["index.html", "test.html", "record.html", "notes.html", "sounds.html", "fox.html", "beat.html", "games.html"] } },
  define: { __APP__: JSON.stringify(app) },
  // Its files are loaded by their address, see `src/hearing/runtime.ts`.
  optimizeDeps: { exclude: ["onnxruntime-web"] },
  // NOTE: The 5 s of Vitest are too short when the computer is busy with other work. A test which hangs still fails. Only what is known to need longer,
  // as the network, has a limit of its own.
  test: { include: ["test/**/*.test.ts"], setupFiles: ["test/english.ts"], testTimeout: 60_000, hookTimeout: 60_000 },
});
