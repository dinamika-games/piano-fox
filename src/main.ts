// The entry of the page, `index.html`: what a child opens. So far there is one level; the choice of the child, the map of the
// worlds and the next levels come later (TODO.md, step 2).

import { watchGames } from "./game/watched.ts";
import { openLevel } from "./level/levelpage.ts";
import "./style.css";

// For the tools, see `tools/game/level.mjs`.
if (new URLSearchParams(location.search).has("watch")) watchGames();
openLevel(document.querySelector<HTMLElement>("#app")!, { world: 1, level: 1 });
