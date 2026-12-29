// Which game with which rules a sublevel opens, from the song of the level.

import type { GameKind } from "../game/game.ts";
import type { RulesChoice } from "../game/rules.ts";
import { concert } from "../games/concert.ts";
import { hideAndSeek } from "../games/hideandseek.ts";
import { hurdles } from "../games/hurdles.ts";
import { listen } from "../games/listen.ts";
import { steppingStones } from "../games/steppingstones.ts";
import { theRun } from "../games/therun.ts";
import { tonesToCall } from "../judge/drawncalls.ts";
import type { Song } from "../music/song.ts";
import type { GameName } from "../progress/sublevels.ts";

/** The calls of "Hide and seek", in beats a minute. */
const CALLS_TEMPO = 80;

/** NOTE: Reading and the ear take the tones of the song, and no others: in level 1, C, D and E. */
export function gameOf(name: GameName, song: Song): { game: GameKind; rules: RulesChoice } {
  const keys = song.phrases.flatMap(({ notes }) => notes.map(({ key }) => key));
  switch (name) {
    case "listen":
      return { game: listen, rules: { kind: "listen", song } };
    case "burrows": {
      const tones = tonesToCall(keys);
      return { game: hideAndSeek(tones), rules: { kind: "ear", drawn: { tones }, tempo: CALLS_TEMPO } };
    }
    case "stones":
      return { game: steppingStones, rules: { kind: "reading", drawn: { tones: [...new Set(keys)].sort((a, b) => a - b) } } };
    case "hurdles":
      return { game: hurdles, rules: { kind: "clapping", song } };
    case "run":
      return { game: theRun, rules: { kind: "song", song } };
    case "concert":
      return { game: concert(song.phrases.length), rules: { kind: "concert", song, encore: true } };
  }
}
