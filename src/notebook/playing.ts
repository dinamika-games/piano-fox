// A song from the notebook, to hear or to play, just as the child likes: nothing is judged, and nothing of it is kept. See docs/NOTEBOOK.md.

import { openGame } from "../game/gamepage.ts";
import type { GameKind } from "../game/game.ts";
import type { KeptGame } from "../game/keeping.ts";
import type { RulesChoice } from "../game/rules.ts";
import { watched } from "../game/watched.ts";
import { freely } from "../games/freely.ts";
import { listen } from "../games/listen.ts";
import { needsHello } from "../hello/hellopage.ts";
import { loadMidi } from "../input/midistore.ts";
import { suggestBreak } from "../map/breaks.ts";
import type { MainScreen } from "../map/mainscreen.ts";
import { worldBy } from "../map/worlds.ts";
import type { Song } from "../music/song.ts";
import { saveWay } from "../progress/way.ts";

/** Of the three times of "Listen", only the last one: at the tempo of the song, with the band. */
const WITH_BAND = { heard: 2 };

/** Of these two, each is about one song. */
type OneSong = Extract<RulesChoice, { kind: "listen" | "free"; song: Song }>;

export const hearSong = (screen: MainScreen, song: Song): void => play(screen, listen, { kind: "listen", song }, WITH_BAND);

/** First "Hello, piano!", if it is needed. */
export function playSong(screen: MainScreen, song: Song): void {
  const start = () => play(screen, freely, { kind: "free", song });
  if (screen.way() === "keys" || loadMidi(screen.storage) !== undefined || !needsHello("piano", screen.store.session.id)) return start();
  screen.sayHello("piano", () => {
    if (screen.way() === "claps") screen.uncover();
    else start();
  });
}

function play(screen: MainScreen, game: GameKind, rules: OneSong, begun?: KeptGame["rules"]): void {
  const { store, storage, sitting } = screen;
  screen.cover();
  const way = screen.way();
  saveWay(storage, way);
  const { id, coat, time } = store.session;
  openGame(document.body, {
    game: sitting.timed(watched(game), id),
    rules,
    // Where the song comes from.
    landscape: worldBy(rules.song.written.world).landscape,
    fingers: true,
    listens: way !== "keys",
    midi: way === "piano",
    child: id,
    coat,
    kept: { time, rules: begun },
    closes: true,
    onAgain: () => play(screen, game, rules, begun),
    onWay: (by) => screen.changeWay(by, false),
    onClose() {
      screen.uncover();
      suggestBreak(screen);
    },
  });
}
