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
  const kind = new Intl.PluralRules(currentLanguage().lang).select(count);
  return fill(forms[kind] ?? forms.other, { ...values, count });
}
