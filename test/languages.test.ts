// The languages of the game (docs/LANGUAGES.md): their texts, which one is opened, and how texts are filled in.

import { existsSync, globSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { describe, expect, it, vi } from "vitest";
import type { DeviceStorage } from "../src/hearing/pianostore.ts";
import type { Texts } from "../src/language/current.ts";
import { addressWithout, keepLanguage, languageToOpen } from "../src/language/keeping.ts";
import { type Language, languageOf, LANGUAGES, ordered, preferred } from "../src/language/languages.ts";
import ENGLISH from "../src/texts/en.ts";
import { faultsOf, widthOf } from "./texts.ts";

const FILES = import.meta.glob<Texts>("../src/texts/*.ts", { import: "default" });
const codeOf = (file: string) => /([^/]+)\.ts$/.exec(file)![1];

// For one language alone: npx vitest run test/languages.test.ts -t "the texts of de"
describe.each(Object.keys(FILES).map((file) => [codeOf(file), file]))("the texts of %s", (code, file) => {
  it("belong to a language which can be chosen", () => {
    expect(languageOf(code), `${file}: it is not in LANGUAGES of src/language/languages.ts`).toBeDefined();
  });

  it("are all there, and fit", async () => {
    expect(faultsOf(await FILES[file](), languageOf(code)!)).toEqual([]);
  });

  it("tell rightly whether there is a voice", async () => {
    expect((await FILES[file]()).hasVoice).toBe(existsSync(new URL(`../public/voice/${code}/index.json`, import.meta.url)));
  });
});

/** All texts changed by `how`, as a made-up language. */
function changed(how: (text: string) => string, texts: unknown = ENGLISH): Texts {
  const change = (one: unknown): unknown => (typeof one === "string" ? how(one) : Array.isArray(one) ? one.map(change) : typeof one === "object" && one !== null ? Object.fromEntries(Object.entries(one).map(([key, value]) => [key, change(value)])) : one);
  return change(texts) as Texts;
}

describe("the check of the texts", () => {
  const GERMAN = languageOf("de")!;
  // Another letter in all words, as they are as long, and no gap is touched.
  const good = () => ({ ...changed((text) => text.replace(/(?<!\{)\b[a-zL](?=[a-z]+\b(?!\}))/g, "ö")), notes: [...ENGLISH.notes] });

  it("finds nothing in a whole translation", () => {
    expect(faultsOf(good(), GERMAN)).toEqual([]);
  });

  it.each<[string, (texts: Texts) => void, RegExp]>([
    ["a missing text", (texts) => void delete (texts.game as Partial<Texts["game"]>).pause, /^game\.pause: is missing$/],
    ["one too many", (texts) => void Object.assign(texts.game, { more: "x" }), /^game\.more: is not in English$/],
    ["a missing group", (texts) => void delete (texts as Partial<Texts>).beat, /^beat: is missing$/],
    ["a gap which was translated", (texts) => void (texts.backup.look.saved = "Vom {tag}"), /^backup\.look\.saved: has \{tag\} instead of \{day\}$/],
    ["a missing step", (texts) => void texts.hello.midi.steps.pop(), /^hello\.midi\.steps\.2: is missing$/],
    ["a missing sign", (texts) => void (texts.game.choices.break = "Pause"), /^game\.choices\.break: has other signs/],
    ["an empty text", (texts) => void (texts.game.pause = ""), /^game\.pause: is empty/],
    ["one which stayed English", (texts) => void (texts.home.after = ENGLISH.home.after), /^home\.after: is not translated$/],
    ["a long phrase", (texts) => void (texts.says.tap = "Tipp doch bitte jetzt mal auf das Bild!"), /^says\.tap: more than four words$/],
    ["a long name", (texts) => void (texts.level.names.stones = "Von Stein zu Stein über den Fluss"), /^level\.names\.stones: too long/],
    ["a button which is called otherwise where a text names it", (texts) => void (texts.hello.choices["go on"] = "▶ Weiter"), /^hello\.confirm\.question: names hello\.choices\.go on, but not as "Weiter"$/],
    ["a key without a name of its own", (texts) => void (texts.notes[1] = "C"), /^notes: two keys/],
  ])("finds %s", (_, spoil, fault) => {
    const texts = good();
    spoil(texts);
    expect(faultsOf(texts, GERMAN).join("\n")).toMatch(new RegExp(fault.source, "m"));
  });

  it("asks for all forms of numbers which the language has, and only for these", () => {
    const missing = (code: string) => faultsOf(good(), languageOf(code)!).filter((fault) => fault.startsWith("who.played.days")).map((fault) => fault.split(":")[0]);
    expect(missing("de")).toEqual([]);
    expect(missing("pl")).toEqual(["who.played.days.many", "who.played.days.few"]);
    expect(missing("bcs")).toEqual(["who.played.days.few"]);
    expect(missing("ar")).toEqual(["who.played.days.zero", "who.played.days.two", "who.played.days.few", "who.played.days.many"]);
    // "One" is not told apart there.
    expect(missing("ja")).toEqual(["who.played.days.one"]);
  });

  it("knows that some letters are wide", () => {
    expect(widthOf("Hello!")).toBe(6);
    expect(widthOf("こんにちは！")).toBe(12);
    // Signs which join the letter before them.
    expect(widthOf("हिन्दी")).toBeLessThan(5);
  });
});

describe("the list of languages", () => {
  it("has a valid tag for each, by which the browser knows its rules", () => {
    for (const { code, lang } of LANGUAGES) {
      expect(() => Intl.getCanonicalLocales(lang), code).not.toThrow();
      expect(Intl.PluralRules.supportedLocalesOf(lang), code).toHaveLength(1);
    }
    expect(new Set(LANGUAGES.map(({ code }) => code)).size).toBe(LANGUAGES.length);
    // Latin letters, and the forms for 1, 2 to 4, and 5.
    expect(new Intl.DateTimeFormat("sh-Latn", { month: "long" }).format(new Date(2026, 0, 1))).toMatch(/^[a-z]+$/);
    expect([1, 2, 5].map((count) => new Intl.PluralRules("sh-Latn").select(count))).toEqual(["one", "few", "other"]);
  });

  it("puts those of the browser first, and leaves the others where they are", () => {
    const codes = (languages: readonly Language[]) => languages.map(({ code }) => code);
    expect(codes(preferred(LANGUAGES, ["de-CH", "de", "hr-HR", "en-US", "nl"]))).toEqual(["de", "bcs", "en"]);
    expect(codes(ordered(LANGUAGES, ["sr-Latn-RS"])).slice(0, 4)).toEqual(["bcs", "en", "de", "fr"]);
    expect(codes(ordered(LANGUAGES, ["nl"]))).toEqual(codes(LANGUAGES));
    expect(codes(ordered([languageOf("en")!], ["de"]))).toEqual(["en"]);
  });
});

describe("which language is opened", () => {
  const [english, german] = [languageOf("en")!, languageOf("de")!];
  const storageOf = (all: Record<string, string> = {}): DeviceStorage => ({ getItem: (key) => all[key] ?? null, setItem: (key, value) => void (all[key] = value), removeItem: (key) => void delete all[key] });

  it("is asked once, as soon as there is more than one", () => {
    const storage = storageOf({ "piano-fox": "played before" });
    expect(languageToOpen([english], storage)).toBe(english);
    expect(languageToOpen([english, german], storage)).toBeUndefined();
    keepLanguage(storage, german);
    expect(languageToOpen([english, german], storage)).toBe(german);
  });

  it("is asked again if the one which was chosen is gone, or was never one", () => {
    for (const code of ["xx", "", "constructor"]) expect(languageToOpen([english, german], storageOf({ "piano-fox-language": code }))).toBeUndefined();
  });

  it("can stand in the address, and goes from there when another one is chosen", () => {
    const storage = storageOf({ "piano-fox-language": "en" });
    expect(languageToOpen([english, german], storage, "?watch&language=de")).toBe(german);
    expect(languageToOpen([english, german], storage, "?language=xx")).toBe(english);
    expect(addressWithout("https://example.org/fox/?language=de")).toBe("https://example.org/fox/");
  });
});

describe("what the browser does not store", () => {
  it("goes along when the page is loaded anew", async () => {
    const full = { getItem: () => null, setItem: () => { throw new Error("full"); }, removeItem() {} };
    const load = async () => {
      vi.resetModules();
      return import("../src/hearing/pianostore.ts");
    };
    const before = await load();
    expect(before.takeAlong()).toBeUndefined();
    const storage = before.gameStorage(full);
    storage.setItem("piano-fox", "stars");
    storage.protect("piano-fox-other");
    // As the history of the browser keeps it.
    const taken = structuredClone(before.takeAlong());

    const after = await load();
    expect(after.gameStorage(full).getItem("piano-fox")).toBeNull();
    after.bringBack(taken);
    expect(after.gameStorage(full).getItem("piano-fox")).toBe("stars");
    // What could not be read there is still not written over.
    const there: Record<string, string> = { "piano-fox-other": "damaged" };
    after.gameStorage({ ...full, getItem: (key) => there[key] ?? null, setItem: (key, value) => void (there[key] = value) }).setItem("piano-fox-other", "new");
    expect(there["piano-fox-other"]).toBe("damaged");
    after.bringBack(undefined);
  });
});

describe("a language other than English", () => {
  /** The modules of the game, loaded anew with this language. */
  async function open(code: string, texts: Texts) {
    vi.resetModules();
    const { setLanguage } = await import("../src/language/current.ts");
    setLanguage(languageOf(code)!, texts);
    return { texts: await import("../src/texts.ts"), sentences: await import("../src/voice/sentences.ts"), words: await import("../src/who/words.ts"), current: await import("../src/language/current.ts") };
  }
  const silent = { ...changed((text) => `ö${text}`), notes: [...ENGLISH.notes], hasVoice: false };

  it("shows its own words, and says none without a voice", async () => {
    const { texts, sentences } = await open("de", silent);
    expect(texts.LEVEL_TEXTS.says.go).toBe("öTap the picture!");
    expect(sentences.fileOf(texts.LEVEL_TEXTS.says.go)).toBeUndefined();
    expect(sentences.filesFor("level", "who")).toEqual([]);
    expect(sentences.filesForGame("ear")).toEqual([]);
  });

  it("has a file for each phrase with a voice, also if two of them are the same words", async () => {
    const { texts, sentences } = await open("de", { ...silent, hasVoice: true, says: { ...silent.says, bravo: silent.says.well } });
    expect(sentences.fileOf(texts.LEVEL_TEXTS.says.go)).toBe("tap");
    expect(sentences.fileOf(texts.CONCERT_TEXTS.won)).toBeDefined();
  });

  it("takes the form for the number", async () => {
    const days = { one: "{count} dzień temu", few: "{count} dni temu", many: "{count} dni temu!", other: "{count} dnia temu" };
    const { words } = await open("pl", { ...silent, who: { ...silent.who, played: { ...silent.who.played, days } } });
    const ago = (count: number) => words.lastPlayed(new Date(2026, 5, 30 - count, 12).getTime(), new Date(2026, 5, 30, 12).getTime());
    expect([2, 5, 22].map(ago)).toEqual(["2 dni temu", "5 dni temu!", "22 dni temu"]);
  });

  it("keeps names apart from right to left", async () => {
    const { texts } = await open("ar", silent);
    expect(texts.fill("{name}!", { name: "Ana" })).toBe("\u2068Ana\u2069!");
  });

  it("joins sentences, days and lists as is usual in it", async () => {
    const day = new Date(2026, 11, 30, 12);
    const joined = async (code: string) => {
      await open(code, silent);
      const { dayOf, inARow, listOf, withStop } = await import("../src/language/fill.ts");
      return [inARow(withStop("A"), "B"), inARow(withStop("A."), "B"), listOf(["do", "mi", "sol"]), dayOf(day)];
    };
    expect(await joined("de")).toEqual(["A. B", "A. B", "do, mi und sol", "30. Dezember 2026"]);
    expect((await joined("zh")).slice(0, 1)).toEqual(["A。B"]);
    expect((await joined("hi")).slice(0, 1)).toEqual(["A। B"]);
  });

  it("gets no English words from a browser which does not know it", async () => {
    const knows = [vi.spyOn(Intl.ListFormat, "supportedLocalesOf"), vi.spyOn(Intl.DateTimeFormat, "supportedLocalesOf"), vi.spyOn(Intl.PluralRules, "supportedLocalesOf")];
    for (const one of knows) one.mockReturnValue([]);
    try {
      await open("sq", silent);
      const { counted, dayOf, fillCounted, listOf } = await import("../src/language/fill.ts");
      expect(listOf(["do", "mi", "sol"])).toBe("do, mi, sol");
      expect(dayOf(new Date(2026, 11, 30, 12))).toBe("30.12.2026");
      expect([1, 2].map((count) => fillCounted(counted({ one: "{count} ditë", other: "{count} ditët" }), count))).toEqual(["1 ditë", "2 ditët"]);
    } finally {
      for (const one of knows) one.mockRestore();
    }
  });

  it("is chosen only once in a page, and before the texts are read", async () => {
    const { current } = await open("de", silent);
    expect(() => current.setLanguage(languageOf("fr")!, silent)).toThrow(/only once/);
    vi.resetModules();
    await expect(import("../src/texts.ts")).rejects.toThrow(/No language is chosen/);
  });
});

describe("the code of the game", () => {
  /** All what a file imports, also later. */
  function reached(from: string, isLater: boolean): Set<string> {
    const found = new Set<string>();
    const visit = (file: string): void => {
      if (found.has(file)) return;
      found.add(file);
      const code = readFileSync(file, "utf8");
      const now = [...code.matchAll(/^(?:import|export)\s(?!type\b)(?:[^;]*?from )?"(\.[^"]+\.ts)"/gm)];
      const later = isLater ? [...code.matchAll(/\bimport\("(\.[^"]+\.ts)"\)/g)] : [];
      for (const [, path] of [...now, ...later]) visit(resolve(dirname(file), path));
    };
    visit(resolve(from));
    return found;
  }

  it("reads no texts before the language is chosen", () => {
    for (const entry of ["src/main.ts", "src/developers.ts"]) {
      const files = [...reached(entry, false)];
      expect(files.length).toBeGreaterThan(4);
      expect(files.filter((file) => /src\/(?:texts\.ts|texts\/|developertexts\.ts)/.test(file)), entry).toEqual([]);
    }
  });

  it("has no texts of the pages for developers", () => {
    const files = reached("src/main.ts", true);
    expect(files.has(resolve("src/texts.ts"))).toBe(true);
    expect(files.has(resolve("src/developertexts.ts"))).toBe(false);
  });

  it("has all its texts in the files of the languages", () => {
    const words = globSync(join("src", "{level,map,notebook,who,hello,game,games,backup,keep,voice,parents}", "**", "*.ts")).flatMap((file) =>
      [...readFileSync(file, "utf8").matchAll(/(?:textContent = |"aria-label", |addTo\(\w+, "\w+", )"([^"]*\p{L}{2}[^"]*)"/gu)].map(([, text]) => `${file}: ${text}`));
    expect(words).toEqual([]);
  });
});
