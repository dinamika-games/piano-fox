// What a game leaves behind in the level: where to go on, what is won, the stars. For `openGame`. Knows no browser, so the robot of
// the tests keeps all in the same way.

import type { Keeping, KeptGame } from "../game/keeping.ts";
import { type Day, starsAfter } from "../game/stars.ts";
import { earlierPace, withPace } from "../progress/paces.ts";
import type { Song } from "../music/song.ts";
import { finishedIn, withFinished } from "../progress/phrases.ts";
import { type Begun, goesOnAt, placeOf, type ProgressStore } from "../progress/store.ts";
import { type GameName, type StopName, STOPS } from "../progress/sublevels.ts";

/** `level`: by `nameOfLevel`. `song`: that of the rules, if the phrases of the level are played in it; then it is kept how well each one went. */
export function keepingOf(store: ProgressStore, level: string, one: StopName, game: GameName, today: () => Day, song?: Song): Required<Keeping> & { kept: KeptGame } {
  const place = placeOf(one, game);
  const before = store.level(level);
  const state = goesOnAt(before, one, game, today());
  // NOTE: Only as long as it goes on there. A concert which begins anew on another day is not won yet, though the last one was, and its band
  // never played; or its place would be lost on each further day.
  let isWon = state !== undefined && before.begun[place]?.isWon === true;
  /** What we have read or written last. If there is something else, another tab has played on, and this page may be an old one. */
  let known = JSON.stringify(before.begun[place]);
  /** So many phrases were finished before, and are written down. */
  let finished = finishedIn(state?.rules).length;
  /** Whoever is further is right: an old page must not take back what was won in a newer one. */
  const isBehind = (theirs: Begun | undefined, wasDone: boolean, mine: KeptGame["progress"]) => {
    if (JSON.stringify(theirs) === known) return false;
    // It was won there.
    if (theirs === undefined) return wasDone;
    return (theirs.state.progress?.won ?? 0) > (mine?.won ?? 0);
  };
  return {
    kept: { ...state, time: store.session.time },
    songs: {
      get all() {
        return store.session.songs ?? [];
      },
      add: (song) => store.addSong(song),
    },
    paces: {
      earlier: (on) => earlierPace(store.session.levels, level, on, today()),
      add: (on, seconds) => store.changeLevel(level, (reached) => {
        reached.paces = withPace(reached.paces ?? [], { day: today(), on, seconds });
      }),
    },
    keep({ time: learned, ...now }) {
      store.changeLevel(level, (reached, session) => {
        const { begun, done } = reached;
        session.time = learned;
        if (isBehind(begun[place], done[one] !== undefined, now.progress)) return;
        const count = finishedIn(now.rules).length;
        if (song !== undefined && count > finished) reached.phrases = withFinished(reached.phrases ?? [], song.phrases, finished, now.rules, today());
        finished = count;
        begun[place] = { game, on: today(), ...(isWon ? { isWon } : {}), state: now };
        known = JSON.stringify(begun[place]);
      });
    },
    onWon(performance) {
      store.changeLevel(level, (reached) => {
        reached.stars = starsAfter(reached.stars, performance, today());
      });
    },
    onReached() {
      store.changeLevel(level, ({ done, begun }) => {
        done[one] ??= today();
        // Only the band still has to play, and it does so the next time.
        const mine = begun[place];
        if (one === "concert" && mine !== undefined) {
          const { state: won, ...rest } = mine;
          begun[place] = { ...rest, isWon: (isWon = true), state: won };
        } else delete begun[place];
        known = JSON.stringify(begun[place]);
      });
    },
  };
}

/** The game is over, or begins anew. */
export function forget(store: ProgressStore, level: string, one: StopName, game = STOPS.find(({ name }) => name === one)!.games[0]): void {
  store.changeLevel(level, ({ begun }) => {
    delete begun[placeOf(one, game)];
  });
}
