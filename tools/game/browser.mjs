// Opens the built page of the games in Chrome, in the size of a device, for look.mjs and check.mjs.

import { preview } from "vite";
import { fileURLToPath } from "node:url";
import { openBrowser } from "../sounds/browser.mjs";

/** In CSS pixels, and how many dots of the screen each has. The Galaxy A15 without the bars of the browser. */
export const DEVICES = {
  computer: { width: 1280, height: 800, dots: 1 },
  tablet: { width: 1180, height: 820, dots: 2 },
  "tablet-upright": { width: 820, height: 1180, dots: 2 },
  phone: { width: 854, height: 385, dots: 2.8125 },
  "phone-with-bars": { width: 810, height: 330, dots: 2.8125 },
  "phone-upright": { width: 385, height: 760, dots: 2.8125 },
};
/** With `PIANO_FOX_ROOT`, the tools look at another build: `npx vite build --outDir FOLDER/dist`, and FOLDER is the root. */
const ROOT = process.env.PIANO_FOX_ROOT ?? fileURLToPath(new URL("../..", import.meta.url));
const CONFIG = fileURLToPath(new URL("../../vite.config.ts", import.meta.url));
/**
 * For the page: goes to the map or into level 1 first, if what is to be tapped is only there. Tools which only want this level open `?level=1-01`.
 */
export const showFor = (selector) => `(async () => {
  const view = document.querySelector(".level:not([hidden])")?.dataset.view;
  if (view === "level" && ${/level-(who|globe)|map-|data-level/.test(selector)}) document.querySelector(".level-back").click();
  else if (view === "map" && ${/data-name/.test(selector)}) document.querySelector('[data-level="1-01"]').click();
  else return;
  await new Promise((resolve) => setTimeout(resolve, 600));
})()`;
export const wait = (seconds) => new Promise((resolve) => setTimeout(resolve, 1000 * seconds));

/**
 * What Chrome logs as an error is collected in `problems`, also what the Content Security Policy refuses. `language`: chosen already, so that the page
 * does not ask for it (docs/LANGUAGES.md); `undefined`: as on a new device. `root`: another folder with a `dist/`.
 */
export async function openPage({ port = 4391, chrome = [], root = ROOT, ...more } = {}) {
  const language = "language" in more ? more.language : "en";
  const server = await preview({ root, configFile: CONFIG, logLevel: "error", preview: { port, host: "127.0.0.1" } });
  const address = server.resolvedUrls.local[0];
  const browser = await openBrowser("chrome", `${address}games.html`, chrome);
  const { run, send, kill } = browser;
  await send("Page.addScriptToEvaluateOnNewDocument", {
    source: `window.problems = []; addEventListener("error", (event) => problems.push(event.message)); addEventListener("unhandledrejection", (event) => problems.push(String(event.reason))); document.addEventListener("securitypolicyviolation", (event) => problems.push("refused: " + event.blockedURI));`,
  });

  // Where nothing can be stored, `?language=en` in the address does it.
  if (language !== undefined) await send("Page.addScriptToEvaluateOnNewDocument", { source: `try { localStorage.setItem("piano-fox-language", ${JSON.stringify(language)}); } catch {}` });

  async function resize({ width, height, dots }) {
    await send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: dots, mobile: dots > 1 });
  }

  /** Opens a game, "trial", "stones", "hurdles", "burrows", "run", "listen" or "concert": `player` is "you", "right" or "mistakes"; `song` as in the list; `stuck`: a song begins with the help; `tempo` only for the games with a song. */
  async function open(device, { game = "trial", kind = "song", tones = "five", seed = 1, player = "right", song, still = false, microphone = false, stuck = false, tempo } = {}) {
    await resize(DEVICES[device]);
    await send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: still ? "reduce" : "no-preference" }] });
    await send("Page.navigate", { url: `${address}games.html?seed=${seed}${tempo === undefined ? "" : `&tempo=${tempo}`}` });
    await wait(0.5);
    await run(`(async () => {
      while (document.querySelector("#app button") === null) await new Promise((resolve) => setTimeout(resolve, 50));
      const [game, tones, player, kind, song] = document.querySelectorAll("#app select");
      game.value = ${JSON.stringify(game)};
      tones.value = ${JSON.stringify(tones)};
      kind.value = ${JSON.stringify(kind)};
      player.value = ${JSON.stringify(player)};
      ${song === undefined ? "" : `song.value = [...song.options].map(({ value }) => value).find((value) => value.startsWith(${JSON.stringify(song)}));`}
      if (song.value === "") throw new Error("There is no such song.");
      document.querySelector("#app input[type=checkbox]").checked = ${microphone};
      if (${stuck}) [...document.querySelectorAll("#app input[type=checkbox]")].at(-1).checked = true;
      document.querySelector("#app button").click();
      for (let i = 0; document.querySelector(".game") === null; i++) {
        if (i > 200) throw new Error("The game does not open.");
        await new Promise((resolve) => setTimeout(resolve, 20));
      }
    })()`);
  }
  /** Until it is played. With the microphone, a busy computer needs longer. */
  async function untilPlaying(most = 10) {
    await run(`(async () => {
      for (let i = 0; !document.querySelector(".game-card").hidden; i++) {
        if (i > ${20 * most}) throw new Error("It does not begin: " + document.querySelector(".game-card").textContent);
        await new Promise((resolve) => setTimeout(resolve, 50));
      }
    })()`);
  }
  async function picture(clip) {
    const { data } = await send("Page.captureScreenshot", { format: "png", ...(clip === undefined ? {} : { clip: { ...clip, scale: 1 } }) });
    return Buffer.from(data, "base64");
  }
  async function close() {
    await browser.close();
    await server.close();
  }
  return { address, run, send, kill, open, resize, untilPlaying, picture, close };
}
