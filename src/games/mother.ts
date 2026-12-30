// How the mother of the fox moves in "Mother and cub". There is only one painted picture of her, so all her movements are changes of that one:
// lifted, tilted, squashed and stretched. They have the form of the sprites of the fox, so `FoxActor` moves her by the same rules, and she lands in
// time as the cub does. The movements are invented; when she takes off and lands is that of the fox. Knows no browser.

import type { FoxPicture } from "../game/foxactor.ts";
import type { Shape, Sprite } from "../game/sprite.ts";

/** `at`: the shape for each share of the movement, from 0 to 1. */
function sprite(name: string, beats: number, count: number, at: (share: number) => Shape, more: Partial<Sprite> = {}): Sprite {
  return { name, beats, loop: false, still: 0, sheets: [], frames: Array.from({ length: count }, (_, i) => ({ duration: 1, paws: {}, shape: at(i / count) })), ...more };
}

const wave = (share: number, times = 1) => Math.sin(2 * Math.PI * times * share);
const arc = (share: number) => 4 * share * (1 - share);

/** In heights of the fox: she only skims over the staff above her. */
const LIFT = 0.22;
const [CROUCHES, FLIES, LANDS] = [4, 12, 4];
const jump: Sprite = {
  ...sprite("jump", 1, 0, () => [1, 0, 0]),
  moments: { takeOff: CROUCHES, landing: CROUCHES + FLIES },
  frames: [
    ...[0.94, 0.87, 0.85, 0.97].map((squash) => ({ duration: 0.06, paws: {}, shape: [squash, 0, 0] as const })),
    ...Array.from({ length: FLIES }, (_, i) => ({ duration: 0.56 / FLIES, paws: {}, shape: [1.04, LIFT * arc((i + 0.5) / FLIES), -10 + (20 * i) / FLIES] as const })),
    ...[0.87, 0.9, 0.95, 0.99].map((squash) => ({ duration: 0.2 / LANDS, paws: {}, shape: [squash, 0, 0] as const })),
  ],
};

export const MOTHER: ReadonlyMap<string, Sprite> = new Map(
  [
    jump,
    sprite("stand", 1, 1, () => [1, 0, 0]),
    sprite("breathe", 6, 24, (share) => [1 + 0.012 * wave(share), 0, 0], { loop: true }),
    // At each beat two bounds. `travel` as that of the fox, so that both are equally fast.
    sprite("run", 1, 16, (share) => [1 + 0.03 * wave(share, 2), 0.07 * Math.abs(wave(share)), 5 * wave(share, 2)], { loop: true, travel: 1.553 }),
    // She trips forward, shakes herself, and stands again.
    sprite("stumble", 2, 30, (share) => (share < 0.3 ? [1 - 0.18 * arc(share / 0.3), 0, 20 * Math.sin((Math.PI * share) / 0.3)] : [1, 0, 7 * wave(share - 0.3, 5) * (1 - share)])),
    sprite("wobble", 2, 30, (share) => [1, 0, 6 * wave(share)]),
    sprite("cheer", 2, 30, (share) => [1 - 0.12 * Math.cos(2 * Math.PI * share) ** 4, 0.3 * Math.abs(wave(share)), 4 * wave(share)]),
    // She has heard nothing, so she stretches and listens, for as long as it is told.
    sprite("listen", 5.2, 52, (share) => [1 + 0.07 * Math.min(1, 10 * share, 10 * (1 - share)), 0, -4 * Math.min(1, 10 * share, 10 * (1 - share))], { moments: { held: 6, leaves: 46 } }),
    // It is her turn soon.
    sprite("called", 1, 16, (share) => [1 - 0.1 * Math.max(0, wave(share + 0.5)), 0.14 * Math.max(0, wave(share)), 0]),
  ].map((one) => [one.name, one]),
);

/** For CSS, around the place on which she stands. `size` is that of the fox beside whom she would be, in pixels. */
export function transformOf({ x, y, sprite, frame, mirrored }: FoxPicture, size: number): string {
  const [squash, lift, tilt] = MOTHER.get(sprite)?.frames[frame]?.shape ?? [1, 0, 0];
  // As the fox: what she loses in height, she gains in width, by half.
  return `translate(${x.toFixed(1)}px, ${(y - lift * size).toFixed(1)}px)${mirrored ? " scaleX(-1)" : ""} rotate(${tilt.toFixed(1)}deg) scale(${(1.5 - squash / 2).toFixed(3)}, ${squash.toFixed(3)})`;
}

/** What her picture covers, seen from where she stands, in heights of the fox: head, muzzle and tail, body, legs. */
const SHAPE = [
  { x: 0.09, y: -1.39, width: 0.54, height: 0.3 },
  { x: -0.68, y: -1.1, width: 1.36, height: 0.2 },
  { x: -0.68, y: -0.9, width: 1.2, height: 0.5 },
  { x: -0.46, y: -0.4, width: 0.92, height: 0.4 },
] as const;
/** Beside the cub: as painted, and the least, at which one still sees that she is the larger one. */
const TALLEST = 1;
const LEAST = 0.76;

export interface Head {
  /** Its middle. */
  x: number;
  y: number;
  width: number;
  height: number;
}

/**
 * How large she may be so that she covers no note which is still to be played, from whichever of `stands` she looks: as the size of a fox beside
 * her. `cub`: how high that is. `heads`: of both hands.
 */
export function sizeOfMother(cub: number, stands: readonly { x: number; y: number }[], heads: readonly Head[]): number {
  // What lies below her paws, as her own note, she does not cover; what is left of her was played already.
  const toCome = stands.map(({ x, y }) => ({ x, y, before: heads.filter((head) => head.y < y && head.x > x - head.width) }));
  const fits = (size: number) => toCome.every(({ x, y, before }) => SHAPE.every((part) => !before.some((head) => isOver(head, x + part.x * size, y + part.y * size, part.width * size, part.height * size))));
  let share = TALLEST;
  while (share > LEAST && !fits(share * cub)) share -= 0.04;
  return Math.max(LEAST, share) * cub;
}

const isOver = ({ x, y, width, height }: Head, left: number, top: number, wide: number, high: number) => x - width / 2 < left + wide && left < x + width / 2 && y - height / 2 < top + high && top < y + height / 2;
