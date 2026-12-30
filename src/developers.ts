// The entry of all pages for the developers: which one, `data-page` tells in their HTML. They are in English. For a look at a game in another
// language: `games.html?language=de`; the page itself stays English, as its texts are in `developertexts.ts`.

import { languageToOpen } from "./language/keeping.ts";
import { languageOf } from "./language/languages.ts";
import { OFFERED, loadLanguage } from "./language/load.ts";
import "./language/letters.css";

const PAGES = {
  beat: () => import("./beat.ts"),
  fox: () => import("./fox.ts"),
  games: () => import("./gamespage.ts"),
  notes: () => import("./notes.ts"),
  record: () => import("./record.ts"),
  sounds: () => import("./sounds.ts"),
  test: () => import("./testpage.ts"),
} as const;

const page = PAGES[document.documentElement.dataset.page as keyof typeof PAGES];
const nothing = { getItem: () => null, setItem() {}, removeItem() {} };
void loadLanguage(languageToOpen(OFFERED, nothing, location.search) ?? languageOf("en")!).then(page);
