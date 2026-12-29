// The entry of the page, `index.html`: what a child opens. So far there is one level; the map of the worlds and the next levels come later (TODO.md, step 2).

import { watchGames } from "./game/watched.ts";
import { gameStorage } from "./hearing/pianostore.ts";
import { openLevel } from "./level/levelpage.ts";
import { browserMirror, mirrored, recover } from "./progress/mirror.ts";
import { followTurning } from "./turning.ts";
import "./style.css";

followTurning();

// For the tools, see `tools/game/level.mjs`.
if (new URLSearchParams(location.search).has("watch")) watchGames();
const mirror = browserMirror();
const storage = mirrored(gameStorage(), mirror);
void recover(gameStorage(), mirror)
  .catch((error: unknown) => console.error(error))
  .then(() => {
    document.querySelector("#loading")?.remove();
    openLevel(document.querySelector<HTMLElement>("#app")!, { world: 1, level: 1, storage });
  });
