// For the pages and tools of the developers: chance which is the same each time.

/** Numbers from 0 to 1 which are the same each time (Mulberry32 by Tommy Ettinger, as in test/sounds.ts). */
export function randomNumbers(from: number): () => number {
  let state = from >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), state | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32;
  };
}
