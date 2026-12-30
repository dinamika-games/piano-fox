// Builds the page with made-up texts for all languages which have none yet, in a folder outside of the repository: so the choice of the language, other
// letters and the direction from right to left can be tried before anybody has translated a word. For languages.mjs.

import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "vite";
import { load } from "../tuning/network.mjs";

const ROOT = fileURLToPath(new URL("../..", import.meta.url));
/** Letters of each script, and by how much its texts are longer than English ones; `isDense`: no spaces, and one sign for some letters. */
const LETTERS = {
  ar: { from: "ابتثجحخدذرزسشصضطظعغفقكلمنهوي", longer: 1 },
  hi: { from: ["का", "रि", "ती", "मु", "नू", "से", "पै", "लो", "हौ", "ज़ं", "क्ष", "त्र"], longer: 0.6 },
  zh: { from: "的一是在不了有和人这中大为上个国我以要他时来用们生到作地于出就分对成会可主发年动", isDense: true },
  ja: { from: "あいうえおかきくけこさしすせそたちつてとなにぬねのはひふへほまみむめもカラスノコネ", isDense: true },
  ko: { from: "가나다라마바사아자차카타파하고노도로모보소오조초코토포호", longer: 0.5 },
  pl: { from: "aąbcćdeęfghijklłmnńoóprsśtuwyzźż", longer: 1.25 },
  tr: { from: "abcçdefgğhıijklmnoöprsştuüvyz", longer: 1.15 },
  other: { from: "aäbcdeéfghiklmnoöprsßtuüvwz", longer: 1.3 },
};
/** What must stay: the gaps, signs and marks. */
const KEPT = /(\{\w+\}|(?:(?!\{\w)[^\p{L}\p{M}])+)/u;

let seed = 1;
const draw = () => (seed = (seed * 48271) % 2147483647) / 2147483647;

export function standIn(texts, code) {
  const { from, longer = 1, isDense = false } = LETTERS[code] ?? LETTERS.other;
  const letters = [...from];
  const word = (length) => Array.from({ length }, () => letters[Math.floor(draw() * letters.length)]).join("");
  const tell = (text, most = Infinity) => {
    const count = text.split(KEPT).length;
    const longerHere = Math.min(longer, most / text.length);
    return text.split(KEPT).map((part, i) => {
      if (i % 2 === 1) return isDense && part === " " && i > 1 ? "" : part;
      return part === "" ? "" : word(Math.max(1, isDense ? Math.min(Math.round(part.length / 2.6), Math.floor(most / 2 / Math.ceil(count / 2))) : Math.floor(part.length * longerHere)));
    }).join("");
  };
  const forms = new Set(["zero", "one", "two", "few", "many", "other"]);
  const kinds = new Intl.PluralRules({ bcs: "sh-Latn" }[code] ?? code).resolvedOptions().pluralCategories;
  const change = (one, most) => {
    if (typeof one === "string") return tell(one, most);
    if (typeof one !== "object" || one === null) return one;
    if (Array.isArray(one)) return one.map((each) => change(each, most));
    if ("other" in one && Object.keys(one).every((key) => forms.has(key))) return Object.fromEntries(kinds.map((kind) => [kind, tell(one.other)]));
    return Object.fromEntries(Object.entries(one).map(([key, value]) => [key, change(value, key === "says" ? 26 : key === "names" ? 17 : most)]));
  };
  return { ...change(texts), hasVoice: false, notes: texts.notes };
}

/** A copy of all which is needed to build the page. */
function copyPage() {
  const folder = mkdtempSync(join(tmpdir(), "piano-fox-standins-"));
  for (const name of readdirSync(ROOT).filter((one) => /\.(html|json|ts)$/.test(one))) cpSync(join(ROOT, name), join(folder, name));
  cpSync(join(ROOT, "src"), join(folder, "src"), { recursive: true });
  mkdirSync(join(folder, "tools"));
  for (const name of ["public", "songs", "node_modules", "tools/offline"]) symlinkSync(join(ROOT, name), join(folder, name));
  return folder;
}
const buildIn = (folder) => build({ root: folder, configFile: join(folder, "vite.config.ts"), logLevel: "error" });

/** With a stand-in for each game which is planned but not written yet: the first one of its sublevel, under its name. For map.mjs. */
export async function buildGames() {
  const folder = copyPage();
  const { GAME_NAMES, PLAN } = await load("src/progress/plan.ts");
  const offers = join(folder, "src/level/offers");
  for (const name of GAME_NAMES) {
    const own = GAME_NAMES.find((one) => PLAN[one].in === (PLAN[name].in === "extra" ? "phrases" : PLAN[name].in));
    if (!existsSync(join(offers, `${name}.ts`))) cpSync(join(offers, `${own}.ts`), join(offers, `${name}.ts`));
  }
  await buildIn(folder);
  return folder;
}

/** Returns the folder, with its `dist/`. Whoever asks for it deletes it. */
export async function buildStandIns() {
  const folder = copyPage();
  const english = (await load("src/texts/en.ts")).default;
  const { LANGUAGES } = await load("src/language/languages.ts");
  for (const { code } of LANGUAGES) {
    const file = join(folder, "src/texts", `${code}.ts`);
    if (!existsSync(file)) writeFileSync(file, `export default ${JSON.stringify(standIn(english, code), null, 2)};\n`);
  }
  await buildIn(folder);
  return { folder, codes: LANGUAGES.map(({ code }) => code) };
}
