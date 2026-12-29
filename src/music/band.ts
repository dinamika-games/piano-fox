// What a little band plays to a tune: a bass, chords after it, the tune once more an octave higher, and a short answer where
// the tune rests. For the end of the concert, and for the last round of "Listen". It works for any song with one tune in a major or
// a minor key; the rules are plain ones of our own. Knows no browser.

import type { Passage } from "../judge/passage.ts";
import { HIGHEST_SOUNDED, LOWEST_SOUNDED } from "../sound/strike.ts";

export type Voice = "tune" | "chord" | "answer" | "bass";

/** In beats, from the start of the passage. */
export interface BandNote {
  voice: Voice;
  key: number;
  start: number;
  length: number;
}

type Triad = readonly [root: number, third: number, fifth: number];
/** From the home note, in semitones: home, fifth and fourth. If two fit equally well, the first one is taken. */
const MAJOR: readonly Triad[] = [[0, 4, 7], [7, 11, 2], [5, 9, 0]];
const MINOR: readonly Triad[] = [[0, 3, 7], [7, 11, 2], [5, 8, 0]];
/** The lowest key of each voice: the bass and the chords stay below the tunes of the right hand, the answer above most of them. */
const LOWEST = { bass: 41, chord: 52, answer: 67 } as const;
/** In beats: in a shorter rest, there is no time for an answer. */
const REST = 1.5;
/** Beats are not exact. */
const NEAR = 1e-6;

const from = (lowest: number, pitch: number) => lowest + ((((pitch - lowest) % 12) + 12) % 12);

/** `sharps` as in `WrittenSong`: negative for flats. */
export function bandOf({ notes, length, beatsPerBar, upbeat }: Passage, sharps: number): BandNote[] {
  const tune = notes.flatMap(({ keys, start, length }) => (keys === "clap" ? [] : [{ key: Math.max(...keys), start, length }]));
  const last = tune.at(-1);
  if (last === undefined) return [];
  // The minor key with the same signs has its home a minor third lower, and a tune mostly ends at home.
  const isMinor = (last.key - 7 * sharps + 120) % 12 === 9;
  const home = 7 * sharps + (isMinor ? 9 : 0);
  const triads = (isMinor ? MINOR : MAJOR).map((triad) => triad.map((tone) => (((home + tone) % 12) + 12) % 12) as unknown as Triad);

  // One chord for half a bar of four beats, otherwise for a bar.
  const step = beatsPerBar === 4 ? 2 : beatsPerBar;
  const parts: { start: number; length: number; triad: Triad }[] = [];
  for (let start = upbeat; start < length - NEAR; start += step) {
    const heard = tune.map((note) => ({ pitch: note.key % 12, share: Math.min(note.start + note.length, start + step) - Math.max(note.start, start) })).filter(({ share }) => share > NEAR);
    const fit = (triad: Triad) => heard.reduce((sum, { pitch, share }) => sum + (triad.includes(pitch) ? share : 0), 0);
    const best = triads.reduce((one, other) => (fit(other) > fit(one) + NEAR ? other : one));
    // In a rest, the last one goes on.
    const triad = start + step > last.start + NEAR ? triads[0] : heard.length === 0 ? (parts.at(-1)?.triad ?? best) : best;
    parts.push({ start, length: Math.min(step, length - start), triad });
  }

  const band: BandNote[] = [];
  for (const { start, length, triad } of parts) {
    const [root, third, fifth] = triad;
    band.push({ voice: "bass", key: from(LOWEST.bass, root), start, length: Math.min(1, length) });
    for (let beat = 1; beat < length - NEAR; beat++) for (const pitch of [third, fifth]) band.push({ voice: "chord", key: from(LOWEST.chord, pitch), start: start + beat, length: Math.min(0.6, length - beat) });
  }
  for (const { key, start, length } of tune) if (key + 12 <= HIGHEST_SOUNDED) band.push({ voice: "tune", key: key + 12, start, length });
  tune.forEach((note, i) => {
    const start = note.start + note.length;
    const rest = (tune[i + 1]?.start ?? length) - start;
    const triad = parts.filter((part) => part.start <= start + NEAR).at(-1)?.triad;
    if (rest < REST - NEAR || triad === undefined) return;
    const [root, , fifth] = triad;
    const low = from(LOWEST.answer, fifth);
    const high = from(low, root);
    band.push({ voice: "answer", key: low, start, length: 0.5 }, { voice: "answer", key: high, start: start + 0.5, length: 0.5 }, { voice: "answer", key: high, start: start + 1, length: Math.min(1, rest - 1) });
  });
  return band.filter(({ key }) => key >= LOWEST_SOUNDED).sort((a, b) => a.start - b.start || a.key - b.key);
}
