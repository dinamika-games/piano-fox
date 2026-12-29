// "The concert" (DESIGN.md, sections 3 and 4): the whole song on the piano, at its own tempo. It looks and is judged as "The run".
// With each finished phrase, which is a checkpoint, a friend comes to listen. In the end, they all play the song
// together as a band. Why not before: docs/GAMES.md, "The concert".

import { wantsLessMotion } from "../game/foxpictures.ts";
import type { GameKind } from "../game/game.ts";
import type { Part } from "../game/rules.ts";
import { CONCERT_TEXTS } from "../texts.ts";
import { FRIEND_COUNT, FRIEND_THINGS, Friends, friendsAfter, rowInFront } from "./friends.ts";
import { randomNumbers } from "./seed.ts";
import { runOver, theRun } from "./therun.ts";

/** In seconds: so long all are glad in the end. */
const GLAD = 7;
/** In seconds: the fox runs to the middle. */
const RUNS_IN = 1.1;
const PETALS = 72;

export const concert = (phrases: number): GameKind => ({
  ...theRun,
  rules: "concert",
  large: { movements: ["cheer"], things: FRIEND_THINGS },
  make(stage) {
    const run = runOver(stage, CONCERT_TEXTS, true);
    const friends = new Friends(stage, wantsLessMotion);
    let part: Part | undefined;
    /** The number of the phrase after the last answered note. */
    let next = 0;
    let cheersFrom = Infinity;
    /** The notes are over, and all of them stand in a row before the child. */
    function comeToTheFront(): void {
      const { now } = stage;
      stage.say(CONCERT_TEXTS.heard);
      stage.growFox(rowInFront(stage.size).size);
      const at = (across: number) => ({ find: () => ({ x: across * stage.size.width, y: rowInFront(stage.size).y }) });
      const middle = at(0.5);
      stage.fox.follow([
        { how: "appear", to: at(-0.2), from: now, until: now, still: middle },
        { how: "run", to: middle, from: now, until: now + RUNS_IN, still: middle },
      ]);
      cheersFrom = now + RUNS_IN;
      friends.stand("in front");
      friends.beGlad();
      stage.before.prepend(petals());
    }
    return {
      ...run,
      begin(one) {
        part = one;
        cheersFrom = Infinity;
        run.begin?.(one);
        friends.rest();
        friends.stand(one.do === "hear" ? "apart" : "aside");
        friends.come(one.do === "hear" ? FRIEND_COUNT : friendsAfter(one.phrase, phrases));
      },
      hear(event) {
        run.hear?.(event);
        if (event.what === "sounds" && part?.do === "hear") friends.play(event.passage.notes, event.beat, event.band);
        if (event.what === "verdict" && event.note !== undefined) next = (part?.phrase ?? 0) + event.note.phrase + 1;
        if (event.what === "changed" && event.change === "phrase won") friends.come(friendsAfter(next, phrases));
      },
      over(change, ending) {
        if (change === "heard") {
          comeToTheFront();
          return GLAD;
        }
        const seconds = run.over?.(change, ending);
        if (change === "phrase won") friends.come(friendsAfter((part?.phrase ?? 0) + 1, phrases));
        if (change === "all won") {
          friends.come(FRIEND_COUNT);
          friends.beGlad();
        }
        return seconds;
      },
      placed() {
        run.placed?.();
        friends.place();
      },
      draw(moment) {
        run.draw?.(moment);
        friends.draw(moment.now);
        if (moment.now < cheersFrom) return;
        cheersFrom = Infinity;
        stage.fox.act("cheer", true);
      },
    };
  },
});

function petals(): HTMLElement {
  const layer = document.createElement("div");
  layer.className = "petals";
  const random = randomNumbers(7);
  const between = (least: number, most: number) => least + (most - least) * random();
  for (let i = 0; i < PETALS; i++) {
    const petal = document.createElement("i");
    petal.className = "petal";
    const size = between(0.7, 1.4);
    Object.assign(petal.style, { left: `${(100 * (i + random())) / PETALS}%`, width: `${size}rem`, height: `${size}rem` });
    for (const [name, value] of Object.entries({ takes: `${between(2.8, 4.8)}s`, waits: `${between(0, 5)}s`, drifts: `${between(-5, 5)}rem`, turns: `${between(-500, 500)}deg` })) petal.style.setProperty(`--${name}`, value);
    layer.append(petal);
  }
  return layer;
}
