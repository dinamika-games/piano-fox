// Tries on the built page in Chrome whether the page follows a phone whose automatic rotation is off (src/turning.ts):
//
// * a game asks to turn the upright phone, and goes on by itself once it is turned, to either side and back
// * a key on the turned screen is where the finger is
// * the notch stays free, and a phone which turns the screen itself is not turned twice
// * all other screens: nothing is outside
//
// NOTE: The sensor, the notch and the finger are made up by Chrome. Usage: npm run build && node tools/game/turning.mjs [--port 4405] [--pictures DIRECTORY]

import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { parseArgs } from "node:util";
import { DEVICES, openPage, wait } from "./browser.mjs";

const { values } = parseArgs({ options: { port: { type: "string", default: "4405" }, pictures: { type: "string" } } });
let failed = 0;
const tell = (isGood, text) => {
  if (!isGood) failed++;
  console.log(`${isGood ? "ok  " : "BAD "} ${text}`);
};
const page = await openPage({ port: Number(values.port) });
const { run, send } = page;
const HELD = { upright: [72, 0], left: [0, -72], right: [0, 72], "head down": [-72, 0], flat: [2, 2] };
const hold = async (how) => {
  const [beta, gamma] = HELD[how];
  await send("DeviceOrientation.setDeviceOrientationOverride", { alpha: 0, beta, gamma });
};
const { width, height, dots } = DEVICES["phone-upright"];
/** The phone turns the screen itself. */
const turnScreen = (angle) =>
  send("Emulation.setDeviceMetricsOverride", {
    ...(angle % 180 === 0 ? { width, height } : { width: height, height: width }), deviceScaleFactor: dots, mobile: true,
    screenOrientation: { type: { 0: "portraitPrimary", 90: "landscapePrimary", 270: "landscapeSecondary" }[angle], angle },
  });
const picture = async (name) => {
  if (values.pictures !== undefined) writeFileSync(join(values.pictures, `${name}.png`), await page.picture());
};
const state = () => run(`(() => {
  const scene = document.querySelector(".game-scene");
  const [box, sheet] = [scene, document.querySelector(".game-sheet svg")].map((one) => one?.getBoundingClientRect());
  return {
    turn: document.body.dataset.turn ?? "0", asks: getComputedStyle(document.querySelector(".game-turn") ?? document.head).display !== "none",
    size: [scene.clientWidth, scene.clientHeight], box: [box.left, box.top, innerWidth - box.right, innerHeight - box.bottom].map(Math.round),
    card: [...document.querySelectorAll(".game-card:not(.game-turn)")].some((one) => !one.hidden), problems: problems.join("; "),
  };
})()`);

try {
  await send("Emulation.setTouchEmulationEnabled", { enabled: true });
  await send("Emulation.setSafeAreaInsetsOverride", { insets: { top: 40, bottom: 20, left: 0, right: 0 } });
  await hold("upright");
  await page.open("phone-upright", { game: "stones", song: "songs/1-01", player: "you" });
  await wait(1.5);
  let now = await state();
  tell(now.turn === "0" && now.asks, `upright: the game asks to turn the phone ${JSON.stringify(now)}`);
  await picture("upright");
  for (const [how, turn, free] of [["left", "90", [20, 12]], ["right", "270", [20, 12]]]) {
    await hold(how);
    await wait(0.4);
    tell((await state()).turn !== turn, `${how}: not at once`);
    await wait(1.4);
    now = await state();
    // On the screen, the notch is still above.
    tell(now.turn === turn && !now.asks && !now.card && now.size[0] > now.size[1] && now.box[1] === 40 && now.box[3] === 20 && now.problems === "", `${how}: the page has turned, and the game goes on ${JSON.stringify(now)}`);
    await picture(how);
    // Each key is where it is seen, also for a finger.
    const seen = await run(`(() => {
      const keys = [...document.querySelectorAll(".game-keys [data-key]")];
      const wrong = [];
      for (const key of keys) {
        const { left, right, top, bottom } = key.getBoundingClientRect();
        // Low on the key, where no black one lies: "down" is left or right on the screen.
        const [x, y] = ${turn} === 90 ? [left + 0.1 * (right - left), (top + bottom) / 2] : [right - 0.1 * (right - left), (top + bottom) / 2];
        if (key.classList.contains("screen-key-white") && document.elementFromPoint(x, y)?.closest("[data-key]") !== key) wrong.push(key.dataset.key);
        if (left < 0 || top < 0 || right > innerWidth || bottom > innerHeight) wrong.push("outside " + key.dataset.key);
      }
      window.touched = [];
      addEventListener("pointerdown", ({ target }) => touched.push(target.closest("[data-key]")?.dataset.key), { capture: true, once: true });
      const { left, right, top, bottom } = keys[0].getBoundingClientRect();
      return { count: keys.length, wrong, key: keys[0].dataset.key, x: ${turn} === 90 ? left + 5 : right - 5, y: (top + bottom) / 2 };
    })()`);
    await send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: seen.x, y: seen.y }] });
    await send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    const touched = await run("touched");
    tell(seen.count > 4 && seen.wrong.length === 0 && touched.join() === seen.key, `${how}: ${seen.count} keys are where they are seen, and a finger on ${seen.key} touches ${touched.join()} ${seen.wrong.join()}`);
  }
  await hold("flat");
  await wait(1.2);
  tell((await state()).turn === "270", "laid down flat: it stays");
  // The phone turns the screen itself, to the side on which it is held.
  await turnScreen(270);
  await wait(0.3);
  now = await state();
  tell(now.turn === "0" && !now.asks && now.size[0] > now.size[1], `the screen turned by the phone: not turned twice ${JSON.stringify(now)}`);
  await turnScreen(0);
  await hold("upright");
  await wait(1.3);
  now = await state();
  tell(now.turn === "0" && now.asks, "upright again: the game asks to turn the phone");

  // What a child sees first, and the screens which open over it.
  await hold("left");
  await send("Page.navigate", { url: page.address });
  await wait(3);
  const outside = () => run(`[...document.querySelectorAll("body button, body h1, body h2, body img")].filter((one) => one.checkVisibility({ visibilityProperty: true }) && one.closest(".backup-place, .meadow") === null).filter((one) => { const { left, top, right, bottom } = one.getBoundingClientRect(); return right > left && (left < -1 || top < -1 || right > innerWidth + 1 || bottom > innerHeight + 1); }).map((one) => one.className || one.textContent)`);
  const first = await run(`({ turn: document.body.dataset.turn, classes: [...document.body.children].map((one) => one.className).join(), buttons: [...document.querySelectorAll("button")].filter((one) => one.checkVisibility()).map((one) => one.getAttribute("aria-label") || one.textContent) })`);
  const wrong = await outside();
  tell(first.turn === "90" && wrong.length === 0, `the first screen ${JSON.stringify(first)} outside: ${wrong.join()}`);
  await picture("first");
  const open = async (label, name) => {
    await run(`[...document.querySelectorAll("button")].find((one) => (one.getAttribute("aria-label") || one.textContent).startsWith(${JSON.stringify(label)})).click()`);
    await wait(0.6);
    const out = await outside();
    tell(out.length === 0, `${name}: nothing outside ${out.join()}`);
    await picture(name);
  };
  await open("The orange fox", "who");
  // The keyboard comes where the phone thinks that below is.
  await run(`(() => { const name = document.createElement("input"); name.id = "typed"; document.querySelector(".who").append(name); name.focus(); })()`);
  const typing = await run(`document.body.dataset.turn ?? "0"`);
  await run(`document.querySelector("#typed").blur()`);
  const after = await run(`document.body.dataset.turn ?? "0"`);
  await wait(1.1);
  tell(typing === "0" && after === "0" && (await run(`document.body.dataset.turn`)) === "90", "while something is typed, the page stands as the keyboard does, and turns back after a while");
  // A finger which moves along the page as it is seen, here to the right on the screen, scrolls it.
  await run(`(() => { const box = document.createElement("div"); box.id = "scrolls"; box.style = "position: fixed; inset: 0; z-index: 99; overflow: auto; background: #fff"; box.style.touchAction = getComputedStyle(document.querySelector(".who-place")).touchAction; box.innerHTML = '<div style="height: 3000px"></div>'; document.body.append(box); })()`);
  await send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: 100, y: height / 2 }] });
  for (let x = 110; x <= 250; x += 10) {
    await send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x, y: height / 2 }] });
    await wait(0.02);
  }
  await send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  await wait(0.3);
  const scrolled = await run(`document.querySelector("#scrolls").scrollTop`);
  tell(scrolled > 100, `a finger scrolls along the turned page: ${Math.round(scrolled)} px`);
} finally {
  await page.close();
}
process.exitCode = failed > 0 ? 1 : 0;
