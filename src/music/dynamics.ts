// How loud the game plays each note of a song, from the signs which are written: pp to ff, sfz, accents, and what swells or fades. Moderately, so
// that nothing frightens a child or gets lost on a phone. Whether the child plays loud or soft, nobody judges. Knows no browser. Why so:
// docs/SOUNDS.md, "Loud and soft".

import type { WrittenItem, WrittenPhrase, WrittenSong } from "./abc.ts";

/** By how much to multiply a tone. Songs without any sign sound as `mf`. */
const LEVELS: Readonly<Record<string, number>> = { pp: 0.6, p: 0.72, mp: 0.86, mf: 1, f: 1.2, ff: 1.45 };
/** So much louder is a single stroke with an accent. */
const STRESSED = 1.15;
const STRESSES = ["sfz", ">"];
/** The softest and the loudest of all. */
export const SOFTEST = LEVELS.pp;
export const LOUDEST = LEVELS.ff;

interface Sign {
  at: number;
  level: number;
  /** It is reached little by little, from this moment on. */
  since?: number;
}

/** For each note in the text, by where its head begins; only those which are not as usual. */
export function loudnessOf({ phrases }: Pick<WrittenSong, "phrases">): Map<number, number> {
  const loudness = new Map<number, number>();
  let now = 1;
  for (const phrase of phrases) {
    const signs = signsOf(phrase);
    for (const items of Object.values(phrase.items)) {
      for (const { item, at } of timesOf(items)) {
        if (item.kind !== "notes") continue;
        const level = levelAt(signs, at, now) * (item.marks.some((mark) => STRESSES.includes(mark)) ? STRESSED : 1);
        const own = Math.min(LOUDEST, Math.max(SOFTEST, level));
        if (own !== 1) for (const { place } of item.notes) loudness.set(place.from, own);
      }
    }
    now = signs.at(-1)?.level ?? now;
  }
  return loudness;
}

/** A sign holds for both hands, wherever it stands, until the next one. */
function signsOf({ items }: WrittenPhrase): Sign[] {
  const signs: Sign[] = [];
  const swells: number[] = [];
  for (const own of Object.values(items) as WrittenItem[][]) {
    for (const { item, at } of timesOf(own)) {
      for (const mark of item.marks) {
        if (LEVELS[mark] !== undefined) signs.push({ at, level: LEVELS[mark] });
        if (mark === "<(" || mark === ">(") swells.push(at);
      }
    }
  }
  signs.sort((a, b) => a.at - b.at);
  // Without a level at its end, we do not know how far it goes, and it stays as it was.
  for (const since of swells) {
    const next = signs.find(({ at }) => at > since);
    if (next !== undefined) next.since = since;
  }
  return signs;
}

function levelAt(signs: readonly Sign[], at: number, before: number): number {
  const here = signs.filter((sign) => sign.at <= at).at(-1)?.level ?? before;
  const next = signs.find((sign) => sign.at > at);
  if (next?.since === undefined || next.since > at) return here;
  return here + ((next.level - here) * (at - next.since)) / (next.at - next.since);
}

function timesOf(items: readonly WrittenItem[]): { item: WrittenItem; at: number }[] {
  let time = 0;
  return items.map((item) => {
    const at = time;
    if (item.kind === "notes" || item.kind === "rest") time += item.length;
    return { item, at };
  });
}

