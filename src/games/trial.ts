// The plainest game there can be, to try out the frame: the fox stands on the note to be played, and jumps on. It is
// none of the real games, but an example of how to write one: docs/GAMES.md.

import type { GameKind } from "../game/game.ts";
import type { Stage } from "../game/stage.ts";

/** Which notes of a passage without a song lie where on the grass. */
const across = (index: number, count: number) => ({ across: (index + 1) / (count + 1) });

export const trial = (rules: GameKind["rules"]): GameKind => ({
  rules,
  make({ fox }: Stage) {
    let spots: { across: number }[] = [];
    return {
      begin({ passage: { notes } }) {
        spots = notes.map((note) => across(note.index, notes.length));
        if (notes.length === 0) fox.jumpTo({ across: 0.5 });
      },
      hear(event) {
        if (event.what === "sounds" && event.passage.notes.some(({ notes }) => notes.length > 0)) fox.jumpAlong(event.passage, event.beat);
        if (event.what === "ask") fox.jumpTo(event.note.notes.length > 0 ? event.note : spots[event.note.index], event.due);
        if (event.what === "verdict" && event.how === "mistake") fox.act("stumble");
        if (event.what === "played") fox.act("cheer");
      },
      over(change) {
        if (change === "phrase won" || change === "won" || change === "all won") return fox.act("cheer");
        // The stumbling of the last mistake is still to be seen.
        return change === "same again" || change === "more help" || change === "offer" ? 1.5 : 0.8;
      },
    };
  },
});
