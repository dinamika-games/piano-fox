// How long the versions of the network compute for a step, against each other, in
// the WebAssembly runtime of a real browser with one thread, as on GitHub Pages.
//
//     node tools/network/speed.mjs [rounds] [name of a version ...]
//
// It needs what tune.py and export.py --all write, and Chrome (CHROME=<path>). Other
// programs disturb the times, so in each round all versions run right after each
// other, and only the ratio to the present one within the round counts.

import { spawn } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { createServer } from "node:http";
import { loadavg, tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const PRESENT = "float32";
const STEPS = 20; // of each version in each round
const downloads = fileURLToPath(new URL("downloads", import.meta.url));
const runtime = fileURLToPath(new URL("../../node_modules/onnxruntime-web/dist", import.meta.url));

const rounds = Number(process.argv[2] ?? 30);
const others = process.argv.slice(3);
// The present one is also there a second time, to see how far chance goes.
const names = [PRESENT, `${PRESENT} again`, ...others.filter((name) => name !== PRESENT)];

// Runs in the web worker, not here.
async function measure() {
  const { names, rounds, steps } = await (await fetch("plan")).json();
  const ort = await import("/ort/ort.wasm.min.mjs");
  ort.env.wasm.numThreads = 1;
  ort.env.wasm.wasmPaths = "/ort/";
  const sound = new Float32Array((await (await fetch("sound")).arrayBuffer()).slice(0));
  const versions = [];
  for (const name of names) {
    const model = new Uint8Array(await (await fetch(`candidates/${name.split(" ")[0]}.onnx`)).arrayBuffer());
    const start = performance.now();
    const session = await ort.InferenceSession.create(model, { executionProviders: ["wasm"] });
    const state = {};
    for (const { name, type, shape } of session.inputMetadata) {
      const size = shape.reduce((product, length) => product * length, 1);
      if (name === "samples") continue;
      state[name] = new ort.Tensor(type, type === "int64" ? new BigInt64Array(size) : new Float32Array(size), shape);
    }
    versions.push({ name, session, state, loadMs: performance.now() - start, medians: [] });
  }
  const run = async (version, count, from) => {
    const times = [];
    for (let n = 0; n < count; n++) {
      const at = ((from + n) * 512) % (sound.length - 512);
      const start = performance.now();
      const samples = new ort.Tensor("float32", sound.slice(at, at + 512), [1, 512]);
      const outputs = await version.session.run({ samples, ...version.state });
      for (const name in version.state) version.state[name] = outputs[`next_${name}`];
      times.push(performance.now() - start);
    }
    return times.sort((a, b) => a - b)[count >> 1];
  };
  // The browser compiles WebAssembly again, and better, once it has run a while.
  for (const version of versions) await run(version, 100, 0);
  for (let round = 0; round < rounds; round++) {
    // Another order each time, so that none is always the first.
    for (let i = 0; i < versions.length; i++) {
      const version = versions[(i * (round % 2 ? versions.length - 1 : 1) + round) % versions.length];
      version.medians.push(await run(version, steps, round * steps));
    }
  }
  return versions.map(({ name, loadMs, medians }) => ({ name, loadMs, medians }));
}

let finish;
const finished = new Promise((resolve) => (finish = resolve));
const server = createServer(async (request, response) => {
  const path = decodeURIComponent(new URL(request.url, "http://localhost").pathname);
  const send = (type, body) => response.writeHead(200, { "Content-Type": type }).end(body);
  try {
    if (path === "/") return send("text/html", '<script>new Worker("worker.js", { type: "module" })</script>');
    if (path === "/plan") return send("application/json", JSON.stringify({ names, rounds, steps: STEPS }));
    // tune.py writes the 32-bit floats last in the file.
    if (path === "/sound") {
      const wav = readFileSync(join(downloads, "tune-16k.wav"));
      const data = wav.indexOf("data", 12, "latin1");
      return send("application/octet-stream", wav.subarray(data + 8, data + 8 + wav.readUInt32LE(data + 4)));
    }
    if (path === "/worker.js") {
      const report = (body) => fetch("result", { method: "POST", body: JSON.stringify(body) });
      const code = `const report = ${report}; (${measure})().then(report, (error) => report({ error: String(error) }));`;
      return send("text/javascript", code);
    }
    if (path === "/result") {
      let body = "";
      for await (const part of request) body += part;
      finish(JSON.parse(body));
      return send("text/plain", "");
    }
    const candidate = /^\/candidates\/([\w-]+\.onnx)$/.exec(path);
    if (candidate) return send("application/octet-stream", readFileSync(join(downloads, "candidates", candidate[1])));
    const part = /^\/ort\/([\w.-]+\.(mjs|wasm))$/.exec(path);
    if (part) return send(part[2] === "mjs" ? "text/javascript" : "application/wasm", readFileSync(join(runtime, part[1])));
    response.writeHead(404).end();
  } catch (error) {
    response.writeHead(500).end();
    finish({ error: String(error) });
  }
});
await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));

const profile = mkdtempSync(join(tmpdir(), "piano-fox-speed-"));
const chrome = spawn(
  process.env.CHROME ?? "/usr/bin/google-chrome",
  ["--headless=new", "--no-first-run", "--disable-renderer-backgrounding", `--user-data-dir=${profile}`, `http://127.0.0.1:${server.address().port}/`],
  { stdio: "ignore" },
);
chrome.once("error", (error) => finish({ error: String(error) }));
const load = [loadavg()[0]];
const result = await finished;
load.push(loadavg()[0]);
const gone = new Promise((resolve) => chrome.once("exit", resolve));
if (chrome.pid !== undefined && chrome.kill()) await gone;
server.close();
rmSync(profile, { recursive: true, force: true, maxRetries: 5 });
if (result.error !== undefined) throw new Error(result.error);

const at = (sorted, share) => sorted[Math.round(share * (sorted.length - 1))];
const ascending = (a, b) => a - b;
console.log(`${rounds} rounds of ${STEPS} steps; load of the computer ${load.map((l) => l.toFixed(1)).join(" to ")}`);
console.log("| Version | Ratio to the present one, median | Middle half | All rounds | Median, ms | Loading, ms |");
console.log("|---|---|---|---|---|---|");
for (const { name, loadMs, medians } of result) {
  const ratios = medians.map((ms, round) => ms / result[0].medians[round]).sort(ascending);
  const [middle, low, high, least, most] = [0.5, 0.25, 0.75, 0, 1].map((share) => at(ratios, share).toFixed(2));
  const ms = at([...medians].sort(ascending), 0.5).toFixed(1);
  console.log(`| ${name} | ${middle} | ${low}–${high} | ${least}–${most} | ${ms} | ${loadMs.toFixed(0)} |`);
}
process.exit();
