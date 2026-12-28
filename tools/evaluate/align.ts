// Which of the things heard belongs to which light: nobody wrote down when a key was struck, only
// when it lit up (docs/RECORDINGS.md, "When was it struck?").
//
// The order is known, so it is the best way through both lists, found step by step by dynamic
// programming, as in the alignment of sequences by Needleman and Wunsch (1970).

export interface Light {
  seconds: number;
  /** The lights before and after: what belongs to this one lies between them. */
  from: number;
  to: number;
}

export interface Alignment {
  /** For each light, the index of what was heard, if any. */
  heard: (number | undefined)[];
  /** How much later than the light people usually were, in seconds. */
  late: number;
}

/**
 * `worthOf` tells how well something heard fits a light, whatever its time; 0 or less: not at all.
 * From that, up to 1 is taken off for the distance from where people usually were. What is further
 * away than `reach`, as a part of the way to the next light, does not belong to it.
 */
export function align(
  lights: readonly Light[],
  heard: readonly { seconds: number }[],
  worthOf: (heard: number, light: number) => number,
  reach = 1,
): Alignment {
  let late = 0;
  let found: Alignment["heard"] = [];
  // First we do not know how late they are, so once more with what the first tries tell.
  for (let round = 0; round < 3; round++) {
    found = alignOnce(lights, heard, worthOf, late, reach);
    const lags = found.flatMap((index, i) => (index !== undefined && worthOf(index, i) >= 1 ? [heard[index].seconds - lights[i].seconds] : []));
    if (lags.length === 0) break;
    late = lags.sort((a, b) => a - b)[lags.length >> 1];
  }
  return { heard: found, late };
}

function alignOnce(
  lights: readonly Light[],
  heard: readonly { seconds: number }[],
  worthOf: (heard: number, light: number) => number,
  late: number,
  reach: number,
): Alignment["heard"] {
  const width = heard.length + 1;
  // The best sum for the first `i` lights and the first `j` things.
  const best = new Float64Array((lights.length + 1) * width);
  const taken = new Uint8Array(best.length);
  lights.forEach(({ seconds, from, to }, i) => {
    const gap = Math.min(seconds - from, to - seconds);
    for (let j = 1; j < width; j++) {
      const at = (i + 1) * width + j;
      best[at] = Math.max(best[at - 1], best[at - width]);
      const when = heard[j - 1].seconds;
      const distance = Math.abs(when - seconds - late) / gap;
      if (when <= from || when >= to || distance > reach) continue;
      const worth = worthOf(j - 1, i);
      const sum = best[at - width - 1] + worth - Math.min(1, distance);
      if (worth > 0 && sum > best[at]) {
        best[at] = sum;
        taken[at] = 1;
      }
    }
  });
  const found: Alignment["heard"] = lights.map(() => undefined);
  for (let i = lights.length, j = heard.length; i > 0 && j > 0; ) {
    const at = i * width + j;
    if (taken[at]) found[--i] = --j;
    else if (best[at] === best[at - 1]) j--;
    else i--;
  }
  return found;
}
