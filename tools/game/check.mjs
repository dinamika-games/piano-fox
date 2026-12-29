// Checks the look of the games by numbers, on the built page in Chrome:
//
// * contrast: how dark the landscape is where the notes are, without them
// * cover: whether the standing fox hides a finger, or a note which comes
// * paint: how long the page computes for a picture, while it is played and in a pause
// * pause: the page in the background and the turned phone
//
// Usage: npm run build && node tools/game/check.mjs [contrast] [cover] [paint] [pause]
// NOTE: "paint" only tells something if the computer has nothing else to do.

import { loadavg } from "node:os";
import { DEVICES, openPage, wait } from "./browser.mjs";

/** The plain game with the song which is there, and with two staffs; then the real games. */
const SCENES = [{ name: "one staff" }, { name: "two staffs", song: "World 3" }, { name: "Stepping stones", game: "stones" }, { name: "Hurdles", game: "hurdles" }, { name: "The run", game: "run" }, { name: "The run, two staffs", game: "run", song: "World 3" }];
/** WCAG 2.2, 1.4.3 for text and 1.4.11 for signs; for black lines on paper we want much more. */
const LEAST_CONTRAST = 12;
/** In seconds: so long the times are measured. */
const MEASURED = 8;

const wanted = process.argv.slice(2);
const isWanted = (name) => wanted.length === 0 || wanted.includes(name);
let failed = 0;
const tell = (isGood, text) => {
  if (!isGood) failed++;
  console.log(`${isGood ? "ok  " : "BAD "} ${text}`);
};

const page = await openPage();
try {
  if (isWanted("contrast")) await contrast();
  if (isWanted("cover")) await cover();
  if (isWanted("pause")) await pause();
  if (isWanted("paint")) await paint();
} finally {
  await page.close();
}
process.exitCode = failed > 0 ? 1 : 0;

async function problems(name) {
  const found = await page.run("problems");
  if (found.length > 0) tell(false, `${name}: ${found.join("; ")}`);
}

async function contrast() {
  for (const device of Object.keys(DEVICES).filter((name) => name !== "phone-upright")) {
    for (const { name, ...scene } of SCENES) {
      await page.open(device, { ...scene, player: "you", still: true });
      await page.untilPlaying();
      // Whatever stays there while one reads, but the notes and the fox.
      const band = await page.run(`(() => {
        for (const one of document.querySelectorAll(".game-sheet, .game-fox")) one.style.opacity = 0;
        const boxes = [...document.querySelectorAll(".sheet-line-shown svg :is(path, text)")].map((one) => one.getBoundingClientRect()).filter(({ width, height }) => width + height > 0);
        const lines = [...document.querySelectorAll(".sheet-line-shown svg path")].map((one) => one.getBoundingClientRect()).filter(({ width, height }) => width > 100 && height < 4).map(({ y }) => Math.round(y)).sort((a, b) => a - b);
        const gaps = lines.slice(1).map((y, i) => y - lines[i]).filter((gap) => gap > 3);
        const [top, bottom] = [Math.min(...boxes.map(({ top }) => top)), Math.max(...boxes.map(({ bottom }) => bottom))];
        return { x: 0, y: Math.max(0, top), width: innerWidth, height: bottom - Math.max(0, top), gap: Math.min(...gaps) };
      })()`);
      await wait(0.2);
      const { gap, ...clip } = band;
      const picture = await page.picture(clip);
      const { darkest, usual } = await page.run(`(async () => {
        const bytes = Uint8Array.from(atob(${JSON.stringify(picture.toString("base64"))}), (one) => one.charCodeAt(0));
        const image = await createImageBitmap(new Blob([bytes], { type: "image/png" }));
        const canvas = new OffscreenCanvas(image.width, image.height);
        const context = canvas.getContext("2d");
        context.drawImage(image, 0, 0);
        const { data } = context.getImageData(0, 0, image.width, image.height);
        const linear = (value) => (value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4);
        // The buttons and the beat are no landscape.
        const [left, right, bar] = [60, ${band.width} - 200, 50].map((pixels) => (pixels * image.width) / ${band.width});
        const all = [];
        for (let i = 0; i < data.length; i += 4) {
          const [x, y] = [(i / 4) % image.width, Math.floor(i / 4 / image.width)];
          if (y < bar && (x < left || x > right)) continue;
          all.push(0.2126 * linear(data[i] / 255) + 0.7152 * linear(data[i + 1] / 255) + 0.0722 * linear(data[i + 2] / 255));
        }
        all.sort((a, b) => a - b);
        // Against black, as the notes are.
        const contrastOf = (light) => (light + 0.05) / 0.05;
        return { darkest: contrastOf(all[0]), usual: contrastOf(all[all.length >> 1]) };
      })()`);
      tell(darkest >= LEAST_CONTRAST && (gap ?? Infinity) >= 12, `contrast, ${device}, ${name}: black on the darkest dot ${darkest.toFixed(1)} : 1, usually ${usual.toFixed(1)} : 1${Number.isFinite(gap) && gap !== null ? `; lines about ${gap} px apart` : ""}`);
      await problems(device);
    }
  }
}

async function cover() {
  for (const device of Object.keys(DEVICES).filter((name) => name !== "phone-upright")) {
    // In "Hurdles", the fox runs above the notes: tools/game/hurdles.mjs looks at that.
    for (const { name, ...scene } of SCENES.filter(({ game }) => game !== "hurdles")) {
      await page.open(device, scene);
      await page.untilPlaying();
      const { places, hidden, height } = await page.run(`(async () => {
        const fox = document.querySelector(".game-fox");
        const context = fox.getContext("2d");
        const hidden = new Set();
        const places = new Set();
        let height = 0;
        const until = performance.now() + 7000;
        let [before, since] = ["", 0];
        while (performance.now() < until) {
          await new Promise(requestAnimationFrame);
          if (fox.style.transform !== before) [before, since] = [fox.style.transform, 0];
          // It has to stand for a moment.
          if (++since !== 6 || fox.hidden) continue;
          places.add(before);
          const at = fox.getBoundingClientRect();
          height = at.height / 1.42;
          const ratio = fox.width / at.width;
          const middle = at.left + at.width / 2;
          const line = [...document.querySelectorAll(".sheet-line-shown")];
          const fingers = line.flatMap((one) => [...one.querySelectorAll("text")]).filter((one) => /^[1-5]$/.test(one.textContent)).map((one) => ["finger " + one.textContent, one.getBoundingClientRect(), 0.2]);
          const heads = line.flatMap((one) => [...one.querySelectorAll(".abcjs-notehead")]).map((one) => ["note", one.getBoundingClientRect(), 0.05]).filter(([, box]) => box.left > middle + 4);
          for (const [name, box, empty] of [...fingers, ...heads]) {
            const [x, y, width, tall] = [box.left - at.left, box.top + empty * box.height - at.top, box.width, box.height * (1 - 2 * empty)].map((one) => Math.round(one * ratio));
            if (width < 1 || tall < 1) continue;
            const { data } = context.getImageData(x, y, width, tall);
            let count = 0;
            for (let i = 3; i < data.length; i += 4) if (data[i] > 128) count++;
            const share = count / (width * tall);
            if (share > 0.02) hidden.add(name + " by " + Math.round(100 * share) + " %");
          }
        }
        return { places: places.size, hidden: [...hidden], height };
      })()`);
      tell(places > 1 && hidden.length === 0, `cover, ${device}, ${name}: the fox, ${height.toFixed(0)} px high, stood at ${places} places and hid ${hidden.length === 0 ? "nothing" : hidden.join(", ")}`);
      await problems(device);
    }
  }
}

async function pause() {
  const state = () => page.run(`({ card: document.querySelector(".game-card:not(.game-turn)").hidden ? "" : document.querySelector(".game-card h2").textContent, turn: getComputedStyle(document.querySelector(".game-turn")).display !== "none" })`);
  await page.open("phone", { player: "you" });
  await page.untilPlaying();
  await page.resize(DEVICES["phone-upright"]);
  await wait(0.4);
  tell((await state()).turn, "pause: the upright phone has to be turned");
  await page.resize(DEVICES.phone);
  await wait(0.6);
  const back = await state();
  tell(!back.turn && back.card === "", "pause: turned back, it goes on by itself");
  await page.run(`(() => {
    Object.defineProperty(document, "hidden", { value: true, configurable: true });
    document.dispatchEvent(new Event("visibilitychange"));
    delete document.hidden;
  })()`);
  await wait(0.2);
  tell((await state()).card !== "", "pause: in the background it stops, and waits for a tap");
  await page.run(`document.querySelector(".game-card button").click()`);
  await wait(0.4);
  tell((await state()).card === "", "pause: after the tap it goes on");
  await page.run(`window.dispatchEvent(new KeyboardEvent("keydown", { code: "Escape" }))`);
  await page.run(`[...document.querySelectorAll(".game-card button")].at(-1).click()`);
  tell(await page.run(`document.querySelector(".game") === null`), "pause: whoever leaves is back on the page");
  await problems("pause");
}

async function paint() {
  console.log(`paint: the computer had a load of ${loadavg()[0].toFixed(1)}`);
  await page.send("Performance.enable");
  const read = async () => {
    const { metrics } = await page.send("Performance.getMetrics");
    return Object.fromEntries(metrics.map(({ name, value }) => [name, value]));
  };
  for (const [game, slower] of [["trial", 1], ["trial", 6], ["stones", 1], ["stones", 6], ["hurdles", 1], ["hurdles", 6], ["run", 1], ["run", 6]]) {
    await page.send("Emulation.setCPUThrottlingRate", { rate: 1 });
    await page.open("phone", { game, player: "mistakes" });
    await page.untilPlaying();
    await page.send("Emulation.setCPUThrottlingRate", { rate: slower });
    for (const what of ["played", "in a pause"]) {
      if (what !== "played") await page.run(`window.dispatchEvent(new KeyboardEvent("keydown", { code: "Escape" }))`);
      await wait(0.5);
      const before = await read();
      await wait(MEASURED);
      const after = await read();
      const seconds = after.Timestamp - before.Timestamp;
      const [task, script, style] = [["TaskDuration"], ["ScriptDuration"], ["LayoutDuration", "RecalcStyleDuration"]].map((names) => names.reduce((sum, name) => sum + after[name] - before[name], 0));
      console.log(`paint, phone, ${game}, ${slower === 1 ? "this computer" : `${slower} times slower`}, ${what}: the page computes ${((100 * task) / seconds).toFixed(1)} % of the time (scripts ${((100 * script) / seconds).toFixed(1)} %, layout ${((100 * style) / seconds).toFixed(1)} %)`);
    }
  }
  await page.send("Emulation.setCPUThrottlingRate", { rate: 1 });
}
