// Four friends of the fox on the meadow: they come to hear the song, and play it in a band. Which one plays what, and why they are
// quiet while the child plays: docs/GAMES.md, "The concert".

import type { Stage } from "../game/stage.ts";
import { createThing, placeThing, type ThingName, THINGS } from "../game/things.ts";
import type { Beat } from "../judge/beat.ts";
import type { BandNote, Voice } from "../music/band.ts";
import "./friends.css";

/**
 * Where they stand:
 * - "aside": at both sides, where neither the keys nor the notes are
 * - "apart": the whole meadow is theirs, as nobody plays on the screen
 * - "in front": large and in one row with the fox, as nothing is to be read any more
 */
export type Standing = "aside" | "apart" | "in front";

/** In the order in which they come. The places are parts of the width. */
const FRIENDS = [
  { name: "mouse", voice: "tune", places: { aside: 0.028, apart: 0.08, "in front": 0.1 }, looks: "right" },
  { name: "hedgehog", voice: "chord", places: { aside: 0.968, apart: 0.92, "in front": 0.91 }, looks: "left" },
  { name: "rabbit", voice: "answer", places: { aside: 0.905, apart: 0.76, "in front": 0.75 }, looks: "left" },
  { name: "hare", voice: "bass", places: { aside: 0.105, apart: 0.25, "in front": 0.27 }, looks: "right" },
] as const satisfies readonly { name: ThingName; voice: Voice; places: Readonly<Record<Standing, number>>; looks: "left" | "right" }[];
export const FRIEND_THINGS: readonly ThingName[] = FRIENDS.map(({ name }) => name);
export const FRIEND_COUNT = FRIENDS.length;

/** How high the hare is, as a part of the width, so that they stand side by side. */
const WIDEST: Readonly<Record<Standing, number>> = { aside: 0.1, apart: 0.16, "in front": 0.19 };
/** Of the ground: how high the hare may be, and where they stand. */
const TALL = 0.8;
const STANDS = 0.08;
/** So much of the lane below the notes they may fill if the ground is low, in heights of the fox. The lane is `room.below` of the game. */
const LANE = 0.5;
/** At most so much larger than beside the fox. */
const LARGER = 1.6;
/** In front: how high the fox and the hare are, and where they stand, as parts of the height. */
const IN_FRONT = { tall: 0.36, stands: 0.92 } as const;
/** In seconds, and in heights of the hare. */
const HOP = 0.3;
const HOP_HEIGHT = 0.18;
/** In seconds: when all are glad, they hop so often, not all at the same time. */
const GLAD = 0.5;

/** So many friends have come when so many phrases are won. The last one comes with the last phrase. */
export const friendsAfter = (won: number, phrases: number): number => (phrases === 0 ? 0 : Math.floor((FRIEND_COUNT * Math.min(won, phrases)) / phrases));

/** How high the hop is at this moment, from 0 to 1. `strikes` in seconds, in their order. */
export function hopAt(strikes: readonly number[], now: number): number {
  const last = strikes.filter((at) => at <= now).at(-1);
  const share = last === undefined ? 1 : (now - last) / HOP;
  return share >= 1 ? 0 : Math.sin(Math.PI * share);
}

/** Where the row in front stands, in CSS pixels from the top, and how high the fox and the hare are there. */
export function rowInFront({ width, height }: { width: number; height: number }): { y: number; size: number } {
  return { y: IN_FRONT.stands * height, size: Math.min(IN_FRONT.tall * height, WIDEST["in front"] * width) };
}

export interface FriendsOptions {
  /** Only as high as the grass: what is below the notes belongs to the game. */
  low?: boolean;
  /** Who has something else to do, and only comes to the row in front. */
  away?(): ThingName | undefined;
}

export class Friends {
  private readonly stage: Stage;
  private readonly wantsStillness: () => boolean;
  private readonly options: FriendsOptions;
  private count = 0;
  /** In front, in heights of the fox: who stands higher than the others. */
  private higher: Partial<Record<ThingName, number>> = {};
  private readonly all: { element: HTMLElement; picture: HTMLImageElement; strikes: readonly number[]; shown: string }[];
  private size = 0;
  private standing: Standing = "aside";
  private gladFrom = Infinity;

  constructor(stage: Stage, wantsStillness: () => boolean, options: FriendsOptions = {}) {
    this.stage = stage;
    this.options = options;
    this.wantsStillness = wantsStillness;
    const layer = document.createElement("div");
    layer.className = "friends";
    this.all = FRIENDS.map(({ name }) => {
      const element = document.createElement("div");
      element.className = "friend";
      const picture = createThing(name, { x: 0, y: 0 }, stage.foxSize, "", 2 * stage.foxSize);
      element.append(picture);
      element.hidden = true;
      layer.append(element);
      return { element, picture, strikes: [], shown: "" };
    });
    // Behind the signs below the notes.
    stage.before.prepend(layer);
    this.place();
  }

  /** So many are there; who is new comes up out of the grass. */
  come(count: number): void {
    this.count = count;
    const away = this.standing === "in front" ? undefined : this.options.away?.();
    this.all.forEach(({ element }, i) => (element.hidden = i >= count || FRIENDS[i].name === away));
  }

  stand(standing: Standing, higher: Partial<Record<ThingName, number>> = {}): void {
    this.standing = standing;
    this.higher = higher;
    this.come(this.count);
    this.place();
  }

  /** Each hops with its own notes. Without a band, all hop with the tune, as if they clapped. */
  play(notes: readonly { start: number }[], beat: Beat, band: readonly BandNote[] = []): void {
    this.gladFrom = Infinity;
    const all = notes.map(({ start }) => beat.secondsAt(start));
    this.all.forEach((one, i) => {
      const own = band.filter(({ voice }) => voice === FRIENDS[i].voice).map(({ start }) => beat.secondsAt(start));
      one.strikes = own.length > 0 ? own : all;
    });
  }

  /** From now on, they hop for joy. */
  beGlad(): void {
    this.gladFrom = this.stage.now;
  }

  rest(): void {
    this.gladFrom = Infinity;
    for (const one of this.all) one.strikes = [];
  }

  /** Also when the screen has another size. */
  place(): void {
    const { stage, standing } = this;
    const { width, height } = stage.size;
    const { foxSize } = stage;
    const ground = stage.plan?.ground ?? 0;
    const row = rowInFront(stage.size);
    const highest = Math.max(TALL * ground, this.options.low === true ? 0 : Math.min(ground + LANE * foxSize, foxSize) - STANDS * ground);
    this.size = standing === "in front" ? row.size : Math.min(LARGER * foxSize, highest, WIDEST[standing] * width);
    const y = standing === "in front" ? row.y : height - STANDS * ground;
    this.all.forEach(({ picture, element }, i) => {
      const { name, places }: { name: ThingName; places: Readonly<Record<Standing, number>> } = FRIENDS[i];
      placeThing(picture, name, { x: 0, y: 0 }, this.size);
      Object.assign(element.style, { left: `${places[standing] * width}px`, top: `${y - (this.higher[name] ?? 0) * this.size}px` });
      element.style.setProperty("--tall", `${THINGS[name].size[1] * this.size}px`);
    });
  }

  draw(now: number): void {
    const isStill = this.wantsStillness();
    this.all.forEach((one, i) => {
      if (one.element.hidden) return;
      const glad = now - this.gladFrom - 0.13 * i;
      const high = isStill ? 0 : glad >= 0 ? Math.abs(Math.sin((Math.PI * glad) / GLAD)) : hopAt(one.strikes, now);
      const shown = `translateY(${(-high * HOP_HEIGHT * this.size).toFixed(1)}px)${FRIENDS[i].looks === "left" ? " scaleX(-1)" : ""}`;
      if (shown === one.shown) return;
      one.shown = shown;
      one.picture.style.transform = shown;
    });
  }
}
