import type { Plugin } from "vite";
import { defineConfig } from "vitest/config";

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

export default defineConfig({
  base: "./",
  // NOTE: Without this, a missing file (such as the network) would be answered
  // with index.html instead of an error 404, unlike on GitHub Pages.
  appType: "mpa",
  plugins: [contentSecurityPolicy],
  server: { headers: isolation },
  preview: { headers: isolation },
  worker: { format: "es" },
  build: { target: "es2022" },
  // Its files are loaded by their address, see `src/hearing/runtime.ts`.
  optimizeDeps: { exclude: ["onnxruntime-web"] },
  test: { include: ["test/**/*.test.ts"] },
});
