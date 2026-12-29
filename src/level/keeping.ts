// What a game leaves behind in the level: where to go on, what is won, the stars. For `openGame`. Knows no browser, so the robot of
// the tests keeps all in the same way.

import type { Keeping, KeptGame } from "../game/keeping.ts";
import { type Day, starsAfter } from "../game/stars.ts";
import { goesOnAt, type ProgressStore } from "../progress/store.ts";
import type { GameName, SublevelName } from "../progress/sublevels.ts";

/** `level`: by `nameOfLevel`. */
export function keepingOf(store: ProgressStore, level: string, one: SublevelName, game: GameName, today: () => Day): Required<Keeping> & { kept: KeptGame } {
  const before = store.level(level);
  const state = goesOnAt(before, one, game, today());
  // NOTE: Only as long as it goes on there. A concert which begins anew on another day is not won yet, though the last one was, and its band
  // never played; or its place would be lost on each further day.
  let isWon = state !== undefined && before.begun[one]?.isWon === true;
  return {
    kept: { ...state, time: store.session.time },
    keep({ time: learned, ...now }) {
      store.changeLevel(level, ({ begun }, session) => {
        session.time = learned;
        begun[one] = { ...(isWon ? { isWon } : {}), game, on: today(), state: now };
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
        if (one === "concert" && begun.concert !== undefined) begun.concert.isWon = isWon = true;
        else delete begun[one];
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
