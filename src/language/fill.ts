// Puts values into a text. Knows no browser.

import { currentLanguage } from "./current.ts";

/** A text with a number in it: one form for each kind of number which its language tells apart, e.g., Polish "one", "few" and "many". `{count}` is the number. */
export type Counted = Readonly<Partial<Record<Intl.LDMLPluralRule, string>> & { other: string }>;

/** For `en.ts`, so that other languages may have other forms than English. */
export const counted = (forms: Counted): Counted => forms;

// NOTE: From right to left, a name or a number in other letters would pull the signs beside it to its other side. These two, which nobody sees, keep it
// apart (Unicode Bidirectional Algorithm, "isolates").
const [APART, TOGETHER] = ["\u2068", "\u2069"];

/** Puts the values into the `{…}` of a text. */
export function fill(text: string, values: Readonly<Record<string, string | number>>): string {
  const isApart = currentLanguage().direction === "rtl";
  return text.replace(/\{(\w+)\}/g, (whole, name: string) => {
    const value = values[name];
    if (value === undefined) return whole;
    return isApart ? `${APART}${value}${TOGETHER}` : String(value);
  });
}

/** Takes the form for this number, and puts it in. */
export function fillCounted(forms: Counted, count: number, values: Readonly<Record<string, string | number>> = {}): string {
  const { lang } = currentLanguage();
  const kind = Intl.PluralRules.supportedLocalesOf(lang).length > 0 ? new Intl.PluralRules(lang).select(count) : count === 1 ? "one" : "other";
  return fill(forms[kind] ?? forms.other, { ...values, count });
}

/** Whole sentences one after the other. After the full stop of Chinese and Japanese, there is no space. */
export const inARow = (...sentences: readonly string[]): string => sentences.reduce((before, next) => (/[。！？]$/.test(before) ? before + next : `${before} ${next}`));

/** The full stop, if the text comes without one. */
export function withStop(text: string): string {
  if (/[.。।!?！？]$/.test(text)) return text;
  const { code } = currentLanguage();
  return text + (code === "zh" || code === "ja" ? "。" : code === "hi" ? "।" : ".");
}

// NOTE: Chrome on a computer does not know Albanian, and would take the "and" and the months of the language of the computer. So a language which the
// browser does not know gets commas and numbers only.

/** "A, B and C". The Korean "and" of the browser is a word of offices. */
export function listOf(items: readonly string[]): string {
  const { code, lang } = currentLanguage();
  return code !== "ko" && Intl.ListFormat.supportedLocalesOf(lang).length > 0 ? new Intl.ListFormat(lang, { style: "long", type: "conjunction" }).format(items) : items.join(", ");
}

/** With the name of the month. */
export function dayOf(date: Date): string {
  const { lang } = currentLanguage();
  if (Intl.DateTimeFormat.supportedLocalesOf(lang).length > 0) return date.toLocaleDateString(lang, { dateStyle: "long" });
  return `${date.getDate()}.${date.getMonth() + 1}.${date.getFullYear()}`;
}
