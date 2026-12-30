// How loud the game plays a song, without a browser: what the written signs say, and that nothing gets too loud or lost.

import { describe, expect, it } from "vitest";
import { loudnessIn, passageOf } from "../src/judge/passage.ts";
import { bandOf } from "../src/music/band.ts";
import { LOUDEST, SOFTEST } from "../src/music/dynamics.ts";
import { readSong, type Song } from "../src/music/song.ts";
import { LEVELS, loadSong } from "../src/music/songs.ts";
import { planStrikes, strikesOf } from "../src/sound/strike.ts";

const songs = await Promise.all(LEVELS.map(({ world, level }) => loadSong(world, level)));
const byName = (world: number, level: number) => songs.find(({ written }) => written.world === world && written.level === level)!;
const loud = (song: Song, phrase = 0) => song.phrases[phrase].notes.map(({ loudness = 1 }) => loudness);

/** Two hands, one bar in each line. */
const song = (right: string, left: string) => readSong("a", `%abc-2.1
X:401
T:A
C:trad.
B:A
O:A
Z:abc-copyright CC0 1.0
%%score {RH | LH}
M:4/4
L:1/4
Q:1/4=100
%%piano-fox:world 4
%%piano-fox:level 1
%%piano-fox:slow-tempo 60
V:RH clef=treble
V:LH clef=bass
K:C
[V:RH] ${right}
[V:LH] ${left}
`);

describe("how loud the game plays", () => {
  it("a song without signs is as loud as ever", () => {
    const plain = songs.filter(({ written: { phrases } }) => phrases.every(({ items }) => Object.values(items).flat().every(({ marks }) => marks.every((mark) => mark === "staccato" || mark === "fermata" || mark === "tenuto"))));
    expect(plain.length).toBeGreaterThan(30);
    for (const one of plain) for (const { notes } of one.phrases) expect(notes.every((note) => !("loudness" in note))).toBe(true);
  });

  it("the last stroke of the fourth phrase of the Surprise Symphony is the loudest, after soft ones", () => {
    const surprise = byName(2, 10);
    const fourth = loud(surprise, 3);
    expect(fourth.at(-1)).toBe(LOUDEST);
    expect(new Set(fourth.slice(0, -1))).toEqual(new Set([SOFTEST]));
    // More than 6 dB, and soft again in the next phrase.
    expect(20 * Math.log10(LOUDEST / SOFTEST)).toBeGreaterThan(6);
    expect(Math.max(...loud(surprise, 4))).toBeLessThan(1);
    // Also in the encore: the band is loud there, and only there.
    const band = bandOf(passageOf(surprise, surprise.phrases), surprise.written.sharps);
    const at = surprise.phrases[3].start + surprise.phrases[3].notes.at(-1)!.start;
    expect(band.filter(({ loudness = 1 }) => loudness > 1).length).toBeGreaterThan(1);
    for (const { start, loudness = 1 } of band) expect(loudness > 1, `at ${start}`).toBe(start >= at && start < surprise.phrases[4].start);
  });

  it("a sign holds for both hands until the next one, also in the next line, and an accent for one stroke", () => {
    const one = song("!p! C D !f! E !sfz! F |", "C, D, E, F, |");
    const of = (hand: string) => one.phrases[0].notes.filter((note) => note.hand === hand).map(({ loudness = 1 }) => loudness);
    expect(of("left")).toEqual([0.72, 0.72, 1.2, 1.2]);
    expect(of("right").slice(0, 3)).toEqual([0.72, 0.72, 1.2]);
    expect(of("right")[3]).toBeCloseTo(1.38, 5);
  });

  it("swells to the next level, and stays as it is without one", () => {
    const [a, b, c, d] = loud(song("!p! !<(! C D E !<)! !f! F |", "z4 |"));
    expect([a, d]).toEqual([0.72, 1.2]);
    expect(b).toBeGreaterThan(a);
    expect(c).toBeGreaterThan(b);
    expect(d).toBeGreaterThan(c);
    expect(loud(song("!<(! C D E !<)! F |", "z4 |"))).toEqual([1, 1, 1, 1]);
  });

  it("no tone of any song leaves the limits, and a chord is still about as loud as one tone", () => {
    for (const one of songs) {
      for (const phrase of one.phrases) {
        for (const { loudness = 1 } of phrase.notes) {
          expect(loudness).toBeGreaterThanOrEqual(SOFTEST);
          expect(loudness).toBeLessThanOrEqual(LOUDEST);
        }
      }
    }
    expect(planStrikes([60, 64, 67, 72].map((key) => ({ key, seconds: 0, length: 1, loudness: 1.2 }))).map(({ gain }) => gain)).toEqual([0.6, 0.6, 0.6, 0.6]);
    expect(strikesOf(byName(2, 10).phrases[3], 60).at(-1)!.loudness).toBe(LOUDEST);
  });

  it("another key in the place of a note is as loud as this one", () => {
    const { notes } = passageOf(byName(2, 10), byName(2, 10).phrases.slice(3, 4));
    const last = notes.at(-1)!;
    expect(loudnessIn(last, 99)).toBe(LOUDEST);
    expect(loudnessIn({ notes: [] }, 60)).toBe(1);
  });
});
