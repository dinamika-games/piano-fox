// "Listen" (DESIGN.md, section 3): the fox runs through the whole song while the game plays it. The child listens, claps along or
// sings, just as it likes: nothing is judged, and the microphone is off. See docs/GAMES.md.

import { wantsLessMotion } from "../game/foxpictures.ts";
import type { GameKind } from "../game/game.ts";
import { LISTEN_TEXTS } from "../texts.ts";
import { FRIEND_COUNT, FRIEND_THINGS, Friends } from "./friends.ts";
import { runOver, theRun } from "./therun.ts";

export const listen: GameKind = {
  rules: "listen",
  movements: ["run", "wobble", "listen"],
  large: { movements: [], things: FRIEND_THINGS },
  // The notes are as large as in the concert, and the friends get some room.
  room: theRun.room,
  upright: true,
  make(stage) {
    const run = runOver(stage, LISTEN_TEXTS);
    const friends = new Friends(stage, wantsLessMotion);
    return {
      ...run,
      begin(part) {
        run.begin?.(part);
        friends.rest();
        friends.stand("apart");
        // The first time, there is only the tune.
        friends.come((part.progress?.won ?? 0) === 0 ? 0 : FRIEND_COUNT);
      },
      hear(event) {
        run.hear?.(event);
        if (event.what === "sounds") friends.play(event.passage.notes, event.beat, event.band);
      },
      over(change, ending) {
        if (change === "all won") friends.beGlad();
        return run.over?.(change, ending);
      },
      placed() {
        run.placed?.();
        friends.place();
      },
      draw(moment) {
        run.draw?.(moment);
        friends.draw(moment.now);
      },
    };
  },
};
