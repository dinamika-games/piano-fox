// For the tools which play the games in a real browser (`tools/game/`): writes down what a game is told, in `gameEvents` of the window.

import type { Played } from "../input/played.ts";
import type { GameKind } from "./game.ts";

type Watching = Window & { gameEvents?: object[] };

/** From now on. `games.html` always does it, and the screen of the level only with `?watch` in its address. */
export function watchGames(): object[] {
  return ((window as Watching).gameEvents ??= []);
}

/** Each key and clap which the game hears, also what it does not count. */
export function watchPlayed(at: number, { what, seconds, certainty, source, isOverVoice }: Played): void {
  (window as Watching).gameEvents?.push({ at, event: "played", what, seconds, certainty, source, isOverVoice });
}

/** As it is, if nobody watches. */
export function watched(kind: GameKind): GameKind {
  const { gameEvents: events } = window as Watching;
  if (events === undefined) return kind;
  return {
    ...kind,
    make(stage) {
      const game = kind.make(stage);
      const note = (event: string, more = {}) => events.push({ at: stage.now, event, ...more });
      return {
        ...game,
        begin(part) {
          note("begin", { keys: part.passage.notes.map(({ keys }) => keys) });
          game.begin?.(part);
        },
        hear(event) {
          if (event.what === "sounds") note("sounds", { keys: event.passage.notes.map(({ keys }) => keys), why: event.why, end: Math.max(...event.passage.notes.map(({ start, length }) => event.beat.secondsAt(start + length))) });
          if (event.what === "ask") note("ask", { keys: event.note.keys, due: event.due });
          if (event.what === "verdict") note("verdict", { keys: event.note?.keys, how: event.how, result: event.verdict.result, time: event.time, why: event.verdict.doubt?.why, heard: event.verdict.played.map(({ what, seconds, certainty }) => `${what} at ${seconds.toFixed(2)} (${certainty.toFixed(2)})`) });
          game.hear?.(event);
        },
        over(change, ending) {
          note("over", { how: change });
          return game.over?.(change, ending);
        },
      };
    },
  };
}
