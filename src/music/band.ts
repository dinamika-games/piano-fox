// What a little band plays to a tune: a bass, chords after it, the tune once more an octave higher, and a short answer where
// the tune rests. For the end of the concert, and for the last round of "Listen". And what it plays along with the child: only bass and chords. It works for any song with one tune in a major or
// a minor key; the rules are plain ones of our own. Knows no browser.

import { loudnessIn, type Passage } from "../judge/passage.ts";
import { HIGHEST_SOUNDED, LOWEST_SOUNDED } from "../sound/strike.ts";

export type Voice = "tune" | "chord" | "answer" | "bass";

/** In beats, from the start of the passage. */
export interface BandNote {
  voice: Voice;
  key: number;
  start: number;
  length: number;
  /** As in `Note`: as loud as the tune is there. */
  loudness?: number;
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

type Tone = Pick<BandNote, "key" | "start" | "length">;
/** One chord, and what the child or the tune plays meanwhile: how much of it belongs to the chord, from 0 to 1. */
interface Part {
  start: number;
  length: number;
  triad: Triad;
  fits: number;
}

/** Which chord fits best to `tones`, from part to part. `tune` tells the key, and must not be empty. */
function harmonyOf(tune: readonly Tone[], tones: readonly Tone[], { length, beatsPerBar, upbeat }: Pick<Passage, "length" | "beatsPerBar" | "upbeat">, sharps: number): Part[] {
  const last = tune[tune.length - 1];
  // The minor key with the same signs has its home a minor third lower, and a tune mostly ends at home.
  const isMinor = (last.key - 7 * sharps + 120) % 12 === 9;
  const home = 7 * sharps + (isMinor ? 9 : 0);
  const triads = (isMinor ? MINOR : MAJOR).map((triad) => triad.map((tone) => (((home + tone) % 12) + 12) % 12) as unknown as Triad);

  // One chord for half a bar of four beats, otherwise for a bar.
  const step = beatsPerBar === 4 ? 2 : beatsPerBar;
  const parts: Part[] = [];
  for (let start = upbeat; start < length - NEAR; start += step) {
    const heard = tones.map((note) => ({ pitch: note.key % 12, share: Math.min(note.start + note.length, start + step) - Math.max(note.start, start) })).filter(({ share }) => share > NEAR);
    const fit = (triad: Triad) => heard.reduce((sum, { pitch, share }) => sum + (triad.includes(pitch) ? share : 0), 0);
    const best = triads.reduce((one, other) => (fit(other) > fit(one) + NEAR ? other : one));
    // In a rest, the last one goes on.
    const triad = start + step > last.start + NEAR ? triads[0] : heard.length === 0 ? (parts.at(-1)?.triad ?? best) : best;
    parts.push({ start, length: Math.min(step, length - start), triad, fits: heard.length === 0 ? 1 : fit(triad) / heard.reduce((sum, { share }) => sum + share, 0) });
  }
  return parts;
}

/** `sharps` as in `WrittenSong`: negative for flats. */
export function bandOf({ notes, length, beatsPerBar, upbeat }: Passage, sharps: number): BandNote[] {
  const tune = notes.flatMap((note) => {
    if (note.keys === "clap") return [];
    const key = Math.max(...note.keys);
    return [{ key, start: note.start, length: note.length, loudness: loudnessIn(note, key) }];
  });
  if (tune.length === 0) return [];
  const parts = harmonyOf(tune, tune, { length, beatsPerBar, upbeat }, sharps);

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
  return band
    .filter(({ key }) => key >= LOWEST_SOUNDED)
    .map((note) => {
      const { loudness } = tune.filter(({ start }) => start <= note.start + NEAR).at(-1) ?? tune[0];
      return loudness === 1 ? note : { ...note, loudness };
    })
    .sort((a, b) => a.start - b.start || a.key - b.key);
}

/** What the band plays while the child plays: only what carries the tune, a bass and chords. */
const WITH_CHILD = { bass: LOWEST.bass, chord: LOWEST.chord, above: 64 } as const;
/** In semitones: closer to the bass, the child plays the bass itself. */
const OVER_BASS = 7;
/** Where less than this of what the child plays belongs to any of our three chords, the band rests: a wrong chord would sound as a mistake of the child. */
const FITS = 0.5;

/**
 * For the whole song, softly along with the child. Never a key which the child has at the same time, nor one beside it, a semitone away; and
 * neither the tune nor the answers, as the child could follow those instead of its own notes.
 */
export function accompanimentOf(passage: Passage, sharps: number): BandNote[] {
  const { notes } = passage;
  const own = notes.flatMap(({ notes: all, start }) => all.map(({ key, length, loudness = 1 }) => ({ key, start, length, loudness })));
  const tune = notes.flatMap(({ keys, start, length }) => (keys === "clap" ? [] : [{ key: Math.max(...keys), start, length }]));
  if (tune.length === 0) return [];
  const during = (start: number, length: number) => own.filter((one) => one.start < start + length - NEAR && one.start + one.length > start + NEAR);
  // Over a tune of the left hand, which then is the bass itself; below, the two would be one thick sound.
  const isLeft = notes.every(({ notes: all }) => all.every(({ hand }) => hand === "left"));
  const chords = isLeft ? WITH_CHILD.above : WITH_CHILD.chord;
  const isFree = ({ key, start, length }: Tone) => key >= LOWEST_SOUNDED && !during(start, length).some((one) => one.key === key || [1, 11].includes(Math.abs(one.key - key) % 12));
  return harmonyOf(tune, own, passage, sharps).flatMap(({ start, length, triad: [root, third, fifth], fits }) => {
    if (fits < FITS - NEAR) return [];
    const bass = from(WITH_CHILD.bass, root);
    const hasBass = !isLeft && during(start, length).every(({ key }) => key >= bass + OVER_BASS);
    const band: BandNote[] = hasBass ? [{ voice: "bass", key: bass, start, length: Math.min(1, length) }] : [];
    for (let beat = 1; beat < length - NEAR; beat++) for (const pitch of [third, fifth]) band.push({ voice: "chord", key: from(chords, pitch), start: start + beat, length: Math.min(0.6, length - beat) });
    return band.filter(isFree).map((note) => {
      const loudness = own.filter((one) => one.start <= note.start + NEAR).at(-1)?.loudness ?? 1;
      return loudness === 1 ? note : { ...note, loudness };
    });
  }).sort((a, b) => a.start - b.start || a.key - b.key);
}

/** What of it belongs to this part of the song, which begins and ends with a phrase. */
export function accompanimentIn(all: readonly BandNote[], whole: Passage, part: Passage): BandNote[] {
  const [first] = part.notes;
  const same = first && whole.notes.find(({ notes }) => notes[0] === first.notes[0]);
  if (same === undefined) return [];
  const from = same.start - first.start;
  return all.filter(({ start }) => start >= from - NEAR && start < from + part.length - NEAR).map((note) => ({ ...note, start: note.start - from }));
}
