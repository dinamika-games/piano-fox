// Runs code in a page of a real browser without a window: Chrome by its DevTools protocol, or
// Firefox by WebDriver BiDi. For check.mjs, without a further package.

import { spawn } from "node:child_process";
import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { join } from "node:path";

/** What the code in the page gave: only what JSON can tell. */
async function connect(url, onEvent = () => {}) {
  const socket = new WebSocket(url);
  await new Promise((resolve, reject) => {
    socket.onopen = resolve;
    socket.onerror = () => reject(new Error(`No connection to ${url}`));
  });
  const waiting = new Map();
  let last = 0;
  socket.onmessage = ({ data }) => {
    const answer = JSON.parse(data);
    if (answer.id === undefined) return onEvent(answer);
    waiting.get(answer.id)?.(answer);
    waiting.delete(answer.id);
  };
  return async (method, params) => {
    const id = ++last;
    socket.send(JSON.stringify({ id, method, params }));
    const answer = await new Promise((resolve) => waiting.set(id, resolve));
    if (answer.error !== undefined) throw new Error(`${method}: ${answer.message ?? JSON.stringify(answer.error)}`);
    return answer.result;
  };
}

/** `run` takes an expression, waits for its promise, and gives its value; `close` ends the browser. Only Chrome: `send` is its DevTools protocol, `more` are further arguments, `onEvent` gets its events, `openTab` opens another tab behind this one, with a `run` of its own, and `kill` ends it as an empty battery does. */
export async function openBrowser(name, page, more = [], onEvent) {
  const isFirefox = name === "firefox";
  // NOTE: The Firefox of Ubuntu (a snap) cannot see our /tmp, only this folder of its own.
  const snap = join(homedir(), "snap/firefox/common");
  const profile = mkdtempSync(join(isFirefox && existsSync(snap) ? snap : tmpdir(), "piano-fox-browser-"));
  const args = isFirefox
    ? ["--headless", "--no-remote", "--profile", profile, "--remote-debugging-port", "0", "about:blank"]
    : ["--headless=new", "--no-first-run", `--user-data-dir=${profile}`, "--remote-debugging-port=0", ...more, "about:blank"];
  const browser = spawn(isFirefox ? "firefox" : "google-chrome", args, { stdio: ["ignore", "ignore", "pipe"] });
  const address = await new Promise((resolve, reject) => {
    let text = "";
    browser.stderr.on("data", (data) => {
      text += data;
      const found = /(?:DevTools|WebDriver BiDi) listening on (ws:\S+)/.exec(text);
      if (found) resolve(found[1]);
    });
    browser.on("error", reject);
    browser.on("exit", () => reject(new Error(`${name} did not start:\n${text}`)));
  });
  const close = async () => {
    // Perhaps it is gone already, by `kill`.
    const gone = browser.exitCode !== null || browser.signalCode !== null ? undefined : new Promise((resolve) => browser.once("exit", resolve));
    browser.kill();
    await gone;
    // NOTE: Its helpers live a little longer, and still write.
    for (let tries = 1; ; tries++) {
      try {
        return rmSync(profile, { recursive: true, force: true });
      } catch (error) {
        if (tries === 20) throw error;
        await new Promise((resolve) => setTimeout(resolve, 250));
      }
    }
  };
  try {
    if (isFirefox) {
      const send = await connect(`${address}/session`);
      await send("session.new", { capabilities: {} });
      const { contexts } = await send("browsingContext.getTree", {});
      const { context } = contexts[0];
      await send("browsingContext.navigate", { context, url: page, wait: "complete" });
      const run = async (expression) => {
        const code = `(async () => JSON.stringify(await (${expression})))()`;
        const { result, exceptionDetails } = await send("script.evaluate", { expression: code, target: { context }, awaitPromise: true, userActivation: true });
        if (exceptionDetails) throw new Error(exceptionDetails.text);
        return result.value === undefined ? undefined : JSON.parse(result.value);
      };
      return { run, close };
    }
    const { port } = new URL(address);
    const targets = await (await fetch(`http://127.0.0.1:${port}/json`)).json();
    const send = await connect(targets.find(({ type }) => type === "page").webSocketDebuggerUrl, onEvent);
    await send("Page.enable", {});
    await send("Page.navigate", { url: page });
    const runBy = (send) => async (expression) => {
      const answer = await send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true, userGesture: true });
      if (answer.exceptionDetails) throw new Error(answer.exceptionDetails.exception?.description ?? answer.exceptionDetails.text);
      return answer.result.value;
    };
    const run = runBy(send);
    const openTab = async (url) => {
      const { targetId } = await send("Target.createTarget", { url, background: true });
      return { run: runBy(await connect(`ws://127.0.0.1:${port}/devtools/page/${targetId}`)) };
    };
    while (!(await run(`document.readyState === "complete" && location.href !== "about:blank"`))) await new Promise((resolve) => setTimeout(resolve, 50));
    return { run, close, send, openTab, kill: () => browser.kill("SIGKILL") };
  } catch (error) {
    await close();
    throw error;
  }
}
