// The entry of the page, `index.html`: what a child opens. First the language, as all else needs its texts; then the map
// of the worlds (docs/WORLDS.md).

import { bringBack, gameStorage, takeAlong } from "./hearing/pianostore.ts";
import { watchGames } from "./game/watched.ts";
import { ICONS } from "./game/icons.ts";
import { keepOffline, startNewest } from "./keep/offline.ts";
import { addressWithout, keepLanguage, languageToOpen } from "./language/keeping.ts";
import { openLanguages } from "./language/languagepage.ts";
import type { Language } from "./language/languages.ts";
import { loadLanguage, OFFERED } from "./language/load.ts";
import { browserMirror, mirrored, recover } from "./progress/mirror.ts";
import { followTurning } from "./turning.ts";
import "./style.css";
import "./language/letters.css";

followTurning();

// For the tools, see `tools/game/level.mjs`.
if (new URLSearchParams(location.search).has("watch")) watchGames();
bringBack(history.state?.taken);
const mirror = browserMirror();
const storage = mirrored(gameStorage(), mirror);
const loading = document.querySelector<HTMLElement>("#loading")!;

const ask = (now?: Language) => new Promise<Language | undefined>((onClose) => openLanguages(document.body, { offered: OFFERED, wanted: navigator.languages, now, onClose }));

async function open(): Promise<void> {
  await startNewest();
  // Only now, as it may load the page anew, and what was handed over is needed there again.
  if (history.state !== null) history.replaceState(null, "");
  // While the copy of the progress is read, which may take a moment.
  const recovered = recover(gameStorage(), mirror).catch((error: unknown) => console.error(error));
  let language = languageToOpen(OFFERED, storage, location.search);
  if (language === undefined) {
    language = (await ask())!;
    keepLanguage(storage, language);
  }
  const { waiting } = await loadLanguage(language);
  loading.append(waiting.game);
  const [{ openMainScreen }] = await Promise.all([import("./map/open.ts"), recovered]);
  loading.remove();
  openMainScreen(document.querySelector<HTMLElement>("#app")!, {
    storage,
    // E.g., `?level=2-03`, for the tools and for looking at a level.
    level: new URLSearchParams(location.search).get("level") ?? undefined,
    // With one language, there is nothing to choose.
    ...(OFFERED.length > 1 ? { chooseLanguage: () => change(language) } : {}),
  });
  void keepOffline(document.querySelector<HTMLElement>("#app > .level")!);
}

/** Resolves only if it stays. NOTE: Otherwise the page is loaded anew, as each part of it has taken its texts already. All which was won is stored at once. */
async function change(now: Language): Promise<void> {
  const chosen = await ask(now);
  if (chosen === undefined || chosen === now) return;
  keepLanguage(storage, chosen);
  // What the browser did not store goes along by the only way which is left then.
  history.replaceState({ taken: takeAlong() }, "", addressWithout(location.href));
  location.reload();
  return new Promise(() => {});
}

open().catch((error: unknown) => {
  console.error(error);
  // Most often there is no connection. The words may be missing just because of that.
  const again = document.createElement("button");
  again.innerHTML = ICONS.again;
  again.addEventListener("click", () => location.reload());
  loading.replaceChildren(again);
  document.body.append(loading);
});
