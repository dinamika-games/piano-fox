// Before each test file: the game speaks English. For the other languages, `languages.test.ts` reads their files directly.

import { setLanguage } from "../src/language/current.ts";
import { languageOf } from "../src/language/languages.ts";
import texts from "../src/texts/en.ts";

setLanguage(languageOf("en")!, texts);
