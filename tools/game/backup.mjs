// Back up & restore on the built page in Chrome (docs/BACKUP.md), with two browsers of their own as two devices, and files which are really downloaded and
// chosen again:
//
// * move: a session goes from the one to the other, which has never been used; both play on, and the file of each is added to the other
// * files: replacing, only after asking again; a damaged, a foreign, a newer and a huge file, and one which tries to do harm
// * look: is anything covered, outside or too small, on all devices?
//
// Usage: npm run build && node tools/game/backup.mjs [move] [files] [look] [--port 4720] [--device phone-upright] [--other computer] [--pictures DIRECTORY]

import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { loadavg, tmpdir } from "node:os";
import { join } from "node:path";
import { isDeepStrictEqual, parseArgs } from "node:util";
import { DEVICES, openPage, wait } from "./browser.mjs";

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: { port: { type: "string", default: "4720" }, device: { type: "string" }, other: { type: "string", default: "computer" }, pictures: { type: "string" } },
});
const isWanted = (name) => positionals.length === 0 || positionals.includes(name);
let failed = 0;
const tell = (isGood, text) => {
  if (!isGood) failed++;
  console.log(`${isGood ? "ok  " : "BAD "} ${text}; load ${loadavg()[0].toFixed(1)}`);
};
const work = mkdtempSync(join(tmpdir(), "piano-fox-backup-"));

/** A browser with a profile and a folder for downloads of its own. */
async function openDevice(name, number) {
  // NOTE: Each has its own port, but that is another site only to the browser which knows both.
  const page = await openPage({ port: Number(values.port) + number });
  const { run, send } = page;
  const downloads = join(work, `downloads-${number}`);
  mkdirSync(downloads, { recursive: true });
  await send("Browser.setDownloadBehavior", { behavior: "allow", downloadPath: downloads });
  let device = name;
  const use = async (next) => {
    device = next;
    await page.resize(DEVICES[next]);
    await send("Emulation.setTouchEmulationEnabled", { enabled: next !== "computer" });
  };
  await use(name);

  async function must(condition, seconds = 20) {
    for (let i = 0; i < 20 * seconds; i++) {
      if (await run(condition)) return;
      await wait(0.05);
    }
    await keep(`failed-${number}`);
    throw new Error(`Never came: ${condition}; instead ${await run("document.body.innerText.slice(0, 600)")}`);
  }
  async function keep(what) {
    if (values.pictures === undefined) return;
    mkdirSync(values.pictures, { recursive: true });
    writeFileSync(join(values.pictures, `${what}.png`), await page.picture());
  }
  /** With the mouse or a finger, so it must not be covered. `text`: which one of them. */
  async function tap(selector, text) {
    const at = await run(`(() => {
      const element = [...document.querySelectorAll(${JSON.stringify(selector)})].find((one) => ${text === undefined} || one.textContent.startsWith(${JSON.stringify(text ?? "")}));
      if (element === undefined) return undefined;
      element.scrollIntoView({ block: "center" });
      const { left, right, top, bottom } = element.getBoundingClientRect();
      return { x: (left + right) / 2, y: (top + bottom) / 2 };
    })()`);
    if (at === undefined) throw new Error(`There is no ${selector} ${text ?? ""}: ${await run("document.body.innerText.slice(0, 600)")}`);
    if (device === "computer") for (const type of ["mousePressed", "mouseReleased"]) await send("Input.dispatchMouseEvent", { type, ...at, button: "left", clickCount: 1 });
    else {
      await send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [at] });
      await send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    }
    await wait(0.4);
  }
  const write = async (text) => {
    await send("Input.insertText", { text });
    await wait(0.2);
  };
  /** `sessions`: what is stored, and nothing else; without it, all stays as it is. */
  async function open(sessions) {
    await send("Page.navigate", { url: `${page.address}sounds.html` });
    await wait(0.6);
    if (sessions !== undefined) {
      await run(`(async () => {
        localStorage.clear();
        await new Promise((resolve) => (indexedDB.deleteDatabase("piano-fox").onsuccess = resolve));
        const sessions = ${JSON.stringify(sessions)};
        if (sessions.length > 0) localStorage.setItem("piano-fox", JSON.stringify({ app: "piano-fox", version: 1, last: sessions[0].id, sessions }));
        localStorage.setItem("piano-fox-voice", "off");
      })()`);
    }
    await send("Page.navigate", { url: `${page.address}?level=1-01` });
    await must(`document.querySelector(".level .words, .who .words") !== null`);
    await wait(1);
  }
  /** Past the sum, from wherever the page has opened. */
  async function toBackup(what) {
    if (await run(`document.querySelector(".who-fox") !== null`)) await tap(".who-fox");
    await must(`document.querySelector(".level:not([hidden])") !== null`);
    await wait(0.5);
    await tap(".level-way");
    await keep(`${what ?? "x"}-0-door`);
    await tap(".level-adult button", "The page for parents");
    await must(`document.querySelector(".backup-gate") !== null`);
    if (what !== undefined) await keep(`${what}-1-sum`);
    await solve();
    await must(`document.querySelector(".parents-boxes") !== null`);
    await tap(".parents button", "Back up");
    await must(`document.querySelector(".backup-both") !== null`);
    await wait(0.8);
    if (what !== undefined) await keep(`${what}-2-main`);
  }
  async function solve() {
    const answer = await run(`(() => { const [a, b] = document.querySelector(".backup-gate").textContent.match(/\\d+/g); return a * b; })()`);
    await tap(".backup-gate input");
    await write(String(answer));
    await tap(".backup-gate button", "Go on");
  }
  /** The file which came. */
  async function download(button = "Save the file") {
    await tap(".backup button", button);
    for (let i = 0; i < 100; i++) {
      const file = readdirSync(downloads).find((one) => /^piano-fox.*json$/.test(one));
      if (file !== undefined) {
        // NOTE: Here, Chrome writes the next one of this day over it, instead of adding a number to its name.
        const own = mkdtempSync(join(work, "file-"));
        renameSync(join(downloads, file), join(own, file));
        return join(own, file);
      }
      await wait(0.1);
    }
    throw new Error("Nothing was downloaded.");
  }
  /** As by the picker of the system, which opens at the tap. */
  async function choose(file) {
    await send("DOM.enable", {});
    const { root } = await send("DOM.getDocument", {});
    const { nodeId } = await send("DOM.querySelector", { nodeId: root.nodeId, selector: '.backup input[type="file"]' });
    await send("DOM.setFileInputFiles", { files: [file], nodeId });
    await wait(1);
  }
  const text = () => run(`[...document.querySelectorAll(".backup")].at(-1)?.innerText ?? ""`);
  const stored = async () => (await run(`localStorage.getItem("piano-fox")`)) ?? "";
  const children = async () => JSON.parse((await stored()) || `{"sessions":[]}`).sessions;
  const end = async () => {
    const problems = await run("problems");
    tell(problems.length === 0, `no errors in the page of device ${number}: ${problems.join("; ")}`);
    await page.close();
  };
  return { run, use, must, keep, tap, write, open, toBackup, solve, download, choose, text, stored, children, end };
}

const DAY = "2026-12-28";
const HOUR = 3600 * 1000;
const day = (names) => Object.fromEntries(names.map((name) => [name, DAY]));
const level = (done, more = {}) => ({ "1-01": { stars: {}, done: day(done), begun: {}, ...more } });
const onStones = (open) => ({ eye: { game: "stones", on: DAY, state: { rules: { rounds: { open, helped: [0, 1, 0, 0, 0], keys: [false, false, false, false, false], offer: false } }, progress: { won: 5 - open.length, of: 5 } } } });
const now = Date.now();
const ANA = { id: "mjr2k1x0-ana111", created: now - 90 * HOUR, updated: now - 26 * HOUR, played: now - 26 * HOUR, name: "Ana", coat: { fur: "night", scarf: "pink" }, time: { share: 0.2, wider: 1.5, strikes: { piano: [{ late: 0.1, beat: 0.5 }] }, device: { microphone: 0.2, output: 0.1 } }, levels: level(["listen", "ear"], { begun: onStones([3, 4]) }) };
const IVO = { id: "mjr2k1x1-ivo222", created: now - 80 * HOUR, updated: now - 2 * HOUR, played: now - 2 * HOUR, levels: level(["listen", "ear", "eye", "beat", "phrases", "concert"], { stars: { notes: DAY, beat: DAY } }) };
/** Of another device: its first child, with the painted fox, too. */
const EVA = { id: "mjr2k1x2-eva333", created: now - 70 * HOUR, updated: now - 5 * HOUR, played: now - 5 * HOUR, name: "Ana", levels: level(["listen"]) };
/** What belongs to the child, and goes into the file. */
const portable = ({ time: { share, wider } = {}, ...child }) => ({ ...child, ...(share === undefined ? {} : { time: { share, wider } }) });
const same = (one, other) => isDeepStrictEqual(one, other);

async function move() {
  const first = await openDevice(values.device ?? "tablet", 0);
  const second = await openDevice(values.other, 1);
  await first.open([ANA, IVO]);
  await first.toBackup("move-from");
  const file = await first.download();
  await first.keep("move-from-3-saved");
  const name = file.split("/").at(-1);
  tell(/^piano-fox-\d{4}-\d\d-\d\d\.json$/.test(name) && /Downloads/.test(await first.text()), `downloaded as ${name}, ${readFileSync(file).length} bytes`);
  tell(!/strikes|microphone/.test(readFileSync(file, "utf8")), "nothing of the device is in it");

  await second.open([]);
  await second.toBackup("move-to");
  tell(/nothing to back up/.test(await second.text()), "a new device has nothing to back up");
  await second.choose(file);
  await wait(1);
  await second.keep("move-to-3-look");
  tell((await second.children()).every(({ played }) => played === undefined) && /Will be added/.test(await second.text()) && !/replace all/.test(await second.text()), "it shows what is in the file, and nothing has changed yet");
  await second.tap(".backup button", "Add to this device");
  await wait(0.6);
  await second.keep("move-to-4-done");
  tell(same(await second.children(), [ANA, IVO].map(portable)), "both children have come, with all they had");
  await second.tap(".backup button", "To the game");
  await second.must(`document.querySelectorAll(".who-fox:not(.who-new)").length === 2`);
  await second.keep("move-to-5-who");
  await second.tap(`.who-fox[data-id="${ANA.id}"]`);
  await second.must(`document.querySelector(".level:not([hidden])") !== null`);
  await wait(1.5);
  await second.keep("move-to-6-level");
  const next = await second.run(`document.querySelector('.level-stop[data-state="next"]').dataset.name`);
  const ring = await second.run(`document.querySelector('.level-stop[data-state="next"] .level-ring circle')?.getAttribute("stroke-dasharray")`);
  tell(next === "eye" && ring === "60.0 100", `Ana goes on at ${next}, with ${ring} of the ring`);
  await second.open();
  tell(same((await second.children()).map(({ id }) => id), [ANA.id, IVO.id]), "opened anew, they are still there");

  // -------------------------------- both play on, and each gets the file of the other
  const further = { ...ANA, updated: now - HOUR, played: now - HOUR, levels: level(["listen", "ear", "eye"]) };
  await first.open([further, IVO]);
  const played = { ...portable(IVO), updated: now, played: now, levels: level(["listen", "ear", "eye", "beat", "phrases", "concert"], { stars: { notes: DAY, beat: DAY, heart: "2026-12-29" } }) };
  await second.open([portable(ANA), played, { ...EVA, coat: { fur: "gold", scarf: "red" } }]);
  await first.toBackup();
  await second.toBackup();
  const [one, other] = [await first.download(), await second.download()];
  await first.choose(other);
  await wait(1);
  await first.keep("both-look");
  await first.tap(".backup button", "Add to this device");
  await second.choose(one);
  await second.tap(".backup button", "Add to this device");
  await wait(0.5);
  const [a, b] = [await first.children(), await second.children()];
  tell(same(a.map(portable), b.map(portable)) && a.length === 3, "both devices have the same three children then");
  tell(a[0].levels["1-01"].done.eye === DAY && a[1].levels["1-01"].stars.heart === "2026-12-29", "what was won on either side is there");
  tell(same(a[0].time, ANA.time), "the first device still knows its own delay");
  await first.tap(".backup button", "To the game");
  await first.must(`document.querySelectorAll(".who-fox:not(.who-new)").length === 3`);
  await first.keep("both-who");
  await first.toBackup();
  const before = await first.stored();
  await first.choose(other);
  tell(/on this device already/.test(await first.text()) && !/Add to this device/.test(await first.text()), "the same file once more would change nothing, and it says so");
  await first.keep("both-again");
  tell((await first.stored()) === before, "and nothing has changed");

  // -------------------------------- the first child of each device has the painted fox
  await first.open([ANA, IVO]);
  await second.open([EVA]);
  await second.toBackup();
  const painted = await second.download();
  await first.toBackup();
  await first.choose(painted);
  await first.keep("twins-look");
  tell(/has the same fox/.test(await first.text()) && /called Ana, too/.test(await first.text()), "it tells of the same fox, and of the same name");
  await first.tap(".backup button", "Add to this device");
  const three = await first.children();
  tell(three.length === 3 && three[1].coat === undefined && three[2].id === EVA.id && three[2].coat !== undefined, `then the later one has another: ${JSON.stringify(three[2].coat)}`);
  await first.end();
  await second.end();
}

async function files() {
  const device = await openDevice(values.device ?? "tablet", 0);
  await device.open([ANA, IVO]);
  await device.toBackup();
  const file = await device.download();
  const good = readFileSync(file, "utf8");
  const make = (name, text) => {
    writeFileSync(join(work, name), text);
    return join(work, name);
  };

  // -------------------------------- files which are no good
  const before = await device.stored();
  const newer = JSON.stringify({ ...JSON.parse(good), version: 2 });
  for (const [name, text, answer] of [
    ["half.json", good.slice(0, 900), /damaged/], ["empty.json", "", /damaged/], ["song.json", '{"title":"x"}', /not a backup/], ["photo.png", Buffer.from([137, 80, 78, 71, 0, 255, 1]), /not a backup/],
    ["newer.json", newer, /newer version/], ["huge.json", " ".repeat(6e6), /too large/],
  ]) {
    await device.choose(make(name, text));
    const told = await device.run(`document.querySelector(".backup-trouble")?.textContent ?? ""`);
    tell(answer.test(told) && /Nothing was changed/.test(told) && (await device.stored()) === before, `${name}: "${told}"`);
    await device.keep(`files-${name.split(".")[0]}`);
  }

  // -------------------------------- a file which tries to do harm
  const evil = JSON.parse(good);
  const code = `<img src=x onerror="window.wasHurt=1">`;
  evil.sessions[0].name = code;
  evil.about = code;
  evil.sessions[1].levels[code] = { stars: {}, done: {}, begun: {} };
  evil.sessions.push({ ...evil.sessions[1], id: code, name: code }, { ...evil.sessions[1], id: "evil", name: "<b>Eve</b>", coat: { fur: code, scarf: "constructor" } });
  await device.choose(make("evil.json", JSON.stringify(evil).replace("{", `{"__proto__":{"isAdmin":true},`)));
  await device.keep("files-evil");
  tell(/<b>Eve<\/b>/.test(await device.text()) && /cannot be read/.test(await device.text()), "tags in a name are shown as they are written, and it says that a part is left out");
  await device.tap(".backup button", "Add to this device");
  await device.tap(".backup button", "To the game");
  await wait(1.5);
  tell(await device.run(`window.wasHurt === undefined && ({}).isAdmin === undefined && document.querySelector(".who b, .who img[src=x], .level b") === null`), "also on the screen of the children, nothing of it runs");
  await device.keep("files-evil-who");

  // -------------------------------- replacing
  await device.open([IVO, EVA]);
  await device.toBackup();
  await device.choose(file);
  await device.keep("files-look");
  await device.tap(".backup button", "Or replace all here");
  await wait(0.5);
  await device.keep("files-replace");
  const asked = await device.stored();
  tell(JSON.parse(asked).sessions.length === 2 && /Will be deleted from this device/.test(await device.text()), "replacing asks once more, and tells who is deleted");
  const saved = await device.download("First save");
  tell(JSON.parse(readFileSync(saved, "utf8")).sessions.length === 2, `there, one can save first: ${saved.split("/").at(-1)}`);
  await device.tap(".backup button", "Do not replace");
  tell((await device.stored()) === asked && /What is in the file/.test(await device.text()), "going back changes nothing");
  await device.tap(".backup button", "Or replace all here");
  await device.tap(".backup button", "Replace for good");
  tell(same(await device.children(), [ANA, IVO].map(portable)), "then the children of the file are there, and no others");
  await device.tap(".backup button", "To the game");
  await device.must(`document.querySelectorAll(".who-fox:not(.who-new)").length === 2`);
  tell(true, "and it asks who is playing");

  // -------------------------------- no child gets there
  await device.open([ANA]);
  await device.tap(".level-way");
  await device.tap(".level-adult button", "The page for parents");
  await device.tap(".backup-gate input");
  await device.write("12");
  await device.tap(".backup-gate button", "Go on");
  tell(await device.run(`document.querySelector(".parents-boxes") === null`), "without the sum, one gets no further");
  await device.tap(".backup-close");
  await device.must(`document.querySelector(".level:not([hidden])") !== null && document.querySelector(".backup") === null`);
  tell(true, "the button in the corner leads back to the game");
  await device.end();
}

/** Runs in the page: what is outside, or too small for a finger. */
function wrongIn() {
  const wrong = [];
  const place = [...document.querySelectorAll(".backup-place")].at(-1);
  if (place.scrollWidth > place.clientWidth) wrong.push(`wider than the screen by ${place.scrollWidth - place.clientWidth}`);
  for (const one of place.querySelectorAll("button, p, h2, h3, dd, li, .backup-box")) {
    const { left, right, width, height } = one.getBoundingClientRect();
    if (width === 0) continue;
    const name = one.textContent.slice(0, 20);
    if (left < 0 || right > innerWidth) wrong.push(`${name} outside`);
    if (one.tagName === "BUTTON" && height < 43) wrong.push(`${name} only ${Math.round(height)} high`);
    if (one.scrollWidth > one.clientWidth + 1 && one.clientWidth > 0) wrong.push(`${name} is cut off`);
  }
  const heading = document.createRange();
  heading.selectNodeContents(place.querySelector("h2"));
  const [title, corner] = [heading, [...document.querySelectorAll(".backup-close")].at(-1)].map((one) => one.getBoundingClientRect());
  if (title.right > corner.left && title.top < corner.bottom) wrong.push("the title lies under the corner");
  return wrong;
}

async function look() {
  const device = await openDevice("computer", 0);
  const long = { ...EVA, name: "Maximilian-Alexander", coat: { fur: "gold", scarf: "green" } };
  await device.open([ANA, IVO, long]);
  await device.toBackup();
  const file = await device.download();
  for (const name of values.device === undefined ? Object.keys(DEVICES) : [values.device]) {
    await device.use(name);
    await device.open([{ ...ANA, levels: level(["listen"], { stars: { notes: DAY } }) }, { ...EVA, id: "other" }]);
    const found = [];
    const check = async (what) => {
      await wait(0.6);
      found.push(...(await device.run(`(${wrongIn})()`)).map((one) => `${what}: ${one}`));
      await device.keep(`look-${name}-${what}`);
    };
    await device.toBackup(`look-${name}`);
    await check("main");
    await device.choose(file);
    await check("file");
    await device.tap(".backup button", "Or replace all here");
    await check("replace");
    await device.tap(".backup button", "Do not replace");
    await device.tap(".backup button", "Add to this device");
    await check("done");
    tell(found.length === 0, `look, ${name}: ${found.join("; ") || "nothing outside, cut off or too small"}`);
  }
  await device.end();
}

try {
  if (isWanted("move")) await move();
  if (isWanted("files")) await files();
  if (isWanted("look")) await look();
} finally {
  if (existsSync(work)) rmSync(work, { recursive: true, force: true });
}
process.exit(failed > 0 ? 1 : 0);
