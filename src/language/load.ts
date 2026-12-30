// Loads the texts of one language, and only of this one. A language is offered as soon as its file is in `src/texts/`.

import { setLanguage, type Texts } from "./current.ts";
import { type Language, LANGUAGES } from "./languages.ts";

const files = import.meta.glob<Texts>("../texts/*.ts", { import: "default" });
const fileOf = ({ code }: Language) => files[`../texts/${code}.ts`];

export const OFFERED: readonly Language[] = LANGUAGES.filter((one) => fileOf(one) !== undefined);

/** To be called once, before anything is imported which reads the texts. */
export async function loadLanguage(language: Language): Promise<Texts> {
  const load = fileOf(language);
  if (load === undefined) throw new Error(`There are no texts for "${language.code}".`);
  const texts = await load();
  setLanguage(language, texts);
  document.documentElement.lang = language.lang;
  document.documentElement.dir = language.direction;
  return texts;
}
