// Whether a child can play a song with the written fingers.
//
// As in Parncutt et al. (1997), a pair of fingers can play two notes one after the other if they
// are not farther apart than a certain span, and only the thumb may pass under or be passed
// over. As in Balliauw et al. (2017), the same holds for each pair within a chord, there without
// passing. Unlike both, we do not look for the best fingers, but only refuse what cannot
// be played; and the hand may move elsewhere if it has the time. See docs/REFERENCES.md.

import type { Hand } from "../../src/music/abc.ts";
import type { Note, Song } from "../../src/music/song.ts";
import type { Report } from "./check.ts";
import type { Pair, Reach } from "./reach.ts";
import type { World } from "./worlds.ts";

const NEAR = 1e-6;
/** Farther than an octave, the hand needs twice the time. Our judgement. */
const FAR = 12;

type Fingered = Note & { finger: number };

/** What one hand strikes at a moment, and what it still holds from before. */
interface Grip {
  seconds: number;
  struck: Fingered[];
  held: Fingered[];
}

export function fingerProblems(song: Song, world: World, name: (note: Note) => string, report: Report): void {
  for (const { hand } of song.written.hands) {
    const notes = song.phrases.flatMap((phrase) => phrase.notes.filter((note) => note.hand === hand));
    const without = notes.filter(({ finger }) => finger === undefined);
    for (const { places } of without) {
      report("finger", places[0].from, "This note has no finger. Write it before the note, from !1! (thumb) to !5!.");
    }
    const grips = gripsOf(song, hand);
    for (const { struck, held } of grips) {
      const all = [...struck, ...held];
      if (all.length > world.chord) {
        const most = world.chord === 1 ? "one key" : `${world.chord} keys`;
        report("chord", struck[0].places[0].from, `One hand has ${all.length} keys here, but in world ${song.written.world} it has ${most} at a time.`);
      }
    }
    // Then it is clear how far the hand reaches.
    if (world.position !== undefined) checkPosition(world.position, notes, name, report);
    else checkReach(grips, hand, song.written.world, world, name, report);
  }
}

function checkPosition(position: Record<number, number>, notes: readonly Note[], name: (note: Note) => string, report: Report): void {
  for (const note of notes) {
    const wanted = position[note.key];
    if (note.finger === undefined || wanted === undefined || note.finger === wanted) continue;
    report("position", note.places[0].from, `${name(note)} has finger ${note.finger}, but in world 1 the hand stays where it is: C 1, D 2, E 3, F 4, G 5.`);
  }
}

function gripsOf({ phrases }: Song, hand: Hand): Grip[] {
  const grips: Grip[] = [];
  let seconds = 0;
  for (const { notes, length, tempo } of phrases) {
    const ofHand = notes.filter((note): note is Fingered => note.hand === hand && note.finger !== undefined);
    for (const start of new Set(ofHand.map((note) => note.start))) {
      grips.push({
        // At the tempo of the song: slower is easier.
        seconds: seconds + (start * 60) / tempo.song,
        struck: ofHand.filter((note) => note.start === start),
        held: ofHand.filter((note) => note.start < start && note.start + note.length > start + NEAR),
      });
    }
    seconds += (length * 60) / tempo.song;
  }
  return grips;
}

function checkReach(grips: readonly Grip[], hand: Hand, number: number, { reach, moveSeconds }: World, name: (note: Note) => string, report: Report): void {
  const say = (note: Fingered) => `${name(note)} (finger ${note.finger})`;
  grips.forEach((grip, i) => {
    const { struck, held } = grip;
    struck.forEach((note, n) => {
      for (const other of [...struck.slice(n + 1), ...held]) {
        const at = note.places[0].from;
        const { pair, keys } = between(other, note, hand);
        const names = [other, note].sort((a, b) => a.key - b.key).map(say).join(" and ");
        if (pair === undefined) report("one-finger", at, `One finger cannot be on two keys at once: ${names}.`);
        else if (keys < 0) {
          report("order", at, `The fingers cross: ${names} at the same time. ${hand === "right" ? "In the right hand, higher keys have higher fingers." : "In the left hand, higher keys have lower fingers."}`);
        } else if (keys > reach.spans[pair]) {
          report("span", at, `${names} are ${keys} keys apart, black ones counted. Together, a child reaches ${reach.spans[pair]} with fingers ${pair.replace("-", " and ")} in world ${number}.`);
        }
      }
    });

    const before = grips[i - 1];
    if (before === undefined) return;
    const last = [...before.struck, ...before.held];
    const single = last.length === 1 && struck.length === 1;
    const pairs = last.flatMap((from) => struck.map((to) => ({ from, to })));
    const wrong = pairs.find(({ from, to }) => !connects(from, to, hand, reach, single));
    if (wrong === undefined) return;
    const distance = Math.min(...pairs.map(({ from, to }) => Math.abs(to.key - from.key)));
    const needed = distance > FAR ? 2 * moveSeconds : moveSeconds;
    const has = grip.seconds - before.seconds;
    if (has >= needed - NEAR) return;
    report(
      "move",
      wrong.to.places[0].from,
      `From ${say(wrong.from)} to ${say(wrong.to)}, ${whyMove(wrong.from, wrong.to, hand, reach)}. ` +
        `At the tempo of the song it has ${has.toFixed(2)} seconds, but in world ${number} it needs ${needed.toFixed(2)}. Choose other fingers, or leave more time.`,
    );
  });
}

/** The keys from the lower finger to the higher one, counted away from the thumb. */
function between(a: Fingered, b: Fingered, hand: Hand): { pair?: Pair; keys: number } {
  const [low, high] = a.finger <= b.finger ? [a, b] : [b, a];
  const keys = (high.key - low.key) * (hand === "right" ? 1 : -1);
  return a.finger === b.finger ? { keys } : { pair: `${low.finger}-${high.finger}`, keys };
}

/** Whether one can go from one note to the other without moving the hand. */
function connects(from: Fingered, to: Fingered, hand: Hand, { spans, passing }: Reach, single: boolean): boolean {
  if (from.finger === to.finger) return from.key === to.key;
  const { pair, keys } = between(from, to, hand);
  if (pair === undefined || keys === 0) return false;
  return keys > 0 ? keys <= spans[pair] : single && -keys <= (passing[pair] ?? 0);
}

function whyMove(from: Fingered, to: Fingered, hand: Hand, { spans }: Reach): string {
  if (from.finger === to.finger) return "the same finger goes to another key, so the hand has to move";
  const { pair, keys } = between(from, to, hand);
  if (keys === 0) return "the finger changes on the same key, so the hand has to move";
  if (keys < 0 && pair !== undefined) return "the fingers cross, or the thumb passes too far, so the hand has to move";
  return `there are ${keys} keys, and these fingers reach ${pair === undefined ? 0 : spans[pair]}, so the hand has to move`;
}
