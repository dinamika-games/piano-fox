// The language of this page, and its texts. NOTE: It is chosen once, before anything is imported which reads `../texts.ts`, as those modules take
// their texts when they are loaded: `main.ts` and `developers.ts` do so, and `test/english.ts` for the tests. For another one, the page is loaded
// anew. Knows no browser.

import type { Stories } from "../stories/names.ts";
import type { Language } from "./languages.ts";

/** English is the original, so it tells which texts there are. */
export type Texts = Omit<typeof import("../texts/en.ts").default, "stories"> & {
  /** Not every language has them yet. */
  readonly stories?: Stories;
};

let current: { readonly language: Language; readonly texts: Texts } | undefined;

export function setLanguage(language: Language, texts: Texts): void {
  if (current !== undefined && current.language !== language) throw new Error("The language is chosen only once, and then the page is loaded anew.");
  current = { language, texts };
}

function chosen() {
  if (current === undefined) throw new Error("No language is chosen yet: see docs/LANGUAGES.md, “How it is loaded”.");
  return current;
}

export const currentTexts = (): Texts => chosen().texts;
export const currentLanguage = (): Language => chosen().language;
