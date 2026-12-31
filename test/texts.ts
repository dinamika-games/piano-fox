// What is wrong with the texts of a language, beside the English ones: whatever a program can see. Whether they are good, only a reader can tell.

import type { Texts } from "../src/language/current.ts";
import type { Language } from "../src/language/languages.ts";
import ENGLISH from "../src/texts/en.ts";

/**
 * Signs which mean the same everywhere, and which the English text has, too. NOTE: Not "♯", which belongs to the name of a key, as "C♯" is "Cis" in German:
 * older versions of Unicode, as in Node 22.12, count it among the pictures.
 */
const SIGNS = /(?!♯)\p{Extended_Pictographic}|[↻✓⋮]/gu;
const KINDS = new Set(["zero", "one", "two", "few", "many", "other"]);
/** In letters; a sign of Chinese, Japanese or Korean is as wide as two. */
const WIDEST_PHRASE = 26;
const WIDEST_NAME = 17;
/** An English text of so many letters is hardly the same in another language. */
const LONG = 25;

/** A text which names a button, a title or a phrase of the game: the words have to be the same, or nobody finds it. */
const NAMED: readonly [text: string, names: string][] = [
  ["hello.confirm.question", "hello.choices.go on"],
  ["hello.midi.steps.1", "hello.choices.again"],
  ["hello.midi.question", "hello.choices.again"],
  ["home.steps.open", "level.adult.parents"],
  ["home.steps.open", "parents.game.backup"],
  ["backup.inFile", "level.adult.parents"],
  ["backup.inFile", "backup.title"],
  ["parents.rhythm.what", "says.early"],
  ["parents.rhythm.what", "says.late"],
];

const letters = new Intl.Segmenter("en", { granularity: "grapheme" });
export const widthOf = (text: string): number =>
  [...letters.segment(text)].reduce((sum, { segment }) => sum + (/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}\u3000-\u303f\uff01-\uff60]/u.test(segment) ? 2 : 1), 0);
const gapsIn = (text: string) => [...new Set(text.match(/\{\w+\}/g) ?? [])].sort();
const isCounted = (texts: object) => "other" in texts && Object.keys(texts).every((key) => KINDS.has(key)) && !Array.isArray(texts);

export function faultsOf(texts: Texts, { code, lang }: Pick<Language, "code" | "lang">): string[] {
  const faults: string[] = [];
  const isEnglish = code === "en";

  function compareText(at: string, english: string, text: string): void {
    if (gapsIn(text).join() !== gapsIn(english).join()) faults.push(`${at}: has ${gapsIn(text).join(" ") || "no gaps"} instead of ${gapsIn(english).join(" ") || "none"}`);
    if ((text.match(SIGNS) ?? []).join() !== (english.match(SIGNS) ?? []).join()) faults.push(`${at}: has other signs than "${english}"`);
    if (text !== text.trim() || text === "") faults.push(`${at}: is empty, or has a space at its edge`);
    if (!isEnglish && text === english && english.length >= LONG) faults.push(`${at}: is not translated`);
  }

  function compareCounted(at: string, english: Record<string, string>, forms: Record<string, unknown>): void {
    const rules = new Intl.PluralRules(lang);
    const needed = new Set(Array.from({ length: 200 }, (_, count) => rules.select(count)));
    for (const kind of [...needed, "other"]) if (typeof forms[kind] !== "string") faults.push(`${at}.${kind}: is missing, as for ${Array.from({ length: 200 }, (_, count) => count).find((count) => rules.select(count) === kind)}`);
    for (const [kind, text] of Object.entries(forms)) {
      if (!rules.resolvedOptions().pluralCategories.includes(kind as Intl.LDMLPluralRule)) faults.push(`${at}.${kind}: this language has no such form`);
      if (typeof text !== "string") continue;
      // "A day ago" needs no number, but only where the form is for one number alone.
      const isForOne = ["zero", "one", "two"].includes(kind);
      if (isForOne && !text.includes("{count}")) compareText(`${at}.${kind}`, english.other.replace("{count}", "").trim(), text);
      else compareText(`${at}.${kind}`, english.other, text);
    }
  }

  function compare(at: string, english: unknown, own: unknown): void {
    if (typeof english !== "object" || english === null) {
      if (typeof own !== typeof english) faults.push(`${at}: ${own === undefined ? "is missing" : "is of another kind"}`);
      else if (typeof english === "string") compareText(at, english, own as string);
      return;
    }
    if (typeof own !== "object" || own === null || Array.isArray(own) !== Array.isArray(english)) return void faults.push(`${at}: ${own === undefined ? "is missing" : "is of another kind"}`);
    if (isCounted(english)) return compareCounted(at, english as Record<string, string>, own as Record<string, unknown>);
    for (const key of new Set([...Object.keys(english), ...Object.keys(own)])) {
      const path = at === "" ? key : `${at}.${key}`;
      // A language may have no stories yet, but not only some of them.
      if (path === "stories" && !(key in own)) continue;
      if (!(key in english)) faults.push(`${path}: is not in English`);
      else compare(path, (english as Record<string, unknown>)[key], (own as Record<string, unknown>)[key]);
    }
  }
  compare("", ENGLISH, texts);

  const textAt = (path: string) => path.split(".").reduce<unknown>((one, key) => (one as Record<string, unknown> | undefined)?.[key], texts);
  for (const [at, name] of NAMED) {
    const [text, named] = [textAt(at), textAt(name)];
    // Without the sign before it, and the dots after it.
    const words = typeof named === "string" ? named.replace(SIGNS, "").replace(/^\P{L}+|\s*…$/gu, "") : "";
    if (typeof text === "string" && !text.includes(words)) faults.push(`${at}: names ${name}, but not as "${words}"`);
  }

  for (const [name, text] of Object.entries(texts.says ?? {})) {
    // French has a space before "!", which is no word.
    if (text.split(/\s+/).filter((word) => /\p{L}/u.test(word)).length > 4) faults.push(`says.${name}: more than four words`);
    if (widthOf(text) > WIDEST_PHRASE) faults.push(`says.${name}: too long for the screen of a phone (${widthOf(text)} letters, at most ${WIDEST_PHRASE})`);
  }
  for (const [level, story] of Object.entries(texts.stories ?? {})) {
    for (const [moment, text] of Object.entries(story)) if (text.split(/\s+/).filter((word) => /\p{L}/u.test(word)).length > 6) faults.push(`stories.${level}.${moment}: more than six words`);
  }
  for (const [name, text] of Object.entries(texts.level?.names ?? {})) if (widthOf(text) > WIDEST_NAME) faults.push(`level.names.${name}: too long to stand below its picture (${widthOf(text)} letters, at most ${WIDEST_NAME})`);
  if (new Set(texts.notes).size !== 12) faults.push("notes: two keys have the same name");
  for (const name of texts.notes ?? []) if (widthOf(name) > 5) faults.push(`notes: "${name}" is too long for the corner`);
  return faults;
}
