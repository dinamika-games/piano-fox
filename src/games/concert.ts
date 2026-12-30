// "The concert" (DESIGN.md, sections 3 and 4): the whole song on the piano, at its own tempo. It looks and is judged as "The run".
// With each finished phrase, which is a checkpoint, a friend comes to listen. In the end, they all play the song
// together as a band. Why not before: docs/GAMES.md, "The concert".

import { wantsLessMotion } from "../game/foxpictures.ts";
import type { Game, GameKind } from "../game/game.ts";
import type { Part } from "../game/rules.ts";
import type { Stage } from "../game/stage.ts";
import type { ThingName } from "../game/things.ts";
import { CONCERT_TEXTS } from "../texts.ts";
import { FRIEND_COUNT, FRIEND_THINGS, Friends, type FriendsOptions, friendsAfter, rowInFront } from "./friends.ts";
import { randomNumbers } from "./seed.ts";
import { runOver, theRun } from "./therun.ts";

/** In seconds: so long all are glad in the end. */
const GLAD = 7;
/** In seconds: the fox runs to the middle. */
const RUNS_IN = 1.1;
/** Onto something higher: from which part of the width, and in how many seconds. */
const LEAPS_FROM = 0.33;
const LEAPS = 0.45;
const PETALS = 72;

export const concert = (phrases: number): GameKind => ({
  ...theRun,
  rules: "concert",
  large: { movements: ["cheer"], things: FRIEND_THINGS },
  make: (stage) => concertOver(stage, phrases),
});

/** What stands in the row before the child in the end, besides the friends. */
export interface Front {
  /** Behind all of them. */
  readonly on: readonly Element[];
  /** In heights of the fox there: how much higher than the row they stand. */
  readonly higher: Partial<Record<ThingName | "fox", number>>;
}
export interface ConcertOptions extends FriendsOptions {
  front?(): Front;
}

/** Also for the big adventures, `adventure.ts`. */
export function concertOver(stage: Stage, phrases: number, options: ConcertOptions = {}): Game {
  const run = runOver(stage, CONCERT_TEXTS, true);
  const friends = new Friends(stage, wantsLessMotion, options);
  let part: Part | undefined;
  /** The number of the phrase after the last answered note. */
  let next = 0;
  let cheersFrom = Infinity;
  /** All behind the row in front; empty before. */
  const behindRow = document.createElement("div");
  let isInFront = false;
  stage.before.prepend(behindRow);
  let front: Front = { on: [], higher: {} };
  function arrange(): void {
    front = options.front?.() ?? front;
    behindRow.replaceChildren(...front.on);
    friends.stand("in front", front.higher);
  }
  /** The notes are over, and all of them stand in a row before the child. */
  function comeToTheFront(): void {
    const { now } = stage;
    stage.say(CONCERT_TEXTS.heard);
    stage.growFox(rowInFront(stage.size).size);
    isInFront = true;
    arrange();
    const middle = {
      find() {
        const { y, size } = rowInFront(stage.size);
        return { x: 0.5 * stage.size.width, y: y - (front.higher.fox ?? 0) * size };
      },
    };
    const isHigher = (front.higher.fox ?? 0) > 0;
    // Up there it leaps from the row.
    const foot = isHigher ? { find: () => ({ x: LEAPS_FROM * stage.size.width, y: rowInFront(stage.size).y }) } : middle;
    const outside = { find: () => ({ x: -0.2 * stage.size.width, y: rowInFront(stage.size).y }) };
    stage.fox.follow([
      { how: "appear", to: outside, from: now, until: now, still: middle },
      { how: "run", to: foot, from: now, until: now + RUNS_IN - (isHigher ? LEAPS : 0), still: middle },
      ...(isHigher ? [{ how: "leap", to: middle, from: now + RUNS_IN - LEAPS, until: now + RUNS_IN, still: middle } as const] : []),
    ]);
    cheersFrom = now + RUNS_IN;
    friends.beGlad();
    stage.before.prepend(petals());
  }
  return {
    ...run,
    begin(one) {
      part = one;
      cheersFrom = Infinity;
      isInFront = false;
      behindRow.replaceChildren();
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
      if (isInFront) arrange();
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
}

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
