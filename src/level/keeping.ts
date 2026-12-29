// What a game leaves behind in the level: where to go on, what is won, the stars. For `openGame`. Knows no browser, so the robot of
// the tests keeps all in the same way.

import type { Keeping, KeptGame } from "../game/keeping.ts";
import { type Day, starsAfter } from "../game/stars.ts";
import { type Begun, goesOnAt, type ProgressStore } from "../progress/store.ts";
import type { GameName, SublevelName } from "../progress/sublevels.ts";

/** `level`: by `nameOfLevel`. */
export function keepingOf(store: ProgressStore, level: string, one: SublevelName, game: GameName, today: () => Day): Required<Keeping> & { kept: KeptGame } {
  const before = store.level(level);
  const state = goesOnAt(before, one, game, today());
  // NOTE: Only as long as it goes on there. A concert which begins anew on another day is not won yet, though the last one was, and its band
  // never played; or its place would be lost on each further day.
  let isWon = state !== undefined && before.begun[one]?.isWon === true;
  /** What we have read or written last. If there is something else, another tab has played on, and this page may be an old one. */
  let known = JSON.stringify(before.begun[one]);
  /** Whoever is further is right: an old page must not take back what was won in a newer one. */
  const isBehind = (theirs: Begun | undefined, wasDone: boolean, mine: KeptGame["progress"]) => {
    if (JSON.stringify(theirs) === known) return false;
    // It was won there.
    if (theirs === undefined) return wasDone;
    return theirs.game === game && (theirs.state.progress?.won ?? 0) > (mine?.won ?? 0);
  };
  return {
    kept: { ...state, time: store.session.time },
    keep({ time: learned, ...now }) {
      store.changeLevel(level, ({ begun, done }, session) => {
        session.time = learned;
        if (isBehind(begun[one], done[one] !== undefined, now.progress)) return;
        begun[one] = { game, on: today(), ...(isWon ? { isWon } : {}), state: now };
        known = JSON.stringify(begun[one]);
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
        if (one === "concert" && begun.concert !== undefined) {
          const { state: won, ...rest } = begun.concert;
          begun.concert = { ...rest, isWon: (isWon = true), state: won };
        } else delete begun[one];
        known = JSON.stringify(begun[one]);
      });
    },
  };
}

/** The game is over, or begins anew. */
export function forget(store: ProgressStore, level: string, one: SublevelName): void {
  store.changeLevel(level, ({ begun }) => {
    delete begun[one];
  });
}
